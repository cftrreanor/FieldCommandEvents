// Run with: npm test. The words a group sign-up shows as people are added, and the names a parent's confirmation
// email and done screen use ("Maya and Sam are signed up").
import assert from "node:assert/strict";
import { test } from "node:test";
import { GUARDIAN_CONSENT, TEEN_CONSENT, consentWording, firstNames, groupProgress } from "./group-signup.ts";

test("the booker with a shift counts themselves, and the room left", () => {
  assert.equal(groupProgress(0), "Just you · room for 6 more");
  assert.equal(groupProgress(1), "You + 1 other · room for 5 more");
  assert.equal(groupProgress(6), "You + 6 others · that's the most for one sign-up");
});

test("only people already saved count; the one being added is said separately", () => {
  assert.equal(groupProgress(0, true, true), "Just you · adding 1 more · room for 6 more");
  assert.equal(groupProgress(1, true, true), "You + 1 other · adding 1 more · room for 5 more");
});

test("a parent signing up only their child counts the children added", () => {
  assert.equal(groupProgress(0, false, true), "Adding your first child · room for 6");
  assert.equal(groupProgress(1, false), "1 child added · room for 5 more");
  assert.equal(groupProgress(1, false, true), "1 child added · adding 1 more · room for 5 more");
  assert.equal(groupProgress(2, false), "2 children added · room for 4 more");
});

test("the permission words: the teen version only when no one else in the sign-up is under 18", () => {
  assert.equal(consentWording(false, false), null);
  assert.equal(consentWording(true, false), TEEN_CONSENT);
  assert.equal(consentWording(false, true), GUARDIAN_CONSENT);
  // A teen adding a friend under 18: the version that covers each volunteer under 18.
  assert.equal(consentWording(true, true), GUARDIAN_CONSENT);
  // An adult adding one child: that child's name, the same words the form shows.
  assert.equal(consentWording(false, true, ["Sam B."]), "I'm Sam's parent or legal guardian, or I have their permission to sign Sam up.");
  assert.equal(consentWording(false, true, ["Sam B.", "Ava B."]), GUARDIAN_CONSENT);
  assert.equal(consentWording(true, true, ["Sam B."]), GUARDIAN_CONSENT);
});

test("first names, with the Oxford comma", () => {
  assert.equal(firstNames(["Maya O."]), "Maya");
  assert.equal(firstNames(["Maya O.", "Sam O."]), "Maya and Sam");
  assert.equal(firstNames(["Maya O.", "Sam O.", "Ava O."]), "Maya, Sam, and Ava");
});
