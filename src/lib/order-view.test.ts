import assert from "node:assert/strict";
import { test } from "node:test";
import { keepView, packageView, passView, type Facts, type Input, type OrderTier } from "./order-view.ts";

// The mock-ups' numbers (docs/design-reviews/2026-12-15-stripe-mockups-v2): each case is one screen.
const WORDS: Record<string, string> = { volunteer: "volunteer events", fair: "school fairs", school_visit: "visitor check-in", meeting: "meetings", band_contest: "band contests", group_event: "choir festivals", conference: "parent-teacher conferences" };
const words = (t: string) => WORDS[t] ?? t;
const tier = (code: string, name: string, y: number, m: number, types: string[], team: number | null, extra: Partial<OrderTier> = {}): OrderTier => ({
  code, name, price_year_cents: y, price_month_cents: m, teacher_year_cents: null, teacher_month_cents: null, event_types: types, max_team: team, event_staff: true, volunteer_history: true, included: [], ...extra,
});
const volunteer = tier("volunteer", "Volunteer Command", 24000, 3000, ["volunteer", "fair", "meeting"], 5);
const event = tier("event", "Event Command", 100000, 12500, ["volunteer", "fair", "school_visit", "meeting"], null);
const district = tier("district", "Competition Command", 250000, 31500, ["volunteer", "band_contest", "group_event", "meeting"], null);
const schedule = tier("schedule", "Schedule Command", 6000, 700, ["meeting"], 2, { teacher_year_cents: 4800, teacher_month_cents: 600, event_staff: false });
const free = tier("free", "Free", 0, 0, ["conference"], 2, { event_staff: false });

const facts = (o: Partial<Facts> = {}): Facts => ({
  orgName: "Westfield PTO", today: "2026-12-15", zone: "Central Time", free: null, now: { code: "event", name: "Event Command" }, sub: null, next: null, lastCharge: null, taxShare: 0,
  tiers: [free, schedule, volunteer, event, district], team: 6, monthlyOn: true, taxOn: true, zip: "75454", certificate: null, teacher: false, blocking: null, ...o,
});
const melissa = (exempt: boolean) => ({
  tax: async (c: number) => ({ cents: exempt ? 0 : Math.round(c * 0.0825), place: "Melissa, TX", percent: exempt ? null : "8.25" }),
  upgrade: async () => ({ subtotal: 4903, tax: 404, total: 5307 }),
});
const show = async (f: Facts, pkg: OrderTier, input: Partial<Input> = {}) => {
  const b = await packageView(f, pkg, { billing: "yearly", when: null, ...input }, words, melissa(Boolean(f.certificate)));
  assert.ok(b);
  return b;
};
const rows = (b: { view: { rows: { label: string; value: string }[] } }) => b.view.rows.map((r) => `${r.label} | ${r.value}`);
const visa = { brand: "Visa", last4: "4242" };
const monthlySub = (o = {}) => ({ package_code: "event", rate: "standard" as const, billing: "monthly" as const, status: "active" as const, price_cents: 12500, starts_on: "2027-08-01", paid_through: "2028-03-31", next_charge_on: "2028-04-01", ends_on: null, card: visa, inStripe: true, ...o });
const pilot = { until: "2027-06-30", word: "school pilot" };

test("01a: pay when the free period ends, with the card saved today", async () => {
  const b = await show(facts({ free: pilot }), event);
  assert.equal(b.view.sub, "For Westfield PTO. You're the Account Host, so you choose and pay. Your school pilot is free through Jun 30, 2027.");
  assert.equal(b.view.billingNote, "Yearly is paid once and never renews on its own. It costs $500 less than 12 months of monthly.");
  assert.equal(b.view.when!.items[0].text, "When your free period ends. Nothing is charged today. Covers Jul 1, 2027 through Jun 30, 2028. Renew by Jun 30, 2028.");
  assert.equal(b.view.when!.items[1].text, "Charged $1,082.50 today. You stay free through Jun 30, 2027, then your paid year runs to Jun 30, 2028. That's more than 18 months covered for one payment. Renew by Jun 30, 2028.");
  assert.deepEqual(rows(b), ["Event Command, yearly | $1,000.00", "Sales tax (Melissa, TX 8.25%) | $82.50", "Total, charged Jul 1, 2027 | $1,082.50", "Due today | $0.00"]);
  assert.equal(b.view.button, "Save card");
  assert.deepEqual(b.act, { do: "order", kind: "yearly", mode: "save_card", price: 100000, due: 100000, startsOn: "2027-07-01", through: "2028-06-30", counts: null, taxBack: 0 });
});

