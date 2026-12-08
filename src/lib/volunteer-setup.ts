/**
 * Volunteer event setup, steps 1 and 2 (spec docs/design-specs/2026-12-06-volunteer-setup.md; owner decisions
 * docs/design-decisions/2026-12-06-volunteer-event.md). The words and sums the pages show: each job's status, the
 * jobs list's total, the Add a job flow's shifts and preview, the pasted list, and the hidden ideas. Pure (no React,
 * no database), so `npm test` covers it (volunteer-setup.test.ts).
 */

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "a, b, and c" (Oxford comma). */
export const andList = (xs: string[]) => (xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")}, and ${xs[xs.length - 1]}`);

// ---------------------------------------------------------------------------------------------------------------
// Times, in minutes from the day's midnight (a shift past midnight ends after 1,440)
// ---------------------------------------------------------------------------------------------------------------

/** "17:30" → 1050. Null for anything that isn't a time. */
export function toMinutes(hhmm: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** 1050 → "17:30" (past midnight wraps: 1500 → "01:00"). */
export function toClock(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

const meridiem = (minutes: number) => (((minutes % 1440) + 1440) % 1440 < 720 ? "AM" : "PM");
const hourMin = (minutes: number, short: boolean) => {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60) % 12 || 12;
  const mm = m % 60;
  return short && mm === 0 ? `${h}` : `${h}:${String(mm).padStart(2, "0")}`;
};

/** 1050 → "5:30 PM". */
export const timeWords = (minutes: number) => `${hourMin(minutes, false)} ${meridiem(minutes)}`;

/** "5:00 – 8:00 PM", or "10:00 AM – 12:00 PM" across noon (the app's own style). */
export function rangeWords(start: number, end: number): string {
  return meridiem(start) === meridiem(end)
    ? `${hourMin(start, false)} – ${hourMin(end, false)} ${meridiem(end)}`
    : `${timeWords(start)} – ${timeWords(end)}`;
}

export type Piece = { start: number; end: number };

/**
 * The flow's live preview: "5–6, 6–7, 7–8 PM" when every time is on the hour and in one half of the day,
 * otherwise each one in full ("8:00 – 10:00 AM, 10:00 AM – 12:00 PM").
 */
export function compactRanges(pieces: Piece[]): string {
  if (!pieces.length) return "";
  const all = pieces.flatMap((p) => [p.start, p.end]);
  const oneHalf = all.every((t) => meridiem(t) === meridiem(all[0]));
  const onHour = all.every((t) => t % 60 === 0);
  if (oneHalf && onHour) return `${pieces.map((p) => `${hourMin(p.start, true)}–${hourMin(p.end, true)}`).join(", ")} ${meridiem(all[0])}`;
  return pieces.map((p) => rangeWords(p.start, p.end)).join(", ");
}

/**
 * From `start` to `end`, in shifts of `length` minutes (the last one ends at `end`, so it can be shorter). An end
 * at or before the start runs past midnight (Winter Carnival's cleanup, 10:00 PM – 2:00 AM).
 */
export function splitRange(start: number, end: number, length: number | null): Piece[] {
  const stop = end <= start ? end + 1440 : end;
  if (!length || length <= 0 || length >= stop - start) return [{ start, end: stop }];
  const out: Piece[] = [];
  for (let t = start; t < stop; t += length) out.push({ start: t, end: Math.min(t + length, stop) });
  // A sliver under 15 minutes at the end joins the shift before it.
  if (out.length > 1 && out[out.length - 1].end - out[out.length - 1].start < 15) {
    const last = out.pop()!;
    out[out.length - 1].end = last.end;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Days: a two-day event offers each day and "Both days" (owner row 13); longer ones "Every day"
// ---------------------------------------------------------------------------------------------------------------

export const ALL_DAYS = "all";

/** The Day choice's words: each day, then "Both days" or "Every day". One day: no choice at all. */
export function dayChoices(days: { iso: string; label: string }[]): { value: string; label: string }[] {
  if (days.length < 2) return [];
  return [...days.map((d) => ({ value: d.iso, label: d.label })), { value: ALL_DAYS, label: days.length === 2 ? "Both days" : "Every day" }];
}

/** The days a choice covers (none picked, on a one-day event: its only day). */
export function daysFor(choice: string | null, days: string[]): string[] {
  if (days.length === 1) return days;
  if (choice === ALL_DAYS) return days;
  return choice && days.includes(choice) ? [choice] : [];
}

// ---------------------------------------------------------------------------------------------------------------
// The Add a job flow (owner rows 10, 11, and 13): four questions, then check and save
// ---------------------------------------------------------------------------------------------------------------

export type FlowWhen = "whole" | "part" | "around";
/** The most characters in a job's name, when adding one and when renaming it (owner VB5). */
export const JOB_NAME_MAX = 120;

export type FlowSplit = "one" | "60" | "120" | "custom";
export type FlowAnswers = {
  name: string;
  duties: string;
  /** A day of a multi-day event, or ALL_DAYS. */
  day: string | null;
  when: FlowWhen | null;
  /** "Just part of it" and "Before or after": the times typed ("17:00"). */
  from: string;
  to: string;
  split: FlowSplit | null;
  /** Custom: each shift's own times. */
  custom: { from: string; to: string }[];
  people: number | null;
};

export const emptyAnswers = (): FlowAnswers => ({ name: "", duties: "", day: null, when: null, from: "", to: "", split: null, custom: [{ from: "", to: "" }], people: null });

/** The hours the job needs help, in minutes, or null until they're known. */
export function flowHours(a: FlowAnswers, event: { start: number; end: number } | null): Piece | null {
  if (a.when === "whole") return event;
  if (a.when === "part" || a.when === "around") {
    const s = toMinutes(a.from);
    const e = toMinutes(a.to);
    return s === null || e === null ? null : { start: s, end: e <= s ? e + 1440 : e };
  }
  return null;
}

/** One day's shifts from the answers (Custom: each one typed, in time order). */
export function flowPieces(a: FlowAnswers, event: { start: number; end: number } | null): Piece[] {
  if (a.split === "custom") {
    return a.custom
      .map((c) => ({ s: toMinutes(c.from), e: toMinutes(c.to) }))
      .filter((c): c is { s: number; e: number } => c.s !== null && c.e !== null)
      .map(({ s, e }) => ({ start: s, end: e <= s ? e + 1440 : e }))
      .sort((x, y) => x.start - y.start);
  }
  const hours = flowHours(a, event);
  if (!hours || !a.split) return [];
  return splitRange(hours.start, hours.end, a.split === "one" ? null : Number(a.split));
}

/** "3 shifts · 6 spots", over every day the job covers. */
export function flowTotals(a: FlowAnswers, event: { start: number; end: number } | null, dayCount: number) {
  const shifts = flowPieces(a, event).length * Math.max(1, dayCount);
  return { shifts, spots: shifts * (a.people ?? 0) };
}

/** What each screen still needs before Next, in words (L22: said only once Next is tapped). Null: ready. */
export function flowProblem(step: 1 | 2 | 3 | 4, a: FlowAnswers, opts: { multiDay: boolean; event: Piece | null }): string | null {
  if (step === 1) return a.name.trim() ? (a.name.trim().length > 120 ? "Keep the job's name to 120 characters" : null) : "Add the job's name";
  if (step === 2) {
    if (opts.multiDay && !a.day) return "Pick a day";
    if (!a.when) return "Pick when you need help";
    if (a.when === "whole" && !opts.event) return "Add the event's times in Details, or pick Just part of it";
    if (a.when !== "whole" && (toMinutes(a.from) === null || toMinutes(a.to) === null)) return "Add a start time and an end time";
    return null;
  }
  if (step === 3) {
    if (!a.split) return "Pick how to split it";
    if (a.split === "custom" && flowPieces(a, opts.event).length === 0) return "Add a shift's start and end time";
    return null;
  }
  if (a.people === null || a.people < 1) return "Add how many volunteers each shift needs";
  if (a.people > 500) return "500 volunteers per shift at most";
  return null;
}

/** Whether anything has been answered (closing then asks first: screen 51). */
export const flowStarted = (a: FlowAnswers) =>
  Boolean(a.name.trim() || a.duties.trim() || a.day || a.when || a.split || a.people !== null);

// ---------------------------------------------------------------------------------------------------------------
// The jobs list
// ---------------------------------------------------------------------------------------------------------------

export type JobSummary = {
  id: string;
  name: string;
  /** Items to bring, not shifts (their own step comes in part 2). */
  items: boolean;
  shifts: number;
  spots: number;
  filled: number;
  /** A copied job's "[new date]" places left. */
  newDates?: number;
};

/**
 * What a job's row says: in a draft, what keeps it off the sign-up page ("◆ Needs a shift") or what it has ("3
 * shifts · 12 spots"); once published, how full it is. A job with no Coordinator isn't work in a draft (decision 4).
 */
export function jobLine(j: JobSummary, published: boolean): { line: string; warn: boolean; needs: boolean } {
  if (j.newDates) return { line: "Add the new date", warn: true, needs: true };
  if (j.items) {
    if (!j.shifts) return { line: "Needs an item to bring", warn: true, needs: true };
    return published ? { line: `${j.filled} of ${j.spots} covered`, warn: false, needs: false } : { line: `${plural(j.shifts, "item")} · ${j.spots} needed`, warn: false, needs: false };
  }
  if (!j.shifts) return { line: "Needs a shift", warn: true, needs: true };
  if (published) return { line: `${j.filled} of ${j.spots} spots filled`, warn: false, needs: false };
  return { line: `${plural(j.shifts, "shift")} · ${j.spots} spots`, warn: false, needs: false };
}

/** The line over the list: "6 of 9 jobs have shifts · 56 spots" (a draft), "52 of 80 spots filled" (published). */
export function jobsTotal(jobs: JobSummary[], published: boolean): string {
  const shiftJobs = jobs.filter((j) => !j.items);
  const spots = shiftJobs.reduce((n, j) => n + j.spots, 0);
  if (published) return `${shiftJobs.reduce((n, j) => n + j.filled, 0)} of ${spots} spots filled`;
  const withShifts = shiftJobs.filter((j) => j.shifts > 0).length;
  return `${withShifts} of ${plural(shiftJobs.length, "job")} ${withShifts === 1 ? "has" : "have"} shifts · ${spots} spots`;
}

/** The next job after `id`, in list order and going round, that needs work. */
export function nextNeeding(jobs: JobSummary[], id: string, published: boolean): JobSummary | undefined {
  const i = jobs.findIndex((j) => j.id === id);
  return [...jobs.slice(i + 1), ...jobs.slice(0, Math.max(i, 0))].find((j) => j.id !== id && jobLine(j, published).needs);
}

/** A list with one job moved: to the top, one earlier, or one later. */
export function moved<T extends { id: string }>(list: T[], id: string, to: "top" | "earlier" | "later"): T[] {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return list;
  const j = to === "top" ? 0 : to === "earlier" ? i - 1 : i + 1;
  if (j < 0 || j >= list.length || j === i) return list;
  const next = [...list];
  const [item] = next.splice(i, 1);
  next.splice(j, 0, item);
  return next;
}

// ---------------------------------------------------------------------------------------------------------------
// Pasted job names (B4): one per line, trimmed, blank lines dropped, 50 at a time
// ---------------------------------------------------------------------------------------------------------------

export const MAX_PASTED_JOBS = 50;

export function pastedNames(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim())
    .filter(Boolean);
}

/** "8 jobs not added" for the pinned bar, while pasted names wait. */
export const notAddedLine = (n: number) => `${plural(n, "job")} not added`;

// ---------------------------------------------------------------------------------------------------------------
// "Need ideas?" (owner row 11): hidden per device, in the browser only (B12)
// ---------------------------------------------------------------------------------------------------------------

export const IDEAS_KEY = { jobs: "fce.ideas.jobs", things: "fce.ideas.things" } as const;
export const JOB_IDEAS = ["Setup crew", "Check-in table", "Greeters", "Parking", "Concessions", "Cleanup crew"];
export const THING_IDEAS = ["Paper plates", "Napkins", "Ice (bag)", "Hand sanitizer", "Trash bags"];

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Whether ideas are hidden on this device. A store that's blocked or throws reads as "not hidden" (closed). */
export function ideasHidden(store: Store | null | undefined, key: string): boolean {
  try {
    return store?.getItem(key) === "hidden";
  } catch {
    return false;
  }
}

/** Remember Hide ideas or Show ideas on this device; a store that throws just doesn't remember. */
export function rememberIdeas(store: Store | null | undefined, key: string, hidden: boolean): void {
  try {
    if (hidden) store?.setItem(key, "hidden");
    else store?.removeItem(key);
  } catch {
    // Private windows and blocked storage: ideas show closed next time.
  }
}

/** How many past names show before "Show all N" (consultant, built check 1). */
export const PAST_SHOWN = 6;

/**
 * The organizer's past job or thing names to offer as chips: most recent first, without any already in this event,
 * narrowed to those containing what's typed (once something is typed), and the first six unless all are asked for.
 */
export function pastChoices(past: string[], have: string[], typed: string, all: boolean): { shown: string[]; total: number } {
  const taken = new Set(have.map((n) => n.trim().toLowerCase()));
  const q = typed.trim().toLowerCase();
  const left = [...new Map(past.map((n) => [n.trim().toLowerCase(), n.trim()])).values()].filter((n) => n && !taken.has(n.toLowerCase()));
  const matching = q ? left.filter((n) => n.toLowerCase().includes(q)) : left;
  return { shown: all ? matching : matching.slice(0, PAST_SHOWN), total: matching.length };
}

/** A half-made job kept in the browser: worth offering back only once something is typed or picked. */
export function draftWorthKeeping(a: FlowAnswers) {
  return flowStarted(a);
}
