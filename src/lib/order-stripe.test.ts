import assert from "node:assert/strict";
import { test } from "node:test";
import { chargeOrder, closeInvoice, finishCard, finishSession, giveRefund, openCheckout, payAgain, reopenOrClose, taxOn, upgradeMonthly, type Ctx, type OrderRow } from "./order-stripe.ts";

// Stripe is made up: each call is written down, and answers with what the test gives it.
type Call = { fn: string; args: unknown[] };
function fake(answers: Record<string, unknown>, rpc: Record<string, unknown> = {}, taxed = false) {
  const calls: Call[] = [];
  const node = (path: string): unknown =>
    new Proxy(() => {}, {
      get: (_, k) => (k === "then" ? undefined : node(path ? `${path}.${String(k)}` : String(k))),
      apply: async (_, __, args) => {
        calls.push({ fn: path, args });
        const a = answers[path];
        const out = typeof a === "function" ? a(...args) : Array.isArray(a) ? a.shift() : a;
        if (out instanceof Error) throw out;
        return out ?? {};
      },
    });
  const ctx = {
    s: node(""),
    rpc: async (fn: string, args: unknown) => {
      calls.push({ fn: `db:${fn}`, args: [args] });
      return rpc[fn];
    },
    order: async () => null,
    saveSession: async (order: string, session: unknown) => void calls.push({ fn: "save", args: [order, session] }),
    testMode: true,
    taxOn: taxed,
  } as unknown as Ctx;
  const find = (fn: string) => calls.filter((c) => c.fn === fn);
  return { ctx, calls, find };
}
const fail = (o: object) => Object.assign(new Error("no"), o);

const ORDER: OrderRow = { id: "o1", organization_id: "org1", kind: "pass", mode: "checkout", package_code: null, rate: "standard", event_type: "band_contest", event_id: "e1", price_cents: 15000, due_cents: 15000, starts_on: null, paid_through: null, subscription_id: null, counts_payment_id: null, status: "open", stripe_checkout_session_id: null, payment_id: null };
const WORDS = { name: "Band contest pass", detail: "For Westfield Invitational", successUrl: "https://x/ok", cancelUrl: "https://x/back" };
const SESSION = { id: "cs_1", url: "https://stripe/cs_1", expires_at: 1 };

test("a pass is paid once on Stripe's page, and a second try gets the same page", async () => {
  const f = fake({ "checkout.sessions.create": SESSION });
  assert.equal(await openCheckout(f.ctx, ORDER, "cus_1", WORDS, "off"), SESSION.url);
  const [params, options] = f.find("checkout.sessions.create")[0].args as [Record<string, never>, { idempotencyKey: string }];
  assert.equal(params.mode, "payment");
  assert.equal((params.line_items as { price_data: { unit_amount: number } }[])[0].price_data.unit_amount, 15000);
  assert.equal((params.metadata as { order_id: string }).order_id, "o1");
  assert.equal("automatic_tax" in params, false);
  assert.equal(options.idempotencyKey, "checkout_o1");
});

test("every page that takes a payment has Managed Payments off, and takes a card or bank account only", async () => {
  const f = fake({ "checkout.sessions.create": SESSION, "prices.list": { data: [{ id: "price_1", unit_amount: 12500 }] } });
  await openCheckout(f.ctx, ORDER, "cus_1", WORDS, "off");
  await openCheckout(f.ctx, { ...ORDER, kind: "monthly", package_code: "event", event_type: null, event_id: null, price_cents: 12500, due_cents: 12500 }, "cus_1", { ...WORDS, name: "Event Command, monthly" }, "off");
  const pages = f.find("checkout.sessions.create").map((c) => c.args[0] as { mode: string; managed_payments: unknown; allowed_payment_method_types: string[]; wallet_options: unknown });
  for (const x of pages) assert.deepEqual([x.allowed_payment_method_types, x.wallet_options], [["card", "us_bank_account"], { link: { display: "never" } }]);
  assert.deepEqual(pages.map((x) => [x.mode, x.managed_payments]), [["payment", { enabled: false }], ["subscription", { enabled: false }]]);
});

test("saving a card charges nothing and takes cards only", async () => {
  const f = fake({ "checkout.sessions.create": SESSION }, {}, true);
  await openCheckout(f.ctx, { ...ORDER, kind: "yearly", mode: "save_card", package_code: "event" }, "cus_1", { ...WORDS, note: "Nothing is charged today." }, "off");
  const params = f.find("checkout.sessions.create")[0].args[0] as Record<string, unknown>;
  assert.equal(params.mode, "setup");
  assert.equal("line_items" in params, false);
  assert.deepEqual(params.wallet_options, { link: { display: "never" } });
});

