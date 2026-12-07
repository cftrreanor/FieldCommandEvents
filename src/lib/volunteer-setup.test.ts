// Run with: npm test (node's built-in test runner; Node strips the types).
// Volunteer event setup, steps 1 and 2 (spec docs/design-specs/2026-12-06-volunteer-setup.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ALL_DAYS,
  compactRanges,
  dayChoices,
  daysFor,
  emptyAnswers,
  pastChoices,
  flowPieces,
  flowProblem,
  flowStarted,
  flowTotals,
  ideasHidden,
  jobLine,
  jobsTotal,
  moved,
  nextNeeding,
  pastedNames,
  rangeWords,
  rememberIdeas,
  splitRange,
  toClock,
  toMinutes,
  type JobSummary,
} from "./volunteer-setup.ts";

const H = (h: number, m = 0) => h * 60 + m;

test("times: minutes and words", () => {
  assert.equal(toMinutes("17:30"), 1050);
  assert.equal(toMinutes("24:00"), null);
  assert.equal(toMinutes(""), null);
  assert.equal(toClock(H(25)), "01:00");
  assert.equal(rangeWords(H(17), H(20)), "5:00 – 8:00 PM");
  assert.equal(rangeWords(H(10), H(12)), "10:00 AM – 12:00 PM");
});

test("the flow's preview: 3 shifts: 5–6, 6–7, 7–8 PM", () => {
  const pieces = splitRange(H(17), H(20), 60);
  assert.equal(pieces.length, 3);
  assert.equal(compactRanges(pieces), "5–6, 6–7, 7–8 PM");
  // Across noon, or not on the hour: each in full.
  assert.equal(compactRanges(splitRange(H(8), H(14), 120)), "8:00 – 10:00 AM, 10:00 AM – 12:00 PM, 12:00 – 2:00 PM");
  assert.equal(compactRanges([{ start: H(8, 30), end: H(9, 30) }]), "8:30 – 9:30 AM");
});

test("splitting: one shift, a shorter last one, and past midnight", () => {
  assert.deepEqual(splitRange(H(17), H(20), null), [{ start: H(17), end: H(20) }]);
  assert.deepEqual(splitRange(H(8), H(11), 120), [
    { start: H(8), end: H(10) },
    { start: H(10), end: H(11) },
  ]);
  // A 10-minute sliver joins the shift before it.
  assert.deepEqual(splitRange(H(8), H(10, 10), 60), [
    { start: H(8), end: H(9) },
    { start: H(9), end: H(10, 10) },
  ]);
  // Winter Carnival's cleanup, 10:00 PM – 2:00 AM.
  const late = splitRange(H(22), H(2), 120);
  assert.deepEqual(late, [
    { start: H(22), end: H(24) },
    { start: H(24), end: H(26) },
  ]);
});

test("days: Both days on a two-day event, Every day after that, none on one day", () => {
  const two = [
    { iso: "2027-10-15", label: "Fri, Oct 15" },
    { iso: "2027-10-16", label: "Sat, Oct 16" },
  ];
  assert.deepEqual(
    dayChoices(two).map((d) => d.label),
    ["Fri, Oct 15", "Sat, Oct 16", "Both days"],
  );
  assert.equal(dayChoices([...two, { iso: "2027-10-17", label: "Sun, Oct 17" }]).at(-1)?.label, "Every day");
  assert.deepEqual(dayChoices([two[0]]), []);
  assert.deepEqual(daysFor(ALL_DAYS, ["a", "b"]), ["a", "b"]);
  assert.deepEqual(daysFor("b", ["a", "b"]), ["b"]);
  assert.deepEqual(daysFor(null, ["a"]), ["a"]);
  assert.deepEqual(daysFor(null, ["a", "b"]), []);
});

test("the Add a job flow: Ticket table, 3 shifts · 6 spots", () => {
  const event = { start: H(17), end: H(20) };
  const a = { ...emptyAnswers(), name: "Ticket table", when: "whole" as const, split: "60" as const, people: 2 };
  assert.equal(flowPieces(a, event).length, 3);
  assert.deepEqual(flowTotals(a, event, 1), { shifts: 3, spots: 6 });
  // Both days doubles it.
  assert.deepEqual(flowTotals({ ...a, day: ALL_DAYS }, event, 2), { shifts: 6, spots: 12 });
  // Just part of it.
  assert.equal(compactRanges(flowPieces({ ...a, when: "part", from: "18:00", to: "20:00" }, event)), "6–7, 7–8 PM");
  // Custom: each shift typed, in time order; half-typed ones don't count.
  const custom = { ...a, split: "custom" as const, custom: [{ from: "19:00", to: "20:00" }, { from: "17:00", to: "18:30" }, { from: "18:00", to: "" }] };
  assert.equal(compactRanges(flowPieces(custom, event)), "5:00 – 6:30 PM, 7:00 – 8:00 PM");
});

