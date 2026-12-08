import { formatDate, utcToZonedDate, zoneName, zonedToUtc } from "./time.ts";

/**
 * Volunteer sign-up's state, worked out the way the database does (volunteer_signup_is_open and
 * volunteer_signup_opens_later, 20270218000000): switched on (volunteer_signup_open), with an optional day it
 * opens on (volunteer_signup_opens_on) and a time on that day (volunteer_signup_opens_at; blank is the start of the
 * day), in the event's time zone. Every badge, button, and line uses this, so a sign-up that opens later never reads
 * as open or closed anywhere (design lesson L19). volunteer-signup.test.ts checks it against the database's rule.
 */
export type SignupWindow = {
  status: string;
  timezone: string;
  volunteer_signup_open: boolean;
  /** Missing before the 20270209000000 update: treated as no day set. */
  volunteer_signup_opens_on?: string | null;
  /** "19:00" or "19:00:00". Missing or blank: the start of the day. */
  volunteer_signup_opens_at?: string | null;
};

export type SignupState = "draft" | "open" | "later" | "closed";

/** Today in the event's time zone (YYYY-MM-DD). */
export function eventToday(timezone: string) {
  return utcToZonedDate(new Date().toISOString(), timezone);
}

/** "19:00" from the database's "19:00:00"; null for no time or midnight (the start of the day). */
export function signupClock(t: string | null | undefined): string | null {
  const m = (t ?? "").match(/^(\d{2}):(\d{2})/);
  if (!m || (m[1] === "00" && m[2] === "00")) return null;
  return `${m[1]}:${m[2]}`;
}

/** The instant sign-up opens: the day at its time (or the start of the day) in the event's time zone. */
export const signupOpensAt = (day: string, timezone: string, time?: string | null) => zonedToUtc(day, signupClock(time) ?? "00:00", timezone);

/** The day sign-up opens, while that day and time are still to come (null once they're here, or with no day set). */
export function signupOpensLaterOn(
  e: Pick<SignupWindow, "timezone" | "volunteer_signup_opens_on" | "volunteer_signup_opens_at">,
  now: Date = new Date(),
): string | null {
  const d = e.volunteer_signup_opens_on ?? null;
  return d && now.getTime() < signupOpensAt(d, e.timezone, e.volunteer_signup_opens_at).getTime() ? d : null;
}

export function signupState(e: SignupWindow, now: Date = new Date()): SignupState {
  if (e.status !== "published") return "draft";
  if (!e.volunteer_signup_open) return "closed";
  return signupOpensLaterOn(e, now) ? "later" : "open";
}

/** "7:00 PM" from "19:00". */
const clockWords = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

/**
 * When sign-up opens, in words: "Mon, Apr 19" or "Mon, Apr 19 at 7:00 PM" (`short`: "Apr 19 at 7:00 PM", for badges;
 * `zone`: "… at 7:00 PM Central Time", for the public pages).
 */
export function signupWhen(
  e: Pick<SignupWindow, "timezone" | "volunteer_signup_opens_on" | "volunteer_signup_opens_at">,
  opts: { short?: boolean; zone?: boolean } = {},
): string {
  const day = e.volunteer_signup_opens_on ?? "";
  if (!day) return "";
  const t = signupClock(e.volunteer_signup_opens_at);
  const d = opts.short ? signupDayShort(day) : signupDay(day);
  if (!t) return opts.zone ? `${d} at 12:00 AM ${zoneName(e.timezone)}` : d;
  return `${d} at ${clockWords(t)}${opts.zone ? ` ${zoneName(e.timezone)}` : ""}`;
}

/** Can people sign up right now? */
export const signupIsOpen = (e: SignupWindow) => signupState(e) === "open";

/** "Mon, Jan 4": the opening day in sentences. */
export const signupDay = (d: string) => formatDate(d, { year: undefined });

/** "Jan 4": the opening day on badges and buttons. */
export const signupDayShort = (d: string) => formatDate(d, { weekday: undefined, year: undefined });

