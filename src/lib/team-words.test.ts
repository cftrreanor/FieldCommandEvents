import assert from "node:assert/strict";
import test from "node:test";
import { endedLicenseWords, endedStaffWords, noWayBackWords, overCountWords, overLicensesLine, staffClosedWords } from "./team-words.ts";

// The same words as team_add_reason in supabase/migrations/20270215000000_free_limits.sql (and its security tests).
test("ended package, team over Free's licenses, with invitations", () => {
  assert.equal(
    endedLicenseWords({ used: 6, invited: 2, max: 2, plan: "Free" }).text,
    "Your team uses 6 licenses (4 people and 2 invitations), and the Free package includes 2. Everyone on it keeps their access, and invitations already sent still work. To add someone, write to us about a package with more licenses, or get your team down to 1 license by removing 5 people or invitations.",
  );
});

test("ended package, no invitations", () => {
  assert.equal(
    endedLicenseWords({ used: 3, invited: 0, max: 2, plan: "Free" }).text,
    "Your team has 3 people, and the Free package includes 2 licenses. Everyone on it keeps their access. To add someone, write to us about a package with more licenses, or get your team down to 1 license by removing 2 people.",
  );
  assert.match(endedLicenseWords({ used: 2, invited: 0, max: 2, plan: "Free" }).fix, /by removing 1 person\.$/);
  // One license: nobody can be removed to make room (the Account Host stays), so only the package.
  assert.equal(endedLicenseWords({ used: 1, invited: 0, max: 1, plan: "Free" }).fix, "To add someone, write to us about a package with more licenses.");
});

test("screens put the address slot in", () => {
  assert.match(endedLicenseWords({ used: 3, invited: 1, max: 2, plan: "Free" }, true).fix, /^To add someone, write to us at \{email\} about a package/);
  assert.match(endedLicenseWords({ used: 3, invited: 1, max: 2, plan: "Free" }).lead, /\(2 people and 1 invitation\)/);
  assert.match(endedLicenseWords({ used: 3, invited: 1, max: 2, plan: "Free" }).fix, /removing 2 people or invitations\.$/);
});

test("Volunteer Leads and Coordinators", () => {
  assert.equal(
    endedStaffWords("Free", true),
    "You can't add Volunteer Leads or Coordinators on the Free package. The ones you have keep their access. Write to us about a package that includes them.",
  );
  assert.equal(endedStaffWords("Free", false), "You can't add Volunteer Leads or Coordinators on the Free package. Write to us about a package that includes them.");
  assert.match(endedStaffWords("Free", false, true), /Write to us at \{email\} about/);
  assert.equal(noWayBackWords("Free"), "On the Free package, you can't add a Volunteer Lead or Coordinator back after removing them");
});

test("nobody new as a Coordinator: hosts, Volunteer Leads, and Free all along", () => {
  const base = { plan: "Free", haveSome: true, many: "Coordinators" };
  assert.equal(staffClosedWords({ ...base, ended: true, isHost: true }), endedStaffWords("Free", true));
  assert.equal(
    staffClosedWords({ ...base, ended: true, isHost: false, accountHost: "Jordan Ellis" }),
    "You can't add Coordinators on the Free package. The ones you have keep their access. Ask Jordan Ellis about a package that includes them.",
  );
  assert.equal(
    staffClosedWords({ ...base, ended: true, isHost: true, askHost: true, accountHost: "Jordan Ellis" }),
    "You can't add Volunteer Leads or Coordinators on the Free package. The ones you have keep their access. Ask Jordan Ellis about a package that includes them.",
  );
  assert.equal(
    staffClosedWords({ ...base, ended: false, isHost: true }),
    "You can't add Volunteer Leads or Coordinators on the Free package. To add them, see your package on the Account page.",
  );
});

test("the over-the-limit count and line", () => {
  const c = overCountWords({ used: 6, invited: 2, max: 2, plan: "Free" });
  assert.equal(
    c.count + c.rest,
    "6 licenses in use: 4 people and 2 open invitations (Volunteer Leads and Coordinators each use one). The Free package includes 2. A license is one spot on your team.",
  );
  assert.equal(overLicensesLine(6, 2, "Free"), "Licenses: 6 in use, and the Free package includes 2");
  assert.equal(overLicensesLine(2, 2, "Free"), null);
  assert.equal(overLicensesLine(9, null, "Event Command"), null);
});
