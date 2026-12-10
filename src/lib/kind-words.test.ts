// Run with: npm test (node's built-in test runner; Node strips the types).
// The words that differ by kind of event (re-check finding 5): volunteer events have the volunteer setup's words, and
// every other kind keeps main's words (owner row 46) until it moves to the same steps.
import assert from "node:assert/strict";
import { test } from "node:test";
import { volWords, words, yourLeadLabel } from "./kind-words.ts";
import { confirmAgeProblem } from "./confirm-age.ts";
import { volunteerTotals } from "./volunteer-totals.ts";

const OTHERS = ["band_contest", "fair", "group_event"] as const;

test("band contests, fairs, and group events keep main's words", () => {
  for (const kind of OTHERS) {
    const w = words(kind);
    assert.equal(w.BringList, "Things to bring", kind);
    assert.equal(w.bringMany, "things to bring", kind);
    assert.equal(w.aBring, "a thing to bring", kind);
    assert.equal(w.thing, "thing", kind);
    assert.equal(w.Bringing, "Coming", kind);
    assert.equal(w.copy.title, "Duplicate event", kind);
    assert.equal(w.copy.Verb, "Duplicate", kind);
    assert.equal(w.copy.Past, "Duplicated", kind);
    assert.equal(w.tick, "tick", kind);
    assert.equal(w.Tick, "Tick", kind);
    assert.equal(w.ticked, "ticked", kind);
    assert.equal(w.NotTicked, "Not ticked", kind);
    assert.equal(w.startDate, "Start date", kind);
    assert.equal(w.endDate, "End date", kind);
    assert.equal(w.multiDay, "Lasts more than one day", kind);
    assert.equal(w.endBeforeStart, "End date can't be before the start date", kind);
    assert.equal(w.descriptionLabel, "Description", kind);
    assert.equal(w.emailsTab, "Email settings", kind);
    assert.equal(w.plan, "plan", kind);
    assert.equal(w.canceling, "Cancelling…", kind);
  }
});

test("every kind but volunteer, conference, and meeting has exactly the same words", () => {
  for (const kind of [...OTHERS, "school_visit", null, undefined]) assert.deepEqual(words(kind), words("band_contest"));
  assert.deepEqual(volWords(false), words("fair"));
});

test("volunteer events have the volunteer setup's words", () => {
  const w = words("volunteer");
  assert.equal(w.BringList, "Items to bring");
  assert.equal(w.Bringing, "Bringing");
  assert.equal(w.copy.title, "Copy event");
  assert.equal(w.tick, "check");
  assert.equal(w.startDate, "First day");
  assert.equal(w.emailsTab, "Emails and reminders");
  assert.deepEqual(volWords(true), w);
  // Every word a volunteer event changes has a main version, and vice versa.
  assert.deepEqual(Object.keys(w).sort(), Object.keys(words("band_contest")).sort());
});

test("pages that use the words keep main's for other kinds", () => {
  assert.match(confirmAgeProblem({ remembered: null, adultChecked: false, vol: false }) ?? "", /^Tick the box/);
  assert.match(confirmAgeProblem({ remembered: null, adultChecked: false, vol: true }) ?? "", /^Check the box/);
  const st = [{ id: "a" }];
  const it = [{ station_id: "a", claimed_count: 1, needed: 3 }];
  assert.equal(volunteerTotals(st, [], it, false).sentence, "1 of 3 things to bring covered");
  assert.equal(volunteerTotals(st, [], it, true).sentence, "1 of 3 items to bring covered");
});

test("the person in charge: Coordinator on volunteer events only, Lead and Your lead everywhere else (BC3)", () => {
  assert.equal(words("volunteer").leadLabel, "Coordinator:");
  assert.equal(words("volunteer").leadIs, "Coordinator is");
  assert.equal(yourLeadLabel("volunteer"), "Coordinator:");
  for (const kind of [...OTHERS, null, undefined]) {
    assert.equal(words(kind).leadLabel, "Lead:", String(kind));
    assert.equal(words(kind).leadIs, "lead is", String(kind));
    assert.equal(words(kind).leadsAre, "leads are", String(kind));
    assert.equal(yourLeadLabel(kind), "Your lead:", String(kind));
  }
});

test("conferences say check and package, and otherwise keep main's words (conference setup, E9 and CS3)", () => {
  const w = words("conference");
  assert.equal(w.tick, "check");
  assert.equal(w.Tick, "Check");
  assert.equal(w.ticked, "checked");
  assert.equal(w.NotTicked, "Not checked");
  assert.equal(w.plan, "package");
  assert.equal(w.canceling, "Canceling…");
  const main = words("band_contest");
  for (const key of Object.keys(main) as (keyof typeof main)[]) {
    if (!["tick", "Tick", "ticked", "NotTicked", "plan", "canceling"].includes(key)) assert.deepEqual(w[key], main[key], key);
  }
});

test("meetings take the conference word set: check, package, and Canceling (meetings setup, spec 2026-12-10 section 5)", () => {
  assert.deepEqual(words("meeting"), words("conference"));
  assert.equal(words("meeting").tick, "check");
  assert.equal(words("meeting").Tick, "Check");
  assert.equal(words("meeting").plan, "package");
  assert.equal(words("meeting").canceling, "Canceling…");
});