test("a paid session is recorded; a bank payment waits; an expired one closes", async () => {
  const paid = fake({ "checkout.sessions.retrieve": { id: "cs_1", status: "complete", mode: "payment", payment_status: "paid", amount_subtotal: 15000, total_details: { amount_tax: 1238 }, metadata: { order_id: "o1" }, payment_intent: { id: "pi_1", latest_charge: { payment_method_details: { type: "card", card: { brand: "visa", last4: "4242" } } } } } });
  assert.equal(await finishSession(paid.ctx, "cs_1"), "done");
  const args = paid.find("db:billing_order_paid")[0].args[0] as Record<string, unknown>;
  assert.deepEqual([args.p_amount_cents, args.p_tax_cents, args.p_card_brand, args.p_card_last4, args.p_method], [15000, 1238, "Visa", "4242", "card"]);

  const bank = fake({ "checkout.sessions.retrieve": { status: "complete", mode: "payment", payment_status: "unpaid", metadata: { order_id: "o1" } } });
  assert.equal(await finishSession(bank.ctx, "cs_1"), "processing");
  assert.equal(bank.find("db:billing_order_paid").length, 0);

  const gone = fake({ "checkout.sessions.retrieve": { status: "expired", metadata: { order_id: "o1" } } });
  assert.equal(await finishSession(gone.ctx, "cs_1"), "expired");
});

test("a saved card starts monthly on its day, and stops it when it isn't wanted anymore", async () => {
  const answers = () => ({
    "checkout.sessions.retrieve": { id: "cs_1", status: "complete", mode: "setup", customer: "cus_1", metadata: { order_id: "o1" }, setup_intent: { id: "seti_1", payment_method: { id: "pm_1", card: { brand: "visa", last4: "4242" } } } },
    "prices.list": { data: [{ id: "price_1", tax_behavior: "exclusive" }] },
    "subscriptions.create": { id: "sub_1" },
    "subscriptions.cancel": { id: "sub_1", status: "canceled" },
  });
  const db = {
    billing_order_card_saved: { billing: "monthly", package: "event", rate: "standard", price_cents: 12500, starts_on: "2027-07-01", stripe_subscription_id: null, still_wanted: true, organization_id: "org1" },
    billing_order_place: { name: "Event Command", timezone: "America/Chicago", now: "2026-12-15T18:00:00Z" },
  };
  const f = fake(answers(), { ...db, billing_order_linked: true });
  assert.equal(await finishSession(f.ctx, "cs_1"), "done");
  const [params, options] = f.find("subscriptions.create")[0].args as [Record<string, unknown>, { idempotencyKey: string }];
  assert.equal(params.trial_end, Date.UTC(2027, 6, 1, 14) / 1000, "9 AM Central on Jul 1, 2027");
  assert.equal(options.idempotencyKey, "sub_o1");
  assert.equal(f.find("subscriptions.cancel").length, 0);

  const unwanted = fake(answers(), { ...db, billing_order_linked: false });
  await finishSession(unwanted.ctx, "cs_1");
  assert.equal(unwanted.find("subscriptions.cancel").length, 1);
});

test("an open order: back to its page, or closed in Stripe before it's closed here", async () => {
  const open = { id: "cs_1", status: "open", url: "https://stripe/cs_1", metadata: { tax_key: "off" } };
  const o = { ...ORDER, stripe_checkout_session_id: "cs_1" };
  assert.equal(await reopenOrClose(fake({ "checkout.sessions.retrieve": open }).ctx, o, true, "off"), open.url);
  // Another ZIP: a new page, so the tax is right.
  const f = fake({ "checkout.sessions.retrieve": open });
  assert.equal(await reopenOrClose(f.ctx, o, true, "75454|"), null);
  assert.deepEqual(f.calls.map((c) => c.fn), ["checkout.sessions.retrieve", "checkout.sessions.expire", "db:billing_order_close"]);
  // Being paid this second: Stripe won't close it, so nothing here does.
  const busy = fake({ "checkout.sessions.retrieve": open, "checkout.sessions.expire": fail({ code: "resource_busy" }) });
  await assert.rejects(reopenOrClose(busy.ctx, o, false, "off"));
  assert.equal(busy.find("db:billing_order_close").length, 0);
});

