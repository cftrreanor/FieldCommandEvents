// Run with: npm test (node's built-in test runner; Node strips the types).
// The Today card, Your meetings line, and booking badge on a published conference or meetings event's page
// (spec docs/design-specs/2026-12-10-setup-shared-fixes.md, section 2.4, as round 3 overrides it).
import assert from "node:assert/strict";
import { test } from "node:test";
import { bookingState, detailsDeleted, isMeetingDay, meetingsLine, sharedWeeklyHours, todayCard, type CardBooking } from "./today-card.ts";

const TZ = "America/Chicago";
// The spec's sample (section 12, L1): Wed, Jan 20, 2027; 20-minute meetings, 10 between; 6 times; 4 booked, 2 open.
const DAY = { startsOn: "2027-01-20", endsOn: "2027-01-20", weekly: false };
// Central Standard Time is UTC−6.
const at = (date: string, time: string) => new Date(`${date}T${time}:00-06:00`).toISOString();
const book = (id: string, time: string, who: string, how: string | null, outcome: CardBooking["outcome"] = null, date = "2027-01-20"): CardBooking => ({
  id,
  startsAt: at(date, time),
  who,
  how,
  outcome,
});
const BOOKED = [book("a", "08:30", "Ava Lopez", "In person"), book("m", "09:00", "Minh Nguyen", "Video"), book("j", "11:00", "Jacob Reyes", "Phone call"), book("e", "11:30", "Ella Brooks", "Video")];
const card = (now: string, bookings = BOOKED, open: number | null = 2, days = DAY) => todayCard({ bookings, minutes: 20, gap: 10, now, timeZone: TZ, days, open });

test("a meeting under way: Now, Next, and the live counts", () => {
  assert.deepEqual(card(at("2027-01-20", "09:10")), {
    now: { id: "m", time: "9:00 AM", who: "Minh Nguyen", how: "Video" },
    next: { id: "j", time: "11:00 AM", who: "Jacob Reyes", how: "Phone call" },
    count: "4 booked today · 2 open times",
    main: "run",
  });
});

test("under way and already marked: Met or No-show beside Now", () => {
  const marked = BOOKED.map((b) => (b.id === "m" ? { ...b, outcome: "met" as const } : b));
  assert.equal(card(at("2027-01-20", "09:10"), marked)?.now?.mark, "Met");
  const noShow = BOOKED.map((b) => (b.id === "m" ? { ...b, outcome: "no_show" as const } : b));
  assert.equal(card(at("2027-01-20", "09:10"), noShow)?.now?.mark, "No-show");
});

test("a meeting stays Now until the next time could start (R18), then it's between meetings", () => {
  // 9:00 meeting, 20 minutes plus 10 between: Now through 9:29.
  assert.equal(card(at("2027-01-20", "09:25"))?.now?.id, "m");
  const between = card(at("2027-01-20", "09:40"), BOOKED, 1);
  assert.equal(between?.now, undefined);
  assert.equal(between?.next?.id, "j");
  assert.equal(between?.count, "4 booked today · 1 open time");
  assert.equal(between?.main, "run");
});

test("before the first meeting: Next only", () => {
  const c = card(at("2027-01-20", "07:00"));
  assert.equal(c?.now, undefined);
  assert.equal(c?.next?.id, "a");
});

test("after the last meeting, all marked: done, with the outline See today's meetings", () => {
  const all = BOOKED.map((b, i) => ({ ...b, outcome: i === 2 ? ("no_show" as const) : ("met" as const) }));
  assert.deepEqual(card(at("2027-01-20", "12:30"), all), { count: "Today's meetings are done · 3 met, 1 no-show", main: "see" });
});

test("after the last meeting with one not marked: asks about it (owner S9)", () => {
  const some = BOOKED.map((b) => ({ ...b, outcome: b.id === "j" ? null : b.id === "a" ? ("no_show" as const) : ("met" as const) }));
  assert.deepEqual(card(at("2027-01-20", "12:30"), some), {
    count: "Today's meetings are over · 2 met, 1 no-show",
    main: "unmarked",
    ask: "Did Jacob Reyes come to the 11:00 AM meeting?",
  });
});

test("after the last meeting before the outcomes update: done, without counts", () => {
  const unknown = BOOKED.map((b) => ({ ...b, outcome: undefined }));
  assert.deepEqual(card(at("2027-01-20", "12:30"), unknown), { count: "Today's meetings are done", main: "see" });
});

test("nobody booked today: the quiet card with the open times", () => {
  assert.deepEqual(card(at("2027-01-20", "09:20"), [], 6), { count: "No one has booked today · 6 open times", main: "quiet" });
});

test("not a meeting day: no card (before the day, and after it)", () => {
  assert.equal(card(at("2027-01-19", "09:00")), null);
  assert.equal(card(at("2027-01-21", "09:00")), null);
});

test("time zone boundary: the event's own day, not UTC's", () => {
  // 11:30 PM Central on Jan 19 is already Jan 20 in UTC: not the meeting day yet.
  assert.equal(card(at("2027-01-19", "23:30")), null);
  // 11:30 PM Central on Jan 20 is Jan 21 in UTC: still the meeting day (everything's over).
  assert.equal(card(at("2027-01-20", "23:30"), BOOKED.map((b) => ({ ...b, outcome: "met" as const })))?.main, "see");
  // A late meeting at 11:00 PM Central counts today, though it's tomorrow in UTC.
  const late = [book("x", "23:00", "Late Person", null)];
  assert.equal(card(at("2027-01-20", "22:00"), late)?.next?.time, "11:00 PM");
});

