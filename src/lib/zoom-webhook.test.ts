// Run with: npm test. Only calls Zoom signed with our secret, sent in the last five minutes, are believed
// (docs/design-specs/2026-12-20-video-links.md, slice 1).
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { MAX_AGE_SECONDS, zoomSignature, zoomSignatureOk, zoomUrlValidation } from "./zoom-webhook.ts";

const secret = "test-secret";
const body = JSON.stringify({ event: "app_deauthorized", payload: { user_id: "abc" } });
const now = 1_800_000_000;
const ts = String(now);

test("a request Zoom signed just now is believed", () => {
  assert.ok(zoomSignatureOk(secret, { signature: zoomSignature(secret, ts, body), timestamp: ts }, body, now));
});

test("a changed body, another secret, or no signature is refused", () => {
  const sig = zoomSignature(secret, ts, body);
  assert.ok(!zoomSignatureOk(secret, { signature: sig, timestamp: ts }, body.replace("abc", "xyz"), now));
  assert.ok(!zoomSignatureOk("other", { signature: sig, timestamp: ts }, body, now));
  assert.ok(!zoomSignatureOk(secret, { signature: null, timestamp: ts }, body, now));
  assert.ok(!zoomSignatureOk(secret, { signature: sig, timestamp: "soon" }, body, now));
});

test("an old request is refused, so it can't be replayed", () => {
  const old = String(now - MAX_AGE_SECONDS - 1);
  assert.ok(!zoomSignatureOk(secret, { signature: zoomSignature(secret, old, body), timestamp: old }, body, now));
});

test("the address check answers with the token signed by our secret", () => {
  const r = zoomUrlValidation(secret, "plain123");
  assert.equal(r.plainToken, "plain123");
  assert.equal(r.encryptedToken, createHmac("sha256", secret).update("plain123").digest("hex"));
});
