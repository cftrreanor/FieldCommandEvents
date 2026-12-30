// What the Stripe webhook does with each event (src/app/api/stripe/webhook/route.ts). The route checks Stripe's
// signature and claims the event once (stripe_event_claim); this file turns it into one database call. To handle a
// new event type, add it to HANDLERS. Only relative imports and injected database calls, so `npm test` runs it
// with made-up events and no network.
//
// Stripe objects say which account they're for in metadata.organization_id (set when our pages make the Checkout
// session, customer, or subscription), or through the customer (organizations.stripe_customer_id).

import type Stripe from "stripe";

export type Db = {
  /** A database function (service role). */
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string; code?: string } | null; data?: unknown }>;
  /** The account by id or by Stripe customer, with its time zone (dates are its calendar days). */
  account: (by: { id?: string | null; customer?: string | null }) => Promise<{ id: string; timezone: string } | null>;
  /** The subscription as it is in Stripe right now, with its card; null when it's gone. */
  subscription: (id: string) => Promise<Stripe.Subscription | null>;
  /** One of our orders finished on Stripe's page, or its bank payment came through or failed (src/lib/order-stripe.ts). */
  finishOrder?: (session: Stripe.Checkout.Session) => Promise<void>;
  /** One of our own invoices (a saved card's year or switch) is paid. */
  finishInvoice?: (order: string, invoice: Stripe.Invoice) => Promise<void>;
  /** A bank payment for an order failed days later, and it's closed: tell the person who paid. */
  bankFailed?: (order: string) => Promise<void>;
  /** A new card was saved on Stripe's page. */
  finishCard?: (session: string) => Promise<void>;
  /** Every refund of a payment, as Stripe has them now. */
  refunds?: (paymentIntent: string) => Promise<Stripe.Refund[]>;
  /** The card that paid an invoice. */
  cardFor?: (invoice: Stripe.Invoice) => Promise<{ brand: string | null; last4: string | null; paymentIntent: string | null }>;
};

export type Outcome = { result: "handled" | "ignored"; organizationId: string | null; note?: string };

/** A failure Stripe should retry (the route answers 500 and lets the next delivery claim it again). */
export class RetryLater extends Error {}

const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : (x?.id ?? null));

/** A Unix time as a calendar day in the account's time zone ("2027-08-01"). */
export const dayOf = (unix: number | null | undefined, tz: string) =>
  unix ? new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(unix * 1000)) : null;

const dayBefore = (day: string | null) => {
  if (!day) return null;
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

const meta = (m: Stripe.Metadata | null | undefined, key: string) => {
  const v = m?.[key]?.trim();
  return v ? v : null;
};

async function call(db: Db, fn: string, args: Record<string, unknown>) {
  const { error, data } = await db.rpc(fn, args);
  if (error) throw new RetryLater(`${fn}: ${error.message}`);
  return data;
}

/** Checkout paid: a pass or a year (one-time), or the start of monthly (subscription). */
async function checkoutPaid(session: Stripe.Checkout.Session, db: Db): Promise<Outcome> {
  const acct = await db.account({ id: meta(session.metadata, "organization_id"), customer: idOf(session.customer) });
  if (!acct) return { result: "ignored", organizationId: null, note: "No account for this Checkout session" };
  if (meta(session.metadata, "order_id") && db.finishOrder) {
    await db.finishOrder(session);
    return { result: "handled", organizationId: acct.id };
  }
  if (meta(session.metadata, "update_card") && db.finishCard) {
    await db.finishCard(session.id);
    return { result: "handled", organizationId: acct.id };
  }
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") {
    // A bank payment still on its way: checkout.session.async_payment_succeeded follows.
    return { result: "ignored", organizationId: acct.id, note: `Payment ${session.payment_status}` };
  }
  if (session.mode === "subscription") {
    return subscriptionNow(idOf(session.subscription), db, session.metadata);
  }
  if (session.mode !== "payment") {
    // Saving a card for a later start (setup mode, B1 and B11d) comes with the order pages.
    return { result: "ignored", organizationId: acct.id, note: `Checkout mode ${session.mode}` };
  }
  const item = meta(session.metadata, "item");
  if (item !== "pass" && item !== "yearly") return { result: "ignored", organizationId: acct.id, note: "Not one of our orders" };
  await call(db, "billing_checkout_paid", {
    p_org: acct.id,
    p_item: item,
    p_package: meta(session.metadata, "package"),
    p_rate: meta(session.metadata, "rate") ?? "standard",
    p_event_type: meta(session.metadata, "event_type"),
    p_amount_cents: session.amount_subtotal ?? 0,
    p_tax_cents: session.total_details?.amount_tax ?? 0,
    p_session: session.id,
    p_payment_intent: idOf(session.payment_intent),
    p_card_brand: null,
    p_card_last4: null,
    p_paid_by_name: session.customer_details?.name ?? null,
    p_paid_by_email: session.customer_details?.email ?? null,
    p_starts_on: meta(session.metadata, "starts_on"),
    p_paid_through: meta(session.metadata, "paid_through"),
    p_pay_link: meta(session.metadata, "pay_link_id"),
  });
  return { result: "handled", organizationId: acct.id };
}

