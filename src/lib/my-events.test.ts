// Run with: npm test (node's built-in test runner; Node strips the types).
// My events: section order, Coming up, folding, and hidden empty sections (spec docs/design-specs/2026-12-06-my-events.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  arrange,
  dayOf,
  draftLines,
  draftsFoldedLine,
  foldable,
  jobsNote,
  keepInGroups,
  listWords,
  problemLine,
  readFolds,
  safeDecode,
  signupLine,
  soonestLine,
  writeFolds,
  type Placeable,
} from "./my-events.ts";

const TODAY = "2026-12-05";
const ev = (id: string, startsOn: string, status = "published", extra: Partial<Placeable> = {}): Placeable => ({
  id,
  startsOn,
  endsOn: startsOn,
  today: TODAY,
  status,
  ...extra,
});
const ids = (list: { id: string }[]) => list.map((e) => e.id);

test("sections: every event lands in exactly one, in the decided order", () => {
  const hosted = [
    ev("carnival", "2026-12-05"),
    ev("bookfair", "2027-03-13"),
    ev("gala", "2027-02-20"),
    ev("fieldday", "2027-05-14", "draft"),
    ev("cleanup", "2027-04-17", "draft"),
    ev("fallcleanup", "2026-11-07"),
    ev("bts", "2026-08-20"),
    ev("bakesale", "2026-11-14", "draft"),
    ev("gala25", "2027-06-01", "archived"),
  ];
  const helping = [ev("choir", "2026-12-05"), ev("concert", "2027-01-10")];
  const s = arrange(hosted, helping);
  assert.deepEqual(ids(s.today), ["carnival", "choir"]);
  assert.deepEqual(ids(s.comingUp), [], "Coming up shows only when nothing is today");
  assert.deepEqual(ids(s.drafts), ["cleanup", "fieldday"], "drafts soonest first");
  assert.deepEqual(ids(s.published), ["gala", "bookfair"], "published soonest first, today's event not repeated");
  assert.deepEqual(ids(s.helping), ["concert"]);
  // Past: most recent first; a draft whose date went by and an archived event go here too.
  assert.deepEqual(ids(s.past), ["gala25", "bakesale", "fallcleanup", "bts"]);
  const all = [...s.today, ...s.comingUp, ...s.drafts, ...s.published, ...s.helping, ...s.past].map((e) => e.id).sort();
  assert.deepEqual(all, [...hosted, ...helping].map((e) => e.id).sort(), "each event listed once");
});

test("Today: under way or still to come first, then the ones already over today", () => {
  const s = arrange([ev("giftshop", TODAY, "published", { overToday: true }), ev("carnival", TODAY)], []);
  assert.deepEqual(ids(s.today), ["carnival", "giftshop"]);
});

test("Today: a multi-day event is today on each of its days, and says which day", () => {
  const drive = ev("fooddrive", "2026-12-03", "published", { endsOn: "2026-12-07" });
  assert.deepEqual(ids(arrange([drive], []).today), ["fooddrive"]);
  assert.equal(dayOf(drive), "Day 3 of 5");
  assert.equal(dayOf(ev("one", TODAY)), null);
});

test("Coming up: the next 7 days, soonest first, at most 3, only when nothing is today, and out of Published", () => {
  const hosted = [
    ev("craftfair", "2026-12-12"),
    ev("concert", "2026-12-10"),
    ev("toofar", "2026-12-13"),
    ev("tomorrow", "2026-12-06"),
    ev("fourth", "2026-12-11"),
    ev("draftsoon", "2026-12-08", "draft"),
  ];
  const s = arrange(hosted, [ev("helpsoon", "2026-12-07")]);
  assert.deepEqual(ids(s.comingUp), ["tomorrow", "helpsoon", "concert"], "3 soonest, any role, drafts never");
  assert.deepEqual(ids(s.published), ["fourth", "craftfair", "toofar"], "the rest stay in Published");
  assert.deepEqual(ids(s.drafts), ["draftsoon"]);
  const withToday = arrange([...hosted, ev("now", TODAY)], []);
  assert.deepEqual(ids(withToday.comingUp), [], "nothing in Coming up on a day with an event");
  assert.ok(ids(withToday.published).includes("tomorrow"), "on event day those events stay in Published");
});

test("hidden empty sections: a section with nothing in it has nothing to show", () => {
  const s = arrange([ev("bookfair", "2027-03-13")], []);
  assert.equal(s.today.length + s.comingUp.length + s.drafts.length + s.helping.length + s.past.length, 0);
  assert.equal(s.published.length, 1);
});

