import "server-only";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { emailLayout, sendEmail } from "@/lib/email";
import { KIOSK_COOKIE, parseKioskCookie } from "@/lib/kiosk-rules";
import { isSchemaError } from "@/lib/schema-check";
import { createAdminClient } from "@/lib/supabase/server";
import { customWords, loadSystemEmail } from "@/lib/system-email-overrides";
import { formatDate, formatTime, utcToZonedDate } from "@/lib/time";

// The volunteer sign-up kiosk's server side (issue 491; docs/design-specs/2026-12-13-volunteer-kiosk.md). The device
// proves its run with an httpOnly cookie ("<run id>.<secret>"); the database keeps only the secret's SHA-256 and the
// PIN's scrypt hash (20270307000000_volunteer_kiosk.sql). Nothing here reads or writes the volunteer device pass:
// the kiosk never remembers anyone.

const scrypt = promisify(scryptCb) as (pin: string, salt: Buffer, len: number) => Promise<Buffer>;

/** The SHA-256 of the cookie's secret, as the database keeps it. */
export function tokenHash(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

/** A new device secret for a run. */
export function newSecret() {
  return randomBytes(32).toString("base64url");
}

/** "scrypt$<salt>$<hash>": four digits are few, so the hash is slow and salted, and only the server ever checks it. */
export async function hashPin(pin: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(pin, salt, 32);
  return `scrypt$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function pinMatches(pin: string, stored: string) {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64url");
  const got = await scrypt(pin, Buffer.from(salt, "base64url"), want.length);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Puts the kiosk on this device. httpOnly: the page's own code can't read it, and it never goes in the address. */
export async function setKioskCookie(runId: string, secret: string) {
  (await cookies()).set(KIOSK_COOKIE, `${runId}.${secret}`, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    // No time limit on the kiosk (owner, 2026-12-13): it lasts until the PIN, End kiosk, or a fresh sign-in.
    maxAge: 60 * 60 * 24 * 60,
  });
}

export async function clearKioskCookie() {
  (await cookies()).delete(KIOSK_COOKIE);
}

/** The run and secret from this device's cookie, or null. */
export async function readKioskCookie() {
  return parseKioskCookie((await cookies()).get(KIOSK_COOKIE)?.value);
}

export type DeviceRun = { id: string; eventId: string; showBrand: boolean; ended: boolean; pinOff: boolean; lockedUntil: string | null; hash: string };

/** The run this device's cookie proves, or null (no cookie, a wrong secret, or before the database update). */
export async function deviceRun(cookie?: { run: string; secret: string } | null): Promise<DeviceRun | null> {
  const c = cookie === undefined ? await readKioskCookie() : cookie;
  if (!c) return null;
  const hash = tokenHash(c.secret);
  const { data, error } = await createAdminClient().rpc("kiosk_device", { p_run: c.run, p_token_hash: hash });
  if (error) {
    if (!isSchemaError(error)) console.error("kiosk_device failed", error.message);
    return null;
  }
  const row = ((data ?? []) as { id: string; event_id: string; show_brand: boolean; ended: boolean; pin_off: boolean; locked_until: string | null }[])[0];
  return row
    ? { id: row.id, eventId: row.event_id, showBrand: row.show_brand, ended: row.ended, pinOff: row.pin_off, lockedUntil: row.locked_until, hash }
    : null;
}

/**
 * After someone signs in on this device (the "Forgot the PIN?" path, or any fresh sign-in): an organizer who can run
 * the event's volunteers ends the kiosk, and the device is let go. Anyone else signing in leaves it running, so the
 * signed-in pages still lead back to it. A kiosk already ended just lets go of the device.
 */
export async function endKioskAfterSignIn(supabase: SupabaseClient) {
  const c = await readKioskCookie();
  if (!c) return;
  const run = await deviceRun(c);
  if (!run || run.ended) {
    await clearKioskCookie();
    return;
  }
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return;
  // kiosk_status answers only someone who can manage this event's volunteers.
  const { data: status } = await supabase.rpc("kiosk_status", { p_event: run.eventId });
  if (!status) return;
  const { error } = await createAdminClient().rpc("kiosk_end_on_device", { p_run: run.id, p_token_hash: run.hash, p_how: "sign_in", p_user: user.id });
  if (error) {
    console.error("kiosk_end_on_device (sign-in) failed", error.message);
    return;
  }
  await clearKioskCookie();
}

const PIN_OFF_KEY = "kiosk_pin_off";

/** The "PIN stopped working" email's words (an admin's saved wording, or the built-in one). */
export async function kioskPinOffEmail(v: { eventName: string; started: string; url: string }) {
  const vars = { event_name: v.eventName, started: v.started };
  const custom = customWords(PIN_OFF_KEY, await loadSystemEmail(PIN_OFF_KEY), vars);
  const built = {
    subject: `The sign-up kiosk PIN for ${v.eventName} stopped working`,
    heading: "The sign-up kiosk PIN stopped working",
    paragraphs: [
      `Someone typed a wrong PIN 10 times on the sign-up kiosk for ${v.eventName} that you started ${v.started}. The PIN no longer works there, and the kiosk is still running.`,
      "To end it, choose End kiosk on the event's Volunteering page, or sign in as the organizer on that device.",
    ],
  };
  const { html, text } = emailLayout({
    heading: custom?.heading || built.heading,
    paragraphs: custom?.paragraphs ?? built.paragraphs,
    button: { label: custom?.button || "Go to Volunteering", url: v.url },
  });
  return { subject: custom?.subject || built.subject, html, text };
}

type PinEmail = { run_id: string; event_id: string; event_name: string; email: string | null; started_at: string; timezone: string | null };

/**
 * Emails the organizer who started a kiosk whose PIN stopped working: this run's (right after the 10th wrong PIN), or,
 * with no run, every one still waiting (the daily job's retry). Each is claimed first, so it's sent once.
 */
export async function sendKioskPinOffEmails(origin: string, runId: string | null = null) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("kiosk_claim_pin_email", { p_run: runId });
  if (error) {
    if (!isSchemaError(error)) console.error("kiosk_claim_pin_email failed", error.message);
    return 0;
  }
  let sent = 0;
  for (const r of (data ?? []) as PinEmail[]) {
    const tz = r.timezone ?? "America/Chicago";
    const started = `${formatDate(utcToZonedDate(r.started_at, tz), { weekday: undefined, year: undefined })} at ${formatTime(r.started_at, tz)}`;
    const ok = r.email
      ? await sendEmail({
          to: r.email,
          ...(await kioskPinOffEmail({ eventName: r.event_name, started, url: `${origin}/dashboard/events/${r.event_id}/volunteering` })),
          eventId: r.event_id,
          fromApp: true,
        })
      : false;
    if (ok) sent++;
    await admin.rpc("kiosk_pin_email_done", { p_run: r.run_id, p_sent: Boolean(ok) });
  }
  return sent;
}
