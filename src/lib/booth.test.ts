// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildIcs } from "./ics.ts";
import { aboutWords, aPrize, boothDates, boothMoment, callSlug, callWhen, checkBoothForm, clock, drawingEvents, minutesToDrawing, mostEntries, dayFrom, drawingTimes, drawingWords, nextDrawing, pollRows, prizeState, saysStudent, wheelSlices, whenDay, type BoothDay } from "./booth.ts";

const days: BoothDay[] = [
  { day: "2027-02-11", opens: "09:00", closes: "17:00", drawing: "15:00" },
  { day: "2027-02-12", opens: "09:00", closes: "18:00", drawing: "15:00" },
  { day: "2027-02-13", opens: "09:00", closes: "13:00", drawing: "11:30" },
];
const at = (s: string) => new Date(`${s}-06:00`);

test("the wheel's state matches booth_moment() on both sides of every window (security_test.sql has the same moments)", () => {
  const state = (s: string) => boothMoment(days, at(s)).state;
  assert.equal(state("2027-02-10T12:00:00"), "early");
  assert.equal(state("2027-02-11T08:59:59"), "early");
  assert.equal(state("2027-02-11T09:00:00"), "open");
  assert.equal(state("2027-02-11T16:59:59"), "open");
  assert.equal(state("2027-02-11T17:00:00"), "evening");
  assert.equal(boothMoment(days, at("2027-02-11T17:00:00")).day?.day, "2027-02-12");
  assert.equal(state("2027-02-12T07:00:00"), "early");
  assert.equal(state("2027-02-13T12:59:00"), "open");
  assert.equal(state("2027-02-13T13:00:00"), "over");
  assert.equal(boothMoment([], at("2027-02-11T10:00:00")).state, "off");
});

test("the next drawing, and when there isn't one", () => {
  assert.equal(nextDrawing(days, at("2027-02-11T14:59:00"))?.day, "2027-02-11");
  assert.equal(nextDrawing(days, at("2027-02-11T15:00:00"))?.day, "2027-02-12");
  assert.equal(nextDrawing(days, at("2027-02-12T15:00:00"))?.last, true);
  assert.equal(nextDrawing(days, at("2027-02-13T11:30:00")), null);
});

test("a prize page's states, on both sides of closing and of the last night", () => {
  const spin = { day: "2027-02-11", prize: "Tote bag", code: "K7M4QX", picked_up_at: null };
  assert.equal(prizeState({ spin }, days, at("2027-02-11T17:14:00")), "code");
  assert.equal(prizeState({ spin }, days, at("2027-02-11T17:15:00")), "missed");
  assert.equal(prizeState({ spin: { ...spin, picked_up_at: "x" } }, days, at("2027-02-12T10:00:00")), "collected");
  assert.equal(prizeState({ spin: null }, days, at("2027-02-11T16:00:00")), "none");
  assert.equal(prizeState({ spin }, days, at("2027-02-13T23:59:00")), "missed");
  assert.equal(prizeState({ spin }, days, at("2027-02-14T00:00:00")), "expired");
});

test("prizes read naturally in a sentence", () => {
  const cases = { "Tote bag": "a tote bag", Pencils: "pencils", "T-shirt": "a T-shirt", Umbrella: "an umbrella", "USB drive": "a USB drive", "Eraser set": "an eraser set", Compass: "a compass", "Water bottle": "a water bottle" };
  for (const [name, words] of Object.entries(cases)) assert.equal(aPrize(name), words);
});

test("the wheel has even slices, at least 6", () => {
  assert.deepEqual(wheelSlices(["Sticker", "Pencils"]), ["Sticker", "Pencils", "Sticker", "Pencils", "Sticker", "Pencils"]);
  assert.equal(wheelSlices(["A"]).length, 6);
  assert.equal(wheelSlices(["A", "B", "C", "D"]).length, 8);
  assert.equal(wheelSlices(["A", "B", "C", "D", "E", "F", "G"]).length, 7);
  assert.deepEqual(wheelSlices([]), []);
});

test("typing that you're a student gets the anonymous poll; people who work with students are adults", () => {
  for (const t of ["student", "Student ", "I'm a student.", "college student", "high school band student", "music students"]) assert.ok(saysStudent(t), t);
  for (const t of ["Student teacher", "Private lesson teacher", "parent of a student", "I teach students", "Mom of a student", ""]) assert.ok(!saysStudent(t), t);
});

