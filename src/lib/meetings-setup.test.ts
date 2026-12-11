// Run with: npm test (node's built-in test runner; Node strips the types).
// Meetings on the conference setup steps (spec docs/design-specs/2026-12-10-meetings-setup.md): the words that differ
// by kind, the step's missing-place words, and the waiting room's hours (worked out from the meeting times, M3).
import assert from "node:assert/strict";
import { test } from "node:test";
import { bookerCount, setupWords } from "./kind-words.ts";
import { bookingWords } from "./event-types.ts";
import { DEFAULT_SETTINGS, placeMissing, waitingRoomHours, type ConferenceSettings } from "./conferences.ts";

test("meetings say people and their own examples; conferences keep families (D1–D8)", () => {
  const m = setupWords("meeting");
  const c = setupWords("conference");
  assert.equal(m.bookers, "people");
  assert.equal(m.Bookers, "People");
  assert.equal(m.booker, "person");
  assert.equal(c.bookers, "families");
  assert.equal(c.booker, "family");
  assert.equal(m.detailsTitle, "Event details");
  assert.equal(c.detailsTitle, "Conference details");
  assert.equal(m.weeklyBadge, false);
  assert.equal(c.weeklyBadge, true);
  assert.equal(m.oneDaySub, "A single day of meetings");
  assert.equal(m.inPersonSub, "People come to your office or room");
  assert.equal(c.inPersonSub, "Families come to your room");
  assert.equal(m.placeKind, "Place");
  assert.equal(c.placeKind, "School");
  assert.equal(m.breakHint, "Like Lunch");
  assert.equal(c.breakHint, "Like Dinner");
  // The same nouns as the booking words each kind already uses.
  assert.equal(m.bookers, bookingWords("meeting").bookers);
  assert.equal(c.bookers, bookingWords("conference").bookers);
  // Anything that isn't a meeting reads as a conference (the steps are only for these two kinds).
  assert.deepEqual(setupWords(null), c);
});

test("counts of who booked", () => {
  assert.equal(bookerCount(setupWords("meeting"), 1), "1 person");
  assert.equal(bookerCount(setupWords("meeting"), 4), "4 people");
  assert.equal(bookerCount(setupWords("conference"), 1), "1 family");
  assert.equal(bookerCount(setupWords("conference"), 4), "4 families");
});

const SAMPLE: ConferenceSettings = {
  ...DEFAULT_SETTINGS,
  meeting_minutes: 20,
  gap_minutes: 10,
  breaks: [{ start: "10:00", minutes: 30, label: "Senior assembly" }],
  times_saved_at: "2026-12-05T18:00:00Z",
};

test("the waiting room runs from the first meeting's start to the last meeting's end, not the 'ends by' box (M3)", () => {
  // 8:30 to 12:00, 20 minutes, 10 between, a break at 10:00: times 8:30 … 11:30, the last ends 11:50.
  assert.equal(waitingRoomHours("one_day", "08:30", "12:00", SAMPLE), "8:30 AM – 11:50 AM");
  // Back to back, ending right on the hour.
  assert.equal(waitingRoomHours("one_day", "15:00", "17:00", { meeting_minutes: 15, gap_minutes: 0, breaks: [] }), "3:00 PM – 5:00 PM");
  // No time fits yet: the hours as set.
  assert.equal(waitingRoomHours("one_day", "08:30", "08:40", SAMPLE), "8:30 AM – 8:40 AM");
  assert.equal(waitingRoomHours("weekly", "14:00", "15:30", SAMPLE), "during your weekly hours");
});

test("Where you'll meet says what's missing in the same words for both kinds (check, not tick)", () => {
  for (const kind of ["meeting", "conference"]) {
    assert.equal(placeMissing(null, null, kind), "Choose how you'll meet.");
    assert.equal(
      placeMissing({ ...SAMPLE, meeting_modes: ["video"], video_link: "https://zoom.us/j/1", waiting_room_confirmed: false }, null, kind),
      "Check that your meeting has a waiting room and runs the whole time.",
    );
  }
  assert.equal(placeMissing({ ...SAMPLE, meeting_modes: ["in_person"], room: "108" }, null, "meeting"), "Add the address.");
  assert.equal(placeMissing({ ...SAMPLE, meeting_modes: ["in_person"], room: "108" }, null, "conference"), "Add your school's address.");
});

test("one sentence for who sees bookings, the same for both kinds (R20)", () => {
  const line = "Only your account's Hosts, this event's Co-hosts, and the people you've chosen to notify see who booked";
  assert.equal(setupWords("meeting").whoSees, line);
  assert.equal(setupWords("conference").whoSees, line);
});
