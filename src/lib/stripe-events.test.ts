import assert from "node:assert/strict";
import test from "node:test";
import Stripe from "stripe";
import { HANDLERS, RetryLater, dayOf, handleStripeEvent, type Db } from "./stripe-events.ts";

// Stripe is never called: api.stripe.com isn't reachable from tests. Events are made up, in the shapes Stripe sends.

function fakeDb(opts: { fail?: string; accounts?: Record<string, string>; subscriptions?: Record<string, unknown> } = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const db: Db = {
    rpc: async (fn, args) => {
      calls.push({ fn, args });
      return { error: opts.fail === fn ? { message: "That monthly payment isn't recorded yet", code: "P0002" } : null };
    },
    account: async ({ id, customer }) => {
      const found = id ?? (customer ? opts.accounts?.[customer] : null) ?? null;
      return found ? { id: found, timezone: "America/Chicago" } : null;
    },
    subscription: async (id) => (opts.subscriptions?.[id] ?? null) as Stripe.Subscription | null,
  };
  return { db, calls };
}

const event = (type: string, object: unknown) => ({ id: "evt_1", object: "event", type, livemode: false, data: { object } }) as unknown as Stripe.Event;
const ORG = "11111111-1111-1111-1111-111111111111";

test("a pass paid at Checkout is recorded once through billing_checkout_paid", async () => {
  const { db, calls } = fakeDb();
  const out = await handleStripeEvent(
    event("checkout.session.completed", {
      id: "cs_test_1",
      mode: "payment",
      payment_status: "paid",
      customer: "cus_1",
      payment_intent: "pi_1",
      amount_subtotal: 15000,
      total_details: { amount_tax: 1238 },
      customer_details: { name: "Dana Whitfield", email: "dana@example.com" },
      metadata: { organization_id: ORG, item: "pass", event_type: "band_contest" },
    }),
    db,
  );
  assert.deepEqual(out, { result: "handled", organizationId: ORG });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].fn, "billing_checkout_paid");
  assert.equal(calls[0].args.p_item, "pass");
  assert.equal(calls[0].args.p_event_type, "band_contest");
  assert.equal(calls[0].args.p_amount_cents, 15000);
  assert.equal(calls[0].args.p_tax_cents, 1238);
  assert.equal(calls[0].args.p_session, "cs_test_1");
});

test("a bank payment still on its way waits for async_payment_succeeded", async () => {
  const { db, calls } = fakeDb();
  const session = { id: "cs_2", mode: "payment", payment_status: "unpaid", metadata: { organization_id: ORG, item: "yearly", package: "event" } };
  assert.equal((await handleStripeEvent(event("checkout.session.completed", session), db)).result, "ignored");
  assert.equal(calls.length, 0);
  const paid = await handleStripeEvent(event("checkout.session.async_payment_succeeded", { ...session, payment_status: "paid", amount_subtotal: 100000 }), db);
  assert.equal(paid.result, "handled");
  assert.equal(calls[0].args.p_package, "event");
});

const CANCELED_SUB = {
  id: "sub_1",
  customer: "cus_9",
  status: "active",
  cancel_at: null,
  cancel_at_period_end: true,
  metadata: { package: "event", rate: "standard" },
  default_payment_method: { id: "pm_1", card: { brand: "visa", last4: "4242" } },
  items: { data: [{ current_period_end: Date.UTC(2028, 4, 1, 14) / 1000, price: { unit_amount: 12500 } }] }, // May 1, 2028, 9 AM Central
};

test("a late event can't undo a cancel: what counts is the subscription in Stripe now", async () => {
  const { db, calls } = fakeDb({ accounts: { cus_9: ORG }, subscriptions: { sub_1: CANCELED_SUB } });
  // Made before the cancel, delivered after it.
  await handleStripeEvent(event("customer.subscription.updated", { ...CANCELED_SUB, cancel_at_period_end: false }), db);
  await handleStripeEvent(event("customer.subscription.created", { ...CANCELED_SUB, cancel_at_period_end: false }), db);
  await handleStripeEvent(
    event("checkout.session.completed", { id: "cs_3", mode: "subscription", payment_status: "paid", customer: "cus_9", subscription: "sub_1", metadata: { organization_id: ORG } }),
    db,
  );
  assert.equal(calls.length, 3);
  for (const c of calls) assert.equal(c.args.p_cancel_on, "2028-05-01");
});