test("the form names each answer to fix", () => {
  const f = { role: "director" as const, other: "", name: " Dana  Whitfield ", email: " Dana@Example.org ", school: "Cedar Ridge", poll: "", news: false };
  assert.deepEqual(checkBoothForm(f).errors, {});
  assert.equal(checkBoothForm(f).form.name, "Dana Whitfield");
  assert.equal(checkBoothForm(f).form.email, "dana@example.org");
  assert.deepEqual(Object.keys(checkBoothForm({ ...f, email: "dana.whitfield", school: "" }).errors), ["email", "school"]);
  assert.deepEqual(Object.keys(checkBoothForm({ ...f, role: "other" }).errors), ["other"]);
});

test("days and times in words", () => {
  assert.equal(clock("09:00", true), "9 AM");
  assert.equal(clock("15:00"), "3:00 PM");
  assert.equal(clock("12:05"), "12:05 PM");
  assert.equal(whenDay("2027-02-11", "2027-02-13"), "Saturday");
  assert.equal(whenDay("2026-12-24", "2027-02-11"), "Thursday, February 11");
  assert.equal(drawingWords(days[1], "2027-02-11"), "Friday's 3:00 PM drawing");
  assert.equal(boothDates(days), "Feb 11–13");
  assert.equal(dayFrom("2027-02-11", "2027-02-12"), "Tomorrow");
  assert.equal(dayFrom("2027-02-11", "2027-02-13"), "Sat, Feb 13");
  assert.equal(drawingTimes(days), "Thursday and Friday at about 3:00 PM, and Saturday at about 11:30 AM");
});

test("the poll download has no day on a student's line", () => {
  const rows = pollRows([
    { who: "student", day: null, level: "high", part: "trumpet", poll: "food", answers: 3 },
    { who: "director", day: "2027-02-11", level: "", part: "", poll: "waits", answers: 1 },
  ]);
  assert.deepEqual(rows[1], ["Student", "", "High school", "Trumpet", "Better food", 3]);
  assert.deepEqual(rows[2], ["Program director", "Thu, Feb 11", "", "", "Shorter waits between events", 1]);
});

test("the drawings' calendar file: every drawing still to come, a 15-minute reminder, and nothing about a person", () => {
  const page = { key: "tmea-2027", short_name: "TMEA 2027", city: "San Antonio", booth: "1234", days, drawing_on: true };
  const all = drawingEvents(page, at("2027-02-11T09:00:00"));
  assert.deepEqual(all.map((e) => e.uid), ["2027-02-11", "2027-02-12", "2027-02-13"].map((d) => `tmea-2027-drawing-${d}@fieldcommandevents.com`));
  const ics = buildIcs("PUBLISH", [all[0], ...all.slice(1)]);
  assert.equal(ics.match(/BEGIN:VCALENDAR/g)?.length, 1);
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 3);
  assert.equal(ics.match(/END:VEVENT/g)?.length, 3);
  assert.equal(ics.match(/TRIGGER:-PT15M/g)?.length, 3);
  assert.ok(ics.includes("20270211T150000") && ics.includes("20270213T113000"));
  assert.ok(!/ATTENDEE|ORGANIZER/.test(ics));
  assert.equal(drawingEvents(page, at("2027-02-12T15:00:00")).length, 1);
  assert.equal(drawingEvents(page, at("2027-02-13T11:30:00")).length, 0);
  assert.equal(drawingEvents({ ...page, drawing_on: false }, at("2027-02-11T09:00:00")).length, 0);
});

test("how long until a drawing, in words", () => {
  assert.equal(minutesToDrawing(days[0], at("2027-02-11T14:45:00")), 15);
  assert.equal(minutesToDrawing(days[0], at("2027-02-11T14:44:59")), 16);
  assert.equal(aboutWords(1), "1 minute");
  assert.equal(aboutWords(89), "89 minutes");
  assert.equal(aboutWords(90), "2 hours");
  assert.equal(aboutWords(360), "6 hours");
});

test("a call counts only on our own booking page, and the most entries follow it", () => {
  assert.equal(callSlug("https://www.fieldcommandevents.com/e/talk-to-us-1a2b/book"), "talk-to-us-1a2b");
  for (const l of [null, "https://calendly.example.com/e/x/book", "https://www.fieldcommandevents.com/e/x", "https://evil.example/?https://www.fieldcommandevents.com/e/x/book"]) assert.equal(callSlug(l), null);
  assert.equal(mostEntries({ calls: true }), 4);
  assert.equal(mostEntries({}), 2);
  assert.equal(callWhen("2027-02-16T22:00:00Z"), "Tue, Feb 16 at 4:00 PM");
});