test("01b: tax-exempt, paid today", async () => {
  const b = await show(facts({ free: pilot, certificate: { name: "Westfield-PTO-01-339.pdf", accepted: false } }), event, { when: "today" });
  assert.deepEqual(rows(b), ["Event Command, yearly | $1,000.00", "Sales tax (tax-exempt) | $0.00", "Due today | $1,000.00"]);
  assert.equal(b.view.button, "Pay $1,000.00 now");
  assert.equal(b.view.total, 100000);
});

test("01c: a pass", async () => {
  const b = await passView(facts({ now: { code: "free", name: "Free" } }), { event_type: "band_contest", name: "Band contest pass", price_cents: 15000 }, { name: "Westfield Band Invitational", starts_on: "2028-04-15" }, district, melissa(false));
  assert.equal(b.view.title, "Get a band contest pass");
  assert.equal(b.view.lead[0], "Publishes Westfield Band Invitational. Your team stays at 2 licenses.");
  assert.equal(b.view.button, "Pay $162.38 now");
  assert.equal(b.view.know, "You can get a refund until you publish the event. After that, you'd have to cancel the event first.");
  assert.deepEqual(b.view.upsell, { title: "Running band contests every year?", text: "They come with Competition Command, $2,500 a year or $315 a month." });
  const title = async (event_type: string, name: string) => (await passView(facts({ now: { code: "free", name: "Free" } }), { event_type, name, price_cents: 7500 }, { name: "Refund Test", starts_on: "2028-04-15" }, district, melissa(false))).view.upsell?.title;
  assert.equal(await title("volunteer", "Volunteers and sign-ups pass"), "Running volunteer sign-ups every year?");
  assert.equal(await title("school_visit", "Visitor registration and check-in pass"), "Running visitor check-in every year?");
});

test("01d: monthly has one start in a free period", async () => {
  const b = await show(facts({ free: pilot }), event, { billing: "monthly" });
  assert.equal(b.view.when!.items.length, 1);
  assert.equal(b.view.when!.items[0].text, "When your free period ends. Nothing is charged today. Then the 1st of each month.");
  assert.equal(rows(b)[2], "Each month, from Jul 1, 2027 | $135.31");
  assert.equal(b.view.under, "Save your card today, and we'll remind you 7 days before the first payment goes through.");
});

test("01e: renewing early", async () => {
  const f = facts({ orgName: "Lincoln Band Boosters", today: "2028-07-01", certificate: { name: "x.pdf", accepted: true }, sub: monthlySub({ package_code: "district", billing: "yearly", price_cents: 250000, starts_on: "2027-08-01", paid_through: "2028-07-31", next_charge_on: null }) });
  const b = await show(f, district);
  assert.equal(b.view.title, "Renew Competition Command");
  assert.equal(b.view.when!.items[1].text, "Charged $2,500.00 today. Your next year still covers Aug 1, 2028 through Jul 31, 2029. Renew by Jul 31, 2029.");
  assert.equal(rows(b)[1], "Sales tax (tax-exempt, certificate on file) | $0.00");
  assert.equal(b.view.zip, null);
  assert.equal(b.view.exempt, null);
});

test("01h: the teacher rate", async () => {
  const b = await show(facts({ today: "2027-01-08", teacher: true }), schedule);
  assert.equal(b.view.billingNote, "Yearly is paid once and never renews on its own. Covers Jan 8, 2027 through Jan 7, 2028. Renew by Jan 7, 2028.");
  assert.deepEqual(rows(b), ["Schedule Command, yearly, teacher rate | $48.00", "Sales tax (Melissa, TX 8.25%) | $3.96", "Due today | $51.96"]);
  assert.equal(b.view.exempt, null, "no tax-exempt box on a teacher's own order (#33)");
});

