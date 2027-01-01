// What our orders do in Stripe: Checkout, saved cards, charges on their day, switches, and refunds. The database
// (20270320000000_stripe_orders.sql) decides what's owed and records it once; this makes the Stripe calls. Every call
// that moves money or makes something carries an idempotency key from our own row, so a retry can't do it twice. Only
// relative imports and injected clients, so `npm test` runs it with a made-up Stripe.

import type Stripe from "stripe";
import { prorationTime } from "./order.ts";
import { packagePrice } from "./stripe-catalog.ts";
import { stopInStripe } from "./stripe-stops.ts";
import { zonedToUtc } from "./time.ts";

export type Ctx = {
  s: Stripe;
  /** A database function, service role. Throws a DbError when it refuses. */
  rpc: <T = unknown>(fn: string, args: Record<string, unknown>) => Promise<T>;
  order: (id: string) => Promise<OrderRow | null>;
  saveSession: (order: string, session: { id: string; url: string | null; expires: number }) => Promise<void>;
  testMode: boolean;
  /** Whether sales tax is on (site_settings.sales_tax_on). */
  taxOn: boolean;
};

export class DbError extends Error {
  code: string | undefined;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

export type OrderRow = {
  id: string;
  organization_id: string;
  kind: "pass" | "yearly" | "monthly" | "upgrade" | "switch";
  mode: "checkout" | "save_card" | "saved_card";
  package_code: string | null;
  rate: "teacher" | "standard";
  event_type: string | null;
  event_id: string | null;
  price_cents: number;
  due_cents: number;
  starts_on: string | null;
  paid_through: string | null;
  subscription_id: string | null;
  counts_payment_id: string | null;
  status: "open" | "processing" | "done" | "expired" | "failed";
  stripe_checkout_session_id: string | null;
  payment_id: string | null;
};

const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : (x?.id ?? null));
const code = (e: unknown) => (e as { code?: string } | null)?.code;
export const cardName = (brand: string | null | undefined) => (brand ? brand[0].toUpperCase() + brand.slice(1) : null);
/** The card said no (or its bank wants the person there), as opposed to Stripe or the network having trouble. */
export const declined = (e: unknown) => (e as { type?: string } | null)?.type === "StripeCardError" || code(e) === "invoice_payment_intent_requires_action";

const about = (o: OrderRow): Record<string, string> => ({
  organization_id: o.organization_id,
  order_id: o.id,
  item: o.kind,
  rate: o.rate,
  ...(o.package_code ? { package: o.package_code } : {}),
  ...(o.event_type ? { event_type: o.event_type } : {}),
});

// Customer and tax ---------------------------------------------------------------------------------------------------
export type Buyer = { orgId: string; name: string; email: string; customer: string | null; zip: string | null; exempt: boolean };

/** The account's one Stripe customer, up to date with its ZIP and exemption. Returns its id. */
export async function customerFor(ctx: Ctx, b: Buyer): Promise<string> {
  const details = {
    name: b.name,
    email: b.email,
    ...(b.zip ? { address: { country: "US", postal_code: b.zip } } : {}),
    tax_exempt: b.exempt ? ("exempt" as const) : ("none" as const),
    metadata: { organization_id: b.orgId },
  };
  if (b.customer) {
    try {
      const found = await ctx.s.customers.update(b.customer, details);
      return found.id;
    } catch (e) {
      // In test mode a customer can be gone with its test clock. With live keys that's the wrong Stripe account.
      if (!ctx.testMode || code(e) !== "resource_missing") throw e;
    }
  }
  return (await ctx.s.customers.create(details, { idempotencyKey: `customer_${b.orgId}_${b.customer ?? "first"}_${b.zip ?? ""}_${b.exempt ? "x" : ""}` })).id;
}

export type Tax = { cents: number; place: string | null; percent: string | null };

