import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonths, afterEvent, coveredWords, eachMonthOn, monthsLeft, prorationTime, schoolEmailProblem, situationFor, yearThrough, type CurrentSub, type OrderPackage } from "./order.ts";

const pkg = (code: string, y: number, m: number, extra = {}): OrderPackage => ({ code, name: code, price_year_cents: y, price_month_cents: m, teacher_year_cents: null, teacher_month_cents: null, ...extra });
const volunteer = pkg("volunteer", 24000, 3000);
const event = pkg("event", 100000, 12500);
const competition = pkg("district", 250000, 31500);
const sub = (o: Partial<CurrentSub>): CurrentSub => ({ package_code: "event", rate: "standard", billing: "monthly", status: "active", price_cents: 12500, starts_on: "2028-01-01", paid_through: null, next_charge_on: null, ends_on: null, ...o });
const base = { rate: "standard" as const, freeUntil: null, lastCharge: null };

test("the mock-ups' dates: a year after the pilot, and what it covers", () => {
  const s = situationFor({ ...base, pkg: event, billing: "yearly", sub: null, freeUntil: "2027-06-30", today: "2026-12-15" });
  assert.deepEqual(s, { kind: "order", start: "2027-07-01", later: "free", setup: false });
  assert.equal(yearThrough("2027-07-01"), "2028-06-30");
  assert.equal(coveredWords("2026-12-15", "2028-06-30"), "more than 18 months");
  assert.equal(coveredWords("2027-04-01", "2028-07-31"), "16 months");
});

test("no free period: it starts today, and so does a year after a failed card", () => {
  assert.deepEqual(situationFor({ ...base, pkg: event, billing: "monthly", sub: null, freeUntil: "2026-12-14", today: "2026-12-15" }), { kind: "order", start: "2026-12-15", later: null, setup: false });
  assert.deepEqual(situationFor({ ...base, pkg: event, billing: "yearly", sub: sub({ status: "past_due" }), today: "2028-04-05" }), { kind: "order", start: "2028-04-05", later: null, setup: false });
});

test("a card saved for later can be set up again; not while its charge is on the way", () => {
  const saved = sub({ status: "scheduled", billing: "yearly", starts_on: "2027-07-01" });
  assert.equal(situationFor({ ...base, pkg: volunteer, billing: "monthly", sub: saved, freeUntil: "2027-06-30", today: "2027-03-01" }).kind, "order");
  assert.equal(situationFor({ ...base, pkg: volunteer, billing: "monthly", sub: saved, freeUntil: "2027-06-30", today: "2027-07-01" }).kind, "same");
});

test("monthly to yearly: two days after the charge it counts, then the year follows the paid month", () => {
  const s = sub({ next_charge_on: "2028-05-01", paid_through: "2028-04-30" });
  const lastCharge = { id: "p", day: "2028-04-01", covers_from: "2028-04-01", amount_cents: 12500, tax_cents: 1031 };
  const inside = situationFor({ ...base, pkg: event, billing: "yearly", sub: s, today: "2028-04-03", lastCharge });
  assert.equal(inside.kind, "to_yearly_window");
  assert.equal(inside.kind === "to_yearly_window" && inside.lastDay, "2028-04-03");
  assert.deepEqual(situationFor({ ...base, pkg: event, billing: "yearly", sub: s, today: "2028-04-04", lastCharge }), { kind: "to_yearly", start: "2028-05-01" });
  // Another package never counts the charge for this one.
  assert.equal(situationFor({ ...base, pkg: competition, billing: "yearly", sub: s, today: "2028-04-02", lastCharge }).kind, "to_yearly");
});

test("monthly switches: bigger now, smaller at the next charge", () => {
  const s = sub({ next_charge_on: "2028-04-01", paid_through: "2028-03-31" });
  assert.deepEqual(situationFor({ ...base, pkg: competition, billing: "monthly", sub: s, today: "2028-03-16" }), { kind: "monthly_upgrade" });
  assert.deepEqual(situationFor({ ...base, pkg: volunteer, billing: "monthly", sub: s, today: "2028-03-20" }), { kind: "monthly_downgrade", start: "2028-04-01" });
  assert.equal(situationFor({ ...base, pkg: event, billing: "monthly", sub: s, today: "2028-03-20" }).kind, "same");
});

test("yearly: the difference for the whole months left (04e, 04f)", () => {
  const up = situationFor({ ...base, pkg: competition, billing: "yearly", sub: sub({ billing: "yearly", price_cents: 100000, starts_on: "2027-07-01", paid_through: "2028-06-30" }), today: "2027-10-20" });
  assert.deepEqual(up, { kind: "yearly_upgrade", months: 8, differenceCents: 100000, through: "2028-06-30" });
  const lincoln = sub({ package_code: "district", billing: "yearly", price_cents: 250000, starts_on: "2027-08-01", paid_through: "2028-07-31" });
  assert.deepEqual(situationFor({ ...base, pkg: event, billing: "yearly", sub: lincoln, today: "2027-11-20" }), { kind: "yearly_downgrade", months: 8, differenceCents: 100000, through: "2028-07-31" });
  assert.deepEqual(afterEvent({ fromCents: 250000, toCents: 100000, eventEnds: "2028-04-12", through: "2028-07-31" }), { start: "2028-04-13", months: 3, cents: 37500, names: ["May", "June", "July"] });
  // Before the paid year starts, all 12 months are left.
  assert.equal(monthsLeft("2027-07-01", "2028-06-30"), 12);
  assert.equal(situationFor({ ...base, pkg: event, billing: "yearly", sub: sub({ billing: "yearly", price_cents: 100000, paid_through: "2028-06-30" }), today: "2028-06-02" }).kind, "order");
});

test("a canceled month: whatever comes next starts after it", () => {
  assert.deepEqual(situationFor({ ...base, pkg: volunteer, billing: "monthly", sub: sub({ status: "canceled", ends_on: "2028-03-31" }), today: "2028-03-20" }), { kind: "order", start: "2028-04-01", later: "follow", setup: false });
});

test("teacher rate, and a package without a price", () => {
  const schedule = pkg("schedule", 6000, 700, { teacher_year_cents: 4800, teacher_month_cents: 600 });
  const s = situationFor({ ...base, rate: "teacher", pkg: schedule, billing: "yearly", sub: sub({ package_code: "schedule", rate: "teacher", price_cents: 600, next_charge_on: "2028-05-01" }), today: "2028-04-20" });
  assert.equal(s.kind, "to_yearly");
  assert.equal(situationFor({ ...base, pkg: { ...event, price_month_cents: null }, billing: "monthly", sub: null, today: "2028-04-20" }).kind, "none");
});

test("month ends, and each month's day", () => {
  assert.equal(addMonths("2028-01-31", 1), "2028-02-29");
  assert.equal(eachMonthOn("2027-07-01"), "the 1st of each month");
  assert.equal(eachMonthOn("2027-07-22"), "the 22nd of each month");
  assert.equal(eachMonthOn("2027-07-31"), "the 31st of each month (the last day in shorter months)");
});

test("the part-month switch counts whole days, never from later than now", () => {
  const end = 1_000_000_000;
  assert.equal(prorationTime(end, 16, end - 15.5 * 86400), end - 16 * 86400);
  assert.equal(prorationTime(end, 16, end - 16.3 * 86400), end - 16.3 * 86400);
});

test("school email", () => {
  assert.match(schoolEmailProblem("elena.alvarez@gmail.com")!, /personal email/);
  assert.equal(schoolEmailProblem("ealvarez@cedarisd.org"), null);
  assert.ok(schoolEmailProblem("nope"));
});