test("04a: monthly to yearly, charged when the paid month ends", async () => {
  const b = await show(facts({ today: "2028-03-20", sub: monthlySub() }), event);
  assert.equal(b.view.title, "Switch Event Command to yearly");
  assert.equal(b.view.when!.items[0].label, "Charge $1,082.50 on Apr 1, 2028");
  assert.equal(b.view.button, "Switch to yearly");
  assert.deepEqual(b.act, { do: "next", how: "saved_card", price: 100000, startsOn: "2028-04-01", event: null });
});

test("04b: within the window, the month just paid counts", async () => {
  const lastCharge = { id: "p1", day: "2028-04-01", covers_from: "2028-04-01", amount_cents: 12500, tax_cents: 1031 };
  const f = facts({ today: "2028-04-02", sub: monthlySub({ paid_through: "2028-04-30", next_charge_on: "2028-05-01" }), lastCharge });
  const b = await show(f, event);
  assert.equal(b.view.window!.until, "Switch by Apr 3, 2028 at 11:59 PM Central Time");
  assert.deepEqual(rows(b), ["Event Command, yearly | $1,000.00", "Sales tax (Melissa, TX 8.25%) | $82.50", "Total for the year | $1,082.50", "Already paid for April ($125.00 plus $10.31 tax) | − $135.31", "Due today | $947.19"]);
  assert.equal(b.view.title, "Switch Event Command to yearly");
  assert.equal(b.view.button, "Pay $947.19 with Visa ending 4242");
  // The saved card is charged right here, and the page says so; another card goes to Stripe's page.
  assert.equal(b.view.chargesSaved, "Your Visa ending 4242 is charged $947.19 as soon as you pay. You don't go to Stripe's page this time.");
  const other = await show(f, event, { differentCard: true });
  assert.equal(other.view.chargesSaved, null);
  assert.equal(other.view.under, "Card or bank account, on Stripe's secure page");
  // Exempt since: the tax paid that month comes back too.
  const x = await show({ ...f, certificate: { name: "x.pdf", accepted: false } }, event);
  assert.equal(x.view.total, 86469);
  assert.equal(x.act.do === "order" && x.act.due, 86469);
});

test("04c and 04d: monthly to a bigger or smaller package", async () => {
  const up = await show(facts({ today: "2028-03-16", sub: monthlySub({ package_code: "volunteer", price_cents: 3000 }) }), event, { billing: "monthly" });
  assert.equal(up.view.lead[0], "Event Command starts as soon as it's paid. You pay $53.07 today for the rest of this month, then $135.31 on the 1st.");
  assert.deepEqual(rows(up), ["Rest of March: Mar 16 through Mar 31, 2028 ($95 × 16/31) | $49.03", "Sales tax (Melissa, TX 8.25%) | $4.04", "Due today | $53.07", "Then each month from Apr 1, 2028 ($125 plus tax) | $135.31"]);
  const down = await show(facts({ today: "2028-03-20", sub: monthlySub() }), volunteer, { billing: "monthly" });
  assert.equal(down.view.lead[0], "Volunteer Command starts Apr 1, 2028, at your next charge: $32.48 a month ($30 plus sales tax). Event Command stays on through Mar 31, 2028. Nothing is refunded.");
  assert.deepEqual(down.view.ends, { title: "When Event Command ends on Mar 31, 2028", lines: ["You can't publish new visitor check-in.", "Your team uses 6 licenses and Volunteer Command includes 5, so you won't be able to add anyone new."] });
  assert.equal(down.view.button, "Switch on Apr 1, 2028");
});

test("04e: a bigger yearly package, the difference for the months left", async () => {
  const b = await show(facts({ today: "2027-10-20", sub: monthlySub({ billing: "yearly", price_cents: 100000, starts_on: "2027-07-01", paid_through: "2028-06-30", next_charge_on: null }) }), district);
  assert.deepEqual(rows(b), [
    "Competition Command for 8 months ($2,500 × 8/12) | $1,666.67",
    "Event Command for 8 months, already paid ($1,000 × 8/12) | − $666.67",
    "Difference | $1,000.00",
    "Sales tax (Melissa, TX 8.25%) | $82.50",
    "Due today | $1,082.50",
  ]);
});

