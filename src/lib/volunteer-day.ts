// The volunteer event-day page's rules (spec docs/design-specs/2026-12-11-volunteer-event-day.md, "What to build",
// EV1-EV28): which shift is on now, which is starting soon, the counts, the time words, and each job's status line.
// Pure, so the page, the job bar, and the tests all use the same rules (L1, E6). The database's matching rules are
// in supabase/migrations/20270304000000_volunteer_event_day.sql (event_day_window, set_volunteer_status,
// lead_job_status).

import { formatDate, utcToZonedDate, utcToZonedTime, zonedToUtc } from "./time.ts";

/** A volunteer's status on one shift: here, no-show, or not here yet. */
export type DayStatus = "here" | "no_show" | "waiting";

/** The next shift becomes the Now card, and Mark as here opens, this many minutes before it starts (EV21, EV26). */
export const EARLY_MINUTES = 30;
/** Undo stays this long after a tap (EV6, EV11). */
export const UNDO_MS = 10_000;
/** Taps on Undo are ignored for this long, so a double tap can't take the mark back (EV26). */
export const UNDO_GUARD_MS = 1_000;

/**
 * What Undo says (EV35): just "Undo" for its 10 seconds, with no countdown on the button or in its screen-reader label.
 * `done` is what the tap did, with the name ("Marked as here, Sam Ortiz").
 */
export const undoWords = (done: string) => ({ text: "Undo", label: `Undo: ${done}` });
/** A tap that hasn't saved after this long says so, with Try again (EV12). */
export const SAVE_LIMIT_MS = 8_000;
/** Event day opens this long before the first shift and closes this long after the last (F11; the database agrees). */
export const WINDOW_BEFORE_HOURS = 3;
export const WINDOW_AFTER_HOURS = 2;

export type Phase = "before" | "day" | "after";

/** Before, during, or after the event-day window (event_day_window() in the database). */
export function windowPhase(w: { opens: string; closes: string }, now: number): Phase {
  return now < Date.parse(w.opens) ? "before" : now >= Date.parse(w.closes) ? "after" : "day";
}

/** The window the database works out, for the same shifts (used by the tests to check both agree). */
export function eventDayWindow(shifts: { startsAt: string; endsAt: string }[]): { opens: string; closes: string } | null {
  if (shifts.length === 0) return null;
  const first = Math.min(...shifts.map((s) => Date.parse(s.startsAt)));
  const last = Math.max(...shifts.map((s) => Date.parse(s.endsAt)));
  return {
    opens: new Date(first - WINDOW_BEFORE_HOURS * 3_600_000).toISOString(),
    closes: new Date(last + WINDOW_AFTER_HOURS * 3_600_000).toISOString(),
  };
}

/** "20 min late", "1 hr 20 min late", "2 hr late"; "Due now" in its first minute. */
export function lateText(minutes: number): string {
  const m = Math.floor(minutes);
  if (m <= 0) return "Due now";
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return `${h ? `${h} hr${rest ? " " : ""}` : ""}${rest ? `${rest} min` : ""} late`;
}

function parts(iso: string, tz: string) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", hourCycle: "h12" }).formatToParts(new Date(iso));
  const hour = p.find((x) => x.type === "hour")?.value ?? "";
  const minute = p.find((x) => x.type === "minute")?.value ?? "00";
  const ampm = (p.find((x) => x.type === "dayPeriod")?.value ?? "").toUpperCase();
  return { hour, minute, ampm, noon: hour === "12" && minute === "00" && ampm === "PM" };
}

/** "7:00 PM", or "noon". */
export function clock(iso: string, tz: string): string {
  const p = parts(iso, tz);
  return p.noon ? "noon" : `${p.hour}:${p.minute} ${p.ampm}`;
}

/**
 * One spacing for every range (EV26 polish): "7:00–8:30 PM", "9:00 AM–noon", "noon–3:00 PM",
 * "11:00 PM–1:00 AM (next day)". `nextDay: false` leaves "(next day)" out (the Now card says "Ends 1:00 AM" instead).
 */
