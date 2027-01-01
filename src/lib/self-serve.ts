// Canceling, refunds, restarting monthly, and a new card, server side (the Account page's buttons, part 3). The database
// decides what comes back (billing_refund_list) and does it in one step (billing_cancel_many); this tells Stripe, and
// settle() gives the refund and sends the email.

import "server-only";
import type { SessionUser } from "@/lib/auth";
import { billingCtx, newCard, settle } from "@/lib/billing-run";
import type { Offer, Seen, Target } from "@/lib/cancel-words";
import { customerFor, DbError, downgradeMonthly, endMonthly, openCardPage, restartMonthly, type CardResult, type Ctx } from "@/lib/order-stripe";
import type { Who } from "@/lib/order-server";
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/server";

type Admin = ReturnType<typeof createAdminClient>;
type Sub = { id: string; package_code: string; rate: "standard" | "teacher"; billing: "yearly" | "monthly"; status: string; price_cents: number; ends_on: string | null; stripe_subscription_id: string | null; plan_tiers: { name: string } | null };

export type Done = { go: string } | { error: string };
const ACCOUNT = "/dashboard/account";
const TRY_AGAIN = "Something went wrong, and nothing changed. Try again.";

/** What canceling gives back today, or null when there's nothing to cancel. */
export async function refundOffer(admin: Admin, orgId: string, target: Target, pass: string | null = null): Promise<Offer | null> {
  const { data, error } = await admin.rpc("billing_refund_offer", { p_org: orgId, p_target: target, p_pass: pass });
  if (error) {
    console.error("Reading what canceling gives back failed", error.message);
    return null;
  }
  return data as Offer | null;
}

/** The account's monthly payment that's still on, as Stripe knows it. */
async function monthly(admin: Admin, orgId: string): Promise<Sub | null> {
  const { data, error } = await admin.from("billing_subscriptions").select("id, package_code, rate, billing, status, price_cents, ends_on, stripe_subscription_id, plan_tiers(name)").eq("organization_id", orgId).eq("billing", "monthly").in("status", ["active", "canceled"]).maybeSingle();
  if (error) throw new DbError(error.message, error.code);
  return data as unknown as Sub | null;
}

const said = (what: string, e: unknown): Done => {
  // The database said no, in words meant for them.
  if (e instanceof DbError && (e.code === "P0001" || e.code === "42501")) return { error: `${e.message}.` };
  console.error(`${what} failed`, e);
  return { error: TRY_AGAIN };
};

/** Cancels everything checked in one step, and says where to go for the message after. `request`: asking twice does it once. */
export async function cancelPayments(who: Who, o: { items: { target: Target; pass: string | null; seen: Seen }[]; reason: string | null; request: string }): Promise<Done> {
  const admin = createAdminClient();
  const s = stripe();
  const org = who.org.id;
  // Monthly that stays on through its month: Stripe is told first, so it can't charge again after we say it won't.
  let told: { ctx: Ctx; id: string } | null = null;
  try {
    const sub = o.items.some((i) => i.target === "package" && i.seen.cents === 0 && i.seen.ends_on) ? await monthly(admin, org) : null;
    if (s && sub?.stripe_subscription_id && sub.status === "active") {
      const ctx = await billingCtx(admin, s);
      const { data: next, error } = await admin.from("billing_next").select("how").eq("organization_id", org).eq("how", "monthly_change").maybeSingle();
      if (error) throw new DbError(error.message, error.code);
      // A smaller package waiting for the next charge comes off, so restarting later has the price they pay now.
      if (next) await downgradeMonthly(ctx, { subscription: sub.stripe_subscription_id, price: { code: sub.package_code, name: sub.plan_tiers?.name ?? sub.package_code, rate: sub.rate, cents: sub.price_cents } });
      await endMonthly(ctx, sub.stripe_subscription_id);
      told = { ctx, id: sub.stripe_subscription_id };
    }
    const { error } = await admin.rpc("billing_cancel_many", { p_org: org, p_user: who.user.id, p_items: o.items.map((i) => ({ target: i.target, pass: i.pass, ...i.seen })), p_reason: o.reason, p_request: o.request });
    if (error) throw new DbError(error.message, error.code);
    told = null;
    await settle(org);
    return { go: `${ACCOUNT}?canceled=${o.request}` };
  } catch (e) {
    if (told) await restartMonthly(told.ctx, told.id).catch((x) => console.error("Turning monthly back on in Stripe failed", x));
    return said("Canceling a payment", e);
  }
}

