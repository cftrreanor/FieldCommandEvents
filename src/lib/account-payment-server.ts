// What the Account page, Publish, and first sign-in say about paying, server side. All of it stays quiet until card
// payment is on in admin; an account already paying still sees what it has.

import "server-only";
import { cardBackWords, doneWords, endedWords, paidView, refundLine, refundsSince, type DoneWords, type PaidFacts, type PaidView, type PublishPay, type RefundFact } from "@/lib/account-payment";
import { billingNow } from "@/lib/billing-clock";
import { cardWords } from "@/lib/billing-emails";
import { cancelView, type CancelView } from "@/lib/cancel-words";
import { cardPaymentsOn, paymentSwitches } from "@/lib/billing-run";
import type { Organization } from "@/lib/data";
import { orderState, type Who } from "@/lib/order-server";
import { addDays, day, daysBetween, type OrderPackage } from "@/lib/order";
import { endsLines, overLines } from "@/lib/order-view";
import { typeWords } from "@/lib/plan";
import { refundOffer } from "@/lib/self-serve";
import { isOfferedPackage, loadTiers, type Tier } from "@/lib/package-names";
import { passLabel } from "@/lib/pricing";
import { createAdminClient } from "@/lib/supabase/server";
import { utcToZonedDate, zoneName } from "@/lib/time";

export type PassRow = { id: string; name: string; event: string | null; text: string; refund: CancelView | null };
export type Payments = {
  paid: PaidView | null;
  /** What it paid for is over, and nothing followed. */
  ended: (ReturnType<typeof endedWords> & { code: string }) | null;
  /** The last refund, when no paid package's card says it. */
  refund: string | null;
  /** Something was charged once, so there are receipts. */
  receipts: boolean;
  passes: PassRow[];
};
const NOTHING: Payments = { paid: null, ended: null, refund: null, receipts: false, passes: [] };

type RefundRow = { amount_cents: number; tax_cents: number; status: "due" | "done"; refunded_at: string; created_at: string; billing_payments: { method: string | null; card_brand: string | null; card_last4: string | null } | null };

/** Refunds given together, as one line, while it's news (60 days). */
function refundFact(rows: RefundRow[], today: string, tz: string): RefundFact | null {
  const all = rows.filter((r) => r.created_at === rows[0]?.created_at);
  if (!all.length) return null;
  const on = utcToZonedDate(all[0].refunded_at, tz);
  if (daysBetween(on, today) > 60) return null;
  const to = [...new Set(all.map((r) => (r.billing_payments?.method === "bank" ? "your bank account" : (cardWords(r.billing_payments?.card_brand ?? null, r.billing_payments?.card_last4 ?? null) ?? "the card that paid"))))];
  return { cents: all.reduce((n, r) => n + r.amount_cents + r.tax_cents, 0), day: on, to: to.join(" and "), done: all.every((r) => r.status === "done") };
}

