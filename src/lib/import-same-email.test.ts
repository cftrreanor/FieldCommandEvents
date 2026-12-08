// Run with: npm test. Owner BC5's stopgap (E15): a parent and a teen with one email are never merged in an import.
import assert from "node:assert/strict";
import { test } from "node:test";
import { splitSharedEmail } from "./import-same-email.ts";

test("a parent and a teen with one email: the first is kept, the other skipped with the reason", () => {
  const { keep, skipped } = splitSharedEmail([
    { row: 2, name: "Dana Park" },
    { row: 4, name: "Leo Park" },
  ]);
  assert.deepEqual(keep.map((r) => r.row), [2]);
  assert.deepEqual(skipped, [{ rows: [4], message: "Leo Park uses the same email as Dana Park. Add them one at a time for now" }]);
});

test("the same person on two shifts stays one person, whatever the spacing or case", () => {
  const { keep, skipped } = splitSharedEmail([
    { row: 2, name: "Dana Park" },
    { row: 3, name: "  dana  park " },
    { row: 5, name: "Leo  Park" },
  ]);
  assert.deepEqual(keep.map((r) => r.row), [2, 3]);
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].message, "Leo Park uses the same email as Dana Park. Add them one at a time for now");
});

test("one row, or none: nothing skipped", () => {
  assert.deepEqual(splitSharedEmail([{ row: 2, name: "Ava Lin" }]).skipped, []);
  assert.deepEqual(splitSharedEmail([]), { keep: [], skipped: [] });
});
