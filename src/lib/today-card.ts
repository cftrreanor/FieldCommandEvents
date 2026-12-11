// The event page of a published conference or meetings event (spec docs/design-specs/2026-12-10-setup-shared-fixes.md,
// section 2 as round 3 overrides it): the Today card, the Your meetings line, and the booking badge, from the same facts
// the live page and Your meetings already use. Round 3 is interface only (owner S8): "booked" and "open times" are the
// live page's own counts (R1 withdrawn), and a weekly event counts as event day on every day of its range (R2 withdrawn).
import { displayTime } from "./schedule.ts";
import { formatDate, utcToZonedDate, utcToZonedTime } from "./time.ts";

/** A booked meeting as the card reads it: who ("Minh Nguyen", or "Minh Nguyen's family"), and how they meet. */
export type CardBooking = {
  id: string;
  startsAt: string;
  who: string;
  /** "Video", "In person", "Phone call", or null when the event has one way to meet (as Your meetings shows it). */
  how: string | null;
  /** Met / No-show; undefined before the outcomes update (20261130000000) is run. */
  outcome?: "met" | "no_show" | null;
};

export type TodaySlot = { id: string; time: string; who: string; how: string | null };

export type TodayCard = {
  now?: TodaySlot & { mark?: "Met" | "No-show" };
  next?: TodaySlot;
  /** One line of counts: "4 booked today · 2 open times". */
  count: string;
  /** R3: the main action follows the day. run: filled Run; see: outline "See today's meetings"; unmarked: ask and "Log who came"; quiet: nobody booked today. */
  main: "run" | "see" | "unmarked" | "quiet";
  /** "Did Jacob Reyes come to the 11:00 AM meeting?" (owner S9), with main "unmarked". */
  ask?: string;
};

export type EventDays = { startsOn: string; endsOn: string; weekly: boolean };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const openTimes = (n: number) => plural(n, "open time", "open times");

/** The day it is in the event's time zone. */
export const todayIn = (now: string | Date, timeZone: string) => utcToZonedDate(new Date(now).toISOString(), timeZone);

/**
 * Whether the Today card shows: a one-day event's day, or any day of a weekly event's date range (R2: as the live app
 * counts event day today, issue 449). The same rule as Your meetings' "today".
 */
export function isMeetingDay(today: string, d: EventDays) {
  return d.weekly ? today >= d.startsOn && today <= d.endsOn : today === d.startsOn;
}

/** "3 met, 1 no-show" (only what's there). */
function tally(list: CardBooking[]) {
  const met = list.filter((b) => b.outcome === "met").length;
  const noShow = list.filter((b) => b.outcome === "no_show").length;
  return [met && `${met} met`, noShow && plural(noShow, "no-show", "no-shows")].filter(Boolean).join(", ");
}

const slot = (b: CardBooking, timeZone: string): TodaySlot => ({ id: b.id, time: displayTime(utcToZonedTime(b.startsAt, timeZone)), who: b.who, how: b.how });

/**
 * The Today card, or null when it isn't a meeting day. A meeting is Now from its start until the next meeting time
 * could start (its length plus the gap; R18: one running long stays Now until then), the same rule as Your meetings'
 * "now" with the gap added; Next is the first booked meeting still to start today. `open` is the live page's open-times
 * count (one day: the day's times minus bookings); weekly events have none (as today).
 */
export function todayCard(input: {
  bookings: CardBooking[];
  minutes: number;
  gap: number;
  now: string | Date;
  timeZone: string;
  days: EventDays;
  open: number | null;
}): TodayCard | null {
  const { bookings, minutes, gap, timeZone, days, open } = input;
  const nowMs = new Date(input.now).getTime();
  const today = todayIn(input.now, timeZone);
  if (!isMeetingDay(today, days)) return null;
  const todays = bookings.filter((b) => utcToZonedDate(b.startsAt, timeZone) === today)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const openPart = open === null ? "" : ` · ${openTimes(open)}`;
  if (!todays.length) return { count: `No one has booked today${openPart}`, main: "quiet" };

  const start = (b: CardBooking) => Date.parse(b.startsAt);
  const until = (b: CardBooking) => start(b) + (minutes + gap) * 60_000;
  // The latest one started, if it's still running.
  const now = todays.filter((b) => start(b) <= nowMs && nowMs < until(b)).at(-1);
  const next = todays.find((b) => start(b) > nowMs);
  if (now || next) {
    const mark = now?.outcome === "met" ? "Met" : now?.outcome === "no_show" ? "No-show" : undefined;
    return {
      ...(now && { now: { ...slot(now, timeZone), ...(mark && { mark }) } }),
      ...(next && { next: slot(next, timeZone) }),
      count: `${todays.length} booked today${openPart}`,
      main: "run",
    };
  }
  // Every meeting today is over.
  const counts = tally(todays);
  const unmarked = todays.find((b) => b.outcome === null);
  if (unmarked) {
    const s = slot(unmarked, timeZone);
    return { count: ["Today's meetings are over", counts].filter(Boolean).join(" · "), main: "unmarked", ask: `Did ${s.who} come to the ${s.time} meeting?` };
  }
  return { count: ["Today's meetings are done", counts].filter(Boolean).join(" · "), main: "see" };
}

