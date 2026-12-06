import assert from "node:assert/strict";
import test from "node:test";
import { endedLicenseWords, endedStaffWords, overLicensesLine } from "./team-words.ts";

// The same words as team_add_reason in supabase/migrations/20270215000000_free_limits.sql (and its security tests).
test("ended package, team over Free's licenses, with invitations", () => {
  assert.equal(
    endedLicenseWords({ used: 6, invited: 2, max: 2, plan: "Free" }).text,
    "Your team uses 6 licenses (4 people and 2 invitations), and the Free package includes 2. Everyone on it keeps their access, and invitations already sent still work. To add someone, remove people or cancel invitations until there's room, or write to us about a package with more licenses.",
  );
});

test("ended package, no invitations", () => {
  assert.equal(
    endedLicenseWords({ used: 3, invited: 0, max: 2, plan: "Free" }).text,
    "Your team has 3 people, and the Free package includes 2 licenses. Everyone on it keeps their access. To add someone, remove people until there's room, or write to us about a package with more licenses.",
  );
  assert.match(endedLicenseWords({ used: 1, invited: 0, max: 1, plan: "Free" }).lead, /has 1 person, and the Free package includes 1 license\./);
});

test("screens put the address in", () => {
  assert.match(endedLicenseWords({ used: 3, invited: 1, max: 2, plan: "Free" }, "help@example.com").fix, /or write to us at help@example\.com about a package/);
  assert.match(endedLicenseWords({ used: 3, invited: 1, max: 2, plan: "Free" }).lead, /\(2 people and 1 invitation\)/);
});

test("Volunteer Leads and Coordinators", () => {
  assert.equal(
    endedStaffWords("Free", true),
    "The Free package doesn't include Volunteer Leads and Coordinators. The ones you have keep their access. Write to us about a package that includes them.",
  );
  assert.equal(endedStaffWords("Free", false), "The Free package doesn't include Volunteer Leads and Coordinators. Write to us about a package that includes them.");
  assert.match(endedStaffWords("Free", false, "help@example.com"), /Write to us at help@example\.com about/);
});

test("the over-the-limit line", () => {
  assert.equal(overLicensesLine(6, 2, "Free"), "Licenses: 6 in use. Free includes 2");
  assert.equal(overLicensesLine(2, 2, "Free"), null);
  assert.equal(overLicensesLine(9, null, "Event Command"), null);
});
