import assert from "node:assert/strict";
import { test } from "node:test";
import { stillNeeded, type VisitorForm } from "./visitor-form.ts";

const child = (name = "", teacher = "", grade = "") => ({ name, teacher, grade });
const empty: VisitorForm = { you: { first: "", last: "" }, email: "", children: [child()], otherAdults: [], idAgreed: false };
const full: VisitorForm = { you: { first: "Rosa", last: "Van Dyke" }, email: "rosa@example.com", children: [child("Zoe Van Dyke", "Lee", "2nd")], otherAdults: [], idAgreed: true };

test("an empty form names the four things to fill in", () => {
  assert.deepEqual(stillNeeded(empty), ["your name", "your email", "your child's name", "the photo ID box"]);
});
test("a full form needs nothing", () => assert.deepEqual(stillNeeded(full), []));
test("half a name says which half", () => {
  assert.deepEqual(stillNeeded({ ...full, you: { first: "Rosa", last: " " } }), ["your last name"]);
  assert.deepEqual(stillNeeded({ ...full, you: { first: "", last: "Van Dyke" } }), ["your first name"]);
});
test("teacher and grade come up once the child's name is in", () => {
  assert.deepEqual(stillNeeded({ ...full, children: [child("Zoe")] }), ["your child's teacher and grade"]);
  assert.deepEqual(stillNeeded({ ...full, children: [child("Zoe", "Lee")] }), ["your child's grade"]);
  assert.deepEqual(stillNeeded({ ...full, children: [child("Zoe", "Lee", "2nd"), child()] }), ["each child's name"]);
});
test("a blank added adult counts", () => {
  assert.deepEqual(stillNeeded({ ...full, otherAdults: [{ first: "Ben", last: "Holloway" }, { first: "", last: "" }] }), ["adult 3's name"]);
});