/** The badge every organizer screen shows for volunteer sign-up. */
export function signupBadge(e: SignupWindow, now: Date = new Date()): { tone: "live" | "neutral"; text: string } {
  const s = signupState(e, now);
  if (s === "draft") return { tone: "neutral", text: "Event not published" };
  if (s === "open") return { tone: "live", text: "Sign-up open" };
  if (s === "later") return { tone: "neutral", text: `Sign-up opens ${signupWhen(e, { short: true })}` };
  return { tone: "neutral", text: "Sign-up closed" };
}

/**
 * The Jobs and shifts header's badge (mock-up 37, built check): "Event day" with "Today" beside it on any of a
 * published event's days, in the event's own time zone; otherwise the sign-up badge, with no line (the page says how
 * it's filling).
 */
export function jobsBadge(
  e: SignupWindow & { starts_on: string; ends_on: string },
  now: Date = new Date(),
): { tone: "live" | "neutral"; text: string; line?: string } | null {
  if (e.status !== "published") return null;
  const today = utcToZonedDate(now.toISOString(), e.timezone);
  if (today >= e.starts_on && today <= e.ends_on) return { tone: "live", text: "Event day", line: "Today" };
  return signupBadge(e, now);
}

/** "7:00 PM Central Time", or "12:00 AM Central Time" with no time: when sign-up opens on its day, in the event's zone. */
export const signupOpensClock = (timezone: string, time?: string | null) => `${clockWords(signupClock(time) ?? "00:00")} ${zoneName(timezone)}`;

/** One day before a YYYY-MM-DD day. */
const dayBefore = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/**
 * The last day sign-up can open on: the event's last day, or for a fair the day before it (online sign-up closes
 * on fair day, so a day on or after it would never come). The database keeps the same rule when copying and moving.
 */
export function signupLastDay(e: { event_type: string | null; starts_on: string; ends_on: string }) {
  return e.event_type === "fair" ? dayBefore(e.starts_on) : e.ends_on;
}

/** The one message for a day outside today to the last day it can open. */
export function signupRangeMessage(e: { event_type: string | null }, lastDay: string) {
  const d = formatDate(lastDay, { weekday: undefined, year: undefined });
  return e.event_type === "fair" ? `Pick a day from today to the day before the fair (${d}).` : `Pick a day from today to the event's last day (${d}).`;
}

/** Said after new dates moved the opening day with them. */
export const signupDayMovedLine = (day: string, time?: string | null) =>
  `Saved. Volunteer sign-up now opens ${signupWhen({ timezone: "UTC", volunteer_signup_opens_on: day, volunteer_signup_opens_at: time })}, moved with the event's dates`;

/** Said after new dates left no room for the opening day, so it was cleared (sign-up stays closed). */
export const signupDayClearedLine = (live: boolean) =>
  `Saved. The new dates leave no room for the day sign-up opens, so it's cleared. ${live ? "Sign-up stays closed until you open it" : "You can pick a new day before you publish"}`;

/**
 * The hint under "Sign-up opens". `blankOpens`: on this screen a draft's Publish button opens sign-up, so a blank
 * day means it opens when published.
 */
export function signupDayHint(state: SignupState, blankOpens: boolean) {
  if (state === "draft")
    return blankOpens
      ? "Leave blank to open sign-up when you publish"
      : "Pick a day and sign-up opens by itself that day, once the event is published. Leave blank to keep it closed until you open it.";
  if (state === "later") return "Sign-up opens by itself that day. Clear it to keep sign-up closed.";
  return "Leave blank to keep sign-up closed until you open it";
}

/** The line for "?signupday=moved|cleared" after Save on new dates (updateEvent), or null. */
export function signupDayToast(kind: unknown, e: { status: string; volunteer_signup_opens_on?: string | null; volunteer_signup_opens_at?: string | null }) {
  if (kind === "moved" && e.volunteer_signup_opens_on) return signupDayMovedLine(e.volunteer_signup_opens_on, e.volunteer_signup_opens_at);
  if (kind === "cleared" && !e.volunteer_signup_opens_on) return signupDayClearedLine(e.status === "published");
  return null;
}
