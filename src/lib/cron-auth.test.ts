// Run with: npm test. The video job's password check: exact match passes, stray spaces are forgiven, anything else
// fails with a description that never contains the password.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cronAuth } from "./cron-auth.ts";

const secret = "abcdefghijklmnopqrstuvwxyz123456";

test("the right password passes", () => {
  assert.deepEqual(cronAuth(`Bearer ${secret}`, secret), { ok: true });
});

test("a line break or spaces around either copy are forgiven", () => {
  assert.deepEqual(cronAuth(`Bearer ${secret} `, `${secret}\n`), { ok: true });
  assert.deepEqual(cronAuth(`Bearer  ${secret}`, ` ${secret}`), { ok: true });
});

test("a wrong password fails, and the description says how without saying what", () => {
  const r = cronAuth(`Bearer "${secret}"`, `${secret}\n`);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.deepEqual(r.shape, {
    header: "Bearer",
    givenLength: 34,
    expectedLength: 32,
    givenHadEdgeSpace: false,
    expectedHadEdgeSpace: true,
    givenHasQuotes: true,
  });
  assert.ok(!JSON.stringify(r.shape).includes("abc"));
});

test("no header, or no Bearer, fails", () => {
  assert.equal(cronAuth(null, secret).ok, false);
  const r = cronAuth(secret, secret);
  assert.ok(!r.ok && r.shape.header === "no Bearer");
});

test("an empty password never lets an empty header in", () => {
  assert.equal(cronAuth("Bearer ", "  ").ok, false);
});
