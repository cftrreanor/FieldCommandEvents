// Run with: npm test. The dates the sign-up pages and emails print must be the day the daily clean-up deletes the
// details (today > last day + N, in the event's time zone: supabase/migrations/20270308000000_trust_signals.sql).
import assert from "node:assert/strict";
import { test } from "node:test";
import { deletedOn, directorDeletedOn, doorDays, possessive, volunteerKeptLine } from "./trust.ts";

test("volunteers: an event ending Sat, Apr 24 is deleted May 5 (10 days kept, deleted the day after)", () => {
  assert.equal(deletedOn("2027-04-24", 10), "May 5, 2027");
});

test("school visits and conferences: 30 days kept, across a month and a year end", () => {
  assert.equal(deletedOn("2027-03-12", 30), "April 12, 2027");
  assert.equal(deletedOn("2027-12-15", 30), "January 15, 2028");
});

test("directors: 2 years, or 30 days when they asked", () => {
  assert.equal(directorDeletedOn("2027-10-23", false), "October 24, 2029");
  assert.equal(directorDeletedOn("2027-10-23", true), "November 23, 2027");
});

test("door staff's days run from the day before", () => {
  assert.equal(doorDays("2027-03-12", "2027-03-12"), "March 11 and 12");
  assert.equal(doorDays("2027-04-01", "2027-04-01"), "March 31 and April 1");
  assert.equal(doorDays("2027-03-12", "2027-03-13"), "March 11 to 13");
});

test("a group's name ending in s takes only an apostrophe", () => {
  assert.equal(possessive("Oak Hill PTO"), "Oak Hill PTO's");
  assert.equal(possessive("Lone Star Band Boosters"), "Lone Star Band Boosters'");
});

test("an under-18's permission is named as kept", () => {
  const line = volunteerKeptLine({ lastDay: "2027-04-24", organizer: "Oak Hill PTO", keepsHistory: false, minors: ["Riley"] });
  assert.equal(line, "Your details are kept for 10 days after the event ends, then deleted on May 5, 2027. The permission you gave for Riley is kept as a record.");
});

test("a director's 2-year date follows Postgres for Feb 29", () => {
  assert.equal(directorDeletedOn("2028-02-29", false), "March 1, 2030");
  assert.equal(directorDeletedOn("2027-10-23", false), "October 24, 2029");
});
