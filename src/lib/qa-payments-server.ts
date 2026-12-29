// The QA tools' Payments section, server side (decision #35): set up a payment situation on a reviewer's test
// account, move its QA date ahead, and clear it. The database does the work (qa_set_payment_situation,
// qa_move_billing_clock, billing_run_due, qa_clear_payments in 20270318000000_stripe_payments.sql). With Stripe's
// test keys, the account also gets matching Stripe test objects on a Stripe test clock, so Stripe's time moves
// with the QA date; without them, it's the database alone and the QA date makes the charges itself.

import "server-only";
import type Stripe from "stripe";
import { reviewerEmail } from "@/lib/qa";
import { qaAddDays, situationLabel, type Picks, type QaPaymentState } from "@/lib/qa-payments";
import type { QaReviewer } from "@/lib/qa-reviewer";
import { stripe, stripeTestMode } from "@/lib/stripe";
import { packagePrice } from "@/lib/stripe-catalog";
import { clockReady, stopInStripe } from "@/lib/stripe-stops";
import type { createAdminClient } from "@/lib/supabase/server";
import { zonedToUtc } from "@/lib/time";

type Admin = ReturnType<typeof createAdminClient>;

const unix = (d: Date) => Math.floor(d.getTime() / 1000);

/** The account's QA date and situation, for the drawer and the QA bar; null when no situation is set. */
export async function loadQaPaymentState(admin: Admin, orgId: string): Promise<QaPaymentState | null> {
  const { data, error } = await admin.rpc("qa_payment_state", { p_org: orgId });
  if (error) {
    // Before the update that adds it, the section just has no situation yet.
    console.error("Reading the QA payment situation failed", error.message);
    return null;
  }
  return (data as QaPaymentState | null) ?? null;
}

/** The made-up Account Host for the Co-host situation (one per reviewer, made the first time). */
async function madeUpAccountHost(admin: Admin, who: QaReviewer): Promise<string | null> {
  const email = reviewerEmail(`dana-whitfield-for-${who.name}`);
  const { data: existing, error } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (error) {
    console.error("Finding the made-up Account Host failed", error);
    return null;
  }
  if (existing) return existing.id as string;
  const made = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: "Dana Whitfield" } });
  if (made.error) console.error("Making the made-up Account Host failed", made.error);
  return made.data.user?.id ?? null;
}

/**
 * Put the reviewer's test account in this situation. Returns a note when Stripe couldn't match it (the database
 * side is still set up).
 */
export async function setUpSituation(admin: Admin, who: QaReviewer & { orgId: string }, picks: Picks): Promise<{ error?: string; note?: string }> {
  let other: string | null = null;
  if (picks.who === "cohost") {
    other = await madeUpAccountHost(admin, who);
    if (!other) return { error: "We couldn't make the made-up Account Host. Try again." };
  }
  const { data: before } = await admin.from("billing_clocks").select("stripe_test_clock_id").eq("organization_id", who.orgId).maybeSingle();
  const now = new Date();
  const { error } = await admin.rpc("qa_set_payment_situation", {
    p_org: who.orgId,
    p_reviewer: who.id,
    p_other_host: other,
    p_picks: picks,
    p_label: situationLabel(picks),
    p_now: now.toISOString(),
  });
  if (error) {
    console.error("Setting up the QA payment situation failed", error);
    return { error: error.code === "P0001" || error.code === "42501" ? `${error.message}.` : "We couldn't set that up. Try again." };
  }
  const s = stripe();
  if (!s) return { note: "Stripe's test keys aren't added yet, so this is in the database only. Charges happen when you move the QA date." };
  try {
    await matchInStripe(admin, s, who, now, (before?.stripe_test_clock_id as string | null) ?? null);
    return {};
  } catch (e) {
    console.error("Matching the QA payment situation in Stripe failed", e);
    return { note: "Stripe didn't take it, so this is in the database only. Try again to add it in Stripe." };
  }
}

