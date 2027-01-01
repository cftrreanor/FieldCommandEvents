// Payments, server side: the connections our order rules run on (Ctx, Db), and settle(), which does whatever is due
// for one account: charges a saved card on its day, calls off monthly in Stripe when something follows it, gives
// refunds the database says are due, and sends receipts. The database keeps each of those on a list until it's done
// (billing_orgs_due), so running this twice, or at the same time, does nothing twice.
//
// It runs after a Stripe event or an order, when the QA date moves, and every few minutes for every account with
// something due (src/app/api/cron/video/route.ts; the daily job is the backstop).

import "server-only";
import type Stripe from "stripe";
import { sendBillingEmails, sendReceipts } from "@/lib/billing-emails";
import { stripe, stripeTestMode } from "@/lib/stripe";
import { DbError, chargeOrder, closeInvoice, endMonthly, finishCard, finishSession, giveRefund, invoiceCard, invoicePaid, payAgain, type CardResult, type Ctx, type OrderRow, type RefundRow } from "@/lib/order-stripe";
import { RetryLater, monthlyCharge, subscriptionNow, type Db } from "@/lib/stripe-events";
import { stopInStripe } from "@/lib/stripe-stops";
import { createAdminClient } from "@/lib/supabase/server";

type Admin = ReturnType<typeof createAdminClient>;

/** What the payment switches in admin say: all off when they can't be read. */
export async function paymentSwitches(admin: Admin) {
  const { data, error } = await admin.from("site_settings").select("card_payments_on, monthly_payments_on, sales_tax_on").eq("id", true).maybeSingle();
  // Before the update that adds them, payments aren't here yet.
  if (error && error.code !== "42703" && error.code !== "PGRST204") console.error("Reading the payment switches failed", error.message);
  const ready = stripe() !== null;
  return { card: ready && data?.card_payments_on === true, monthly: ready && data?.monthly_payments_on === true, tax: data?.sales_tax_on === true };
}

/** Whether the order pages are open. Everything customers see about paying by card asks this first. */
export const cardPaymentsOn = async () => (await paymentSwitches(createAdminClient())).card;

export async function billingCtx(admin: Admin, s: Stripe): Promise<Ctx> {
  const { tax } = await paymentSwitches(admin);
  return {
    s,
    rpc: async <T,>(fn: string, args: Record<string, unknown>) => {
      const { data, error } = await admin.rpc(fn, args);
      if (error) throw new DbError(error.message, error.code);
      return data as T;
    },
    order: async (id) => {
      const { data, error } = await admin.from("billing_orders").select("*").eq("id", id).maybeSingle();
      if (error) throw new DbError(error.message, error.code);
      return data as OrderRow | null;
    },
    saveSession: async (order, session) => {
      const { error } = await admin
        .from("billing_orders")
        .update({ stripe_checkout_session_id: session.id, checkout_url: session.url, checkout_expires_at: new Date(session.expires * 1000).toISOString() })
        .eq("id", order);
      if (error) throw new DbError(error.message, error.code);
    },
    testMode: stripeTestMode(),
    taxOn: tax,
  };
}

/** What Stripe's events are recorded with (src/lib/stripe-events.ts). */
export function billingDb(admin: Admin, s: Stripe, ctx: Ctx): Db {
  return {
    rpc: async (fn, args) => {
      const { data, error } = await admin.rpc(fn, args);
      return { error: error ? { message: error.message, code: error.code } : null, data };
    },
    account: async ({ id, customer }) => {
      const query = admin.from("organizations").select("id, default_timezone");
      const { data, error } = id ? await query.eq("id", id).maybeSingle() : customer ? await query.eq("stripe_customer_id", customer).maybeSingle() : { data: null, error: null };
      if (error) throw new RetryLater(`organizations: ${error.message}`);
      return data ? { id: data.id as string, timezone: (data.default_timezone as string) || "America/Chicago" } : null;
    },
    subscription: async (id) => {
      try {
        return await s.subscriptions.retrieve(id, { expand: ["default_payment_method"] });
      } catch (e) {
        // Gone from Stripe (a QA situation's test clock was deleted).
        if ((e as { code?: string }).code === "resource_missing") return null;
        throw new RetryLater(`Reading subscription ${id}: ${e instanceof Error ? e.message : String(e)}`);
      }
    },
    finishOrder: async (session) => {
      await finishSession(ctx, session.id);
    },
    finishInvoice: (order, invoice) => invoicePaid(ctx, order, invoice),
    bankFailed: async (order) => {
      const { sendBankFailed } = await import("@/lib/billing-emails");
      await sendBankFailed(admin, order);
    },
    finishCard: async (session) => {
      await newCard(admin, s, ctx, session);
    },
    refunds: async (payment_intent) => (await s.refunds.list({ payment_intent, limit: 100 })).data,
    cardFor: (invoice) => invoiceCard(s, invoice.id!),
  };
}