export function timeRange(startIso: string, endIso: string, tz: string, { nextDay = true } = {}): string {
  const a = parts(startIso, tz);
  const b = parts(endIso, tz);
  const overnight = utcToZonedDate(endIso, tz) > utcToZonedDate(startIso, tz);
  const start = a.noon ? "noon" : !overnight && !b.noon && a.ampm === b.ampm ? `${a.hour}:${a.minute}` : `${a.hour}:${a.minute} ${a.ampm}`;
  return `${start}–${clock(endIso, tz)}${overnight && nextDay ? " (next day)" : ""}`;
}

/** Does the shift run past midnight? */
export function overnight(s: { startsAt: string; endsAt: string }, tz: string): boolean {
  return utcToZonedDate(s.endsAt, tz) > utcToZonedDate(s.startsAt, tz);
}

export type PlanShift = { id: string; startsAt: string; endsAt: string };

/**
 * Where each of one day's shifts goes on the page: on now (Now cards), starting within 30 minutes with nothing on
 * now (the Now card, "Starting soon"), later today in time order, and earlier (ended), folded.
 */
export function dayPlan<S extends PlanShift>(shifts: S[], now: number) {
  const sorted = [...shifts].sort((x, y) => Date.parse(x.startsAt) - Date.parse(y.startsAt));
  const current = sorted.filter((s) => Date.parse(s.startsAt) <= now && now < Date.parse(s.endsAt));
  const upcoming = sorted.filter((s) => Date.parse(s.startsAt) > now);
  const soon = current.length === 0 && upcoming[0] && Date.parse(upcoming[0].startsAt) - now <= EARLY_MINUTES * 60_000 ? upcoming[0] : null;
  return {
    current,
    soon,
    later: upcoming.filter((s) => s !== soon),
    earlier: sorted.filter((s) => Date.parse(s.endsAt) <= now),
    next: upcoming[0] ?? null,
  };
}

/** Mark as here is offered from 30 minutes before the shift starts (the database refuses earlier). */
export const canMarkHere = (s: { startsAt: string }, now: number) => now >= Date.parse(s.startsAt) - EARLY_MINUTES * 60_000;
/** No-show only once the shift has started (the database refuses earlier). */
export const canMarkNoShow = (s: { startsAt: string }, now: number) => now >= Date.parse(s.startsAt);

/** Counts on one shift: a no-show counts in neither here nor not here yet (EV26). */
export function shiftCounts(statuses: DayStatus[]) {
  return {
    here: statuses.filter((s) => s === "here").length,
    waiting: statuses.filter((s) => s === "waiting").length,
    noShow: statuses.filter((s) => s === "no_show").length,
    total: statuses.length,
  };
}

/** "1 open spot", "2 open spots". */
export const openSpots = (n: number) => `${n} open ${n === 1 ? "spot" : "spots"}`;

export type JobFacts = {
  phase: "day" | "after";
  /** A shift is on now (not "starting soon"). */
  onNow: boolean;
  /** On the shifts on now, how many aren't here yet (no-shows left out). */
  notHere: number;
  nextStartsAt: string | null;
  came: number;
  signedUp: number;
};

/**
 * A job's status, for the bottom bar, the job switch, and the job list (EV9, EV26): "2 not here" (needs you),
 * "✓ All here", "Next 8:00 PM", "Done for today", or after the event "23 of 25 came".
 */
export function jobNote(f: JobFacts, tz: string, now: number): { note: string; needs: boolean } {
  if (f.phase === "after") return { note: `${f.came} of ${f.signedUp} came`, needs: false };
  if (f.onNow) return f.notHere > 0 ? { note: `${f.notHere} not here`, needs: true } : { note: "✓ All here", needs: false };
  // The next shift on this stretch of the day (within 12 hours); otherwise the day's work is done.
  if (f.nextStartsAt && Date.parse(f.nextStartsAt) - now < 12 * 3_600_000) return { note: `Next ${clock(f.nextStartsAt, tz)}`, needs: false };
  return { note: "Done for today", needs: false };
}