/**
 * A subscription started or changed: record how it is in Stripe now, not how it was when the event was made. Stripe
 * can deliver events late or out of order, and an old one would otherwise undo a newer change (a cancel, say).
 */
export async function subscriptionNow(id: string | null, db: Db, ordered?: Stripe.Metadata | null): Promise<Outcome> {
  const sub = id ? await db.subscription(id) : null;
  if (!sub) return { result: "ignored", organizationId: null, note: "That subscription isn't in Stripe anymore" };
  return subscriptionSeen(sub, db, false, ordered);
}

/**
 * Monthly's subscription in Stripe: its price, period, card, or a cancel (deleted ends it). `ordered` is the
 * Checkout session's metadata, for what the subscription's own doesn't say.
 */
async function subscriptionSeen(sub: Stripe.Subscription, db: Db, deleted: boolean, ordered?: Stripe.Metadata | null): Promise<Outcome> {
  const said = (key: string) => meta(sub.metadata, key) ?? meta(ordered, key);
  const acct = await db.account({ id: said("organization_id"), customer: idOf(sub.customer) });
  if (!acct) return { result: "ignored", organizationId: null, note: "No account for this subscription" };
  const item = sub.items?.data?.[0];
  // The price says which package it's for: a switch changes the price, not the subscription's own words.
  const priced = (key: string) => meta(item?.price?.metadata, key) ?? said(key);
  const periodEnd = dayOf(item?.current_period_end, acct.timezone);
  // Canceling takes effect at the end of the paid month (#17): the day it stops.
  const cancelOn = sub.cancel_at ? dayOf(sub.cancel_at, acct.timezone) : sub.cancel_at_period_end ? periodEnd : null;
  const pm = typeof sub.default_payment_method === "object" ? sub.default_payment_method : null;
  await call(db, "billing_subscription_seen", {
    p_org: acct.id,
    p_stripe_subscription: sub.id,
    p_stripe_status: deleted ? "canceled" : sub.status,
    p_package: priced("package"),
    p_rate: priced("rate"),
    p_price_cents: item?.price?.unit_amount ?? null,
    p_period_end: periodEnd,
    p_cancel_on: cancelOn,
    p_card_brand: pm?.card?.brand ? pm.card.brand[0].toUpperCase() + pm.card.brand.slice(1) : null,
    p_card_last4: pm?.card?.last4 ?? null,
    p_payment_method: idOf(sub.default_payment_method),
  });
  // Over in Stripe too: off the list of ones still to cancel (src/lib/stripe-stops.ts).
  if (deleted || sub.status === "canceled" || sub.status === "incomplete_expired") {
    await call(db, "billing_stop_confirmed", { p_stripe_subscription: sub.id });
  }
  return { result: "handled", organizationId: acct.id };
}

/** A monthly charge went through or didn't. Invoices without a subscription (Stripe Invoicing) come later. */
export async function monthlyCharge(invoice: Stripe.Invoice, db: Db, paid: boolean): Promise<Outcome> {
  const subscription = idOf(invoice.parent?.subscription_details?.subscription);
  const order = meta(invoice.metadata, "order_id");
  if (!subscription && order && paid && db.finishInvoice) {
    await db.finishInvoice(order, invoice);
    return { result: "handled", organizationId: meta(invoice.metadata, "organization_id") };
  }
  if (!subscription) return { result: "ignored", organizationId: null, note: "Not a monthly charge" };
  // A first payment or a switch that didn't go through changes nothing here: the page they paid on says so. Only a
  // regular month's charge starts the 14 days (#19).
  if (!paid && (invoice.billing_reason === "subscription_create" || invoice.billing_reason === "subscription_update")) {
    return { result: "ignored", organizationId: null, note: "Didn't start or switch" };
  }
  // A subscription that starts with free days sends a $0 "paid" invoice first. Nobody paid, so it can't mark a month
  // paid or clear a failed card. (A discount or credit still has a subtotal, so those count.)
  if (invoice.subtotal === 0 && invoice.total === 0) return { result: "ignored", organizationId: null, note: "A $0 invoice, not a charge" };
  const acct = await db.account({ id: meta(invoice.parent?.subscription_details?.metadata, "organization_id"), customer: idOf(invoice.customer) });
  if (!acct) return { result: "ignored", organizationId: null, note: "No account for this invoice" };
  const period = invoice.lines?.data?.[0]?.period;
  const card = paid ? await db.cardFor?.(invoice) : null;
  const { error } = await db.rpc("billing_monthly_charge", {
    p_org: acct.id,
    p_stripe_subscription: subscription,
    p_stripe_invoice: invoice.id,
    p_paid: paid,
    p_amount_cents: invoice.subtotal,
    p_tax_cents: Math.max(0, invoice.total - invoice.subtotal),
    p_covers_from: dayOf(period?.start, acct.timezone),
    p_covers_through: dayBefore(dayOf(period?.end, acct.timezone)),
    p_card_brand: card?.brand ?? null,
    p_card_last4: card?.last4 ?? null,
    p_payment_intent: card?.paymentIntent ?? null,
    p_item: invoice.billing_reason === "subscription_update" ? "upgrade" : "monthly",
  });
  // P0002: the subscription isn't recorded yet (its event is still on the way). Stripe tries again later.
  if (error) throw new RetryLater(`billing_monthly_charge: ${error.message}`);
  return { result: "handled", organizationId: acct.id };
}