/** A new card saved on Stripe's page (#26): every charge still to come uses it, and an unpaid one is charged now. */
export const newCard = (admin: Admin, s: Stripe, ctx: Ctx, session: string): Promise<CardResult> => finishCard(ctx, session, async (invoice) => {
    // Never "paid" on the page when it isn't recorded here.
    const done = await monthlyCharge(invoice, billingDb(admin, s, ctx), true);
    if (done.result !== "handled") throw new Error(`Invoice ${invoice.id} was paid, but not recorded: ${done.note ?? done.result}`);
  });

/** Whatever is due for this account, now. Never throws: what couldn't be done stays on its list for the next run. */
export async function settle(orgId: string, { simulate = false }: { simulate?: boolean } = {}): Promise<{ ok: boolean }> {
  const admin = createAdminClient();
  const s = stripe();
  let ok = true;
  const step = async (what: string, run: () => Promise<unknown>) => {
    try {
      await run();
    } catch (e) {
      ok = false;
      console.error(`Payments: ${what} failed for account ${orgId}`, e);
    }
  };
  await step("running what came due", async () => {
    const { data, error } = await admin.rpc("billing_run_due", { p_org: orgId, p_simulate_charges: simulate });
    if (error) throw new DbError(error.message, error.code);
    if (!s) return;
    const ctx = await billingCtx(admin, s);
    for (const sub of ((data as { charge?: string[] } | null)?.charge ?? []) as string[]) await step("charging a saved card", () => chargeYear(admin, ctx, orgId, sub));
  });
  if (s) {
    const ctx = await billingCtx(admin, s);
    await step("calling off monthly", async () => {
      const [{ data: next, error }, { data: sub, error: subError }] = await Promise.all([
        admin.from("billing_next").select("how").eq("organization_id", orgId).in("how", ["saved_card", "paid"]).maybeSingle(),
        admin.from("billing_subscriptions").select("stripe_subscription_id").eq("organization_id", orgId).eq("status", "active").eq("billing", "monthly").maybeSingle(),
      ]);
      if (error || subError) throw error ?? subError;
      if (!next || !sub?.stripe_subscription_id) return;
      await endMonthly(ctx, sub.stripe_subscription_id as string);
      await subscriptionNow(sub.stripe_subscription_id as string, billingDb(admin, s, ctx));
    });
    await step("canceling what ended", async () => {
      const { data, error } = await admin.rpc("billing_stops_due", { p_org: orgId });
      if (error) throw error;
      for (const id of (data ?? []) as string[]) {
        if (await stopInStripe(s.subscriptions, id, stripeTestMode())) await ctx.rpc("billing_stop_confirmed", { p_stripe_subscription: id });
        else ok = false;
      }
    });
    await step("giving refunds", async () => {
      const { data, error } = await admin
        .from("billing_refunds")
        .select("id, amount_cents, tax_cents, billing_payments(stripe_payment_intent_id, stripe_invoice_id)")
        .eq("organization_id", orgId)
        .eq("status", "due");
      if (error) throw error;
      for (const r of data ?? []) {
        const paid = r.billing_payments as unknown as { stripe_payment_intent_id: string | null; stripe_invoice_id: string | null } | null;
        const row: RefundRow = { id: r.id as string, amount_cents: r.amount_cents as number, tax_cents: r.tax_cents as number, stripe_payment_intent_id: paid?.stripe_payment_intent_id ?? null, stripe_invoice_id: paid?.stripe_invoice_id ?? null };
        if (!(await giveRefund(ctx, row))) ok = false;
      }
    });
  }
  if (s) {
    const ctx = await billingCtx(admin, s);
    await step("closing unpaid invoices", async () => {
      const { data, error } = await admin.rpc("billing_voids_due", { p_org: orgId });
      if (error) throw error;
      for (const v of (data ?? []) as { stripe_invoice_id: string }[]) {
        if (await closeInvoice(ctx, v.stripe_invoice_id)) await ctx.rpc("billing_void_done", { p_org: orgId, p_stripe_invoice: v.stripe_invoice_id });
        else ok = false;
      }
    });
    // Stripe tries a monthly charge again itself; a year's we try again on day 7, before writing to them about it.
    await step("trying a failed card again", async () => {
      const { data, error } = await admin.rpc("billing_reminders_due", { p_org: orgId });
      if (error) throw error;
      for (const r of ((data ?? []) as { kind: string; subscription_id: string }[]).filter((x) => x.kind === "card_reminder")) {
        const [{ data: sub, error: subError }, { data: order, error: orderError }] = await Promise.all([
          admin.from("billing_subscriptions").select("billing, stripe_payment_method_id").eq("id", r.subscription_id).single(),
          admin.from("billing_orders").select("id, stripe_invoice_id").eq("subscription_id", r.subscription_id).eq("mode", "saved_card").is("payment_id", null).limit(1).maybeSingle(),
        ]);
        if (subError || orderError) throw subError ?? orderError;
        if (sub.billing !== "yearly" || !sub.stripe_payment_method_id || !order?.stripe_invoice_id) continue;
        await payAgain(ctx, { subscription: null, order: order.id as string, invoice: order.stripe_invoice_id as string, payment_method: sub.stripe_payment_method_id as string }, async () => {});
      }
    });
  }
  await step("making reminders", () => remind(admin, orgId));
  await step("sending receipts", () => sendReceipts(admin, orgId));
  await step("sending payment emails", async () => sendBillingEmails(admin, s ? await billingCtx(admin, s) : null, orgId));
  return { ok };
}

