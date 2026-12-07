import assert from "node:assert/strict";
import { test } from "node:test";
import { SETUP_STEPS, volunteerSkips } from "./setup-steps.ts";

// One rule for which steps a volunteer event shows (spec 2026-12-07): the step bar, Publish, My events, and the
// checklist all use it, so their counts agree.
const shown = (needs: { shifts: boolean; items: boolean }) =>
  SETUP_STEPS.volunteer.filter((s) => !volunteerSkips(needs).includes(s.key)).map((s) => s.label);

test("nothing checked: only Details and Publish are known", () => {
  assert.deepEqual(shown({ shifts: false, items: false }), ["Details", "Publish"]);
});

test("both: five steps, Coordinators after Jobs and shifts", () => {
  assert.deepEqual(shown({ shifts: true, items: true }), ["Details", "Jobs and shifts", "Coordinators", "Items to bring", "Publish"]);
});

test("people only: four steps, no Items to bring", () => {
  assert.deepEqual(shown({ shifts: true, items: false }), ["Details", "Jobs and shifts", "Coordinators", "Publish"]);
});

test("items only: three steps, no jobs and no Coordinators", () => {
  assert.deepEqual(shown({ shifts: false, items: true }), ["Details", "Items to bring", "Publish"]);
});

test("Items to bring is never marked Optional", () => {
  assert.equal(SETUP_STEPS.volunteer.find((s) => s.key === "things")?.optional, false);
});
