// Run with: npm test. The words a group sign-up shows as people are added, and the names a parent's confirmation
// email and done screen use ("Maya and Sam are signed up").
import assert from "node:assert/strict";
import { test } from "node:test";
import { firstNames, groupProgress } from "./group-signup.ts";

test("the booker with a shift counts themselves, and the room left", () => {
  assert.equal(groupProgress(0), "Just you · room for 6 more");
  assert.equal(groupProgress(1), "You + 1 other · room for 5 more");
  assert.equal(groupProgress(6), "You + 6 others · that's the most for one sign-up");
});

test("a parent signing up only their child counts the people added", () => {
  assert.equal(groupProgress(1, false), "1 person added · room for 5 more");
  assert.equal(groupProgress(2, false), "2 people added · room for 4 more");
});

test("first names, with the Oxford comma", () => {
  assert.equal(firstNames(["Maya O."]), "Maya");
  assert.equal(firstNames(["Maya O.", "Sam O."]), "Maya and Sam");
  assert.equal(firstNames(["Maya O.", "Sam O.", "Ava O."]), "Maya, Sam, and Ava");
});
