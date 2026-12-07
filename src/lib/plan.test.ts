// Run with: npm test (node's built-in test runner; Node strips the types).
import assert from "node:assert/strict";
import { test } from "node:test";
import { includedLines, type AccountPlan } from "./plan.ts";

const plan = (p: Partial<AccountPlan>): AccountPlan => ({
  package: "event",
  package_name: "Event Command",
  active: "event",
  active_name: "Event Command",
  rate: "standard",
  event_types: ["volunteer"],
  own_event_types: ["volunteer"],
  one_at_a_time: [],
  weekly_hours: true,
  max_team: null,
  event_staff: true,
  volunteer_history: true,
  volunteer_tracking: true,
  team: 1,
  published: {},
  passes_unused: {},
  pass_total_cents: 0,
  ...p,
});
const teamLine = (p: AccountPlan) => includedLines(p).find((l) => /licenses?\b/.test(l) && !l.startsWith("Volunteer tracking"));

test("includedLines: Volunteer Leads and Coordinators only when the package includes them", () => {
  const staffLine = (p: AccountPlan) => includedLines(p).find((l) => l.startsWith("Volunteer Leads and Coordinators"));
  assert.equal(teamLine(plan({})), "Unlimited licenses, and volunteers, families, spectators, and visiting directors never need one");
  assert.equal(teamLine(plan({ max_team: 5 })), "5 licenses, and volunteers, families, spectators, and visiting directors never need one");
  assert.equal(teamLine(plan({ max_team: 2, event_staff: false })), "2 licenses, and volunteers, families, spectators, and visiting directors never need one");
  assert.equal(staffLine(plan({})), "Volunteer Leads and Coordinators, each using a license");
  assert.equal(staffLine(plan({ event_staff: false })), "Volunteer Leads and Coordinators aren't included", "unlimited licenses without event staff don't claim them");
  // No periods inside a bullet.
  for (const line of includedLines(plan({ max_team: 2, event_staff: false }))) assert.ok(!/\. /.test(line), line);
});
