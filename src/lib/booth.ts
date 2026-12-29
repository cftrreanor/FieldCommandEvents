// Spin to win at the convention booth (20270312000000_tmea_spin.sql): the hours, the wheel, the form's checks, and the
// words, shared by the page, its prize page, its emails, the rules, and admin. Client-safe; only relative imports, so
// `npm test` runs it directly. Brief: docs/design-briefs/2026-12-24-tmea-spin-and-prize-page.md.

import { sequenceNow, type IcsEvent } from "./ics.ts";
import { zonedToUtc } from "./time.ts";

/** The offer page the booth belongs to (campaigns.page_path). */
export const BOOTH_PATH = "tmea";

export type BoothDay = { day: string; opens: string; closes: string; drawing: string };

/** What booth_page() returns. */
export type BoothPage = {
  key: string;
  short_name: string;
  city: string;
  booth: string | null;
  drawing_on: boolean;
  offer_ends_on: string;
  now: string;
  /** A 30-minute call can be booked for more entries. Missing before the part 3 database update. */
  calls?: boolean;
  days: BoothDay[];
  /** The names on each wheel: only prizes with some left. */
  adults: string[];
  students: string[];
};

export const BOOTH_ROLES = [
  { value: "director", label: "Program director" },
  { value: "assistant", label: "Assistant director" },
  { value: "administrator", label: "Administrator" },
  { value: "booster", label: "Booster lead" },
  { value: "student", label: "Student" },
  { value: "other", label: "Other" },
] as const;
export type BoothRole = (typeof BOOTH_ROLES)[number]["value"];
export const boothRoleLabel = (r: string | null | undefined, other?: string | null) =>
  r === "other" && other ? other : (BOOTH_ROLES.find((x) => x.value === r)?.label ?? "");

export const BOOTH_POLL = [
  { value: "waits", label: "Shorter waits between events" },
  { value: "schedule", label: "Knowing the schedule sooner" },
  { value: "warmup", label: "More time to warm up" },
  { value: "food", label: "Better food" },
] as const;
export const BOOTH_LEVELS = [
  { value: "high", label: "High school" },
  { value: "undergrad", label: "Undergraduate" },
  { value: "grad", label: "Graduate" },
] as const;
export const BOOTH_PARTS = ["Flute", "Clarinet", "Saxophone", "Oboe", "Bassoon", "Trumpet", "Horn", "Trombone", "Euphonium", "Tuba", "Percussion", "Strings", "Voice", "Other"].map(
  (label) => ({ value: label.toLowerCase(), label }),
);
const labelIn = (list: readonly { value: string; label: string }[], v: string | null) => list.find((x) => x.value === v)?.label ?? "";

/** Our own booking page in the offer's call link, by its event's address (booth_call_event() reads it the same way). */
export const callSlug = (link: string | null) => link?.match(/^https:\/\/(?:www\.)?fieldcommandevents\.com\/e\/([a-z0-9-]+)\/book\/?$/)?.[1] ?? null;
/** What a booked call adds (booth_call() in the database). */
export const CALL_ENTRIES = 2;
/** The most entries anyone can earn: the form, the news box, and a call while they can be booked. A first event (+3)
 * joins these when self sign-up is live and really adds entries. */
export const mostEntries = (page: Pick<BoothPage, "calls">) => 2 + (page.calls ? CALL_ENTRIES : 0);

// ---------------------------------------------------------------------------------------------------------------
// The clock (Central Time), worked out the way booth_moment() does
// ---------------------------------------------------------------------------------------------------------------

