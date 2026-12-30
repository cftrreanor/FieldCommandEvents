import assert from "node:assert/strict";
import { test } from "node:test";
import { receiptWords, renewalReminder, type Receipt } from "./receipt-words.ts";

const base: Receipt = {
  item: "yearly", name: "Event Command", teacher: false, org: "Westfield PTO", amount_cents: 100000, tax_cents: 8250, method: "card", card: "Visa ending 4242", paid_on: "2026-12-15",
  covers_from: "2027-07-01", covers_through: "2028-06-30", free_until: "2027-06-30", event: null, counted: null, next: null, switchBy: null,
};

test("10a: a year paid during a free period", () => {
  const r = receiptWords(base);
  assert.equal(r.heading, "Event Command is on");
  assert.deepEqual(r.rows.map((x) => x.detail), [
    "Event Command, yearly",
    "Free through Jun 30, 2027, then Jul 1, 2027 through Jun 30, 2028",
    "$1,082.50 by card on Dec 15, 2026 ($1,000.00 plus $82.50 sales tax)",
    "Visa ending 4242",
    "Paid through Jun 30, 2028 · Renewal reminder Jun 1, 2028",
  ]);
  assert.deepEqual(r.after, ["Yearly is paid once and never renews on its own."]);
  assert.equal(renewalReminder("2028-07-31"), "2028-07-01");
});

test("10e: a month, with the days a switch still counts it", () => {
  const r = receiptWords({ ...base, item: "monthly", amount_cents: 12500, tax_cents: 1031, paid_on: "2028-04-01", covers_from: "2028-04-01", covers_through: "2028-04-30", free_until: null, next: { day: "2028-05-01", cents: 13531 }, switchBy: "Apr 3, 2028 at 11:59 PM Central Time" });
  assert.equal(r.heading, "$135.31 charged for April");
  assert.equal(r.rows.at(-1)!.detail, "$135.31 on May 1, 2028");
  assert.equal(r.after[0], "Switch to yearly by Apr 3, 2028 at 11:59 PM Central Time and this $135.31 counts toward it.");
  assert.equal(receiptWords({ ...base, item: "monthly", covers_from: "2028-04-15", covers_through: "2028-05-14" }).heading, "$1,082.50 charged for Apr 15, 2028 through May 14, 2028");
});

test("a pass, a year paid early, and a switch", () => {
  const pass = receiptWords({ ...base, item: "pass", name: "Band contest pass", event: "Westfield Band Invitational", covers_from: null, covers_through: null, free_until: null });
  assert.equal(pass.heading, "Your band contest pass is ready");
  assert.equal(pass.rows[0].detail, "Band contest pass for Westfield Band Invitational");
  assert.equal(pass.after.length, 0);
  assert.equal(receiptWords({ ...base, free_until: null }).heading, "Your next year of Event Command is paid");
  const sw = receiptWords({ ...base, item: "switch", paid_on: "2028-04-02", covers_from: "2028-04-01", covers_through: "2029-03-31", free_until: null, counted: { cents: 13531, month: "April" } });
  assert.ok(sw.rows.some((x) => x.title === "Already paid for April" && x.detail === "$135.31, counted toward your year"));
});