test("monthly bought at Checkout: the order says what the subscription doesn't", async () => {
  const { db, calls } = fakeDb({ subscriptions: { sub_1: { ...CANCELED_SUB, metadata: {} } } });
  const session = { id: "cs_4", mode: "subscription", payment_status: "paid", customer: "cus_9", subscription: "sub_1", metadata: { organization_id: ORG, package: "event", rate: "teacher" } };
  assert.deepEqual(await handleStripeEvent(event("checkout.session.completed", session), db), { result: "handled", organizationId: ORG });
  assert.equal(calls[0].args.p_package, "event");
  assert.equal(calls[0].args.p_rate, "teacher");
  assert.equal(calls[0].args.p_price_cents, 12500);
});

test("a subscription that's gone from Stripe is left alone", async () => {
  const { db, calls } = fakeDb({ accounts: { cus_9: ORG } });
  assert.equal((await handleStripeEvent(event("customer.subscription.updated", CANCELED_SUB), db)).result, "ignored");
  assert.equal(calls.length, 0);
});

test("the $0 invoice that starts free days isn't a payment, but a discounted one is", async () => {
  const invoice = {
    id: "in_0",
    customer: "cus_9",
    subtotal: 0,
    total: 0,
    parent: { subscription_details: { subscription: "sub_1", metadata: { organization_id: ORG } } },
    lines: { data: [{ period: { start: Date.UTC(2028, 3, 1, 14) / 1000, end: Date.UTC(2028, 3, 2, 14) / 1000 } }] },
  };
  const { db, calls } = fakeDb();
  assert.equal((await handleStripeEvent(event("invoice.paid", invoice), db)).result, "ignored");
  assert.equal(calls.length, 0);
  await handleStripeEvent(event("invoice.paid", { ...invoice, id: "in_2", subtotal: 12500 }), db);
  assert.equal(calls[0].args.p_paid, true);
});

test("monthly: the subscription's period and a cancel at the end of the paid month", async () => {
  const { db, calls } = fakeDb({ accounts: { cus_9: ORG }, subscriptions: { sub_1: CANCELED_SUB } });
  await handleStripeEvent(event("customer.subscription.updated", CANCELED_SUB), db);
  assert.equal(calls[0].fn, "billing_subscription_seen");
  assert.equal(calls[0].args.p_org, ORG, "found by the Stripe customer");
  assert.equal(calls[0].args.p_period_end, "2028-05-01");
  assert.equal(calls[0].args.p_cancel_on, "2028-05-01");
  assert.equal(calls[0].args.p_card_brand, "Visa");
  assert.equal(calls[0].args.p_card_last4, "4242");
  await handleStripeEvent(event("customer.subscription.deleted", { id: "sub_1", customer: "cus_9", status: "canceled", metadata: {}, items: { data: [] } }), db);
  assert.equal(calls[1].args.p_stripe_status, "canceled");
  // Over in Stripe: off the list of ones still to cancel. The one that's still on wasn't confirmed.
  assert.deepEqual(calls.filter((c) => c.fn === "billing_stop_confirmed"), [{ fn: "billing_stop_confirmed", args: { p_stripe_subscription: "sub_1" } }]);
});

test("a failed monthly charge, and a retry Stripe should make when the subscription isn't recorded yet", async () => {
  const invoice = {
    id: "in_1",
    customer: "cus_9",
    subtotal: 12500,
    total: 13531,
    parent: { subscription_details: { subscription: "sub_1", metadata: { organization_id: ORG } } },
    lines: { data: [{ period: { start: Date.UTC(2028, 3, 1, 14) / 1000, end: Date.UTC(2028, 4, 1, 14) / 1000 } }] },
  };
  const { db, calls } = fakeDb();
  await handleStripeEvent(event("invoice.payment_failed", invoice), db);
  assert.equal(calls[0].fn, "billing_monthly_charge");
  assert.equal(calls[0].args.p_paid, false);
  assert.equal(calls[0].args.p_tax_cents, 1031);
  assert.equal(calls[0].args.p_covers_from, "2028-04-01");
  assert.equal(calls[0].args.p_covers_through, "2028-04-30");
  const early = fakeDb({ fail: "billing_monthly_charge" });
  await assert.rejects(handleStripeEvent(event("invoice.paid", invoice), early.db), RetryLater);
  // An invoice with no subscription (Stripe Invoicing) isn't a monthly charge.
  const plain = fakeDb();
  assert.equal((await handleStripeEvent(event("invoice.paid", { ...invoice, parent: null }), plain.db)).result, "ignored");
  assert.equal(plain.calls.length, 0);
});

