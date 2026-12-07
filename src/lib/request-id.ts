/**
 * A new request id (a UUID) for a save that must happen once, even if it's sent twice: a double tap, a retry after
 * a dropped connection, or a save queued while offline. `crypto.randomUUID` is missing on older phones and on pages
 * served over plain http, so this falls back to `crypto.getRandomValues`, then to Math.random (the id only has to be
 * unique to this person, not secret).
 */
export function newRequestId(): string {
  const c = typeof globalThis !== "undefined" ? (globalThis.crypto as Crypto | undefined) : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