const YEAR: OrderRow = { ...ORDER, kind: "yearly", mode: "saved_card", package_code: "event", event_type: null, price_cents: 100000, due_cents: 100000, subscription_id: "s1" };
const charge = { customer: "cus_1", paymentMethod: "pm_1", lines: [{ cents: 100000, words: "Event Command, yearly" }], words: "Event Command, yearly" };

test("a saved card's year: paid once; declined, the 14 days start; Stripe trouble records nothing", async () => {
  const f = fake({ "invoices.create": { id: "in_1" }, "invoices.retrieve": { id: "in_1", status: "draft", payments: { data: [] } }, "invoices.finalizeInvoice": { id: "in_1", status: "open" }, "invoices.pay": { id: "in_1", status: "paid", subtotal: 100000, total: 108250 } });
  assert.equal(await chargeOrder(f.ctx, YEAR, charge), true);
  const paid = f.find("db:billing_order_paid")[0].args[0] as Record<string, unknown>;
  assert.deepEqual([paid.p_amount_cents, paid.p_tax_cents, paid.p_invoice], [100000, 8250, "in_1"]);

  const no = fake({ "invoices.create": { id: "in_1" }, "invoices.retrieve": { id: "in_1", status: "open", subtotal: 100000, total: 108250 }, "invoices.pay": fail({ type: "StripeCardError" }) });
  assert.equal(await chargeOrder(no.ctx, YEAR, charge), false);
  assert.equal(no.find("db:billing_year_failed").length, 1);
  assert.equal(no.find("invoices.voidInvoice").length, 0);

  const down = fake({ "invoices.create": { id: "in_1" }, "invoices.retrieve": { id: "in_1", status: "open" }, "invoices.pay": fail({ type: "StripeConnectionError" }) });
  await assert.rejects(chargeOrder(down.ctx, YEAR, charge));
  assert.ok(!down.calls.some((c) => c.fn.startsWith("db:")));
});

test("a switch the card won't pay for leaves nothing to charge later", async () => {
  const no = fake({ "invoices.create": { id: "in_2" }, "invoices.retrieve": { id: "in_2", status: "open", subtotal: 1, total: 1 }, "invoices.pay": fail({ type: "StripeCardError" }) });
  assert.equal(await chargeOrder(no.ctx, { ...YEAR, kind: "switch", subscription_id: null }, charge), false);
  assert.equal(no.find("invoices.voidInvoice").length, 1);

  const sub = { id: "sub_1", items: { data: [{ id: "si_1", price: { id: "price_old" }, current_period_start: 0, current_period_end: 4e9 }] } };
  const up = fake({ "subscriptions.retrieve": sub, "prices.list": { data: [{ id: "price_new", tax_behavior: "exclusive" }] }, "subscriptions.update": { ...sub, pending_update: {}, latest_invoice: { id: "in_3", status: "open" } } });
  assert.equal(await upgradeMonthly(up.ctx, { subscription: "sub_1", price: { code: "competition", name: "Competition Command", rate: "standard", cents: 31500 }, daysLeft: 10, now: new Date("2028-04-20T12:00:00Z") }), false);
  assert.equal(up.find("invoices.voidInvoice").length, 1);
});

test("sales tax: the amount and place, or an unknown ZIP", async () => {
  const f = fake({ "tax.calculations.create": { tax_amount_exclusive: 8250, line_items: { data: [{ tax_breakdown: [{ amount: 6250, jurisdiction: { level: "state", state: "TX", display_name: "Texas" }, tax_rate_details: { percentage_decimal: "6.25" } }, { amount: 2000, jurisdiction: { level: "city", state: "TX", display_name: "MELISSA" }, tax_rate_details: { percentage_decimal: "2" } }] }] } } });
  assert.deepEqual(await taxOn(f.ctx, 100000, "75454", false), { cents: 8250, place: "Melissa, TX", percent: "8.25" });
  assert.equal(await taxOn(fake({ "tax.calculations.create": fail({ code: "customer_tax_location_invalid" }) }).ctx, 1, "00000", false), "zip");
});

test("a refund is given with its own key, so a second try can't give it twice", async () => {
  const f = fake({ "refunds.create": { id: "re_1", status: "succeeded" } });
  assert.equal(await giveRefund(f.ctx, { id: "r1", amount_cents: 15000, tax_cents: 1238, stripe_payment_intent_id: "pi_1", stripe_invoice_id: null }), true);
  const [params, options] = f.find("refunds.create")[0].args as [{ amount: number }, { idempotencyKey: string }];
  assert.equal(params.amount, 16238);
  assert.match(options.idempotencyKey, /r1/);
});