/** Sales tax on an amount at a ZIP. "zip" when Stripe doesn't know the ZIP. */
export async function taxOn(ctx: Ctx, cents: number, zip: string, exempt: boolean): Promise<Tax | "zip"> {
  try {
    const c = await ctx.s.tax.calculations.create({
      currency: "usd",
      customer_details: {
        address: { country: "US", postal_code: zip },
        address_source: "billing",
        ...(exempt ? { taxability_override: "customer_exempt" as const } : {}),
      },
      line_items: [{ amount: cents, reference: "order", tax_behavior: "exclusive" }],
      expand: ["line_items.data.tax_breakdown"],
    });
    const parts = c.line_items?.data?.[0]?.tax_breakdown ?? [];
    const city = parts.find((p) => p.jurisdiction?.level === "city")?.jurisdiction;
    const state = city?.state ?? parts.find((p) => p.jurisdiction?.level === "state")?.jurisdiction?.state ?? null;
    const name = city?.display_name ? city.display_name.toLowerCase().replace(/(^|[\s-])[a-z]/g, (x) => x.toUpperCase()).replace(/ City$/, "") : null;
    const percent = parts.reduce((sum, p) => sum + (p.amount > 0 ? Number(p.tax_rate_details?.percentage_decimal ?? 0) : 0), 0);
    return { cents: c.tax_amount_exclusive, place: name && state ? `${name}, ${state}` : state, percent: percent > 0 ? String(Number(percent.toFixed(4))) : null };
  } catch (e) {
    if (code(e) === "customer_tax_location_invalid" || code(e) === "postal_code_invalid") return "zip";
    throw e;
  }
}

// Checkout -----------------------------------------------------------------------------------------------------------
export type CheckoutWords = {
  /** "Event Command, yearly" and "Westfield PTO · Jul 1, 2027 through Jun 30, 2028". */
  name: string;
  detail: string;
  /** For saving a card: when it's charged and how much. */
  note?: string;
  successUrl: string;
  cancelUrl: string;
};

/** Stripe's page for an order. The same order always gets the same page. */
export async function openCheckout(ctx: Ctx, o: OrderRow, customer: string, w: CheckoutWords, taxKey: string): Promise<string> {
  const metadata = { ...about(o), tax_key: taxKey };
  const tax = ctx.taxOn ? { automatic_tax: { enabled: true } } : {};
  // No Link: Stripe's wallet comes along with "card" whatever the list says, and brings Klarna with it (#30).
  const base = { customer, client_reference_id: o.id, success_url: w.successUrl, cancel_url: w.cancelUrl, metadata, wallet_options: { link: { display: "never" } } } satisfies Partial<Stripe.Checkout.SessionCreateParams>;
  // Stripe's Managed Payments (Stripe as the seller, with its own tax, receipts, and refunds) can be on by default for
  // an account, and then refuses these orders. We're the seller, so it's off for every page that takes a payment.
  // Card (Apple Pay and Google Pay included) or bank account only, whatever else the Stripe account offers (#30).
  const ours = { managed_payments: { enabled: false }, allowed_payment_method_types: ["card", "us_bank_account"] } satisfies Partial<Stripe.Checkout.SessionCreateParams>;
  let params: Stripe.Checkout.SessionCreateParams;
  if (o.mode === "save_card") {
    params = {
      ...base,
      mode: "setup",
      // A card only: it's charged later on its own, and a bank account can take days to confirm.
      allowed_payment_method_types: ["card"],
      setup_intent_data: { description: w.name, metadata },
      ...(w.note ? { custom_text: { submit: { message: w.note } } } : {}),
    };
  } else if (o.kind === "monthly") {
    const price = await packagePrice(ctx.s, { code: o.package_code!, name: w.name.split(",")[0], rate: o.rate, billing: "monthly", cents: o.price_cents });
    params = { ...base, ...tax, ...ours, mode: "subscription", line_items: [{ price, quantity: 1 }], subscription_data: { metadata: about(o), description: w.detail } };
  } else {
    params = {
      ...base,
      ...tax,
      ...ours,
      mode: "payment",
      line_items: [{ price_data: { currency: "usd", unit_amount: o.due_cents, tax_behavior: "exclusive", product_data: { name: w.name, description: w.detail } }, quantity: 1 }],
      payment_intent_data: { description: `${w.name}, ${w.detail}`, metadata: about(o) },
    };
  }
  const session = await ctx.s.checkout.sessions.create(params, { idempotencyKey: `checkout_${o.id}` });
  await ctx.saveSession(o.id, { id: session.id, url: session.url, expires: session.expires_at });
  if (!session.url) throw new Error(`Stripe gave no page for order ${o.id}`);
  return session.url;
}