test("04f: a smaller yearly package, with an event that needs the bigger one", async () => {
  const f = facts({
    orgName: "Lincoln Band Boosters", today: "2027-11-20", certificate: { name: "x.pdf", accepted: true }, team: 3,
    sub: monthlySub({ package_code: "district", billing: "yearly", price_cents: 250000, starts_on: "2027-08-01", paid_through: "2028-07-31", next_charge_on: null, card: { brand: "Visa", last4: "1881" } }),
    blocking: { id: "e1", name: "Spring Band Classic", ends_on: "2028-04-12", type: "band_contest", noun: "contest" },
  });
  const b = await show(f, event);
  assert.equal(b.view.when!.items[0].text, "Competition Command stays on through your Apr 12 contest. Event Command starts Apr 13, and we refund $375.00 that day for May, June, and July.");
  assert.equal(b.view.when!.items[1].text, "Event Command starts today. Spring Band Classic is canceled, and you get back the full $1,000.00 today for the 8 months left.");
  assert.equal(b.view.note, "You have Spring Band Classic on Apr 12, 2028, which Event Command doesn't include. Keep it and switch after, with $375.00 back for May, June, and July, or switch now and it's canceled, with the full $1,000.00 back.");
  assert.deepEqual(b.view.ends!.lines, ["You can't publish new band contests or choir festivals."]);
  assert.deepEqual(rows(b), ["Full difference, 8 months (($2,500 − $1,000) × 8/12) | $1,000.00", "After Spring Band Classic: May, June, and July ($1,500 × 3/12) | $375.00", "Sales tax (tax-exempt) | $0.00", "Back to Visa ending 1881 on Apr 13, 2028 | $375.00"]);
  assert.equal(b.view.button, "Switch on Apr 13, 2028");
  const now = await show(f, event, { when: "now" });
  assert.ok(now.view.confirm);
  assert.equal(now.act.do === "downgrade_now" && now.act.cancel?.id, "e1");
  assert.equal((await show({ ...f, blocking: null }, event)).view.when!.items.length, 2);
});

test("no ZIP yet, monthly off, and the package they have", async () => {
  const b = await show(facts({ zip: null }), event);
  assert.equal(b.view.missing, "Enter your billing ZIP");
  assert.equal((await show(facts({ monthlyOn: false }), event)).view.segments, null);
  const off = await show(facts({ taxOn: false, zip: null }), event);
  assert.equal(off.view.missing, null);
  assert.equal(off.view.zip, null);
  assert.deepEqual(rows(off), ["Event Command, yearly | $1,000.00", "Due today | $1,000.00"]);
  // Paying monthly already: the same package offers yearly.
  assert.equal((await show(facts({ today: "2028-03-20", sub: monthlySub() }), event, { billing: "monthly" })).view.title, "Switch Event Command to yearly");
});

test("what's set up to come next: kept off, and in the way of a bigger package", async () => {
  const f = facts({ today: "2028-03-20", sub: monthlySub(), next: { how: "monthly_change", name: "Volunteer Command", billing: "monthly", starts_on: "2028-04-01" } });
  const keep = keepView(f)!;
  assert.equal(keep.view.title, "Keep Event Command");
  assert.equal(keep.view.sub, "You're set to switch to Volunteer Command, monthly, on Apr 1, 2028.");
  const up = await show(f, district, { billing: "monthly" });
  assert.equal(up.view.missing, "Keep Event Command");
  assert.equal(keepView(facts()), null);
  // The next year is paid: nothing to buy.
  const paid = facts({ sub: monthlySub({ billing: "yearly" }), next: { how: "paid", name: "Event Command", billing: "yearly", starts_on: "2028-07-01" } });
  assert.equal(await packageView(paid, event, { billing: "yearly", when: null }, words, melissa(false)), null);
});