test("other events are recorded and left alone", async () => {
  const { db, calls } = fakeDb();
  assert.equal((await handleStripeEvent(event("customer.updated", {}), db)).result, "ignored");
  assert.equal(calls.length, 0);
  assert.ok(Object.keys(HANDLERS).includes("invoice.payment_failed"));
});

test("a refund given in Stripe, or ours told back, is recorded; a failed one isn't", async () => {
  const { db, calls } = fakeDb();
  db.rpc = async (fn, args) => (calls.push({ fn, args }), { error: null, data: ORG });
  db.refunds = async () => [
    { id: "re_1", status: "succeeded", amount: 5000, metadata: {} },
    { id: "re_2", status: "failed", amount: 100, metadata: {} },
    { id: "re_3", status: "pending", amount: 13531, metadata: { refund_id: "r3" } },
  ] as unknown as Stripe.Refund[];
  assert.deepEqual(await handleStripeEvent(event("charge.refunded", { payment_intent: "pi_1" }), db), { result: "handled", organizationId: ORG });
  assert.deepEqual(calls.map((c) => [c.args.p_stripe_refund, c.args.p_cents, c.args.p_refund]), [["re_1", 5000, null], ["re_3", 13531, "r3"]]);
});

test("disputes, fraud warnings, and refunds a bank sent back go on Admin's list", async () => {
  const { db, calls } = fakeDb();
  await handleStripeEvent(event("charge.dispute.created", { id: "dp_1", payment_intent: "pi_1", amount: 13531, evidence_details: { due_by: 1838300400 } }), db);
  await handleStripeEvent(event("radar.early_fraud_warning.created", { id: "issfr_1", payment_intent: "pi_1" }), db);
  await handleStripeEvent(event("refund.failed", { id: "re_1", payment_intent: "pi_1", amount: 5000 }), db);
  assert.deepEqual(calls.map((c) => [c.fn, c.args.p_kind, c.args.p_cents]), [["billing_alert", "dispute", 13531], ["billing_alert", "fraud_warning", null], ["billing_alert", "refund_failed", 5000]]);
  assert.match(calls[0].args.p_answer_by as string, /^2028-/);
});

test("dates are the account's calendar days", () => {
  // 11 PM Central on Mar 31 is Apr 1 in UTC.
  assert.equal(dayOf(Date.UTC(2028, 3, 1, 4) / 1000, "America/Chicago"), "2028-03-31");
  assert.equal(dayOf(null, "America/Chicago"), null);
});

test("only events signed with the webhook's secret are read", () => {
  const s = new Stripe("sk_test_made_up");
  const secret = "whsec_test_made_up";
  const payload = JSON.stringify({ id: "evt_2", object: "event", type: "invoice.paid", data: { object: {} } });
  const header = s.webhooks.generateTestHeaderString({ payload, secret });
  assert.equal(s.webhooks.constructEvent(payload, header, secret).id, "evt_2");
  assert.throws(() => s.webhooks.constructEvent(payload, header, "whsec_other"));
  assert.throws(() => s.webhooks.constructEvent(payload.replace("evt_2", "evt_3"), header, secret));
});

test("our orders finish through the order code; a bank payment that fails closes its order and tells them", async () => {
  const { db, calls } = fakeDb();
  const seen: string[] = [];
  Object.assign(db, {
    finishOrder: async (s: { id: string }) => void seen.push(`order ${s.id}`),
    finishInvoice: async (o: string) => void seen.push(`invoice for ${o}`),
    bankFailed: async (o: string) => void seen.push(`told ${o}`),
  });
  const metadata = { organization_id: ORG, order_id: "o1" };
  await handleStripeEvent(event("checkout.session.completed", { id: "cs_9", mode: "payment", payment_status: "unpaid", metadata }), db);
  await handleStripeEvent(event("invoice.paid", { id: "in_9", metadata, subtotal: 100000, total: 100000 }), db);
  await handleStripeEvent(event("checkout.session.async_payment_failed", { id: "cs_9", metadata }), db);
  assert.deepEqual(seen, ["order cs_9", "invoice for o1", "told o1"]);
  assert.deepEqual(calls.map((c) => [c.fn, c.args.p_status]), [["billing_order_close", "failed"]]);
});