/**
 * An order that's open already: its page when they can go back to it, 'finished' when it was paid meanwhile, or null
 * once it's closed here and in Stripe, so a new one can start.
 */
export async function reopenOrClose(ctx: Ctx, o: OrderRow, same: boolean, taxKey: string): Promise<string | "finished" | null> {
  if (o.stripe_checkout_session_id) {
    const session = await ctx.s.checkout.sessions.retrieve(o.stripe_checkout_session_id).catch((e) => {
      if (ctx.testMode && code(e) === "resource_missing") return null;
      throw e;
    });
    if (session?.status === "complete") {
      await finishSession(ctx, session.id);
      return "finished";
    }
    if (session?.status === "open") {
      if (same && session.url && session.metadata?.tax_key === taxKey) return session.url;
      // Closing it in Stripe first means it can't be paid later. If they're paying right now, Stripe refuses, and so do we.
      await ctx.s.checkout.sessions.expire(session.id);
    }
  }
  await ctx.rpc("billing_order_close", { p_order: o.id, p_status: "expired" });
  return null;
}

/**
 * An order's Stripe page is finished: record what happened, once. The webhook and the page they come back to both run
 * this, whichever is first. Returns the order's status now.
 */
export async function finishSession(ctx: Ctx, sessionId: string): Promise<"open" | "processing" | "done" | "expired"> {
  const session = await ctx.s.checkout.sessions.retrieve(sessionId, { expand: ["payment_intent.latest_charge", "setup_intent.payment_method"] });
  const id = session.metadata?.order_id;
  if (!id) throw new Error(`Checkout session ${sessionId} isn't one of our orders`);
  if (session.status === "expired") {
    await ctx.rpc("billing_order_close", { p_order: id, p_status: "expired" });
    return "expired";
  }
  if (session.status !== "complete") return "open";
  if (session.mode === "setup") {
    await cardSaved(ctx, id, session);
    return "done";
  }
  if (session.payment_status === "unpaid") {
    await ctx.rpc("billing_order_waiting", { p_order: id });
    return "processing";
  }
  if (session.mode === "subscription") {
    await ctx.rpc("billing_order_linked", { p_order: id, p_stripe_subscription: idOf(session.subscription) });
    return "done";
  }
  const intent = typeof session.payment_intent === "object" ? session.payment_intent : null;
  const charge = intent && typeof intent.latest_charge === "object" ? intent.latest_charge : null;
  const how = charge?.payment_method_details;
  await ctx.rpc("billing_order_paid", {
    p_order: id,
    p_amount_cents: session.amount_subtotal ?? 0,
    p_tax_cents: session.total_details?.amount_tax ?? 0,
    p_session: session.id,
    p_invoice: null,
    p_payment_intent: idOf(session.payment_intent),
    p_card_brand: cardName(how?.card?.brand),
    p_card_last4: how?.card?.last4 ?? null,
    p_method: how?.type?.includes("bank") || how?.type?.includes("ach") ? "bank" : "card",
    p_name: session.customer_details?.name ?? null,
    p_email: session.customer_details?.email ?? null,
  });
  return "done";
}

