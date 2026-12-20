// Zoom's signed calls to us (docs/design-specs/2026-12-20-video-links.md, slice 1). Zoom signs each request with the
// app's secret token: x-zm-signature is "v0=" + HMAC-SHA256 of "v0:{x-zm-request-timestamp}:{raw body}". Pure, so
// npm test can check it.
import { createHmac, timingSafeEqual } from "node:crypto";

/** Requests older than this are refused, so a captured one can't be replayed later. */
export const MAX_AGE_SECONDS = 300;

export function zoomSignature(secret: string, timestamp: string, body: string): string {
  return `v0=${createHmac("sha256", secret).update(`v0:${timestamp}:${body}`).digest("hex")}`;
}

export function zoomSignatureOk(
  secret: string,
  headers: { signature: string | null; timestamp: string | null },
  body: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const { signature, timestamp } = headers;
  if (!signature || !timestamp || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > MAX_AGE_SECONDS) return false;
  const given = Buffer.from(signature);
  const expected = Buffer.from(zoomSignature(secret, timestamp, body));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Zoom's check that the address is ours: it sends a plainToken, and we answer with it signed. */
export function zoomUrlValidation(secret: string, plainToken: string) {
  return { plainToken, encryptedToken: createHmac("sha256", secret).update(plainToken).digest("hex") };
}
