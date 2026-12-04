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
  assert.equal(teamLine(plan({})), "Unlimited licenses, including Volunteer Leads and Coordinators. Volunteers, families, spectators, and visiting directors never need a license");
  assert.equal(teamLine(plan({ event_staff: false })), "Unlimited licenses. Volunteers, families, spectators, and visiting directors never need a license", "unlimited licenses without event staff don't claim them");
  assert.equal(teamLine(plan({ max_team: 5 })), "5 licenses, including Volunteer Leads and Coordinators. Volunteers, families, spectators, and visiting directors never need a license");
  assert.equal(teamLine(plan({ max_team: 2, event_staff: false })), "2 licenses. Volunteers, families, spectators, and visiting directors never need a license");
});