/** Reminders whose day is here, onto the list of emails to send. */
async function remind(admin: Admin, orgId: string) {
  const { error } = await admin.rpc("billing_reminders_make", { p_org: orgId });
  if (error) throw new DbError(error.message, error.code);
}

/** Only the reminders and their emails: what the QA date does on each reminder's day on its way ahead. */
export async function sendReminders(orgId: string): Promise<void> {
  const admin = createAdminClient();
  const s = stripe();
  await remind(admin, orgId);
  await sendBillingEmails(admin, s ? await billingCtx(admin, s) : null, orgId);
}

/** A year set up with a saved card starts today: charge it. */
async function chargeYear(admin: Admin, ctx: Ctx, orgId: string, subscription: string) {
  const id = await ctx.rpc<string | null>("billing_order_for_year", { p_subscription: subscription });
  const order = id ? await ctx.order(id) : null;
  if (!order) return;
  const [{ data: org, error }, { data: sub, error: subError }] = await Promise.all([
    admin.from("organizations").select("stripe_customer_id").eq("id", orgId).single(),
    admin.from("billing_subscriptions").select("stripe_payment_method_id, plan_tiers(name)").eq("id", subscription).single(),
  ]);
  if (error || subError) throw error ?? subError;
  if (!org.stripe_customer_id || !sub.stripe_payment_method_id) return;
  const words = `${(sub.plan_tiers as unknown as { name: string } | null)?.name ?? order.package_code}, yearly${order.rate === "teacher" ? ", teacher rate" : ""}`;
  await chargeOrder(ctx, order, { customer: org.stripe_customer_id as string, paymentMethod: sub.stripe_payment_method_id as string, lines: [{ cents: order.due_cents, words }], words });
}

/** Every account with something due, until time runs out; the next run carries on. */
export async function settleAll(deadline: number): Promise<{ accounts: number; left: number }> {
  const { data, error } = await createAdminClient().rpc("billing_orgs_due");
  if (error) {
    // Before the update that adds it, there's nothing to do.
    if (error.code !== "PGRST202" && error.code !== "42883") console.error("Reading which accounts have payments due failed", error.message);
    return { accounts: 0, left: 0 };
  }
  const orgs = (data ?? []) as string[];
  let done = 0;
  for (const org of orgs) {
    if (Date.now() > deadline) break;
    await settle(org);
    done++;
  }
  return { accounts: done, left: orgs.length - done };
}

