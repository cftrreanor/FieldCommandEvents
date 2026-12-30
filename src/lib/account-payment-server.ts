// What the Account page, Publish, and first sign-in say about paying, server side. All of it stays quiet until card
// payment is on in admin; an account already paying still sees what it has.

import "server-only";
import { doneWords, paidView, type DoneWords, type PaidFacts, type PaidView, type PublishPay } from "@/lib/account-payment";
import { billingNow } from "@/lib/billing-clock";
import { cardPaymentsOn, paymentSwitches } from "@/lib/billing-run";
import type { Organization } from "@/lib/data";
import { orderState, type Who } from "@/lib/order-server";
import type { OrderPackage } from "@/lib/order";
import { isOfferedPackage, loadTiers, type Tier } from "@/lib/package-names";
import { passLabel } from "@/lib/pricing";
import { createAdminClient } from "@/lib/supabase/server";
import { utcToZonedDate } from "@/lib/time";

const cardWords = (brand: string | null, last4: string | null) => (last4 ? `${brand ? brand[0].toUpperCase() + brand.slice(1) : "Card"} ending ${last4}` : null);

/** The paid package's card on the Account page, or null for an account that isn't paying. */
export async function loadPaid(org: Organization): Promise<PaidView | null> {
  const admin = createAdminClient();
  const [{ data: s, error }, { data: n }, { data: o }, { data: cert }, tiers, switches, now] = await Promise.all([
    admin.from("billing_subscriptions").select("*").eq("organization_id", org.id).neq("status", "ended").maybeSingle(),
    admin.from("billing_next").select("*").eq("organization_id", org.id).maybeSingle(),
    admin.from("organizations").select("free_until, subscription_status").eq("id", org.id).maybeSingle(),
    admin.from("tax_certificates").select("id").eq("organization_id", org.id).in("status", ["to_check", "accepted"]).limit(1).maybeSingle(),
    loadTiers(),
    paymentSwitches(admin),
    billingNow(org.id),
  ]);
  // Before the payment updates run, nobody pays here.
  if (error && !["42P01", "PGRST205", "42703"].includes(error.code)) console.error("Reading what the account pays for failed", error.message);
  if (error || !s) return null;
  const { data: last } = await admin.from("billing_payments").select("amount_cents, tax_cents, charged_at, method, covers_from, covers_through").eq("organization_id", org.id).eq("subscription_id", s.id).in("status", ["paid", "partly_refunded"]).order("charged_at", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const name = (code: string) => tiers.find((t) => t.code === code)?.name ?? code;
  const today = utcToZonedDate(now.toISOString(), org.default_timezone);
  const facts: PaidFacts = {
    today,
    free: o?.free_until && o.free_until >= today && ["comped", "trialing"].includes(o.subscription_status) ? o.free_until : null,
    sub: {
      name: name(s.package_code),
      code: s.package_code,
      billing: s.billing,
      status: s.status,
      price_cents: s.price_cents,
      starts_on: s.starts_on,
      paid_through: s.paid_through,
      next_charge_on: s.next_charge_on,
      grace_until: s.grace_until,
      ends_on: s.ends_on,
      card: cardWords(s.card_brand, s.card_last4),
    },
    next: n && { how: n.how, name: name(n.package_code), billing: n.billing, price_cents: n.price_cents, starts_on: n.starts_on, card: cardWords(n.card_brand, n.card_last4) },
    last: last && { cents: last.amount_cents + last.tax_cents, day: utcToZonedDate(last.charged_at, org.default_timezone), method: last.method, covers_from: last.covers_from, covers_through: last.covers_through },
    taxed: switches.tax && !cert,
  };
  return paidView(facts);
}

/** Back from Stripe: where the order is, in words. `wait` while it's still being set up. */
export async function orderReturn(who: Who, id: string): Promise<(DoneWords & { charged: boolean; name: string }) | null> {
  const state = await orderState(who, id);
  if (!state) return null;
  const admin = createAdminClient();
  const [{ data: o }, tiers, now] = await Promise.all([
    admin.from("billing_orders").select("kind, mode, package_code, event_type, starts_on, payment_id").eq("id", id).eq("organization_id", who.org.id).maybeSingle(),
    loadTiers(),
    billingNow(who.org.id),
  ]);
  if (!o) return null;
  const [{ data: p }, { data: sub }] = await Promise.all([
    o.payment_id ? admin.from("billing_payments").select("amount_cents, tax_cents, charged_at").eq("id", o.payment_id).maybeSingle() : { data: null },
    admin.from("billing_next").select("order_id").eq("organization_id", who.org.id).maybeSingle(),
  ]);
  const name = o.kind === "pass" ? passLabel(o.event_type) : (tiers.find((t) => t.code === o.package_code)?.name ?? o.package_code);
  const words = doneWords({
    kind: o.kind,
    mode: o.mode,
    status: state.status,
    name,
    starts_on: o.starts_on,
    today: utcToZonedDate(now.toISOString(), who.org.default_timezone),
    follows: sub?.order_id === id,
    payment: p && { cents: p.amount_cents + p.tax_cents, day: utcToZonedDate(p.charged_at, who.org.default_timezone) },
  });
  return { ...words, charged: o.mode !== "save_card", name };
}

const publishes = (t: Tier, type: string, more: "several" | "weekly" | null) =>
  isOfferedPackage(t) && t.event_types.includes(type) && (t as unknown as OrderPackage).price_year_cents != null && (more !== "several" || !t.one_at_a_time.includes(type)) && (more !== "weekly" || t.weekly_hours);

/**
 * How this event can be published by paying (08a), or null: payments are off, or nothing on sale covers it. `more` is
 * what a package that already includes this kind of event is missing.
 */
export async function loadPublishPay(o: { orgId: string; type: string; userId: string; included: boolean; more: "several" | "weekly" | null }): Promise<PublishPay | null> {
  if (!(await cardPaymentsOn())) return null;
  const admin = createAdminClient();
  const [tiers, { data: owner, error }] = await Promise.all([
    loadTiers(),
    admin.from("organization_members").select("user_id, profiles(full_name)").eq("organization_id", o.orgId).eq("role", "owner").limit(1).maybeSingle(),
  ]);
  if (error) console.error("Finding the Account Host for Publish failed", error.message);
  const pass = !o.included && tiers.some((t) => t.kind === "pass" && !t.retired_at && t.show_on_website !== false && t.event_types.includes(o.type) && t.price_cents != null);
  const packages = tiers.filter((t) => publishes(t, o.type, o.more)).map((t) => t.name);
  if (!pass && !packages.length) return null;
  const label = passLabel(o.type);
  return {
    pass: pass ? label[0].toLowerCase() + label.slice(1) : null,
    packages,
    isHost: owner?.user_id === o.userId,
    hostName: (owner?.profiles as unknown as { full_name: string | null } | null)?.full_name ?? null,
  };
}

/** First sign-in on an offer that asks (B11d): the Account Host, on a free period, before anything is set up. */
export async function asksForSetup(org: Organization, userId: string): Promise<boolean> {
  if (!(await cardPaymentsOn())) return false;
  const admin = createAdminClient();
  const [{ data: o, error }, { data: me }, { data: sub }, { data: profile }, tiers] = await Promise.all([
    admin.from("organizations").select("package, campaign, free_until, subscription_status, default_timezone").eq("id", org.id).maybeSingle(),
    admin.from("organization_members").select("role").eq("organization_id", org.id).eq("user_id", userId).maybeSingle(),
    admin.from("billing_subscriptions").select("id").eq("organization_id", org.id).limit(1).maybeSingle(),
    admin.from("billing_profiles").select("setup_later_at").eq("organization_id", org.id).maybeSingle(),
    loadTiers(),
  ]);
  if (error || !o?.campaign || me?.role !== "owner" || sub || profile?.setup_later_at) return false;
  if (o.subscription_status !== "comped" || !o.free_until || o.free_until < utcToZonedDate((await billingNow(org.id)).toISOString(), o.default_timezone)) return false;
  if (!tiers.some((t) => t.code === o.package && isOfferedPackage(t) && t.price_year_cents != null)) return false;
  const { data: campaign } = await admin.from("campaigns").select("ask_payment_setup").eq("key", o.campaign).maybeSingle();
  return campaign?.ask_payment_setup === true;
}
