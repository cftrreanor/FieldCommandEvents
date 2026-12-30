import assert from "node:assert/strict";
import { test } from "node:test";
import { doneWords, paidView, publishPayWords, switchedWords, type PaidFacts } from "./account-payment.ts";

const sub: PaidFacts["sub"] = { name: "Event Command", code: "event", billing: "yearly", status: "active", price_cents: 100000, starts_on: "2027-07-01", paid_through: "2028-06-30", next_charge_on: null, grace_until: null, ends_on: null, card: "Visa ending 4242" };
const base: PaidFacts = { today: "2026-12-15", free: "2027-06-30", sub, next: null, last: { cents: 108250, day: "2026-12-15", method: "card", covers_from: "2027-07-01", covers_through: "2028-06-30" }, taxed: true };

test("07b: paid while free says both, and never offers to cancel", () => {
  const v = paidView(base);
  assert.equal(v.badge.text, "Paid through Jun 30, 2028");
  assert.equal(v.lines[0], "Free through Jun 30, 2027, then your paid year runs Jul 1, 2027 through Jun 30, 2028.");
  assert.match(v.note!, /Renewal reminder Jun 1, 2028/);
  assert.ok(!v.actions.some((a) => a.label.startsWith("Cancel")));
});

test("09g: monthly saved for later", () => {
  const v = paidView({ ...base, last: null, taxed: false, sub: { ...sub, billing: "monthly", status: "scheduled", price_cents: 12500, paid_through: null } });
  assert.equal(v.badge.text, "Free through Jun 30, 2027");
  assert.equal(v.lines[0], "Monthly. First charge $125 on Jul 1, 2027, then the 1st of each month. Charged each month until you cancel.");
  assert.deepEqual(v.actions.map((a) => a.label), ["Change payment setup", "Cancel payment setup"]);
});

test("09b: a yearly card saved for later", () => {
  const v = paidView({ ...base, last: null, sub: { ...sub, status: "scheduled", paid_through: null } });
  assert.deepEqual(v.rows.map((r) => [r.label, r.value]), [["Covers", "Jul 1, 2027 through Jun 30, 2028"], ["Renew by", "Jun 30, 2028"], ["Card", "Visa ending 4242"]]);
  assert.match(v.lines[0], /plus any sales tax charged Jul 1, 2027/);
});

test("09h: monthly running, and a smaller package next", () => {
  const monthly: PaidFacts = { ...base, today: "2028-04-01", free: null, last: { cents: 13531, day: "2028-04-01", method: "card", covers_from: "2028-04-01", covers_through: "2028-04-30" }, sub: { ...sub, billing: "monthly", price_cents: 12500, paid_through: "2028-04-30", next_charge_on: "2028-05-01" } };
  assert.deepEqual(paidView(monthly).rows.map((r) => r.value), ["$135.31 on Apr 1, 2028", "$135.31 on May 1, 2028", "Visa ending 4242"]);
  const v = paidView({ ...monthly, next: { how: "monthly_change", name: "Schedule Command", billing: "monthly", price_cents: 5000, starts_on: "2028-05-01", card: null } });
  assert.equal(v.next, "Switches to Schedule Command, $50 plus any sales tax a month, on May 1, 2028.");
  assert.deepEqual(v.actions, [{ label: "Keep Event Command", href: "/dashboard/order?keep=1" }]);
});

test("09e: a year about to end asks for the renewal; one already renewed doesn't", () => {
  const v = paidView({ ...base, today: "2028-06-05", free: null });
  assert.equal(v.badge.text, "Ends Jun 30, 2028");
  assert.deepEqual(v.actions, [{ label: "Renew Event Command", href: "/dashboard/order?package=event&billing=yearly", main: true }]);
  const paid = paidView({ ...base, today: "2028-06-05", free: null, next: { how: "paid", name: "Event Command", billing: "yearly", price_cents: 100000, starts_on: "2028-07-01", card: null } });
  assert.deepEqual(paid.actions, []);
  assert.equal(paid.badge.text, "Paid through Jun 30, 2028");
});

test("09l and 09m: canceled, and a failed charge", () => {
  const c = paidView({ ...base, today: "2028-03-20", free: null, sub: { ...sub, billing: "monthly", status: "canceled", ends_on: "2028-03-31" } });
  assert.equal(c.badge.text, "Canceled, ends Mar 31, 2028");
  assert.deepEqual(c.actions.map((a) => a.label), ["Restart monthly", "Pay yearly instead"]);
  const p = paidView({ ...base, today: "2028-04-02", free: null, sub: { ...sub, status: "past_due", grace_until: "2028-04-14" } });
  assert.match(p.lines[0], /isn't paid by Apr 14, 2028, your account moves to Free/);
});

test("back from paying", () => {
  const o = { kind: "yearly", mode: "checkout", status: "done", name: "Event Command", starts_on: "2027-07-01", today: "2026-12-15", follows: false, payment: { cents: 108250, day: "2026-12-15" } } as const;
  assert.deepEqual([doneWords(o).title, doneWords(o).text], ["Event Command is on", "Paid $1,082.50 on Dec 15, 2026. We emailed your receipt."]);
  assert.equal(doneWords({ ...o, kind: "monthly", mode: "save_card", payment: null }).title, "Card saved. Event Command is on monthly.");
  assert.equal(doneWords({ ...o, kind: "pass", name: "Band contest pass" }).title, "Band contest pass added");
  assert.equal(doneWords({ ...o, status: "open" }).wait, true);
  assert.match(switchedWords("back")!.text, /refunding the difference/);
  assert.equal(switchedWords("else"), null);
});

test("08a: a pass or a package at Publish", () => {
  const p = { pass: "band contest pass", packages: ["Competition Command"], isHost: true, hostName: "Dana Whitfield" };
  assert.deepEqual(publishPayWords(p, { event: "Westfield Band Invitational", types: "band contests", now: "Free", included: false }), {
    title: "Band contests aren't in Free",
    text: "To publish Westfield Band Invitational, get a band contest pass for this event, or Competition Command.",
  });
  assert.equal(publishPayWords({ ...p, pass: null }, { event: "X", types: "meetings", now: "Free", included: true }).text, "To publish X, get Competition Command.");
});