test("the flow says what each screen needs only when Next is tapped, and never picks for them", () => {
  const event = { start: H(17), end: H(20) };
  const a = emptyAnswers();
  assert.equal(flowStarted(a), false);
  assert.equal(flowProblem(1, a, { multiDay: false, event }), "Add the job's name");
  assert.equal(flowProblem(2, a, { multiDay: true, event }), "Pick a day");
  assert.equal(flowProblem(2, { ...a, day: ALL_DAYS }, { multiDay: true, event }), "Pick when you need help");
  assert.equal(flowProblem(2, { ...a, when: "part", from: "17:00" }, { multiDay: false, event }), "Add a start time and an end time");
  assert.equal(flowProblem(2, { ...a, when: "whole" }, { multiDay: false, event: null }), "Add the event's times in Details, or pick Just part of it");
  assert.equal(flowProblem(3, a, { multiDay: false, event }), "Pick how to split it");
  assert.equal(flowProblem(4, a, { multiDay: false, event }), "Add how many volunteers each shift needs");
  assert.equal(flowProblem(4, { ...a, people: 501 }, { multiDay: false, event }), "500 volunteers per shift at most");
  assert.equal(flowProblem(4, { ...a, people: 2 }, { multiDay: false, event }), null);
  assert.equal(flowStarted({ ...a, name: "Ticket table" }), true);
});

const job = (id: string, extra: Partial<JobSummary> = {}): JobSummary => ({ id, name: id, items: false, shifts: 0, spots: 0, filled: 0, ...extra });

test("each job's status in words; a missing Coordinator isn't work (decision 4)", () => {
  assert.deepEqual(jobLine(job("a"), false), { line: "Needs a shift", warn: true, needs: true });
  assert.deepEqual(jobLine(job("a", { shifts: 3, spots: 12 }), false), { line: "3 shifts · 12 spots", warn: false, needs: false });
  assert.deepEqual(jobLine(job("a", { shifts: 1, spots: 12, filled: 8 }), true), { line: "8 of 12 spots filled", warn: false, needs: false });
  assert.equal(jobLine(job("a", { items: true }), false).line, "Needs an item to bring");
  assert.equal(jobLine(job("a", { shifts: 2, newDates: 1 }), false).line, "Add the new date");
});

test("the list's total: 6 of 9 jobs have shifts · 56 spots", () => {
  const jobs = [
    ...[8, 12, 8, 10, 6, 12].map((spots, i) => job(`j${i}`, { shifts: 3, spots })),
    job("x1"),
    job("x2"),
    job("x3"),
  ];
  assert.equal(jobsTotal(jobs, false), "6 of 9 jobs have shifts · 56 spots");
  assert.equal(jobsTotal([job("a", { shifts: 1, spots: 4 })], false), "1 of 1 job has shifts · 4 spots");
  assert.equal(jobsTotal([job("a", { shifts: 2, spots: 80, filled: 52 })], true), "52 of 80 spots filled");
});

test("Next job that needs work goes round the list", () => {
  const jobs = [job("a"), job("b", { shifts: 1, spots: 2 }), job("c")];
  assert.equal(nextNeeding(jobs, "a", false)?.id, "c");
  assert.equal(nextNeeding(jobs, "c", false)?.id, "a");
  assert.equal(nextNeeding([job("a")], "a", false), undefined);
});

test("moving a job: to the top, earlier, and later; the ends stay put", () => {
  const list = ["a", "b", "c"].map((id) => ({ id }));
  assert.deepEqual(moved(list, "c", "top").map((x) => x.id), ["c", "a", "b"]);
  assert.deepEqual(moved(list, "b", "earlier").map((x) => x.id), ["b", "a", "c"]);
  assert.deepEqual(moved(list, "b", "later").map((x) => x.id), ["a", "c", "b"]);
  assert.equal(moved(list, "a", "earlier"), list);
  assert.equal(moved(list, "c", "later"), list);
});

test("pasted names: trimmed, blank lines dropped, list marks taken off", () => {
  assert.deepEqual(pastedNames("  Ticket table \n\n- Concessions\r\n2. Face painting\n   \n• Cleanup crew"), ["Ticket table", "Concessions", "Face painting", "Cleanup crew"]);
  assert.deepEqual(pastedNames(""), []);
});

test("hidden ideas: remembered per device, and a store that throws still shows Need ideas? closed (B12)", () => {
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  assert.equal(ideasHidden(store, "k"), false);
  rememberIdeas(store, "k", true);
  assert.equal(ideasHidden(store, "k"), true);
  rememberIdeas(store, "k", false);
  assert.equal(ideasHidden(store, "k"), false);
  const throwing = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
    removeItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(ideasHidden(throwing, "k"), false);
  assert.doesNotThrow(() => rememberIdeas(throwing, "k", true));
  assert.equal(ideasHidden(null, "k"), false);
});

test("past chips: six most recent, none already in the event, narrowed as you type", () => {
  const past = ["Parking", "Setup crew", "Greeters", "Concessions", "Cleanup crew", "Ticket table", "Face painting", "Bake sale"];
  const r = pastChoices(past, ["parking"], "", false);
  assert.deepEqual(r.shown, ["Setup crew", "Greeters", "Concessions", "Cleanup crew", "Ticket table", "Face painting"]);
  assert.equal(r.total, 7);
  assert.equal(pastChoices(past, ["parking"], "", true).shown.length, 7);
  assert.deepEqual(pastChoices(past, [], "crew", false).shown, ["Setup crew", "Cleanup crew"]);
  // A picked chip stays, checked.
  assert.deepEqual(pastChoices(past, [], "Greeters", false).shown, ["Greeters"]);
});