/** The card is saved: it's the account's card now, and monthly starts in Stripe on its day. */
async function cardSaved(ctx: Ctx, orderId: string, session: Stripe.Checkout.Session) {
  const intent = typeof session.setup_intent === "object" ? session.setup_intent : null;
  const pm = intent && typeof intent.payment_method === "object" ? intent.payment_method : null;
  const customer = idOf(session.customer);
  if (!intent || !pm || !customer) throw new Error(`Checkout session ${session.id} saved no card`);
  const saved = await ctx.rpc<{ billing: string; package: string; rate: "standard" | "teacher"; price_cents: number; starts_on: string; stripe_subscription_id: string | null; still_wanted: boolean; organization_id: string } | null>(
    "billing_order_card_saved",
    { p_order: orderId, p_payment_method: pm.id, p_card_brand: cardName(pm.card?.brand), p_card_last4: pm.card?.last4 ?? null, p_setup_intent: intent.id },
  );
  if (!saved?.still_wanted) return;
  await ctx.s.customers.update(customer, { invoice_settings: { default_payment_method: pm.id } });
  if (saved.billing !== "monthly" || saved.stripe_subscription_id) return;
  const org = await ctx.rpc<{ name: string; timezone: string; now: string }>("billing_order_place", { p_order: orderId });
  const price = await packagePrice(ctx.s, { code: saved.package, name: org.name, rate: saved.rate, billing: "monthly", cents: saved.price_cents });
  const first = Math.floor(zonedToUtc(saved.starts_on, "09:00", org.timezone).getTime() / 1000);
  const sub = await ctx.s.subscriptions.create(
    {
      customer,
      items: [{ price }],
      default_payment_method: pm.id,
      off_session: true,
      // Nothing is charged before the day it starts. (Stripe calls that a trial; we never do.)
      ...(first * 1000 > new Date(org.now).getTime() ? { trial_end: first } : {}),
      ...(ctx.taxOn ? { automatic_tax: { enabled: true } } : {}),
      metadata: { organization_id: saved.organization_id, order_id: orderId, package: saved.package, rate: saved.rate },
    },
    { idempotencyKey: `sub_${orderId}` },
  );
  // They changed their mind in the same moment: it isn't wanted anymore.
  if (!(await ctx.rpc<boolean>("billing_order_linked", { p_order: orderId, p_stripe_subscription: sub.id }))) await stopInStripe(ctx.s.subscriptions, sub.id, ctx.testMode);
}

// Charging a saved card ------------------------------------------------------------------------------------------------
export type Line = { cents: number; words: string };

/**
 * Charge the saved card for an order, through a Stripe invoice (so tax works like everywhere else). True when paid,
 * false when the card said no. Anything else throws, and the next try carries on where this one stopped.
 */
export async function chargeOrder(ctx: Ctx, o: OrderRow, c: { customer: string; paymentMethod: string; lines: Line[]; words: string }): Promise<boolean> {
  const made = await ctx.s.invoices.create(
    {
      customer: c.customer,
      collection_method: "charge_automatically",
      default_payment_method: c.paymentMethod,
      auto_advance: false,
      pending_invoice_items_behavior: "exclude",
      description: c.words,
      ...(ctx.taxOn ? { automatic_tax: { enabled: true } } : {}),
      metadata: about(o),
    },
    { idempotencyKey: `invoice_${o.id}` },
  );
  const id = made.id!;
  let invoice = await ctx.s.invoices.retrieve(id);
  if (invoice.status === "draft") {
    for (const [i, l] of c.lines.entries()) {
      await ctx.s.invoiceItems.create(
        { customer: c.customer, invoice: id, currency: "usd", amount: l.cents, description: l.words, tax_behavior: "exclusive" },
        { idempotencyKey: `invoice_${o.id}_line_${i}` },
      );
    }
    invoice = await ctx.s.invoices.finalizeInvoice(id, { auto_advance: false });
  }
  if (invoice.status === "open") {
    try {
      invoice = await ctx.s.invoices.pay(id, { off_session: true, payment_method: c.paymentMethod });
    } catch (e) {
      if (!declined(e)) throw e;
      invoice = await ctx.s.invoices.retrieve(id);
      if (invoice.status !== "paid") {
        if (o.subscription_id) {
          // A year due today: the account has 14 days to fix the card (#19), and the invoice stays open for it.
          await ctx.rpc("billing_year_failed", { p_order: o.id, p_tax_cents: taxOf(invoice), p_invoice: id });
        } else {
          await ctx.s.invoices.voidInvoice(id);
          await ctx.rpc("billing_order_close", { p_order: o.id, p_status: "failed" });
        }
        return false;
      }
    }
  }
  if (invoice.status !== "paid") throw new Error(`Invoice ${id} is ${invoice.status}`);
  await invoicePaid(ctx, o.id, invoice);
  return true;
}