test("weekly (R2): every day of its range is a meeting day, with no open-times count", () => {
  const WEEK = { startsOn: "2027-01-04", endsOn: "2027-05-26", weekly: true };
  // Monday, Jan 11: Ava 2:00 and Ella 2:30 today; Ben next Wednesday.
  const week = [
    book("a", "14:00", "Ava Lopez", "In person", null, "2027-01-11"),
    book("e", "14:30", "Ella Brooks", "Video", null, "2027-01-11"),
    book("b", "14:00", "Ben Ito", "Video", null, "2027-01-13"),
  ];
  const c = todayCard({ bookings: week, minutes: 30, gap: 0, now: at("2027-01-11", "14:10"), timeZone: TZ, days: WEEK, open: null });
  assert.deepEqual(c, {
    now: { id: "a", time: "2:00 PM", who: "Ava Lopez", how: "In person" },
    next: { id: "e", time: "2:30 PM", who: "Ella Brooks", how: "Video" },
    count: "2 booked today",
    main: "run",
  });
  // A Tuesday with no hours, and a day off: still event day, as today (issue 449).
  assert.deepEqual(todayCard({ bookings: week, minutes: 30, gap: 0, now: at("2027-01-12", "10:00"), timeZone: TZ, days: WEEK, open: null }), {
    count: "No one has booked today",
    main: "quiet",
  });
  assert.equal(isMeetingDay("2027-01-18", WEEK), true);
  assert.equal(isMeetingDay("2027-01-03", WEEK), false);
  assert.equal(isMeetingDay("2027-05-27", WEEK), false);
});

test("Your meetings line: before, on, and after the day", () => {
  const before = { bookings: BOOKED, booked: 4, open: 2, now: at("2027-01-18", "09:00"), timeZone: TZ, days: DAY };
  assert.deepEqual(meetingsLine(before), { line: "4 booked · 2 open times" });
  assert.deepEqual(meetingsLine({ ...before, bookings: [], booked: 0, open: 6 }), { line: "No one has booked yet · 6 open times" });
  assert.deepEqual(meetingsLine({ ...before, now: at("2027-01-20", "09:00") }), { line: "4 booked" });
  assert.deepEqual(meetingsLine({ ...before, bookings: [], booked: 0, now: at("2027-01-20", "09:00") }), { line: "No one has booked" });
  const after = BOOKED.map((b, i) => ({ ...b, outcome: i === 2 ? ("no_show" as const) : ("met" as const) }));
  assert.deepEqual(meetingsLine({ ...before, bookings: after, now: at("2027-01-21", "09:00") }), { line: "4 meetings · 3 met, 1 no-show" });
  assert.deepEqual(meetingsLine({ ...before, bookings: [], booked: 0, now: at("2027-01-21", "09:00") }), { line: "No meetings were booked" });
  // purge_conference_bookings: deleted once the last day is more than 30 days past.
  assert.deepEqual(meetingsLine({ ...before, bookings: [], booked: 0, now: at("2027-02-20", "09:00") }), { line: "Details deleted 30 days after the event" });
  assert.equal(detailsDeleted("2027-02-19", "2027-01-20"), false);
  assert.equal(detailsDeleted("2027-02-20", "2027-01-20"), true);
});

test("Your meetings line, weekly: Next before the first day, Next after today on a meeting day", () => {
  const WEEK = { startsOn: "2027-01-04", endsOn: "2027-05-26", weekly: true };
  const week = [book("a", "14:00", "Ava Lopez", null, null, "2027-01-04"), book("b", "14:00", "Ben Ito", null, null, "2027-01-11")];
  const base = { bookings: week, booked: 2, open: null, timeZone: TZ, days: WEEK };
  assert.deepEqual(meetingsLine({ ...base, now: at("2026-12-28", "09:00") }), { line: "2 booked", next: "Next: Mon, Jan 4, 2027 · 2:00 PM · Ava Lopez" });
  assert.deepEqual(meetingsLine({ ...base, now: at("2027-01-04", "15:00") }), { line: "2 booked", next: "Next after today: Mon, Jan 11" });
});

test("booking badge: open, fully booked (one day), and closed once the last day has passed", () => {
  assert.equal(bookingState({ today: "2027-01-18", endsOn: "2027-01-20", total: 6, open: 2 }), "open");
  assert.equal(bookingState({ today: "2027-01-18", endsOn: "2027-01-20", total: 6, open: 0 }), "full");
  assert.equal(bookingState({ today: "2027-01-18", endsOn: "2027-05-26", total: null, open: null }), "open");
  assert.equal(bookingState({ today: "2027-01-21", endsOn: "2027-01-20", total: 6, open: 2 }), "closed");
});

test("weekly hours in one line when the days share them", () => {
  assert.equal(
    sharedWeeklyHours([
      { day: 3, start: "14:00", end: "15:30" },
      { day: 1, start: "14:00", end: "15:30" },
    ]),
    "Mondays and Wednesdays, 2:00 PM – 3:30 PM",
  );
  assert.equal(
    sharedWeeklyHours([
      { day: 1, start: "14:00", end: "15:30" },
      { day: 3, start: "14:00", end: "15:30" },
      { day: 5, start: "14:00", end: "15:30" },
    ]),
    "Mondays, Wednesdays, and Fridays, 2:00 PM – 3:30 PM",
  );
  assert.equal(sharedWeeklyHours([{ day: 1, start: "14:00", end: "15:30" }]), null);
  assert.equal(
    sharedWeeklyHours([
      { day: 1, start: "14:00", end: "15:30" },
      { day: 3, start: "14:00", end: "16:00" },
    ]),
    null,
  );
});