/** A Stripe test clock at the QA date, the customer on it, a test card, and monthly's subscription. */
async function matchInStripe(admin: Admin, s: Stripe, who: QaReviewer & { orgId: string }, now: Date, oldClock: string | null) {
  // Deleting the old clock deletes its customer and subscriptions in Stripe too.
  if (oldClock) await s.testHelpers.testClocks.del(oldClock).catch((e) => console.error("Deleting the old Stripe test clock failed", e));
  const [{ data: org, error: orgError }, { data: sub, error: subError }] = await Promise.all([
    admin.from("organizations").select("name, default_timezone").eq("id", who.orgId).single(),
    admin
      .from("billing_subscriptions")
      .select("id, package_code, rate, billing, status, price_cents, next_charge_on, ends_on, card_last4, plan_tiers(name)")
      .eq("organization_id", who.orgId)
      .neq("status", "ended")
      .maybeSingle(),
  ]);
  if (orgError || subError) throw orgError ?? subError;
  const clock = await s.testHelpers.testClocks.create({ frozen_time: unix(now), name: `QA ${who.name}`.slice(0, 300) });
  const customer = await s.customers.create({
    test_clock: clock.id,
    name: org.name as string,
    email: reviewerEmail(who.name),
    metadata: { organization_id: who.orgId, qa: "1" },
  });
  const { error: clockError } = await admin.from("billing_clocks").update({ stripe_test_clock_id: clock.id }).eq("organization_id", who.orgId);
  const { error: customerError } = await admin.from("organizations").update({ stripe_customer_id: customer.id }).eq("id", who.orgId);
  if (clockError || customerError) throw clockError ?? customerError;
  if (!sub?.card_last4) return;

  // Stripe's test cards: one that pays, and one that saves fine but declines each charge (a failed card).
  const card = await s.paymentMethods.attach(sub.status === "past_due" ? "pm_card_chargeCustomerFail" : "pm_card_visa", { customer: customer.id });
  await s.customers.update(customer.id, { invoice_settings: { default_payment_method: card.id } });
  const patch: Record<string, string> = { stripe_payment_method_id: card.id };
  if (sub.billing === "monthly" && ["active", "past_due", "canceled"].includes(sub.status as string)) {
    const tz = (org.default_timezone as string) || "America/Chicago";
    const price = await packagePrice(s, {
      code: sub.package_code as string,
      name: (sub.plan_tiers as unknown as { name: string } | null)?.name ?? (sub.package_code as string),
      rate: sub.rate as "standard" | "teacher",
      billing: "monthly",
      cents: sub.price_cents as number,
    });
    // Already paid through the month: Stripe's first charge is the next one. A failed card: Stripe tries the declining
    // card a day after the QA date, then retries on its own schedule; our 14 days decide when monthly stops (B11c).
    const first = sub.status === "past_due" ? new Date(now.getTime() + 86400_000) : zonedToUtc((sub.next_charge_on as string | null) ?? qaAddDays(sub.ends_on as string, 1), "09:00", tz);
    const made = await s.subscriptions.create({
      customer: customer.id,
      items: [{ price }],
      default_payment_method: card.id,
      trial_end: unix(first),
      cancel_at_period_end: sub.status === "canceled",
      metadata: { organization_id: who.orgId, package: sub.package_code as string, rate: sub.rate as string, qa: "1" },
    });
    patch.stripe_subscription_id = made.id;
  }
  const { error } = await admin.from("billing_subscriptions").update(patch).eq("id", sub.id);
  if (error) throw error;
}

/**
 * Move the QA date ahead (never back), with Stripe's test clock when there is one, and run what came due on the
 * way. Later updates add the reminders and emails due on the way to DUE_HOOKS. Returns a note when the date moved but
 * Stripe hasn't canceled something that ended here.
 */
