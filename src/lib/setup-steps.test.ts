import assert from "node:assert/strict";
import { test } from "node:test";
import { meetingStepStates, SETUP_STEPS, volunteerSkips } from "./setup-steps.ts";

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

// Visitor check-in (owner, 2026-12-24): only the details are needed before publishing.
test("a visitor event has four steps, the middle two optional", () => {
  assert.deepEqual(SETUP_STEPS.visitor.map((s) => s.label), ["Event details", "Parent registration", "Jobs and shifts", "Publish"]);
  assert.deepEqual(SETUP_STEPS.visitor.filter((s) => s.optional).map((s) => s.key), ["registration", "volunteers"]);
});

test("Items to bring is never marked Optional", () => {
  assert.equal(SETUP_STEPS.volunteer.find((s) => s.key === "things")?.optional, false);
});

// Conferences and Meetings (spec 2026-12-10-setup-shared-fixes.md, 3.1): plain "Not yet" until a step is reached.
test("a meetings step needs work only once it's reached", () => {
  const steps = SETUP_STEPS.meeting.filter((s) => s.key !== "options");
  const facts = {
    middleDone: false,
    middleNote: "Add your day and hours",
    count: null,
    done: { times: false, place: false },
    notes: { times: "Add your day and hours", place: "Choose how you'll meet" },
  };
  const at = (here: number, extra = {}) => meetingStepStates(steps, here, { ...facts, ...extra }).map((s) => s.state);
  // On Details: the rest aren't reached yet.
  assert.deepEqual(at(0), ["now", "not-yet", "not-yet", "not-yet"]);
  // On Where you'll meet: Meeting times is behind you, so it needs work; the step you're on is "now" whatever it needs.
  assert.deepEqual(at(2), ["done", "needs", "now", "not-yet"]);
  // A step ahead that already holds something saved counts as reached.
  assert.deepEqual(at(1, { saved: ["place"] }), ["done", "now", "needs", "not-yet"]);
  // On Publish, every step is reached.
  assert.deepEqual(at(3), ["done", "needs", "needs", "now"]);
  // Done steps say done; the new-event form says nothing yet.
  assert.deepEqual(at(3, { done: { times: true, place: true } }), ["done", "done", "done", "now"]);
  assert.deepEqual(meetingStepStates(steps, 0, facts, true).map((s) => s.state), ["now", "not-yet", "not-yet", "not-yet"]);
});

test("a weekly event's More options is optional, never needs work", () => {
  const states = meetingStepStates(SETUP_STEPS.meeting, 4, {
    middleDone: true,
    middleNote: null,
    count: null,
    done: { times: true, place: true, options: false },
    notes: { options: "Optional" },
  });
  assert.deepEqual(states.map((s) => s.state), ["done", "done", "done", "optional", "now"]);
});