/** "Mon, Jan 11", with the year when it isn't this year. */
export function shortDay(date: string, today: string) {
  return formatDate(date, date.slice(0, 4) === today.slice(0, 4) ? { year: undefined } : {});
}

/** A day without its year: rows and the Next line stay one line; the year shows once, on the date line (built check). */
export function dayNoYear(date: string) {
  return formatDate(date, { year: undefined });
}

/** Whether the bookings were deleted: purge_conference_bookings removes them once the event's last day is 30 days past. */
export function detailsDeleted(today: string, endsOn: string) {
  const d = new Date(`${endsOn}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 30);
  return today > d.toISOString().slice(0, 10);
}

/**
 * The Your meetings row: one line of counts and an optional second line (S9: no progress bar). `booked` is the live
 * page's count (every booking); `open` its open times (one day only).
 */
export function meetingsLine(input: {
  bookings: CardBooking[];
  booked: number;
  open: number | null;
  now: string | Date;
  timeZone: string;
  days: EventDays;
}): { line: string; next?: string } {
  const { bookings, booked, open, timeZone, days } = input;
  const today = todayIn(input.now, timeZone);
  const nowMs = new Date(input.now).getTime();
  if (today > days.endsOn) {
    // R5: once it's over, the results.
    if (detailsDeleted(today, days.endsOn)) return { line: "Details deleted 30 days after the event" };
    if (!bookings.length) return { line: "No meetings were booked" };
    return { line: [plural(bookings.length, "meeting", "meetings"), tally(bookings)].filter(Boolean).join(" · ") };
  }
  const sorted = [...bookings].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  if (isMeetingDay(today, days)) {
    // R4: short, under the Today card.
    const later = days.weekly ? sorted.find((b) => utcToZonedDate(b.startsAt, timeZone) > today) : undefined;
    return {
      line: booked ? `${booked} booked` : "No one has booked",
      ...(later && { next: `Next after today: ${dayNoYear(utcToZonedDate(later.startsAt, timeZone))}` }),
    };
  }
  if (days.weekly) {
    const next = sorted.find((b) => Date.parse(b.startsAt) > nowMs);
    return {
      line: booked ? `${booked} booked` : "No one has booked yet",
      ...(next && { next: `Next: ${dayNoYear(utcToZonedDate(next.startsAt, timeZone))} · ${displayTime(utcToZonedTime(next.startsAt, timeZone))} · ${next.who}` }),
    };
  }
  const openPart = open === null ? "" : ` · ${openTimes(open)}`;
  return { line: booked ? `${booked} booked${openPart}` : `No one has booked yet${openPart}` };
}

/** The booking badge, from the live page's counts (R1): "Fully booked" when a one-day event's open times reach 0; "Booking closed" once its last day has passed. */
export function bookingState(input: { today: string; endsOn: string; total: number | null; open: number | null }): "open" | "full" | "closed" {
  if (input.today > input.endsOn) return "closed";
  if (input.total && input.open === 0) return "full";
  return "open";
}

/** "Mondays and Wednesdays, 2:00 PM – 3:30 PM" when the days share their hours (round 3 polish); otherwise null. */
export function sharedWeeklyHours(hours: { day: number; start: string; end: string }[]) {
  if (hours.length < 2) return null;
  const [first] = hours;
  if (hours.some((h) => h.start !== first.start || h.end !== first.end)) return null;
  const dayNums = [...new Set(hours.map((h) => h.day))].sort((a, b) => a - b);
  if (dayNums.length !== hours.length) return null;
  const names = dayNums.map((d) => `${WEEKDAY_NAMES[d]}s`);
  const list = names.length === 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
  return `${list}, ${displayTime(first.start)} – ${displayTime(first.end)}`;
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