/** "3 not here" summed over other jobs' notes, for "◆ 3 not here in other jobs" (EV26). */
export const notHereIn = (notes: { note: string }[]) => notes.reduce((n, j) => n + Number(/^(\d+) not here/.exec(j.note)?.[1] ?? 0), 0);

/**
 * More on the phone bar (five or more jobs: three tabs and More) names the job behind it that needs you, or how many
 * do: "Bake sale", "2 jobs need you"; with none, "2 jobs" (EV26).
 */
export function moreNote(hidden: { label: string; needs: boolean }[]): { note: string; needs: boolean } {
  const needing = hidden.filter((j) => j.needs);
  if (needing.length === 1) return { note: needing[0].label, needs: true };
  if (needing.length > 1) return { note: `${needing.length} jobs need you`, needs: true };
  return { note: `${hidden.length} jobs`, needs: false };
}

/**
 * The event day a shift shows under (M5): the day it starts, in the event's time zone; a shift dated outside the
 * event's days (12:30 AM after the last day, the evening before the first) goes under the nearest one, so it's
 * always reachable from the day picker.
 */
export function shiftDay(startsAt: string, days: string[], tz: string): string {
  const d = utcToZonedDate(startsAt, tz);
  if (days.length === 0 || days.includes(d)) return d;
  if (d < days[0]) return days[0];
  if (d > days[days.length - 1]) return days[days.length - 1];
  // Between two event days (a gap in a multi-day event): the day before.
  return days.filter((x) => x < d).pop() ?? days[0];
}

/**
 * The day a multi-day event's page opens on (EV25, item 10): the day the shift on now started (so a shift past
 * midnight stays under its own day), else today, else the nearest event day.
 */
export function openingDay(days: string[], shifts: PlanShift[], now: number, tz: string): string {
  const on = shifts.find((s) => Date.parse(s.startsAt) <= now && now < Date.parse(s.endsAt));
  if (on) return shiftDay(on.startsAt, days, tz);
  const today = utcToZonedDate(new Date(now).toISOString(), tz);
  if (days.includes(today)) return today;
  return today < days[0] ? days[0] : days[days.length - 1];
}

/** The section name for a day's ended shifts: "Earlier today", or after midnight "Earlier". */
export const earlierHeading = (day: string, now: number, tz: string) =>
  utcToZonedDate(new Date(now).toISOString(), tz) > day ? "Earlier" : "Earlier today";

/**
 * When someone else had already made the same change (B2): "Angela Brooks marked Sam as here a moment ago", "… marked
 * Sam as a no-show …", "… changed Sam to not here yet …". No closing period, like the other status lines.
 */
export function alreadyLine(by: string, name: string, status: DayStatus): string {
  const what = status === "here" ? `marked ${name} as here` : status === "no_show" ? `marked ${name} as a no-show` : `changed ${name} to not here yet`;
  return `${by} ${what} a moment ago`;
}

/**
 * When a Coordinator gets one shift's phone numbers (M1, EV29 shift by shift; station_roster's shift_phones_open()):
 * the start of that shift's own day in the event's time zone, or 3 hours before it starts if that's earlier.
 */
export function phonesOpenAt(startsAt: string, tz: string): string {
  const dayStart = zonedToUtc(utcToZonedDate(startsAt, tz), "00:00", tz).getTime();
  return new Date(Math.min(dayStart, Date.parse(startsAt) - 3 * 3_600_000)).toISOString();
}

/** "Sat, Apr 24", or "Fri, Apr 23 at 10:00 PM" when it opens before midnight (a shift soon after midnight). */
export function phonesOpenLabel(startsAt: string, tz: string): string {
  const at = phonesOpenAt(startsAt, tz);
  const date = formatDate(utcToZonedDate(at, tz), { year: undefined });
  return utcToZonedTime(at, tz) === "00:00" ? date : `${date} at ${clock(at, tz)}`;
}
