import { timingSafeEqual } from "node:crypto";

// The password check for jobs that call the site on a schedule (the video job, from Supabase). Spaces or a line break
// around either copy of the password are ignored: they creep in when it's pasted into Vercel or Supabase. When the
// check fails, `shape` says how the two differ without saying anything about the password itself, so it can go to
// Sentry and settle "which copy is wrong" (owner, 2026-12-20).

export type CronAuthShape = {
  header: "missing" | "no Bearer" | "Bearer";
  givenLength: number;
  expectedLength: number;
  givenHadEdgeSpace: boolean;
  expectedHadEdgeSpace: boolean;
  givenHasQuotes: boolean;
};

export function cronAuth(
  authorization: string | null,
  secret: string,
): { ok: true } | { ok: false; shape: CronAuthShape } {
  const raw = authorization ?? "";
  const bearer = /^Bearer\s+/i.exec(raw);
  const given = bearer ? raw.slice(bearer[0].length).trim() : "";
  const expected = secret.trim();
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (bearer && expected && a.length === b.length && timingSafeEqual(a, b)) return { ok: true };
  const givenRaw = bearer ? raw.slice(bearer[0].length) : "";
  return {
    ok: false,
    shape: {
      header: authorization === null ? "missing" : bearer ? "Bearer" : "no Bearer",
      givenLength: given.length,
      expectedLength: expected.length,
      givenHadEdgeSpace: givenRaw !== givenRaw.trim(),
      expectedHadEdgeSpace: secret !== expected,
      givenHasQuotes: /["']/.test(given),
    },
  };
}