export async function restartPayment(who: Who): Promise<Done> {
  const admin = createAdminClient();
  const s = stripe();
  let told: { ctx: Ctx; id: string } | null = null;
  try {
    const sub = await monthly(admin, who.org.id);
    if (!sub) return { error: "Monthly ended already. Get your package again from the Account page." };
    if (s && sub.stripe_subscription_id && sub.status === "canceled") {
      const ctx = await billingCtx(admin, s);
      await restartMonthly(ctx, sub.stripe_subscription_id);
      told = { ctx, id: sub.stripe_subscription_id };
    }
    const { error } = await admin.rpc("billing_restart", { p_org: who.org.id, p_user: who.user.id });
    if (error) throw new DbError(error.message, error.code);
    await settle(who.org.id);
    return { go: `${ACCOUNT}?switched=restarted` };
  } catch (e) {
    if (told) await endMonthly(told.ctx, told.id).catch((x) => console.error("Calling monthly off again in Stripe failed", x));
    return said("Restarting monthly", e);
  }
}

// A new card -------------------------------------------------------------------------------------------------------------
/** Stripe's page to save a new card, for the Account Host signed in (`user`) or from an email's private link. */
export async function cardPage(orgId: string, user: SessionUser | null, origin: string): Promise<string | null> {
  const s = stripe();
  if (!s) return null;
  const admin = createAdminClient();
  const ctx = await billingCtx(admin, s);
  const [{ data: org, error }, { data: sub, error: subError }, { data: host, error: hostError }] = await Promise.all([
    admin.from("organizations").select("name, stripe_customer_id, closed_at").eq("id", orgId).single(),
    admin.from("billing_subscriptions").select("status, unpaid_canceled_at").eq("organization_id", orgId).neq("status", "ended").maybeSingle(),
    admin.from("organization_members").select("profiles(email)").eq("organization_id", orgId).eq("role", "owner").limit(1).maybeSingle(),
  ]);
  if (error || subError || hostError) throw error ?? subError ?? hostError;
  // Canceled with a charge unpaid: there's nothing left to charge.
  if (org.closed_at || !sub || sub.unpaid_canceled_at) return null;
  let customer = org.stripe_customer_id as string | null;
  if (!customer) {
    const email = (host?.profiles as unknown as { email: string | null } | null)?.email;
    if (!email) return null;
    customer = await customerFor(ctx, { orgId, name: org.name as string, email, customer: null, zip: null, exempt: false });
    const { error: saveError } = await admin.from("organizations").update({ stripe_customer_id: customer }).eq("id", orgId);
    if (saveError) throw saveError;
  }
  return openCardPage(ctx, {
    orgId,
    customer,
    user: user?.id ?? null,
    unpaid: sub.status === "past_due",
    note: sub.status === "past_due" ? "Your new card is charged the unpaid amount right away." : "Nothing is charged now. Your next charge goes to this card.",
    successUrl: `${origin}/update-card/return?session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: user ? `${origin}${ACCOUNT}` : `${origin}/update-card?card=left`,
  });
}

/** Back from Stripe's page: the card is taken over, and an unpaid charge made, before they see the result. */
export async function cardReturned(session: string): Promise<CardResult | null> {
  const s = stripe();
  if (!s || !/^cs_\w+$/.test(session)) return null;
  const admin = createAdminClient();
  const done = await newCard(admin, s, await billingCtx(admin, s), session);
  await settle(done.org);
  return done;
}

