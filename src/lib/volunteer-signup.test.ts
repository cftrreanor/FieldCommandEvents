// Run with: npm test. Sign-up's state on every page agrees with the database's volunteer_signup_is_open (blocker 2 of
// docs/design-reviews/2026-12-06-volunteer-setup-built-2.md): open from the day at its time (or the start of the day)
// in the event's time zone. The database side of the same cases is in supabase/tests/security_test.sql
// ("the page's rule and the database's agree").
import assert from "node:assert/strict";
import { test } from "node:test";
import { jobsBadge, signupBadge, signupClock, signupOpensLaterOn, signupState, signupWhen, type SignupWindow } from "./volunteer-signup.ts";

const ev = (over: Partial<SignupWindow>): SignupWindow => ({
  status: "published",
  timezone: "America/Chicago",
  volunteer_signup_open: true,
  volunteer_signup_opens_on: null,
  volunteer_signup_opens_at: null,
  ...over,
});

/** volunteer_signup_is_open, written out: published, switched on, and now (in the event's zone) at or after the day and time. */
function databaseSaysOpen(e: SignupWindow, now: Date) {
  if (e.status !== "published" || !e.volunteer_signup_open) return false;
  if (!e.volunteer_signup_opens_on) return true;
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: e.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  })
    .format(now)
    .replace(" ", "T");
  const opens = `${e.volunteer_signup_opens_on}T${(e.volunteer_signup_opens_at ?? "00:00:00").padEnd(8, ":00").slice(0, 8)}`;
  return local >= opens;
}

// Mon, Apr 19, 2027 at 6:59:30 PM Central (CDT, UTC-5).
const NOW = new Date("2027-04-19T23:59:30Z");

const cases: { name: string; e: SignupWindow; now?: Date; open: boolean }[] = [
  { name: "no day set", e: ev({}), open: true },
  { name: "today at 7:00 PM, 30 seconds before", e: ev({ volunteer_signup_opens_on: "2027-04-19", volunteer_signup_opens_at: "19:00:00" }), open: false },
  {
    name: "today at 7:00 PM, right at the time",
    e: ev({ volunteer_signup_opens_on: "2027-04-19", volunteer_signup_opens_at: "19:00:00" }),
    now: new Date("2027-04-20T00:00:00Z"),
    open: true,
  },
  { name: "today at 6:30 PM", e: ev({ volunteer_signup_opens_on: "2027-04-19", volunteer_signup_opens_at: "18:30" }), open: true },
  { name: "today with no time (the start of the day)", e: ev({ volunteer_signup_opens_on: "2027-04-19" }), open: true },
  { name: "today at midnight, written out", e: ev({ volunteer_signup_opens_on: "2027-04-19", volunteer_signup_opens_at: "00:00:00" }), open: true },
  { name: "tomorrow with no time", e: ev({ volunteer_signup_opens_on: "2027-04-20" }), open: false },
  { name: "yesterday at 11:00 PM", e: ev({ volunteer_signup_opens_on: "2027-04-18", volunteer_signup_opens_at: "23:00" }), open: true },
  {
    name: "another zone: 9:00 PM Eastern is already here at 6:59 PM Central",
    e: ev({ timezone: "America/New_York", volunteer_signup_opens_on: "2027-04-19", volunteer_signup_opens_at: "19:30" }),
    open: true,
  },
  {
    name: "the day the clocks change (Mar 14, 2027), 2:30 AM",
    e: ev({ volunteer_signup_opens_on: "2027-03-14", volunteer_signup_opens_at: "03:30" }),
    now: new Date("2027-03-14T08:20:00Z"),
    open: false,
  },
  { name: "switched off", e: ev({ volunteer_signup_open: false }), open: false },
  { name: "a draft", e: ev({ status: "draft" }), open: false },
];

for (const c of cases) {
  test(`the page and the database agree: ${c.name}`, () => {
    const now = c.now ?? NOW;
    assert.equal(databaseSaysOpen(c.e, now), c.open, "the database's rule");
    assert.equal(signupState(c.e, now) === "open", c.open, "the page's rule");
  });
}

test("a later opening says the day and the time", () => {
  const e = ev({ volunteer_signup_opens_on: "2027-04-19", volunteer_signup_opens_at: "19:00:00" });
  assert.equal(signupState(e, NOW), "later");
  assert.equal(signupOpensLaterOn(e, NOW), "2027-04-19");
  assert.equal(signupWhen(e, { zone: true }), "Mon, Apr 19 at 7:00 PM Central Time");
  assert.equal(signupWhen(e), "Mon, Apr 19 at 7:00 PM");
  assert.equal(signupWhen(e, { short: true }), "Apr 19 at 7:00 PM");
  assert.equal(signupWhen(ev({ volunteer_signup_opens_on: "2027-04-19" })), "Mon, Apr 19");
});

test("midnight is the start of the day, not a time", () => {
  assert.equal(signupClock("00:00:00"), null);
  assert.equal(signupClock(null), null);
  assert.equal(signupClock("19:05:00"), "19:05");
});

test("the badge says the time too", () => {
  const e = ev({ volunteer_signup_opens_on: "2099-04-19", volunteer_signup_opens_at: "19:00" });
  assert.match(signupBadge(e).text, /Apr 19 at 7:00 PM/);
});

test("Jobs and shifts says Event day on the event's days, in the event's own time zone", () => {
  const e = { status: "published", timezone: "America/Chicago", volunteer_signup_open: true, starts_on: "2027-10-17", ends_on: "2027-10-17" };
  // 11:30 PM Central on Oct 16 is already Oct 17 in UTC: still the day before, so not Event day yet.
  assert.equal(jobsBadge(e, new Date("2027-10-17T04:30:00Z"))?.text, "Sign-up open");
  assert.deepEqual(jobsBadge(e, new Date("2027-10-17T15:40:00Z")), { tone: "live", text: "Event day", line: "Today" });
  // 11:30 PM Central on Oct 17 (Oct 18 in UTC): still Event day.
  assert.equal(jobsBadge(e, new Date("2027-10-18T04:30:00Z"))?.text, "Event day");
  assert.equal(jobsBadge(e, new Date("2027-10-18T06:00:00Z"))?.text, "Sign-up open");
  assert.equal(jobsBadge({ ...e, status: "draft" }, new Date("2027-10-17T15:40:00Z")), null);
});