export async function moveQaDate(admin: Admin, orgId: string, to: Date): Promise<{ error?: string; note?: string }> {
  const { data: clock, error: clockError } = await admin.from("billing_clocks").select("now_at, stripe_test_clock_id").eq("organization_id", orgId).maybeSingle();
  if (clockError) return { error: "We couldn't read the QA date. Try again." };
  if (!clock) return { error: "Set up a situation first." };
  if (to.getTime() <= new Date(clock.now_at as string).getTime()) return { error: "Time only moves ahead. To go back, set up the situation again." };
  const s = stripe();
  const stripeClock = (clock.stripe_test_clock_id as string | null) ?? null;
  if (s && stripeClock) {
    try {
      const c = await s.testHelpers.testClocks.retrieve(stripeClock);
      if (c.status !== "ready") return { error: "Stripe is still catching up with the last move. Try again in a few seconds." };
      await s.testHelpers.testClocks.advance(stripeClock, { frozen_time: unix(to) });
    } catch (e) {
      console.error("Advancing the Stripe test clock failed", e);
      return { error: "Stripe's test clock didn't move. It can move at most two monthly charges at a time: try a shorter step." };
    }
  }
  const { error: moveError } = await admin.rpc("qa_move_billing_clock", { p_org: orgId, p_to: to.toISOString() });
  if (moveError) return { error: moveError.code === "P0001" ? `${moveError.message}` : "We couldn't move the QA date. Try again." };
  const { error: dueError } = await admin.rpc("billing_run_due", { p_org: orgId, p_simulate_charges: !(s && stripeClock) });
  if (dueError) {
    console.error("Running what came due failed", dueError);
    return { error: "The QA date moved, but what came due didn't run. Move ahead again to retry." };
  }
  const stopped = !s || (await stopEnded(admin, s, orgId, stripeClock));
  for (const hook of DUE_HOOKS) await hook(admin, orgId, new Date(clock.now_at as string), to);
  return stopped ? {} : { note: "The QA date moved, but Stripe hasn't canceled the monthly payment yet. Move 1 day ahead to try again." };
}

/**
 * Cancel in Stripe what ended here (day 14 of a failed card, #19), including any an earlier move couldn't. False when
 * something is still to cancel; it stays on the database's list, and the next move tries again.
 */
async function stopEnded(admin: Admin, s: Stripe, orgId: string, clock: string | null): Promise<boolean> {
  const { data, error } = await admin.rpc("billing_stops_due", { p_org: orgId });
  if (error) {
    console.error("Reading what to cancel in Stripe failed", error);
    return false;
  }
  const ids = (data ?? []) as string[];
  if (ids.length === 0) return true;
  try {
    // The clock was just told to move, and Stripe refuses changes until it's done.
    if (clock && !(await clockReady(s.testHelpers.testClocks, clock))) return false;
  } catch (e) {
    console.error("Waiting for the Stripe test clock failed", e);
    return false;
  }
  let all = true;
  for (const id of ids) {
    if (!(await stopInStripe(s.subscriptions, id, stripeTestMode()))) {
      all = false;
      continue;
    }
    const { error: confirmError } = await admin.rpc("billing_stop_confirmed", { p_stripe_subscription: id });
    // It's canceled in Stripe. Still on the list, so the next move asks again and confirms it.
    if (confirmError) console.error("Recording a canceled Stripe subscription failed", confirmError);
  }
  return all;
}

/** What later updates run when time passes: reminder emails and the like, from one QA date to the next. */
const DUE_HOOKS: ((admin: Admin, orgId: string, from: Date, to: Date) => Promise<void>)[] = [];

/** Clear the payment details on the reviewer's test account; its events stay. */
export async function clearPayments(admin: Admin, who: QaReviewer & { orgId: string }): Promise<{ error?: string }> {
  const { data: clock } = await admin.from("billing_clocks").select("stripe_test_clock_id").eq("organization_id", who.orgId).maybeSingle();
  const { error } = await admin.rpc("qa_clear_payments", { p_org: who.orgId, p_reviewer: who.id });
  if (error) {
    console.error("Clearing QA payments failed", error);
    return { error: "We couldn't clear the payments. Try again." };
  }
  const s = stripe();
  const old = (clock?.stripe_test_clock_id as string | null) ?? null;
  if (s && old) await s.testHelpers.testClocks.del(old).catch((e) => console.error("Deleting the Stripe test clock failed", e));
  return {};
}