const taxOf = (i: Stripe.Invoice) => Math.max(0, i.total - i.subtotal);

/** An invoice for one of our orders is paid: record it, once. */
export async function invoicePaid(ctx: Ctx, orderId: string, invoice: Stripe.Invoice) {
  const card = await invoiceCard(ctx.s, invoice.id!);
  await ctx.rpc("billing_order_paid", {
    p_order: orderId,
    p_amount_cents: invoice.subtotal,
    p_tax_cents: taxOf(invoice),
    p_session: null,
    p_invoice: invoice.id,
    p_payment_intent: card.paymentIntent,
    p_card_brand: card.brand,
    p_card_last4: card.last4,
    p_method: "card",
    p_name: invoice.customer_name ?? null,
    p_email: invoice.customer_email ?? null,
  });
}

/** The card that paid an invoice, and its payment. */
export async function invoiceCard(s: Pick<Stripe, "invoices" | "paymentIntents">, invoiceId: string) {
  const invoice = await s.invoices.retrieve(invoiceId, { expand: ["payments"] });
  const paid = invoice.payments?.data?.find((p) => p.status === "paid")?.payment;
  const paymentIntent = idOf(paid?.payment_intent);
  if (!paymentIntent) return { brand: null, last4: null, paymentIntent: null };
  const intent = await s.paymentIntents.retrieve(paymentIntent, { expand: ["latest_charge"] });
  const charge = typeof intent.latest_charge === "object" ? intent.latest_charge : null;
  const card = charge?.payment_method_details?.card;
  return { brand: cardName(card?.brand), last4: card?.last4 ?? null, paymentIntent };
}

// Monthly switches -------------------------------------------------------------------------------------------------------
export type MonthlySwitch = { subscription: string; price: { code: string; name: string; rate: "standard" | "teacher"; cents: number }; daysLeft: number; now: Date };

const itemOf = (sub: Stripe.Subscription) => {
  const item = sub.items.data[0];
  if (!item) throw new Error(`Subscription ${sub.id} has nothing on it`);
  return item;
};

async function switchParts(ctx: Ctx, m: MonthlySwitch) {
  const sub = await ctx.s.subscriptions.retrieve(m.subscription);
  const item = itemOf(sub);
  const price = await packagePrice(ctx.s, { ...m.price, billing: "monthly" });
  // By the hour, so the amount they saw is the amount they pay.
  const now = Math.floor(m.now.getTime() / 3600_000) * 3600;
  const date = Math.max(item.current_period_start, prorationTime(item.current_period_end, m.daysLeft, now));
  return { sub, item, price, date };
}

/** What a bigger monthly package costs today, from Stripe: the rest of this month's difference. */
export async function upgradePreview(ctx: Ctx, m: MonthlySwitch) {
  const { sub, item, price, date } = await switchParts(ctx, m);
  const p = await ctx.s.invoices.createPreview({
    subscription: sub.id,
    subscription_details: { items: [{ id: item.id, price }], proration_behavior: "always_invoice", proration_date: date },
    ...(ctx.taxOn ? { automatic_tax: { enabled: true } } : {}),
  });
  return { subtotal: p.subtotal, tax: taxOf(p), total: p.total };
}

/** Switch monthly to a bigger package now, only if the card pays the difference. False when it doesn't. */
export async function upgradeMonthly(ctx: Ctx, m: MonthlySwitch): Promise<false | { subscription: Stripe.Subscription; invoice: Stripe.Invoice | null }> {
  const { sub, item, price, date } = await switchParts(ctx, m);
  // The switch is done already (a second tap).
  if (item.price.id === price && !sub.pending_update) return { subscription: sub, invoice: null };
  // Stripe takes this setting only on its own.
  if (ctx.taxOn !== Boolean(sub.automatic_tax?.enabled)) await ctx.s.subscriptions.update(sub.id, { automatic_tax: { enabled: ctx.taxOn } });
  const after = await ctx.s.subscriptions.update(sub.id, {
    items: [{ id: item.id, price }],
    proration_behavior: "always_invoice",
    proration_date: date,
    payment_behavior: "pending_if_incomplete",
    expand: ["latest_invoice", "default_payment_method"],
  });
  const invoice = typeof after.latest_invoice === "object" ? after.latest_invoice : null;
  if (after.pending_update) {
    // Voiding it takes the switch back off in Stripe, so nothing is left to charge.
    if (invoice?.id && invoice.status === "open") await ctx.s.invoices.voidInvoice(invoice.id);
    return false;
  }
  return { subscription: after, invoice };
}

