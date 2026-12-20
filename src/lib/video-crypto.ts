// Seals the Zoom and Google keys we keep for each organizer (video_connections.refresh_token_enc). A stored key can
// make and remove meetings in someone's real account, so it is never kept as plain text: AES-256-GCM, keyed by the
// SHA-256 of VIDEO_TOKEN_KEY, a long random password (32+ characters) in Vercel's settings. "v1:" leaves room to
// change keys later.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const PREFIX = "v1:";

function keyFrom(raw: string | undefined): Buffer {
  if (!raw || raw.length < 32) throw new Error("VIDEO_TOKEN_KEY must be a random password of 32 or more characters");
  return createHash("sha256").update(raw).digest();
}

export function sealToken(plain: string, rawKey = process.env.VIDEO_TOKEN_KEY): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(rawKey), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function openToken(sealed: string, rawKey = process.env.VIDEO_TOKEN_KEY): string {
  if (!sealed.startsWith(PREFIX)) throw new Error("Unknown sealed-token format");
  const all = Buffer.from(sealed.slice(PREFIX.length), "base64");
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(rawKey), all.subarray(0, 12));
  decipher.setAuthTag(all.subarray(12, 28));
  return Buffer.concat([decipher.update(all.subarray(28)), decipher.final()]).toString("utf8");
}
