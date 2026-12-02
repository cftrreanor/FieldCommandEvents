// Run with: npm test. The two pilot dates (docs/design-decisions/2026-12-02-pilot-dates.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import { freeUntilHint, pilotDatesSentences, pilotPhaseOn, suggestedFreeUntil } from "./pilot.ts";

test("the pilot's periods switch the day after each last free day", () => {
  assert.equal(pilotPhaseOn("2026-12-02"), "both");
  assert.equal(pilotPhaseOn("2027-01-01"), "both", "January 1 is still free for everyone");
  assert.equal(pilotPhaseOn("2027-01-02"), "schools");
  assert.equal(pilotPhaseOn("2027-06-30"), "schools", "June 30 is still free for schools");
  assert.equal(pilotPhaseOn("2027-07-01"), "over");
});

test("the suggested free-until date follows the package", () => {
  assert.equal(suggestedFreeUntil("schedule"), "2027-01-01");
  assert.equal(suggestedFreeUntil("free_teacher"), "", "Free Teacher has no end date");
  for (const pkg of ["free", "volunteer", "event", "booster_command", "district", null]) assert.equal(suggestedFreeUntil(pkg), "2027-06-30");
  assert.equal(freeUntilHint("event"), "June 30 is for schools, PTOs, and booster clubs. Other groups: January 1, 2027");
  assert.match(freeUntilHint("schedule", { schedule: "Meetings Plus" }), /^Meetings Plus on its own: January 1, 2027/);
});

test("the website's dated sentences", () => {
  assert.equal(
    pilotDatesSentences("both", "Schedule Command", false),
    "During the pilot, it's free for schools, PTOs, and booster clubs through June 30, 2027. Other groups, and Schedule Command on its own, are free through January 1, 2027.",
  );
  assert.match(pilotDatesSentences("schools", "", true), /June 30, 2027\. Other groups choose the package that fits the events they run\.$/);
  assert.match(pilotDatesSentences("schools", "", false), /and we send prices for yours\.$/);
  assert.equal(pilotDatesSentences("over", "", true), "");
});
