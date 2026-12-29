import assert from "node:assert/strict";
import { test } from "node:test";
import { pickAccount } from "./pick-account.ts";

test("their own open account comes first, and a closed one only when there's nothing else", () => {
  const org = (id: string, closed = false) => ({ id, closed_at: closed ? "2026-12-01" : null });
  assert.equal(pickAccount([org("helps"), org("mine")], new Set(["mine"])), "mine");
  assert.equal(pickAccount([org("old", true), org("mine")], new Set(["old", "mine"])), "mine");
  assert.equal(pickAccount([org("old", true), org("helps")], new Set(["old"])), "helps");
  assert.equal(pickAccount([org("old", true)], new Set(["old"])), "old");
  assert.equal(pickAccount([], new Set()), null);
});