/** A bank payment that failed days later: nothing turned on, and the order closes. */
async function bankFailed(session: Stripe.Checkout.Session, db: Db): Promise<Outcome> {
  const order = meta(session.metadata, "order_id");
  if (!order) return { result: "ignored", organizationId: null, note: "Not one of our orders" };
  await call(db, "billing_order_close", { p_order: order, p_status: "failed" });
  await db.bankFailed?.(order);
  return { result: "handled", organizationId: meta(session.metadata, "organization_id") };
}

/** A refund, ours or one given in Stripe's own pages: recorded once (billing_refund_seen). */
async function refunded(charge: Stripe.Charge, db: Db): Promise<Outcome> {
  const intent = idOf(charge.payment_intent);
  if (!intent || !db.refunds) return { result: "ignored", organizationId: null, note: "Not one of our payments" };
  let org: string | null = null;
  for (const r of await db.refunds(intent)) {
    if (r.status === "failed" || r.status === "canceled") continue;
    const id = meta(r.metadata, "refund_id");
    org = ((await call(db, "billing_refund_seen", { p_payment_intent: intent, p_stripe_refund: r.id, p_cents: r.amount, p_refund: id })) as string | null) ?? org;
  }
  return org ? { result: "handled", organizationId: org } : { result: "ignored", organizationId: null, note: "Not one of our payments" };
}

/** Something for our team to look at (Admin, "Payments to check"). */
async function alert(db: Db, kind: "dispute" | "fraud_warning" | "refund_failed", o: { id: string; intent: string | null; cents: number | null; by?: number | null }): Promise<Outcome> {
  const org = await call(db, "billing_alert", { p_payment_intent: o.intent, p_kind: kind, p_stripe_id: o.id, p_cents: o.cents, p_answer_by: o.by ? new Date(o.by * 1000).toISOString() : null });
  return { result: "handled", organizationId: (org as string | null) ?? null };
}

type Handler = (event: Stripe.Event, db: Db) => Promise<Outcome>;

/** Each event type we act on. Later updates add more here (Stripe's own invoices). */
export const HANDLERS: Partial<Record<Stripe.Event["type"], Handler>> = {
  "checkout.session.completed": (e, db) => checkoutPaid(e.data.object as Stripe.Checkout.Session, db),
  "checkout.session.async_payment_succeeded": (e, db) => checkoutPaid(e.data.object as Stripe.Checkout.Session, db),
  "checkout.session.async_payment_failed": (e, db) => bankFailed(e.data.object as Stripe.Checkout.Session, db),
  "customer.subscription.created": (e, db) => subscriptionNow((e.data.object as Stripe.Subscription).id, db),
  "customer.subscription.updated": (e, db) => subscriptionNow((e.data.object as Stripe.Subscription).id, db),
  // Ended is final, so the event itself is enough.
  "customer.subscription.deleted": (e, db) => subscriptionSeen(e.data.object as Stripe.Subscription, db, true),
  "invoice.paid": (e, db) => monthlyCharge(e.data.object as Stripe.Invoice, db, true),
  "invoice.payment_failed": (e, db) => monthlyCharge(e.data.object as Stripe.Invoice, db, false),
  "charge.refunded": (e, db) => refunded(e.data.object as Stripe.Charge, db),
  "refund.failed": (e, db) => {
    const r = e.data.object as Stripe.Refund;
    return alert(db, "refund_failed", { id: r.id, intent: idOf(r.payment_intent), cents: r.amount });
  },
  "charge.dispute.created": (e, db) => {
    const d = e.data.object as Stripe.Dispute;
    return alert(db, "dispute", { id: d.id, intent: idOf(d.payment_intent), cents: d.amount, by: d.evidence_details?.due_by });
  },
  "radar.early_fraud_warning.created": (e, db) => {
    const w = e.data.object as Stripe.Radar.EarlyFraudWarning;
    return alert(db, "fraud_warning", { id: w.id, intent: idOf(w.payment_intent), cents: null });
  },
};

/** Do what this event means for us. Throws RetryLater when the database couldn't record it. */
export async function handleStripeEvent(event: Stripe.Event, db: Db): Promise<Outcome> {
  const handler = HANDLERS[event.type];
  if (!handler) return { result: "ignored", organizationId: null, note: `Not handled: ${event.type}` };
  return handler(event, db);
}
