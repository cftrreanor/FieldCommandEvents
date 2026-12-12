// Run with: npm test. The volunteer event-day page's rules (spec docs/design-specs/2026-12-11-volunteer-event-day.md,
// "What to build", EV1-EV28). Made-up sample: Spring Carnival on Sat, Apr 24, 2027, America/Chicago (CDT, UTC−5).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  alreadyLine,
  canMarkHere,
  canMarkNoShow,
  clock,
  dayPlan,
  earlierHeading,
  eventDayWindow,
  jobNote,
  lateText,
  moreNote,
  notHereIn,
  openingDay,
  phonesOpenAt,
  phonesOpenLabel,
  shiftDay,
  shiftCounts,
  timeRange,
  undoWords,
  windowPhase,
} from "./volunteer-day.ts";

const TZ = "America/Chicago";
const at = (date: string, time: string) => new Date(`${date}T${time}:00-05:00`).toISOString();
const t = (date: string, time: string) => Date.parse(at(date, time));
const SAT = "2027-04-24";
const SUN = "2027-04-25";
const shift = (id: string, from: string, to: string, toDay = SAT) => ({ id, startsAt: at(SAT, from), endsAt: at(toDay, to) });
const PARKING = [
  shift("early", "15:00", "17:00"),
  shift("mid", "17:00", "19:00"),
  shift("evening", "19:00", "20:30"),
  shift("cleanup", "21:00", "23:00"),
  shift("last", "23:00", "01:00", SUN),
];

test("late text: minutes, hours, and the first minute", () => {
  assert.equal(lateText(20), "20 min late");
  assert.equal(lateText(80), "1 hr 20 min late");
  assert.equal(lateText(120), "2 hr late");
  assert.equal(lateText(0), "Due now");
  assert.equal(lateText(20.9), "20 min late");
});

test("times: one spacing, noon, and the next day", () => {
  assert.equal(timeRange(at(SAT, "19:00"), at(SAT, "20:30"), TZ), "7:00–8:30 PM");
  assert.equal(timeRange(at(SAT, "09:00"), at(SAT, "12:00"), TZ), "9:00 AM–noon");
  assert.equal(timeRange(at(SAT, "12:00"), at(SAT, "15:00"), TZ), "noon–3:00 PM");
  assert.equal(timeRange(at(SAT, "06:30"), at(SAT, "09:00"), TZ), "6:30–9:00 AM");
  assert.equal(timeRange(at(SAT, "23:00"), at(SUN, "01:00"), TZ), "11:00 PM–1:00 AM (next day)");
  assert.equal(timeRange(at(SAT, "23:00"), at(SUN, "01:00"), TZ, { nextDay: false }), "11:00 PM–1:00 AM");
  assert.equal(clock(at(SAT, "12:00"), TZ), "noon");
  assert.equal(clock(at(SUN, "01:00"), TZ), "1:00 AM");
});

test("7:20 PM: the Evening shift is on now, two later, two earlier", () => {
  const p = dayPlan(PARKING, t(SAT, "19:20"));
  assert.deepEqual(p.current.map((s) => s.id), ["evening"]);
  assert.equal(p.soon, null);
  assert.deepEqual(p.later.map((s) => s.id), ["cleanup", "last"]);
  assert.deepEqual(p.earlier.map((s) => s.id), ["early", "mid"]);
});

test("30 minutes before: the next shift becomes the Now card and leaves Later today", () => {
  const p = dayPlan(PARKING, t(SAT, "20:40"));
  assert.equal(p.current.length, 0);
  assert.equal(p.soon?.id, "cleanup");
  assert.deepEqual(p.later.map((s) => s.id), ["last"]);
  // 31 minutes before: not yet.
  const q = dayPlan(PARKING, t(SAT, "20:29"));
  assert.equal(q.soon, null);
  assert.equal(q.next?.id, "cleanup");
});

test("Mark as here from 30 minutes before; no-show only once started", () => {
  const cleanup = PARKING[3];
  assert.equal(canMarkHere(cleanup, t(SAT, "20:29")), false);
  assert.equal(canMarkHere(cleanup, t(SAT, "20:30")), true);
  assert.equal(canMarkNoShow(cleanup, t(SAT, "20:59")), false);
  assert.equal(canMarkNoShow(cleanup, t(SAT, "21:00")), true);
});

test("12:20 AM: the shift past midnight is on now, the rest are Earlier, and the page opens on Saturday", () => {
  const now = t(SUN, "00:20");
  const p = dayPlan(PARKING, now);
  assert.deepEqual(p.current.map((s) => s.id), ["last"]);
  assert.equal(p.earlier.length, 4);
  assert.equal(earlierHeading(SAT, now, TZ), "Earlier");
  assert.equal(earlierHeading(SAT, t(SAT, "19:20"), TZ), "Earlier today");
  assert.equal(openingDay(["2027-04-23", SAT], PARKING, now, TZ), SAT);
  assert.equal(openingDay(["2027-04-23", SAT], PARKING, t("2027-04-23", "10:00"), TZ), "2027-04-23");
});

