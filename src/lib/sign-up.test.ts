import assert from "node:assert/strict";
import { test } from "node:test";
import { newPasswordProblem, passwordGuidelines } from "./password-strength.ts";
import { checkSignUp, greetingName, packageLine, roleFromBooth, signUpFreeUntil, waitClock } from "./sign-up.ts";

test("the last free day follows the offer, the role, and the package, then turns to a request", () => {
  const day = (o: Partial<Parameters<typeof signUpFreeUntil>[0]>) => signUpFreeUntil({ offerFree: null, pkg: "event", role: "teacher", today: "2027-01-10", ...o });
  assert.equal(day({}), "2027-06-30");
  assert.equal(day({ role: null, pkg: null }), "2027-06-30");
  assert.equal(day({ role: "other" }), "2027-02-01");
  assert.equal(day({ pkg: "schedule" }), "2027-02-01");
  assert.equal(day({ role: "other", today: "2027-02-01" }), "2027-02-01");
  assert.equal(day({ role: "other", today: "2027-02-02" }), null);
  assert.equal(day({ today: "2027-07-01" }), null);
  assert.equal(day({ offerFree: "2027-07-31", role: "other", pkg: "schedule", today: "2027-02-12" }), "2027-07-31");
});

test("a package's line comes from its settings", () => {
  assert.equal(packageLine({ event_types: ["meeting", "volunteer"], one_at_a_time: ["volunteer"], max_team: 2 }), "One volunteer event at a time, and meetings. 2 licenses.");
  assert.equal(packageLine({ event_types: ["volunteer", "fair", "school_visit", "meeting"], one_at_a_time: [], max_team: null }), "Volunteer events, school fairs, visitor check-in, and meetings. Unlimited licenses.");
  assert.equal(packageLine({ event_types: ["volunteer", "band_contest", "group_event", "meeting"], one_at_a_time: [], max_team: null }), "Band contests, festivals, volunteer events, and meetings. Unlimited licenses.");
  assert.equal(packageLine({ event_types: ["volunteer"], one_at_a_time: ["volunteer"], max_team: 1 }), "One volunteer event at a time. 1 license.");
});

test("every answer is checked at once", () => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ name: "Dana Whitfield", email: "dana.whitfield@lakesidehs", school: "", package: "event", password: "password1" })) f.set(k, v);
  assert.deepEqual(checkSignUp(f, ["event"]).errors, {
    email: "Enter an email like name@school.org",
    school: "Enter your school or program",
    role: "Choose your role",
    password: "This password is too common. Try three or four random words.",
  });
  f.set("email", " Dana.Whitfield@LakesideHS.org ");
  f.set("school", "Lakeside  High School Band");
  f.set("role", "director");
  f.set("password", "copper trombone picnic river");
  const ok = checkSignUp(f, ["event"]);
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.answers.email, "dana.whitfield@lakesidehs.org");
  assert.equal(ok.answers.school, "Lakeside High School Band");
  assert.equal(checkSignUp(f, ["schedule"]).errors.package, "Choose your package");
});

test("password guidelines", () => {
  const about = { email: "dana.whitfield@lakesidehs.org", name: "Dana Whitfield" };
  assert.deepEqual(passwordGuidelines("whitfield22", about).map((g) => g.ok), [true, false, true]);
  assert.equal(newPasswordProblem("short", about), "Use at least 8 characters");
  assert.equal(newPasswordProblem("é".repeat(40)), "Keep it to 72 characters");
  assert.equal(newPasswordProblem("copper trombone picnic river", about), null);
});

test("booth roles and the resend clock", () => {
  assert.deepEqual(["director", "assistant", "administrator", "booster", "other"].map(roleFromBooth), ["director", "staff", "staff", "booster", "other"]);
  assert.equal(waitClock(42), "0:42");
  assert.equal(waitClock(60), "1:00");
});

test("our emails greet by name, never with a web address", () => {
  assert.deepEqual(["Dana Whitfield", "José", "O'Neil Reed", "Mary-Ann", "J. Smith"].map(greetingName), ["Dana", "José", "O'Neil", "Mary-Ann", "J."]);
  assert.deepEqual(["claim-prize.example.com", "https://x.co", "a@b.co", "$500"].map(greetingName), ["there", "there", "there", "there"]);
});