// A new card (part 3) ------------------------------------------------------------------------------------------------
const CARD_SESSION = { id: "cs_card", status: "complete", customer: "cus_1", metadata: { organization_id: "org1", update_card: "1", user_id: "u1" }, setup_intent: { id: "seti_1", payment_method: { id: "pm_new", card: { brand: "visa", last4: "4242" } } } };
const SAVED = { wanted: true, payment_method: "pm_new", subscriptions: ["sub_1"], unpaid: "monthly", subscription: "sub_1", order: null, invoice: null };

test("a new card takes over every charge to come, and pays the failed one right away", async () => {
  const f = fake({ "checkout.sessions.retrieve": CARD_SESSION, "subscriptions.retrieve": { latest_invoice: "in_1" }, "invoices.retrieve": { id: "in_1", status: "open" }, "invoices.pay": { id: "in_1", status: "paid" } }, { billing_card_updated: SAVED });
  const months: string[] = [];
  assert.deepEqual(await finishCard(f.ctx, "cs_card", async (i) => months.push(i.id!)), { org: "org1", result: "paid" });
  assert.deepEqual(f.find("subscriptions.update")[0].args, ["sub_1", { default_payment_method: "pm_new" }]);
  assert.deepEqual(f.find("invoices.pay")[0].args, ["in_1", { off_session: true, payment_method: "pm_new" }]);
  assert.deepEqual(months, ["in_1"]);
});

test("a new card that's declined too says so, and nothing is recorded as paid", async () => {
  const f = fake({ "checkout.sessions.retrieve": CARD_SESSION, "subscriptions.retrieve": { latest_invoice: "in_1" }, "invoices.retrieve": { id: "in_1", status: "open" }, "invoices.pay": fail({ type: "StripeCardError" }) }, { billing_card_updated: SAVED });
  assert.equal((await finishCard(f.ctx, "cs_card", async () => assert.fail("not paid"))).result, "declined");
});

test("nothing unpaid: the card is saved and nothing is charged; a page left early changes nothing", async () => {
  const f = fake({ "checkout.sessions.retrieve": CARD_SESSION }, { billing_card_updated: { ...SAVED, unpaid: null } });
  assert.equal((await finishCard(f.ctx, "cs_card", async () => {})).result, "saved");
  assert.equal(f.find("invoices.pay").length, 0);
  const open = fake({ "checkout.sessions.retrieve": { ...CARD_SESSION, status: "open" } });
  assert.equal((await finishCard(open.ctx, "cs_card", async () => {})).result, "open");
  assert.equal(open.find("db:billing_card_updated").length, 0);
  await assert.rejects(finishCard(fake({ "checkout.sessions.retrieve": { ...CARD_SESSION, metadata: { organization_id: "org1", order_id: "o1" } } }).ctx, "cs_card", async () => {}));
});

test("the failed charge was paid by Stripe's event first: the page still says it's paid, and never charges again", async () => {
  const f = fake({ "checkout.sessions.retrieve": { ...CARD_SESSION, metadata: { ...CARD_SESSION.metadata, unpaid: "1" } } }, { billing_card_updated: { ...SAVED, unpaid: null } });
  assert.equal((await finishCard(f.ctx, "cs_card", async () => assert.fail("already recorded"))).result, "paid");
  assert.equal(f.find("invoices.pay").length, 0);
});

test("an invoice paid a moment ago isn't a decline", async () => {
  const f = fake({ "invoices.retrieve": [{ id: "in_1", status: "open" }, { id: "in_1", status: "paid" }], "invoices.pay": fail({ code: "invoice_already_paid" }) });
  assert.equal(await payAgain(f.ctx, { subscription: null, order: null, invoice: "in_1", payment_method: "pm" }, async () => {}), true);
});

test("an unpaid invoice nobody owes is voided; one paid after all is left alone", async () => {
  const open = fake({ "invoices.retrieve": { status: "open" } });
  assert.equal(await closeInvoice(open.ctx, "in_1"), true);
  assert.equal(open.find("invoices.voidInvoice").length, 1);
  const paid = fake({ "invoices.retrieve": { status: "paid" } });
  assert.equal(await closeInvoice(paid.ctx, "in_1"), true);
  assert.equal(paid.find("invoices.voidInvoice").length, 0);
  assert.equal(await closeInvoice(fake({ "invoices.retrieve": fail({ code: "api_error" }) }).ctx, "in_1"), false);
});