/** A smaller monthly package from the next charge: Stripe has its price now, with nothing charged or given back. */
export async function downgradeMonthly(ctx: Ctx, m: Omit<MonthlySwitch, "daysLeft" | "now">) {
  const sub = await ctx.s.subscriptions.retrieve(m.subscription);
  const price = await packagePrice(ctx.s, { ...m.price, billing: "monthly" });
  await ctx.s.subscriptions.update(sub.id, { items: [{ id: itemOf(sub).id, price }], proration_behavior: "none" });
}

/** Monthly makes no more charges after this month, because something follows it. */
export const endMonthly = (ctx: Ctx, subscription: string) => ctx.s.subscriptions.update(subscription, { cancel_at_period_end: true });

/** Canceled monthly carries on: the next charge is on its usual day. */
export const restartMonthly = (ctx: Ctx, subscription: string) => ctx.s.subscriptions.update(subscription, { cancel_at_period_end: false });

// A new card -------------------------------------------------------------------------------------------------------------
/** Stripe's secure page to save a new card (#26). Nothing is charged on it. */
export async function openCardPage(ctx: Ctx, o: { orgId: string; customer: string; user: string | null; /** A charge didn't go through, and the new card pays it. */ unpaid: boolean; note: string | null; successUrl: string; cancelUrl: string }): Promise<string> {
  const metadata = { organization_id: o.orgId, update_card: "1", ...(o.unpaid ? { unpaid: "1" } : {}), ...(o.user ? { user_id: o.user } : {}) };
  const session = await ctx.s.checkout.sessions.create({
    mode: "setup",
    customer: o.customer,
    allowed_payment_method_types: ["card"],
    // No Link, for the same reason as an order's page (openCheckout).
    wallet_options: { link: { display: "never" } },
    success_url: o.successUrl,
    cancel_url: o.cancelUrl,
    metadata,
    setup_intent_data: { description: "New card", metadata },
    ...(o.note ? { custom_text: { submit: { message: o.note } } } : {}),
  });
  if (!session.url) throw new Error(`Stripe gave no page to update the card for account ${o.orgId}`);
  return session.url;
}

export type CardResult = { org: string; result: "open" | "saved" | "paid" | "declined" | "nothing" };
type CardSave = { wanted: boolean; payment_method: string | null; subscriptions: string[]; unpaid: "monthly" | "yearly" | null; subscription: string | null; order: string | null; invoice: string | null };

/**
 * A new card is saved on Stripe's page: every charge still to come uses it, and one that didn't go through is charged
 * right away. The webhook and the page they come back to both run this; a card is only taken over once.
 */