/** What the account pays for, what ended, its passes, and what a refund would do: the Account page's payment parts. */
export async function loadPayments(org: Organization, o: { team: number; isHost: boolean; hostName: string | null }): Promise<Payments> {
  const admin = createAdminClient();
  const [{ data: subs, error }, { data: n }, { data: orgRow }, { data: cert }, { data: refunds }, { data: payments }, { data: passRows }, tiers, switches, now] = await Promise.all([
    admin.from("billing_subscriptions").select("*").eq("organization_id", org.id).order("status").order("ended_at", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false }).limit(20),
    admin.from("billing_next").select("*").eq("organization_id", org.id).maybeSingle(),
    admin.from("organizations").select("free_until, subscription_status").eq("id", org.id).maybeSingle(),
    admin.from("tax_certificates").select("id").eq("organization_id", org.id).in("status", ["to_check", "accepted"]).limit(1).maybeSingle(),
    admin.from("billing_refunds").select("amount_cents, tax_cents, status, refunded_at, created_at, billing_payments(method, card_brand, card_last4)").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(10),
    admin.from("billing_payments").select("id, item, subscription_id, event_pass_id, amount_cents, tax_cents, charged_at, method, covers_from, covers_through, status").eq("organization_id", org.id).order("charged_at", { ascending: false }).order("created_at", { ascending: false }).limit(100),
    admin.from("event_passes").select("id, event_type, event_id, expires_at, events(name, status, starts_on, ends_on)").eq("organization_id", org.id).order("purchased_at", { ascending: false }).limit(50),
    loadTiers(),
    paymentSwitches(admin),
    billingNow(org.id),
  ]);
  // Before the payment updates run, nobody pays here.
  if (error && !["42P01", "PGRST205", "42703"].includes(error.code)) console.error("Reading what the account pays for failed", error.message);
  if (error) return NOTHING;
  const tz = org.default_timezone;
  const name = (code: string) => tiers.find((t) => t.code === code)?.name ?? code;
  const today = utcToZonedDate(now.toISOString(), tz);
  const free = orgRow?.free_until && orgRow.free_until >= today && ["comped", "trialing"].includes(orgRow.subscription_status) ? (orgRow.free_until as string) : null;
  const freeTier = tiers.find((t) => t.code === "free");
  const s = subs?.find((x) => x.status !== "ended") ?? null;
  const given = (refunds ?? []) as unknown as RefundRow[];
  const refund = refundFact(s ? refundsSince(given, s.created_at as string) : given, today, tz);
  const paidRows = (payments ?? []).filter((p) => p.status !== "failed");
  const receipts = paidRows.length > 0;

  type PassData = { id: string; event_type: string; event_id: string | null; expires_at: string; events: { name: string; status: string; starts_on: string; ends_on: string } | null };
  const shown = ((passRows ?? []) as unknown as PassData[]).filter((p) => (p.event_id ? p.events && p.events.ends_on >= today : p.expires_at > now.toISOString()));
  const passes = await Promise.all(
    shown.map(async (p): Promise<PassRow> => {
      const label = passLabel(p.event_type);
      const published = p.events?.status === "published";
      const offer = o.isHost && !published && paidRows.some((x) => x.event_pass_id === p.id) ? await refundOffer(admin, org.id, "pass", p.id) : null;
      return {
        id: p.id,
        name: label,
        event: p.events?.name ?? null,
        text: p.events ? `For ${p.events.name}, ${day(p.events.starts_on)} · ${published ? "Published" : "Not published yet"}` : `Not used yet · Good through ${day(utcToZonedDate(p.expires_at, tz))}`,
        refund: offer && cancelView(offer, { org: org.name, name: label, billing: "yearly", ends: [], free: null, charge: null, exempt: Boolean(cert), event: p.events?.name ?? null }),
      };
    }),
  );

  if (!s) {
    const e = subs?.find((x) => x.end_reason && x.end_reason !== "replaced");
    const tier = e && tiers.find((t) => t.code === e.package_code);
    const ended = e && tier && freeTier ? { ...endedWords({ org: org.name, name: tier.name, code: tier.code, billing: e.billing, why: e.end_reason, over: overLines(tier, freeTier, o.team), host: o.isHost ? null : (o.hostName ?? "Your Account Host") }), code: tier.code } : null;
    return { paid: null, ended, refund: refund && refundLine(refund), receipts, passes };
  }

  const tier = tiers.find((t) => t.code === s.package_code);
  const mine = (payments ?? []).filter((p) => p.subscription_id === s.id);
  const last = mine.find((p) => ["paid", "partly_refunded"].includes(p.status)) ?? null;
  const failed = s.status === "past_due" ? (mine.find((p) => p.status === "failed") ?? null) : null;
  const total = (p: { amount_cents: number; tax_cents: number }) => p.amount_cents + p.tax_cents;
  const ends = tier && freeTier ? endsLines(tier, freeTier, o.team, typeWords) : [];
  const chargedOn = last && utcToZonedDate(last.charged_at as string, tz);
  const [offer, nextOffer, other] = await Promise.all([
    o.isHost ? refundOffer(admin, org.id, "package") : null,
    o.isHost && n?.how === "paid" ? refundOffer(admin, org.id, "next") : null,
    o.isHost && s.billing === "monthly" && s.card_user ? otherCard(admin, org.id, s.card_user as string) : null,
  ]);
  const about = { org: org.name, billing: s.billing as "yearly" | "monthly", ends, exempt: Boolean(cert), charge: last && total(last) };
  const facts: PaidFacts = {
    today,
    free,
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
    last: last && { cents: total(last), day: chargedOn!, method: last.method, covers_from: last.covers_from, covers_through: last.covers_through },
    taxed: switches.tax && !cert,
    failed: s.status === "past_due" && s.failed_at ? { cents: failed ? total(failed) : s.price_cents, day: utcToZonedDate(s.failed_at as string, tz) } : null,
    leaving: s.unpaid_canceled_at && utcToZonedDate(s.unpaid_canceled_at as string, tz),
    canceled: s.canceled_at && utcToZonedDate(s.canceled_at as string, tz),
    ends,
    otherCard: other,
    switchBy: s.status === "active" && s.billing === "monthly" && last?.item === "monthly" && tier?.price_year_cents != null && today <= addDays(chargedOn!, 2) ? `${day(addDays(chargedOn!, 2))} at 11:59 PM ${zoneName(tz)}` : null,
    cancel: offer && cancelView(offer, { ...about, name: name(s.package_code), free: offer.not_started ? free : null }),
    cancelNext: n && nextOffer && cancelView(nextOffer, { ...about, name: name(n.package_code), free: null, through: s.ends_on ?? s.paid_through }),
    refund,
  };
  return { paid: paidView(facts), ended: null, refund: null, receipts, passes };
}

