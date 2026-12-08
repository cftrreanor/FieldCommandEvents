// Run with: npm test. The daily summary's parts in each kind's words (More options spec 2026-12-08, 12c).
import assert from "node:assert/strict";
import { test } from "node:test";
import { digestLine, digestParts } from "./notify-kinds.ts";

test("a volunteer event says sign-ups and jobs; other kinds keep today's words", () => {
  assert.deepEqual(
    digestParts("volunteer").map((p) => p.label),
    ["New sign-ups", "Changes (job or time swaps)", "Cancellations"],
  );
  assert.deepEqual(
    digestParts("band_contest").map((p) => p.label),
    ["New bookings", "Changes (station or time swaps)", "Cancellations"],
  );
});

test("the row names what's checked, with an Oxford comma", () => {
  assert.equal(digestLine("volunteer", { new_bookings: true, changes: true, cancellations: true }), "new sign-ups, changes, and cancellations");
  assert.equal(digestLine("volunteer", { new_bookings: true, changes: false, cancellations: true }), "new sign-ups and cancellations");
  assert.equal(digestLine("volunteer", { new_bookings: false, changes: true, cancellations: false }), "changes");
});
