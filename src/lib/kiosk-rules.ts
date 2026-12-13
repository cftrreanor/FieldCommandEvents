// The volunteer sign-up kiosk's rules that the page, the server, and the proxy share (issue 491;
// docs/design-specs/2026-12-13-volunteer-kiosk.md). No server or browser code here, so tests and the proxy can read it.

/** The device's proof of its run: an httpOnly cookie, never in the address. Its value is "<run id>.<secret>". */
export const KIOSK_COOKIE = "fc_kiosk";

/** Pages a signed-in organizer uses: while the kiosk cookie is on a device, these send it back to the kiosk. */
export const KIOSK_LOCKED_PREFIXES = ["/dashboard", "/account-host", "/admin", "/my", "/pass", "/welcome"] as const;

export function kioskLocks(pathname: string) {
  return KIOSK_LOCKED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** The kiosk's own address. One route for every event: the cookie says which run (and so which event). */
export const KIOSK_PATH = "/kiosk";

/** "Still signing up?" after this long with no taps on any step after the welcome screen (12). */
export const IDLE_MS = 60_000;
/** Then the solid screen counts down this long before it erases (12). */
export const ERASE_COUNTDOWN_S = 30;
/** Signed up (11) clears on its own after this long… */
export const RESET_MS = 3_000;
/** …unless tapped: then it waits for "Start a new sign-up", or this long. */
export const PAUSED_RESET_MS = 60_000;
/** Open spots are refreshed this often by a quiet fetch (05). */
export const SPOTS_REFRESH_MS = 30_000;

/** A 4-digit PIN, digits only. */
export function validPin(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{4}$/.test(pin);
}

/** d•••@gmail.com: the first letter and the domain, so the person can tell it's theirs and the next person can't read it. */
export function maskEmail(email: string) {
  const [user, domain] = email.trim().split("@");
  if (!user || !domain) return "your email";
  return `${user[0]}•••@${domain}`;
}

/**
 * On the kiosk, an overlap with a shift someone already holds says nothing about which shift (typing someone else's
 * email must reveal nothing about them).
 */
export const KIOSK_OVERLAP = "One of those shifts doesn't fit with your other sign-ups. Pick another.";

/** The cookie's value split into the run and its secret, or null when it isn't one. */
export function parseKioskCookie(value: string | undefined | null): { run: string; secret: string } | null {
  const m = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]{32,})$/i.exec(value ?? "");
  return m ? { run: m[1], secret: m[2] } : null;
}

/** "Too many tries. Try again in 1 minute." from the lock's end. */
export function lockedWords(until: Date, now = new Date()) {
  const minutes = Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000));
  return `Too many tries. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

/** "Didn't save" (16): the kiosk's words for a save that failed, so the form shows Try again. */
export const KIOSK_DIDNT_SAVE = "Didn't save. Try again in a moment. What you typed is still here.";