/** The name on the card that pays, when it isn't the Account Host's (B11b). */
async function otherCard(admin: ReturnType<typeof createAdminClient>, orgId: string, user: string): Promise<string | null> {
  const [{ data: host }, { data: person }] = await Promise.all([
    admin.from("organization_members").select("user_id").eq("organization_id", orgId).eq("role", "owner").limit(1).maybeSingle(),
    admin.from("profiles").select("full_name").eq("id", user).maybeSingle(),
  ]);
  return host && host.user_id !== user ? (person?.full_name as string | null) || "The last Account Host" : null;
}

/** Back from updating the card, for the page's message. */
export async function cardBack(org: Organization, state: string | undefined) {
  if (!state) return null;
  const { data: s } = await createAdminClient().from("billing_subscriptions").select("id, card_brand, card_last4, grace_until").eq("organization_id", org.id).neq("status", "ended").maybeSingle();
  const { data: p } = state === "paid" && s ? await createAdminClient().from("billing_payments").select("amount_cents, tax_cents, charged_at").eq("subscription_id", s.id).eq("status", "paid").order("charged_at", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle() : { data: null };
  return cardBackWords({ state, card: s && cardWords(s.card_brand, s.card_last4), paid: p && { cents: p.amount_cents + p.tax_cents, day: utcToZonedDate(p.charged_at, org.default_timezone) }, until: s?.grace_until ?? null });
}

/** Back from Stripe: where the order is, in words. `wait` while it's still being set up. */
export async function orderReturn(who: Who, id: string): Promise<(DoneWords & { charged: boolean; name: string }) | null> {
  const state = await orderState(who, id);
  if (!state) return null;
  const admin = createAdminClient();
  const [{ data: o }, tiers, now] = await Promise.all([
    admin.from("billing_orders").select("kind, mode, package_code, event_type, starts_on, payment_id, finished_at").eq("id", id).eq("organization_id", who.org.id).maybeSingle(),
    loadTiers(),
    billingNow(who.org.id),
  ]);
  if (!o) return null;
  // Old news: a refresh or Back later shows the page without it.
  if (o.finished_at && Date.now() - new Date(o.finished_at as string).getTime() > 10 * 60_000) return null;
  // Monthly paid on Stripe's page: Stripe's invoice is the payment, so it's found through what the order started.
  const monthly = o.kind === "monthly" && o.mode === "checkout";
  const { data: sold } = monthly ? await admin.from("billing_subscriptions").select("id").eq("organization_id", who.org.id).eq("order_id", id).order("created_at").limit(1).maybeSingle() : { data: null };
  const [{ data: p }, { data: sub }] = await Promise.all([
    monthly
      ? sold
        ? admin.from("billing_payments").select("amount_cents, tax_cents, charged_at").eq("subscription_id", sold.id).neq("status", "failed").order("charged_at").order("created_at").limit(1).maybeSingle()
        : { data: null }
      : o.payment_id
        ? admin.from("billing_payments").select("amount_cents, tax_cents, charged_at").eq("id", o.payment_id).maybeSingle()
        : { data: null },
    admin.from("billing_next").select("order_id").eq("organization_id", who.org.id).maybeSingle(),
  ]);
  const name = o.kind === "pass" ? passLabel(o.event_type) : (tiers.find((t) => t.code === o.package_code)?.name ?? o.package_code);
  // The order can finish a moment before its payment is recorded: keep asking, for 30 seconds at most.
  const settling = monthly && state.status === "done" && !p && o.finished_at && Date.now() - new Date(o.finished_at as string).getTime() < 30_000;
  const words = doneWords({
    kind: o.kind,
    mode: o.mode,
    status: settling ? "open" : state.status,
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