test("folding: no Hide or Show with only one foldable section; drafts and soonest lines", () => {
  assert.equal(foldable([1], [], [], []), false, "one section: no button at all");
  assert.equal(foldable([1], [2], [], []), true);
  assert.equal(draftsFoldedLine(1, 4), "1 ready to publish · 3 in progress");
  assert.equal(draftsFoldedLine(0, 2), "2 in progress", "zero parts left out");
  assert.equal(draftsFoldedLine(2, 2), "2 ready to publish");
  assert.equal(soonestLine("Winter Concert Volunteers", "Thu, Dec 10"), "Soonest: Winter Concert Volunteers, Thu, Dec 10");
});

test("folding is remembered: Past starts folded, the rest open, and a saved choice wins", () => {
  assert.deepEqual(readFolds(undefined), { drafts: true, published: true, helping: true, past: false });
  const saved = writeFolds({ drafts: false, published: true, helping: true, past: true });
  assert.deepEqual(readFolds(saved), { drafts: false, published: true, helping: true, past: true });
  assert.deepEqual(readFolds("nonsense,drafts:x"), readFolds(undefined), "a cookie we can't read falls back to the defaults");
});

test("draft lines: jobs that still need shifts", () => {
  assert.equal(jobsNote(0, 0), "No volunteer jobs yet");
  assert.equal(jobsNote(9, 3), "3 of 9 jobs have no shifts");
  assert.equal(jobsNote(9, 1), "1 of 9 jobs has no shifts");
  assert.equal(jobsNote(9, 0), null);
});

// Built check fixes (docs/design-reviews/2026-12-06-my-events-built.md).
test("a copied draft that still has last time's date has no step line (finding 3)", () => {
  const step = { n: 3, of: 3, label: "Publish", note: null };
  const copy = { from: "Fall Cleanup Day (Nov 7, 2026)", newDates: 2 };
  const lines = draftLines(step, copy);
  assert.equal(lines.step, null, "no \"Step 3 of 3: Publish\" while the date is still last time's");
  assert.equal(lines.problem, null);
  assert.equal(lines.oldDate, true);
  assert.equal(lines.from, "Duplicated from Fall Cleanup Day (Nov 7, 2026)");
  // Volunteer events say "Copied" (owner row 46 keeps "Duplicated" for the rest).
  assert.equal(draftLines(step, copy, "volunteer").from, "Copied from Fall Cleanup Day (Nov 7, 2026)");
  // Once the dates are changed, the copy is a draft like any other.
  assert.deepEqual(draftLines(step, { ...copy, newDates: 0 }).step, { lead: "Step 3 of 3:", label: "Publish" });
  assert.deepEqual(draftLines({ n: 2, of: 3, label: "Jobs and shifts", note: "No jobs yet" }, undefined).problem, "No volunteer jobs yet");
});

test("◆ draft lines say what's missing", () => {
  assert.equal(problemLine("Add a deadline"), "No registration deadline yet");
  assert.equal(problemLine("Add your day and hours"), "Day and hours not set yet");
  assert.equal(problemLine("Add a job"), "No volunteer jobs yet");
  assert.equal(problemLine("3 of 9 jobs have no shifts"), "3 of 9 jobs have no shifts", "a line that already names the problem stays");
});

test("past rows never say \"yet\" (finding 10)", () => {
  for (const type of [null, "band_contest", "group_event", "school_visit", "conference", "meeting", "fair", "volunteer"])
    assert.ok(!/\byet\b/.test(signupLine(type, 0, true)), `${type}: ${signupLine(type, 0, true)}`);
  assert.equal(signupLine("band_contest", 0, true), "No bands registered");
  assert.equal(signupLine("fair", 0, true), "No booths added");
  assert.equal(signupLine("volunteer", 0, true), "No volunteers signed up");
  assert.equal(signupLine("fair", 0), "No booths added yet", "upcoming events still say yet");
  assert.equal(signupLine("group_event", 1, true), "1 group registered");
});

test("Hosting for: an Oxford comma with three or more accounts", () => {
  assert.equal(listWords(["Cedar Ridge PTO"]), "Cedar Ridge PTO");
  assert.equal(listWords(["A", "B"]), "A and B");
  assert.equal(listWords(["A", "B", "C"]), "A, B, and C");
});

test("Your groups keeps a contest until 10 days after it", () => {
  assert.equal(keepInGroups({ endsOn: "2026-11-25", today: TODAY }), true);
  assert.equal(keepInGroups({ endsOn: "2026-11-24", today: TODAY }), false);
});

test("a fold cookie that won't decode falls back to the defaults", () => {
  assert.equal(safeDecode("%E0%A4%A"), undefined);
  assert.deepEqual(readFolds(safeDecode("%E0%A4%A")), readFolds(undefined));
  assert.equal(safeDecode("past%3A1"), "past:1");
});
