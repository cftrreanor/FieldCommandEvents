// Run with: npm test. The two pilot dates (docs/design-decisions/2026-12-02-pilot-dates.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import { freeUntilHint, notPast, pilotDatesSentences, pilotPhaseOn, suggestedFreeUntil } from "./pilot.ts";

test("the pilot's periods switch the day after each last free day", () => {
  assert.equal(pilotPhaseOn("2026-12-02"), "both");
  assert.equal(pilotPhaseOn("2027-02-01"), "both", "February 1 is still free for everyone");
  assert.equal(pilotPhaseOn("2027-02-02"), "schools");
  assert.equal(pilotPhaseOn("2027-06-30"), "schools", "June 30 is still free for schools");
  assert.equal(pilotPhaseOn("2027-07-01"), "over");
});

test("the suggested free-until date follows the package, and never a day already past", () => {
  const dec = "2026-12-04";
  assert.equal(suggestedFreeUntil("schedule", dec), "2027-02-01");
  assert.equal(suggestedFreeUntil("free_teacher", dec), "", "Free Teacher has no end date");
  for (const pkg of ["free", "volunteer", "event", "booster_command", "district", null]) assert.equal(suggestedFreeUntil(pkg, dec), "2027-06-30");
  assert.equal(suggestedFreeUntil("schedule", "2027-02-01"), "2027-02-01", "February 1 is still a free day");
  assert.equal(suggestedFreeUntil("schedule", "2027-02-02"), "", "Schedule Command's pilot date is past");
  assert.equal(suggestedFreeUntil("event", "2027-02-02"), "2027-06-30");
  assert.equal(suggestedFreeUntil("event", "2027-07-01"), "", "the school date is past");
  assert.equal(notPast("2027-02-01", "2027-02-02"), "");
  assert.equal(notPast("2027-06-30", "2027-02-02"), "2027-06-30");
  assert.equal(notPast(null, "2027-02-02"), "");
});

test("the admin's hint follows the calendar, with the year on every date", () => {
  assert.equal(freeUntilHint("event", "2026-12-04"), "June 30, 2027 is for schools, PTOs, and booster clubs. Other groups: February 1, 2027");
  assert.equal(
    freeUntilHint("event", "2027-02-02"),
    "June 30, 2027 is for schools, PTOs, and booster clubs. Other groups aren't in the pilot now: pick a trial or a package",
  );
  assert.match(freeUntilHint("schedule", "2026-12-04", { schedule: "Meetings Plus" }), /^Meetings Plus on its own: February 1, 2027/);
  assert.equal(freeUntilHint("schedule", "2027-02-02", { schedule: "Meetings Plus" }), "Meetings Plus's pilot ended February 1, 2027. Pick a trial or a package");
  assert.equal(freeUntilHint("free_teacher", "2026-12-04"), "Free Teacher has no end date, so leave this blank");
  assert.equal(freeUntilHint("event", "2027-07-01"), "The pilot ended June 30, 2027. Pick a trial or a package");
});

test("the website's dated sentences", () => {
  assert.equal(
    pilotDatesSentences("both", false),
    "During the pilot, it's free for schools, PTOs, and booster clubs through June 30, 2027. Other groups, and anyone who only needs meeting scheduling, are free through February 1, 2027.",
    "public pages say meeting scheduling, not the package's name",
  );
  assert.match(pilotDatesSentences("both", true, "Schedule Command"), /Other groups, and Schedule Command on its own, are free through February 1, 2027\.$/);
  assert.match(pilotDatesSentences("schools", true), /June 30, 2027\. Other groups choose the package that fits the events they run\.$/);
  assert.match(pilotDatesSentences("schools", false), /Other groups: tell us what you run, and we'll send you prices\.$/);
  assert.equal(pilotDatesSentences("over", true), "");
});