export async function finishCard(ctx: Ctx, sessionId: string, paidMonth: (invoice: Stripe.Invoice) => Promise<unknown>): Promise<CardResult> {
  const session = await ctx.s.checkout.sessions.retrieve(sessionId, { expand: ["setup_intent.payment_method"] });
  const org = session.metadata?.organization_id;
  if (!org || session.metadata?.update_card !== "1") throw new Error(`Checkout session ${sessionId} isn't for a new card`);
  if (session.status !== "complete") return { org, result: "open" };
  const intent = typeof session.setup_intent === "object" ? session.setup_intent : null;
  const pm = intent && typeof intent.payment_method === "object" ? intent.payment_method : null;
  const customer = idOf(session.customer);
  if (!pm || !customer) throw new Error(`Checkout session ${sessionId} saved no card`);
  const saved = await ctx.rpc<CardSave>("billing_card_updated", {
    p_org: org,
    p_session: session.id,
    p_payment_method: pm.id,
    p_card_brand: cardName(pm.card?.brand),
    p_card_last4: pm.card?.last4 ?? null,
    p_user: session.metadata?.user_id ?? null,
  });
  if (!saved.wanted || !saved.payment_method) return { org, result: "nothing" };
  await ctx.s.customers.update(customer, { invoice_settings: { default_payment_method: saved.payment_method } });
  for (const id of saved.subscriptions) await ctx.s.subscriptions.update(id, { default_payment_method: saved.payment_method });
  // Nothing unpaid now, but there was when they opened the page: the other of the two that run this has paid it.
  if (!saved.unpaid) return { org, result: session.metadata?.unpaid === "1" ? "paid" : "saved" };
  const paid = await payAgain(ctx, { ...saved, payment_method: saved.payment_method }, paidMonth);
  return { org, result: paid === null ? "saved" : paid ? "paid" : "declined" };
}

/** Try a charge that didn't go through again, now. Null when Stripe has nothing open to pay. */
export async function payAgain(ctx: Ctx, o: Pick<CardSave, "subscription" | "order" | "invoice"> & { payment_method: string }, paidMonth: (invoice: Stripe.Invoice) => Promise<unknown>): Promise<boolean | null> {
  let id = o.invoice;
  if (!id && o.subscription) id = idOf((await ctx.s.subscriptions.retrieve(o.subscription)).latest_invoice);
  if (!id) return null;
  let invoice = await ctx.s.invoices.retrieve(id);
  if (invoice.status === "open") {
    try {
      invoice = await ctx.s.invoices.pay(id, { off_session: true, payment_method: o.payment_method });
    } catch (e) {
      invoice = await ctx.s.invoices.retrieve(id);
      // Paid a moment ago, by the other of the two that run this.
      if (invoice.status !== "paid") {
        if (declined(e)) return false;
        throw e;
      }
    }
  }
  if (invoice.status !== "paid") return null;
  if (o.order) await invoicePaid(ctx, o.order, invoice);
  else await paidMonth(invoice);
  return true;
}

/** Close an unpaid invoice nobody owes anymore. True once Stripe has it closed (or it was paid after all). */
export async function closeInvoice(ctx: Ctx, id: string): Promise<boolean> {
  try {
    const invoice = await ctx.s.invoices.retrieve(id);
    if (invoice.status === "draft") await ctx.s.invoices.del(id);
    else if (invoice.status === "open" || invoice.status === "uncollectible") await ctx.s.invoices.voidInvoice(id);
    return true;
  } catch (e) {
    if (ctx.testMode && code(e) === "resource_missing") return true;
    console.error(`Closing Stripe invoice ${id} failed`, e);
    return false;
  }
}

// Refunds ---------------------------------------------------------------------------------------------------------------
export type RefundRow = { id: string; amount_cents: number; tax_cents: number; stripe_payment_intent_id: string | null; stripe_invoice_id: string | null };

/** Give a refund the database says is due. False when Stripe didn't take it; it stays due, and the next run tries again. */
export async function giveRefund(ctx: Ctx, r: RefundRow): Promise<boolean> {
  try {
    const intent = r.stripe_payment_intent_id ?? (r.stripe_invoice_id ? (await invoiceCard(ctx.s, r.stripe_invoice_id)).paymentIntent : null);
    // Never in Stripe: a charge the QA tools made up.
    if (!intent) {
      if (!ctx.testMode) throw new Error("No Stripe payment to refund");
      await ctx.rpc("billing_refund_done", { p_refund: r.id, p_stripe_refund: null });
      return true;
    }
    const given = await ctx.s.refunds.create({ payment_intent: intent, amount: r.amount_cents + r.tax_cents, metadata: { refund_id: r.id } }, { idempotencyKey: `refund_${r.id}` });
    await ctx.rpc("billing_refund_done", { p_refund: r.id, p_stripe_refund: given.id });
    return true;
  } catch (e) {
    console.error(`Refund ${r.id} failed`, e);
    return false;
  }
}