/** A moment as its Central date and time: { date: "2027-02-11", time: "14:05" }. */
export function centralNow(at: Date): { date: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

export type BoothMoment = {
  state: "open" | "early" | "evening" | "over" | "off";
  today: string;
  /** The day the wheel is on now, or the next one it opens. Null when there are no more. */
  day: BoothDay | null;
};

export function boothMoment(days: BoothDay[], at: Date): BoothMoment {
  const { date: today, time } = centralNow(at);
  const cur = days.find((d) => d.day === today && d.opens <= time && time < d.closes);
  const next = days.find((d) => d.day > today || (d.day === today && d.opens > time));
  if (!days.length) return { state: "off", today, day: null };
  if (cur) return { state: "open", today, day: cur };
  if (!next) return { state: "over", today, day: null };
  return { state: next.day === today || today < days[0].day ? "early" : "evening", today, day: next };
}

/** The next drawing that hasn't started, or null after the last one. */
export function nextDrawing(days: BoothDay[], at: Date): (BoothDay & { last: boolean }) | null {
  const { date, time } = centralNow(at);
  const d = days.find((x) => x.day > date || (x.day === date && x.drawing > time));
  return d ? { ...d, last: d.day === days[days.length - 1].day } : null;
}

/** A Central date and time as a moment. */
export const centralMoment = (day: string, time: string) => zonedToUtc(day, time, "America/Chicago");
/** Whole minutes until a drawing, rounded up. */
export const minutesToDrawing = (d: BoothDay, at: Date) => Math.ceil((centralMoment(d.day, d.drawing).getTime() - at.getTime()) / 60_000);
/** How long before a drawing an open prize page and the calendar both say so. */
export const REMIND_MINUTES = 15;
/** "15 minutes", "1 minute", or "6 hours" from an hour and a half out. */
export function aboutWords(minutes: number): string {
  const [n, unit] = minutes >= 90 ? [Math.round(minutes / 60), "hour"] : [Math.max(1, minutes), "minute"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

/** Every drawing still to come, as calendar events. Safe to send to anyone: nothing about a person is in them. */
export function drawingEvents(page: Pick<BoothPage, "key" | "short_name" | "city" | "booth" | "days" | "drawing_on">, at: Date): IcsEvent[] {
  if (!page.drawing_on) return [];
  return page.days
    .map((d) => ({ d, start: centralMoment(d.day, d.drawing) }))
    .filter(({ start }) => start > at)
    .map(({ d, start }) => ({
      uid: `${page.key}-drawing-${d.day}@fieldcommandevents.com`,
      timezone: "America/Chicago",
      sequence: sequenceNow(at.getTime()),
      start,
      end: new Date(start.getTime() + 15 * 60_000),
      summary: "Event Day Kit drawing",
      location: `${boothTitle(page.booth)}, ${page.short_name} exhibit hall, ${page.city}`,
      description: "You must be present to win.",
      alarm: "Event Day Kit drawing",
      alarmMinutes: REMIND_MINUTES,
    }));
}

const noon = (d: string) => new Date(`${d}T12:00:00Z`);
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => noon(d).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
/** "Friday" */
export const weekday = (d: string) => fmt(d, { weekday: "long" });
/** "Thu, Feb 11" */
export const shortDay = (d: string) => fmt(d, { weekday: "short", month: "short", day: "numeric" });
/** "Thursday, February 11" */
export const longDay = (d: string) => fmt(d, { weekday: "long", month: "long", day: "numeric" });
/** "3:00 PM", or "9 AM" with `short` on the hour. */
export function clock(t: string, short = false): string {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}${short && !m ? "" : `:${String(m).padStart(2, "0")}`} ${h < 12 ? "AM" : "PM"}`;
}
/** A booked call: "Tue, Feb 16 at 4:00 PM". */
export const callWhen = (iso: string) => `${shortDay(centralNow(new Date(iso)).date)} at ${clockAt(iso)}`;
/** A saved moment as "11:20 AM". */
export const clockAt = (iso: string) => clock(centralNow(new Date(iso)).time);

const nextDate = (d: string) => new Date(noon(d).getTime() + 86_400_000).toISOString().slice(0, 10);
/** "Today", "Tomorrow", or "Fri, Feb 12". */
export const dayFrom = (today: string, d: string) => (d === today ? "Today" : d === nextDate(today) ? "Tomorrow" : shortDay(d));
/** "Feb 11–13" */
export function boothDates(days: BoothDay[]): string {
  if (!days.length) return "";
  const a = days[0].day;
  const b = days[days.length - 1].day;
  const md = (d: string) => fmt(d, { month: "short", day: "numeric" });
  return a === b ? md(a) : a.slice(0, 7) === b.slice(0, 7) ? `${md(a)}–${Number(b.slice(8))}` : `${md(a)}–${md(b)}`;
}
/** "Booth 1234", or "our booth" until there's a number. */
export const boothWords = (booth: string | null) => (booth ? `Booth ${booth}` : "our booth");
/** The same at the start of a line. */
export const boothTitle = (booth: string | null) => (booth ? `Booth ${booth}` : "Our booth");
/** "today's 3:00 PM drawing" or "Friday's 3:00 PM drawing" */
export const drawingWords = (d: BoothDay, today: string) => `${d.day === today ? "today" : weekday(d.day)}'s ${clock(d.drawing)} drawing`;
/** "today", "tomorrow", or "Saturday" (with its date from a week out). */
export function whenDay(today: string, d: string): string {
  if (d === today) return "today";
  if (d === nextDate(today)) return "tomorrow";
  return noon(d).getTime() - noon(today).getTime() < 6 * 86_400_000 ? weekday(d) : longDay(d);
}
const andList = (xs: string[]) => (xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")}, and ${xs[xs.length - 1]}`);
/** "Thursday and Friday at about 3:00 PM, and Saturday at about 11:30 AM" */
export function drawingTimes(days: BoothDay[]): string {
  const groups: { t: string; on: string[] }[] = [];
  for (const d of days) {
    const g = groups.find((x) => x.t === d.drawing);
    if (g) g.on.push(weekday(d.day));
    else groups.push({ t: d.drawing, on: [weekday(d.day)] });
  }
  return groups.map((g) => `${andList(g.on)} at about ${clock(g.t)}`).join(", and ");
}

// ---------------------------------------------------------------------------------------------------------------
// Prizes and the wheel
// ---------------------------------------------------------------------------------------------------------------

/** A prize inside a sentence: "a tote bag", "an umbrella", "pencils", "a T-shirt". Admin shows it as it's typed. */
export function aPrize(name: string): string {
  const n = prizeWord(name);
  if (/[^s]s$/i.test(n)) return n;
  return `${/^([aeio]|u(?!ni|s[be]|k))/i.test(n) ? "an" : "a"} ${n}`;
}
/** "it", or "them" for "pencils". */
export const itThem = (name: string) => (/[^s]s$/i.test(name) ? "them" : "it");
/** "tote bag", "T-shirt", "USB drive": lower case unless the first word is short for something. */
export const prizeWord = (name: string) => (/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name);

/** The wheel's slices: every prize, repeated evenly until there are at least 6. */
export function wheelSlices(names: string[]): string[] {
  if (!names.length) return [];
  const times = Math.max(1, Math.ceil(6 / names.length));
  return Array.from({ length: times }, () => names).flat();
}

// ---------------------------------------------------------------------------------------------------------------
// The form
// ---------------------------------------------------------------------------------------------------------------

/**
 * "Other" typed as a student ("Student", "college student", "I'm a music student"): they get the anonymous poll, and
 * nothing they typed is sent. "Student teacher" and "parent of a student" are adults.
 */
export function saysStudent(text: string): boolean {
  const t = text.toLowerCase().replace(/[^a-z' ]+/g, " ").replace(/\s+/g, " ").trim();
  return /\bstudents?$/.test(t) && !/\b(of|for|with|teach|teaches|help|helps|parent|mom|dad)\b/.test(t);
}

export type BoothForm = { role: BoothRole; other: string; name: string; email: string; school: string; poll: string; news: boolean };
export type BoothErrors = Partial<Record<"role" | "other" | "name" | "email" | "school", string>>;

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
/** The form, tidied, with what still needs fixing (the database checks the same things). */
export function checkBoothForm(f: BoothForm): { form: BoothForm; errors: BoothErrors } {
  const form = { ...f, other: tidy(f.other).slice(0, 80), name: tidy(f.name), email: f.email.trim().toLowerCase(), school: tidy(f.school) };
  const errors: BoothErrors = {};
  if (!BOOTH_ROLES.some((r) => r.value === form.role)) errors.role = "Choose what you do";
  if (form.role === "other" && !form.other) errors.other = "Tell us what you do";
  // Counted the way the database counts: an emoji is one, not two.
  const size = (s: string) => [...s].length;
  if (size(form.name) < 2 || size(form.name) > 200) errors.name = "Enter your name";
  if (form.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = "Check the email address. It needs an @ and an ending like .org";
  if (size(form.school) < 2 || size(form.school) > 200) errors.school = "Enter your school or program";
  return { form, errors };
}

/** What the spin action answers. */
export type SpinAnswer =
  /** `token` opens their prize page. Null: this email has a page already, so its link only goes to the email. */
  | { status: "won"; prize: string; token: string | null; code: string; day: string }
  | { status: "out"; token: string | null }
  | { status: "again"; resent: boolean; own: boolean }
  | { status: "closed" }
  /** They typed that they're a student: nothing was saved. */
  | { status: "student" }
  | { status: "error"; error: string; errors?: BoothErrors };
export type StudentAnswer = { status: "won"; prize: string } | { status: "out" } | { status: "closed" } | { status: "error"; error: string };

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";
/** "K7M4QX" as "K7M-4QX". */
export const codeWords = (code: string) => `${code.slice(0, 3)}-${code.slice(3)}`;
export const entryWords = (n: number) => `${n} ${n === 1 ? "entry" : "entries"}`;

// ---------------------------------------------------------------------------------------------------------------
// The prize page
// ---------------------------------------------------------------------------------------------------------------

/** What booth_prize_page() returns. */
export type PrizePage = {
  campaign: string;
  path: string;
  entrant: string;
  name: string;
  email: string;
  email_failed: boolean;
  /** The email they're owed says the wheel was empty. Missing before the part 2 database update. */
  email_out?: boolean;
  entries: number;
  spin: { day: string; prize: string; code: string; picked_up_at: string | null } | null;
  /** The last time their name was drawn. Missing before the part 2 database update. */
  draw?: { day: string; kind: "now" | "timed"; until: string | null; drawn_at: string; status: "waiting" | "won" | "not_here" | "late" } | null;
  /** When the call they booked for more entries is. Missing before the part 3 database update. */
  call_at?: string | null;
};

/** A spin sent right at closing still has time to reach the counter; the words keep saying the closing time. */
const PICK_UP_GRACE_MINUTES = 15;
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/**
 * code: show it at the booth. collected: picked up. missed: not picked up by closing, so it went back on the wheel.
 * none: the wheel was empty, so they're only in the drawing. expired: the last day is over.
 */
export function prizeState(p: Pick<PrizePage, "spin">, days: BoothDay[], at: Date): "code" | "collected" | "missed" | "none" | "expired" {
  const { date, time } = centralNow(at);
  if (!days.length || date > days[days.length - 1].day) return "expired";
  if (!p.spin) return "none";
  if (p.spin.picked_up_at) return "collected";
  const closes = days.find((d) => d.day === p.spin!.day)?.closes ?? "24:00";
  return date > p.spin.day || minutes(time) >= minutes(closes) + PICK_UP_GRACE_MINUTES ? "missed" : "code";
}

// ---------------------------------------------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------------------------------------------

export type AdminPrizeDay = { amount: number; left: number; back: number; won: number };
export type AdminPrize = { id: string; name: string; audience: "adults" | "students" | "both"; left: number; days: Record<string, AdminPrizeDay> };
/** What admin_booth() returns. `days` has every convention day; its times are null until they're set. */
export type AdminBooth = {
  key: string;
  short_name: string;
  booth: string | null;
  drawing_on: boolean;
  kits: number;
  now: string;
  moment: { state: BoothMoment["state"]; today: string; day: string | null };
  days: { day: string; opens: string | null; closes: string | null; drawing: string | null }[];
  adults: number;
  students: number;
  prizes_out: number;
  waiting: number;
  in_drawing: number;
  prizes: AdminPrize[];
};
export const daysSet = (days: AdminBooth["days"]): BoothDay[] => days.filter((d): d is BoothDay => Boolean(d.opens && d.closes && d.drawing));

type PollRow = { who: string; day: string | null; level: string; part: string; poll: string; answers: number };
/** The poll download: a heading row, then one line per mix of answers. */
export function pollRows(rows: PollRow[]): (string | number)[][] {
  return [
    ["Who", "Day (adults only)", "School level", "Instrument or voice part", "What would make contest day better?", "How many"],
    ...rows.map((r) => [
      boothRoleLabel(r.who),
      r.day ? shortDay(r.day) : "",
      labelIn(BOOTH_LEVELS, r.level),
      labelIn(BOOTH_PARTS, r.part),
      labelIn(BOOTH_POLL, r.poll),
      Number(r.answers),
    ]),
  ];
}
