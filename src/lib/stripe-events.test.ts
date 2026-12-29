import assert from "node:assert/strict";
import test from "node:test";
import Stripe from "stripe";
import { HANDLERS, RetryLater, dayOf, handleStripeEvent, type Db } from "./stripe-events.ts";

// Stripe is never called: api.stripe.com isn't reachable from tests. Events are made up, in the shapes Stripe sends.

function fakeDb(opts: { fail?: string; accounts?: Record<string, string> } = {}) {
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

test("monthly: the subscription's period and a cancel at the end of the paid month", async () => {
  const { db, calls } = fakeDb({ accounts: { cus_9: ORG } });
  const periodEnd = Date.UTC(2028, 4, 1, 14) / 1000; // May 1, 2028, 9 AM Central
  await handleStripeEvent(
    event("customer.subscription.updated", {
      id: "sub_1",
      customer: "cus_9",
      status: "active",
      cancel_at: null,
      cancel_at_period_end: true,
      metadata: { package: "event", rate: "standard" },
      default_payment_method: { id: "pm_1", card: { brand: "visa", last4: "4242" } },
      items: { data: [{ current_period_end: periodEnd, price: { unit_amount: 12500 } }] },
    }),
    db,
  );
  assert.equal(calls[0].fn, "billing_subscription_seen");
  assert.equal(calls[0].args.p_org, ORG, "found by the Stripe customer");
  assert.equal(calls[0].args.p_period_end, "2028-05-01");
  assert.equal(calls[0].args.p_cancel_on, "2028-05-01");
  assert.equal(calls[0].args.p_card_brand, "Visa");
  assert.equal(calls[0].args.p_card_last4, "4242");
  await handleStripeEvent(event("customer.subscription.deleted", { id: "sub_1", customer: "cus_9", status: "canceled", metadata: {}, items: { data: [] } }), db);
  assert.equal(calls[1].args.p_stripe_status, "canceled");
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
  assert.equal((await handleStripeEvent(event("charge.dispute.created", {}), db)).result, "ignored");
  assert.equal(calls.length, 0);
  assert.ok(Object.keys(HANDLERS).includes("invoice.payment_failed"));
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
