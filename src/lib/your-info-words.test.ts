// Run with: npm test. "How we handle your info" for one event (design review 2026-12-18-your-info-by-event): the
// answers come from the event's rules, with the same dates as the sign-up pages and emails.
import assert from "node:assert/strict";
import { test } from "node:test";
import { eventView, infoHref, roleForEvent, roleForKind } from "./your-info-words.ts";

const party = {
  role: "signup" as const,
  organizer: "Oak Hill PTO",
  lastDay: "2027-02-12",
  keepsHistory: true,
  hasShifts: true,
  hasItems: true,
  minors: false,
  dailyList: false,
};

test("a class party with volunteer history: phone and sign-ups go on the date, the group keeps the rest", () => {
  const v = eventView(party);
  const deleted = v.answers.find((a) => a.label === "When it's deleted")!;
  assert.equal(deleted.strong, "February 23, 2027");
  assert.match(deleted.text, /^Your phone and sign-ups are kept 10 days after the event ends, then deleted on \{date\}, or the day you cancel everything\. Oak Hill PTO keeps/);
  assert.match(deleted.text, /then deleted on \{date\}, or the day you cancel everything\./);
  assert.equal(v.promise, "No account, no ads, and we never sell your info");
  assert.equal(v.askWho, "Oak Hill PTO");
});

test("under-18s and a daily list add their sentences only when the event has them", () => {
  const plain = eventView(party).answers.map((a) => a.text).join(" ");
  assert.doesNotMatch(plain, /under 18|daily list/);
  const more = eventView({ ...party, minors: true, dailyList: true }).answers.map((a) => a.text).join(" ");
  assert.match(more, /permanent record/);
  assert.match(more, /daily list of sign-ups/);
});

test("a school visit: door staff's days and the date 30 days after", () => {
  const v = eventView({ role: "visit", organizer: "Oak Hill Elementary", startsOn: "2027-03-12", endsOn: "2027-03-12" });
  assert.match(v.answers[1].text, /door staff on March 11 and 12\./);
  assert.equal(v.answers[2].strong, "April 12, 2027");
});

test("directors are told No password, not No account", () => {
  const v = eventView({ role: "band", organizer: "Lone Star Band Boosters", lastDay: "2027-10-23", word: "contest" });
  assert.equal(v.promise, "No password, no ads, and we never sell your info");
  assert.equal(v.answers[2].strong, "October 24, 2029");
});

test("weekly meeting hours have no single date", () => {
  const v = eventView({ role: "booking", organizer: null, teacher: "Ms. Rivera", shared: false, conference: false, weekly: true, endsOn: "2027-05-01" });
  assert.equal(v.answers[2].strong, undefined);
  assert.equal(v.askWho, "Ms. Rivera");
});

test("each kind's link goes to its own answers", () => {
  assert.equal(roleForKind("school_visit"), "visit");
  assert.equal(roleForKind("meeting"), "booking");
  assert.equal(roleForKind("band_contest"), "band");
  assert.equal(roleForKind("fair"), "signup");
  assert.equal(infoHref("room-12-party", "signup", "https://x.test"), "https://x.test/your-info?from=room-12-party&as=signup");
  assert.equal(infoHref(null, "signup"), "/your-info");
});

test("a link's role is used only when the event's kind can have it", () => {
  assert.equal(roleForEvent("volunteer", "booking"), "signup");
  assert.equal(roleForEvent("volunteer", "visit"), "signup");
  assert.equal(roleForEvent("conference", "signup"), "booking");
  assert.equal(roleForEvent("school_visit", "visit"), "visit");
  assert.equal(roleForEvent("band_contest", "signup"), "signup");
  assert.equal(roleForEvent("band_contest", "band"), "band");
  // A band contest's main page has bands and volunteers: the full page.
  assert.equal(roleForEvent("band_contest", null), null);
  assert.equal(roleForEvent("meeting", undefined), "booking");
});
