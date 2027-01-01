import assert from "node:assert/strict";
import { test } from "node:test";
import { cancelView, type CancelFacts, type Offer } from "./cancel-words.ts";

const offer: Offer = { kind: "monthly", rule: "monthly_unused", cents: 12500, tax: 1031, months: null, ends_on: null, published: null, to_come: null, month_from: "2028-01-01", not_started: false, full_through: null, method: "card", card_brand: "visa", card_last4: "4242", cards: 1 };
const facts: CancelFacts = { org: "Westfield PTO", name: "Event Command", billing: "monthly", ends: ["You can't publish new meetings."], free: null, charge: 13531, exempt: false };

test("09j: an unused month comes back, and the button says how much", () => {
  const v = cancelView(offer, facts);
  assert.equal(v.go, "Cancel and get $135.31 back");
  assert.deepEqual(v.rows.map((r) => r.value), ["$125.00", "$10.31", "$135.31"]);
  assert.equal(v.ends?.title, "Event Command ends today, and Westfield PTO moves to Free:");
  assert.deepEqual(v.seen, { cents: 12500, tax: 1031, ends_on: null });
});

test("09k: a used month names the event, and stays on", () => {
  const v = cancelView({ ...offer, rule: null, cents: 0, tax: 0, ends_on: "2028-03-31", published: { name: "Spring Carnival", day: "2028-03-05" } }, facts);
  assert.deepEqual(v.text, ["You published Spring Carnival on Mar 5, 2028, so this month's $135.31 isn't refunded."]);
  assert.equal(v.ends?.title, "Event Command stays on through Mar 31, 2028, with no more charges. After that:");
  assert.deepEqual([v.go, v.rows], ["Cancel monthly", []]);
  assert.match(cancelView({ ...offer, rule: null, cents: 0, tax: 0, ends_on: "2028-03-31", to_come: { name: "Spring Carnival", day: "2028-04-20" } }, facts).text[0], /^Spring Carnival on Apr 20, 2028 is still to come/);
});

test("09o: a year in full, before it starts, and by the months left", () => {
  const y = { ...facts, billing: "yearly" } as const;
  const full = cancelView({ ...offer, kind: "yearly", rule: "full", cents: 100000, tax: 8250, full_through: "2027-07-30" }, y);
  assert.equal(full.line, "Full refund through Jul 30, 2027, if you don't publish an event under Event Command.");
  assert.equal(full.rows.at(-1)?.value, "$1,082.50");
  const early = cancelView({ ...offer, kind: "yearly", rule: "full", not_started: true, cents: 100000, tax: 0 }, { ...y, free: "2027-07-31" });
  assert.equal(early.ends?.title, "Event Command won't start. Westfield PTO's free period carries on through Jul 31, 2027.");
  const part = cancelView({ ...offer, kind: "yearly", rule: "prorated", months: 7, cents: 58333, tax: 4812, ends_on: "2027-11-30", to_come: { name: "Fall Fair", day: "2027-11-12" } }, y);
  assert.deepEqual(part.text, ["Fall Fair on Nov 12, 2027 needs Event Command, so you get back the 7 whole months left after it."]);
  assert.equal(part.ends?.title, "Event Command stays on through Nov 30, 2027. After that:");
  assert.equal(part.rows[0].label, "Event Command, 7 months left");
  assert.equal(cancelView({ ...offer, kind: "yearly", rule: "prorated", months: 1, cents: 8333, tax: 0 }, y).text[0], "You get back the 1 whole month left in your year.");
});

test("a pass, next year, and a charge that never went through", () => {
  const p = cancelView({ ...offer, kind: "pass", rule: "full", cents: 15000, tax: 1238 }, { ...facts, name: "Band contest pass", event: "Westfield Band Invitational" });
  assert.deepEqual([p.target, p.rows.at(-1)?.value, p.text[0]], ["pass", "$162.38", "The pass is removed. To publish Westfield Band Invitational later, you'd need a new pass."]);
  assert.match(cancelView({ ...offer, kind: "next", rule: "full" }, { ...facts, through: "2028-06-30" }).text[0], /What you have now stays on through Jun 30, 2028/);
  const u = cancelView({ ...offer, kind: "unpaid", rule: null, cents: 0, tax: 0 }, facts);
  assert.match(u.text[0], /nothing is owed/);
  assert.equal(cancelView({ ...offer, kind: "unpaid", rule: null, cents: 0, tax: 0, ends_on: "2028-04-14" }, facts).ends?.title, "Event Command stays on through Apr 14, 2028, with no more charges. After that:");
  assert.deepEqual(u.rows, []);
});

test("tax-exempt says so, and two cards aren't called one", () => {
  const v = cancelView({ ...offer, tax: 0, cards: 2 }, { ...facts, exempt: true });
  assert.deepEqual(v.rows.map((r) => r.label), ["Event Command, this month", "Sales tax (tax-exempt)", "Back to the cards that paid"]);
});
