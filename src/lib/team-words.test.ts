import assert from "node:assert/strict";
import test from "node:test";
import { eventAccess, undoToldWords, roomWords, canAddNow, endedShortLine, freesWords, leaveBackWords, toGo, undoWords, endedLicenseWords, endedStaffWords, noWayBackWords, overCountWords, overLicensesLine, staffClosedWords } from "./team-words.ts";

// The same words as team_add_reason in supabase/migrations/20270215000000_free_limits.sql (and its security tests).
test("ended package, team over Free's licenses, with invitations", () => {
  assert.equal(
    endedLicenseWords({ used: 6, invited: 2, max: 2, plan: "Free" }).text,
    "Your team uses 6 licenses (4 people and 2 invitations), and the Free package includes 2. Everyone on it keeps their access, and invitations already sent still work. To add someone, write to us about a package with more licenses, or make room: the Free package includes 2 licenses and your team is using 6. Remove 5 people or invitations, and you'll have room for someone new.",
  );
});

test("ended package, no invitations", () => {
  assert.equal(
    endedLicenseWords({ used: 3, invited: 0, max: 2, plan: "Free" }).text,
    "Your team has 3 people, and the Free package includes 2 licenses. Everyone on it keeps their access. To add someone, write to us about a package with more licenses, or make room: the Free package includes 2 licenses and your team is using 3. Remove 2 people, and you'll have room for someone new.",
  );
  assert.match(endedLicenseWords({ used: 2, invited: 0, max: 2, plan: "Free" }).fix, /Remove 1 person, and you'll have room for someone new\.$/);
  // One license: nobody can be removed to make room (the Account Host stays), so only the package.
  assert.equal(endedLicenseWords({ used: 1, invited: 0, max: 1, plan: "Free" }).fix, "To add someone, write to us about a package with more licenses.");
});

test("screens put the address slot in", () => {
  assert.match(endedLicenseWords({ used: 3, invited: 1, max: 2, plan: "Free" }, true).fix, /^To add someone, write to us at \{email\} about a package/);
  assert.match(endedLicenseWords({ used: 3, invited: 1, max: 2, plan: "Free" }).lead, /\(2 people and 1 invitation\)/);
  assert.match(endedLicenseWords({ used: 3, invited: 1, max: 2, plan: "Free" }).fix, /Remove 2 people or invitations, and you'll have room for someone new\.$/);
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

// My team (docs/design-specs/2026-12-06-my-team.md, round 4): every number from one helper.
test("the number to remove is the real count, and says what it is for", () => {
  assert.equal(toGo(6, 2), 5);
  assert.equal(toGo(5, 2), 4);
  assert.equal(toGo(1, 2), 0);
  assert.equal(freesWords({ used: 6, max: 2, plan: "Free", eventStaff: false }), "Your team will use 5 licenses. The Free package includes 2, so remove 4 more to make room for someone new");
  assert.equal(freesWords({ used: 3, max: 2, plan: "Free", eventStaff: false }), "Your team will use 2 licenses. The Free package includes 2, so remove 1 more to make room for someone new");
  assert.equal(roomWords(4), "Remove 4 more to make room for someone new");
  assert.equal(roomWords(0), "You have room for someone new");
  assert.equal(freesWords({ used: 2, max: 2, plan: "Free", eventStaff: false }), "A license opens up");
  assert.equal(freesWords({ used: 9, max: null, plan: "Event Command", eventStaff: true }), null);
});

test("the ended lines", () => {
  assert.equal(endedShortLine({ kind: "pilot", packageName: "Event Command", day: "Nov 30" }), "Your free Event Command pilot ended Nov 30.");
  assert.equal(endedShortLine({ kind: "trial", packageName: "Event Command", day: "Nov 30" }), "Your free Event Command trial ended Nov 30.");
  assert.equal(endedShortLine({ kind: "offer", packageName: "Event Command", day: "Nov 30", campaign: "TMEA 2027" }), "Your TMEA 2027 free period for Event Command ended Nov 30.");
  assert.equal(endedShortLine({ kind: "lapsed", packageName: "Event Command", day: "Nov 30" }), "Your Event Command package ended Nov 30.");
  assert.equal(endedShortLine({ kind: "lapsed", packageName: "Event Command", day: null }), "Your Event Command package ended.");
});

// The same cases as team_can_add's security tests (20270227000000_my_team.sql), so the page and the database agree (E6).
test("canAddNow follows team_can_add", () => {
  const eventCommand = { used: 9, max: null, plan: "Event Command", eventStaff: true };
  const free = { used: 1, max: 2, plan: "Free", eventStaff: false };
  const full = { used: 5, max: 5, plan: "Volunteer Command", eventStaff: true };
  const over = { used: 6, max: 2, plan: "Free", eventStaff: false };
  assert.ok(canAddNow(eventCommand, true) && canAddNow(eventCommand, false));
  assert.ok(!canAddNow(free, true) && canAddNow(free, false));
  assert.ok(!canAddNow(full, true) && canAddNow(full, true, true) && canAddNow(full, false, true));
  assert.ok(!canAddNow(over, false, true));
});

test("undo and leave words", () => {
  const over = { used: 6, max: 2, plan: "Free", eventStaff: false };
  assert.deepEqual(undoWords(over, true, true, 10), { text: "You can't undo this. On the Free package, you can't add a Volunteer Lead or Coordinator back.", strong: true });
  assert.equal(undoWords(over, false, true, 10).text, "You can undo this only if your team ends up under the limit");
  assert.equal(undoWords({ used: 3, max: 5, plan: "Volunteer Command", eventStaff: true }, true, true, 10).text, "You can undo this for 10 minutes, or invite them again later from Removed or left recently");
  assert.equal(leaveBackWords({ canComeBack: false, staffIncluded: false, role: "Coordinator", accountHost: "Dana Whitfield" }).text, "Your account is on the Free package, which doesn't include Coordinators, so you can't be invited back.");
  assert.equal(leaveBackWords({ canComeBack: false, staffIncluded: true, role: "Volunteer Lead", accountHost: "Dana Whitfield" }).text, "There's been a change to the account, so you can't be invited back right now. Ask Dana Whitfield if you have questions.");
  assert.equal(leaveBackWords({ canComeBack: true, staffIncluded: true, role: "Coordinator", accountHost: "Dana Whitfield" }).text, "To come back, ask Dana Whitfield to invite you again");
});

// The 10-day line (re-check R4, E6): day 10 after the event is still open, day 11 is closed, by the calendar day where
// the event is held. The same instant is a different day far east (UTC+14) and far west (UTC-11); the database's
// matching cases are in supabase/tests/security_test.sql ("The 10-day line").
test("eventAccess: day 10 open, day 11 closed, far east (Pacific/Kiritimati)", () => {
  const now = "2026-12-20T10:00:00Z"; // Dec 21, 00:00 in Kiritimati
  assert.deepEqual(eventAccess("2026-12-11", "Pacific/Kiritimati", now), { ended: true, accessUntil: "2026-12-21", accessOpen: true });
  assert.deepEqual(eventAccess("2026-12-10", "Pacific/Kiritimati", now), { ended: true, accessUntil: "2026-12-20", accessOpen: false });
});

test("eventAccess: day 10 open, day 11 closed, far west (Pacific/Pago_Pago)", () => {
  const now = "2026-12-20T10:00:00Z"; // Dec 19, 23:00 in Pago Pago
  assert.deepEqual(eventAccess("2026-12-09", "Pacific/Pago_Pago", now), { ended: true, accessUntil: "2026-12-19", accessOpen: true });
  assert.deepEqual(eventAccess("2026-12-08", "Pacific/Pago_Pago", now), { ended: true, accessUntil: "2026-12-18", accessOpen: false });
});

test("eventAccess: the same event, the same moment, open far west and closed far east", () => {
  const now = "2026-12-20T10:00:00Z";
  assert.equal(eventAccess("2026-12-10", "Pacific/Pago_Pago", now).accessOpen, true);
  assert.equal(eventAccess("2026-12-10", "Pacific/Kiritimati", now).accessOpen, false);
  assert.equal(eventAccess("2026-12-19", "Pacific/Pago_Pago", now).ended, false);
  assert.equal(eventAccess("2026-12-19", "Pacific/Kiritimati", now).ended, true);
});

test("undo: who was told, by name (re-check R8)", () => {
  assert.equal(undoToldWords("Colin", true, []), "We've let Colin know.");
  assert.equal(undoToldWords("Colin", false, ["Lena Okafor"]), "We've let Lena Okafor know Colin is back.");
  assert.equal(undoToldWords("Colin", true, ["Lena Okafor"]), "We've let Colin and Lena Okafor know Colin is back.");
  assert.equal(undoToldWords("Colin", true, ["Lena Okafor", "Priya Shah"]), "We've let Colin, Lena Okafor, and Priya Shah know Colin is back.");
  assert.equal(undoToldWords("Colin", false, []), "");
});