test("the event-day window: 3 hours before the first shift to 2 hours after the last, on both sides of each line", () => {
  const w = eventDayWindow(PARKING)!;
  assert.equal(w.opens, at(SAT, "12:00"));
  assert.equal(w.closes, at(SUN, "03:00"));
  assert.equal(windowPhase(w, t(SAT, "11:59")), "before");
  assert.equal(windowPhase(w, t(SAT, "12:00")), "day");
  assert.equal(windowPhase(w, t(SUN, "00:20")), "day");
  assert.equal(windowPhase(w, t(SUN, "02:59")), "day");
  assert.equal(windowPhase(w, t(SUN, "03:00")), "after");
  assert.equal(eventDayWindow([]), null);
});

test("counts: a no-show counts in neither here nor not here yet", () => {
  assert.deepEqual(shiftCounts(["here", "here", "here", "here", "waiting", "no_show"]), { here: 4, waiting: 1, noShow: 1, total: 6 });
});

test("job notes: not here, all here, next, done for today, and after the event", () => {
  const base = { phase: "day" as const, onNow: true, notHere: 2, nextStartsAt: null, came: 0, signedUp: 0 };
  const now = t(SAT, "19:20");
  assert.deepEqual(jobNote(base, TZ, now), { note: "2 not here", needs: true });
  assert.deepEqual(jobNote({ ...base, notHere: 0 }, TZ, now), { note: "✓ All here", needs: false });
  assert.deepEqual(jobNote({ ...base, onNow: false, nextStartsAt: at(SAT, "20:00") }, TZ, now), { note: "Next 8:00 PM", needs: false });
  assert.deepEqual(jobNote({ ...base, onNow: false }, TZ, now), { note: "Done for today", needs: false });
  assert.deepEqual(jobNote({ ...base, phase: "after", came: 23, signedUp: 25 }, TZ, now), { note: "23 of 25 came", needs: false });
});

test("the job bar's More and the wide switch's other-jobs count", () => {
  assert.deepEqual(moreNote([{ label: "Games", needs: false }, { label: "Bake sale", needs: true }]), { note: "Bake sale", needs: true });
  assert.deepEqual(moreNote([{ label: "Games", needs: true }, { label: "Bake sale", needs: true }]), { note: "2 jobs need you", needs: true });
  assert.deepEqual(moreNote([{ label: "Games", needs: false }, { label: "Bake sale", needs: false }]), { note: "2 jobs", needs: false });
  assert.equal(notHereIn([{ note: "2 not here" }, { note: "✓ All here" }, { note: "1 not here" }]), 3);
});

test("Undo says just Undo: no countdown or other number on the button or its label (EV35)", () => {
  for (const done of ["Marked as here, Sam Ortiz", "Marked as no-show, Sam Ortiz", "Changed to here, Maya Chen", "Changed to not here yet, Andre Walker"]) {
    const w = undoWords(done);
    assert.equal(w.text, "Undo");
    assert.equal(w.label, `Undo: ${done}`);
    assert.doesNotMatch(`${w.text} ${w.label}`, /\d/);
  }
});

test("someone else already made the same change: a calm line naming them (B2)", () => {
  assert.equal(alreadyLine("Angela Brooks", "Sam", "here"), "Angela Brooks marked Sam as here a moment ago");
  assert.equal(alreadyLine("Angela Brooks", "Sam", "no_show"), "Angela Brooks marked Sam as a no-show a moment ago");
  assert.equal(alreadyLine("Angela Brooks", "Sam", "waiting"), "Angela Brooks changed Sam to not here yet a moment ago");
});

test("phone numbers open shift by shift: the start of its day, or 3 hours before it if earlier (M1)", () => {
  assert.equal(phonesOpenAt(at(SAT, "18:00"), TZ), at(SAT, "00:00"));
  assert.equal(phonesOpenLabel(at(SAT, "18:00"), TZ), "Sat, Apr 24");
  // A 1 AM shift: 10 PM the night before.
  assert.equal(phonesOpenAt(at(SAT, "01:00"), TZ), at("2027-04-23", "22:00"));
  assert.equal(phonesOpenLabel(at(SAT, "01:00"), TZ), "Fri, Apr 23 at 10:00 PM");
  // A setup shift a week early opens only its own day.
  assert.equal(phonesOpenAt(at("2027-04-17", "10:00"), TZ), at("2027-04-17", "00:00"));
});

test("a shift outside the event's days shows under the nearest one (M5)", () => {
  const days = ["2027-04-23", SAT];
  assert.equal(shiftDay(at(SAT, "19:00"), days, TZ), SAT);
  assert.equal(shiftDay(at(SUN, "00:30"), days, TZ), SAT, "12:30 AM after the last day: the last day");
  assert.equal(shiftDay(at("2027-04-22", "18:00"), days, TZ), "2027-04-23", "the evening before: the first day");
  assert.equal(shiftDay(at("2027-04-23", "18:00"), days, TZ), "2027-04-23");
  // The Now card's day for a 12:30 AM shift on now.
  const late = [{ id: "x", startsAt: at(SUN, "00:30"), endsAt: at(SUN, "02:00") }];
  assert.equal(openingDay(days, late, t(SUN, "01:00"), TZ), SAT);
});

