// Run with: npm test. The stored Zoom and Google keys round-trip, never appear as plain text, and can't be read or
// quietly changed without VIDEO_TOKEN_KEY (docs/design-specs/2026-12-20-video-links.md, slice 1).
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { openToken, sealToken } from "./video-crypto.ts";

const key = randomBytes(32).toString("base64");
const other = randomBytes(32).toString("base64");

test("a sealed key opens back to the same text, and isn't stored as plain text", () => {
  const sealed = sealToken("zoom-refresh-123", key);
  assert.ok(sealed.startsWith("v1:"));
  assert.ok(!sealed.includes("zoom-refresh-123"));
  assert.equal(openToken(sealed, key), "zoom-refresh-123");
});

test("sealing the same key twice gives different text", () => {
  assert.notEqual(sealToken("same", key), sealToken("same", key));
});

test("the wrong key can't open it", () => {
  assert.throws(() => openToken(sealToken("secret", key), other));
});

test("a changed sealed key is refused, not read", () => {
  const sealed = sealToken("secret", key);
  const bytes = Buffer.from(sealed.slice(3), "base64");
  bytes[bytes.length - 1] ^= 1;
  assert.throws(() => openToken(`v1:${bytes.toString("base64")}`, key));
});

test("a missing or short VIDEO_TOKEN_KEY is an error, never a silent plain-text save", () => {
  assert.throws(() => sealToken("secret", undefined));
  assert.throws(() => sealToken("secret", "too-short-password"));
});
