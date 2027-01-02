/**
 * My events, phone first (spec docs/design-specs/2026-12-06-my-events.md; owner decisions
 * docs/design-decisions/2026-12-06-my-events.md). Which section each event goes in, in what order, and the words a
 * folded section shows. Pure (no React, no database), so `npm test` covers it (my-events.test.ts).
 */
import { words } from "./kind-words.ts";

/** Coming up: events in the next 7 days, shown only when nothing is on today (decisions 13 and 17). */
export const COMING_UP_DAYS = 7;
/** At most 3 in Coming up; the rest stay in Published (decision 17). */
export const COMING_UP_MAX = 3;
/** Where you left off: a draft you saved within the last 14 days (decision 9). */
export const LEFT_OFF_DAYS = 14;

export type Placeable = {
  id: string;
  /** YYYY-MM-DD, the event's first and last day. */
  startsOn: string;
  endsOn: string;
  /** Today's date in the event's own time zone. */
  today: string;
  status: string;
  /** A meetings draft with no day or hours yet: its dates are placeholders (it sorts last among drafts). */
  datesUnset?: boolean;
  /** On today, and already over (every shift ended): it goes below the ones under way or still to come. */
  overToday?: boolean;
};

/** Whole days from one YYYY-MM-DD to another. */
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

export const isPastEvent = (e: Placeable) => e.endsOn < e.today;
export const isOnToday = (e: Placeable) => e.status === "published" && e.startsOn <= e.today && e.today <= e.endsOn;
/** Published and starting within the next 7 days (not today). */
export const isComingUp = (e: Placeable) => {
  if (e.status !== "published" || isOnToday(e) || isPastEvent(e)) return false;
  const d = daysBetween(e.today, e.startsOn);
  return d >= 1 && d <= COMING_UP_DAYS;
};

const soonestFirst = (a: Placeable, b: Placeable) =>
  (a.datesUnset ? "9999" : a.startsOn).localeCompare(b.datesUnset ? "9999" : b.startsOn) || a.endsOn.localeCompare(b.endsOn);
const mostRecentFirst = (a: Placeable, b: Placeable) => b.endsOn.localeCompare(a.endsOn) || b.startsOn.localeCompare(a.startsOn);

export type Arranged<H, P> = {
  /** Every event happening today, in any role: under way or to come first, then the ones already over. Never folds. */
  today: (H | P)[];
  /** Only when nothing is today: up to 3 events in the next 7 days, in any role, soonest first. Never folds. */
  comingUp: (H | P)[];
  drafts: H[];
  published: H[];
  /** Other accounts' events you're on the team for. */
  helping: P[];
  /** Most recent first. A draft whose date went by and archived events land here too. */
  past: (H | P)[];
};

/**
 * Puts each event in exactly one section (each event listed once, lesson L29): Today, else Coming up, then
 * Drafts, Published, Helping with, and Past events. `hosted` are the person's own accounts' events; `helping` the
 * events they're on someone else's team for.
 */
export function arrange<H extends Placeable, P extends Placeable>(hosted: H[], helping: P[]): Arranged<H, P> {
  const all: (H | P)[] = [...hosted, ...helping];
  const today = all.filter(isOnToday).sort((a, b) => Number(!!a.overToday) - Number(!!b.overToday) || soonestFirst(a, b));
  const comingUp = today.length ? [] : all.filter(isComingUp).sort(soonestFirst).slice(0, COMING_UP_MAX);
  const top = new Set([...today, ...comingUp].map((e) => e.id));
  const pastOrArchived = (e: Placeable) => isPastEvent(e) || e.status === "archived" || e.status === "canceled";
  return {
    today,
    comingUp,
    drafts: hosted.filter((e) => e.status === "draft" && !pastOrArchived(e)).sort(soonestFirst),
    published: hosted.filter((e) => e.status === "published" && !pastOrArchived(e) && !top.has(e.id)).sort(soonestFirst),
    helping: helping.filter((e) => !pastOrArchived(e) && !top.has(e.id)).sort(soonestFirst),
    past: all.filter((e) => pastOrArchived(e) && !top.has(e.id)).sort(mostRecentFirst),
  };
}

/** With only one foldable section on the page, there's no Hide or Show at all (spec 1.7). */
export const foldable = (...sections: unknown[][]) => sections.filter((s) => s.length > 0).length > 1;

/** Folded Drafts: "1 ready to publish · 3 in progress" (zero parts left out). */
export function draftsFoldedLine(ready: number, total: number) {
  return [ready ? `${ready} ready to publish` : null, total - ready ? `${total - ready} in progress` : null].filter(Boolean).join(" · ");
}

/** Folded Published and Helping with: "Soonest: Winter Concert Volunteers, Thu, Dec 10". */
export const soonestLine = (name: string, when: string) => `Soonest: ${name}, ${when}`;

/** The sections a person can fold, and whether each starts open (Past starts folded). */
export const FOLD_DEFAULTS = { drafts: true, published: true, helping: true, past: false } as const;
export type FoldKey = keyof typeof FOLD_DEFAULTS;
/** The cookie that remembers folding on this device only. */
export const FOLD_COOKIE = "me_fold";
/** "Not now" on Run your own event: folds it to one line on this device for 30 days (decision 19). */
export const NOT_NOW_COOKIE = "me_run_own";
export const NOT_NOW_DAYS = 30;

/** A cookie's value, decoded safely: one that won't decode reads as unset (so folding falls back to the defaults). */
export function safeDecode(v: string | undefined) {
  if (!v) return undefined;
  try {
    return decodeURIComponent(v);
  } catch {
    return undefined;
  }
}

/** Reads the fold cookie ("drafts:0,past:1"): each section's open state, falling back to its default. */
export function readFolds(cookie: string | undefined): Record<FoldKey, boolean> {
  const out: Record<FoldKey, boolean> = { ...FOLD_DEFAULTS };
  for (const part of (cookie ?? "").split(",")) {
    const [k, v] = part.split(":");
    if (k in FOLD_DEFAULTS && (v === "0" || v === "1")) out[k as FoldKey] = v === "1";
  }
  return out;
}
export const writeFolds = (folds: Record<FoldKey, boolean>) =>
  (Object.keys(FOLD_DEFAULTS) as FoldKey[]).map((k) => `${k}:${folds[k] ? 1 : 0}`).join(",");

/** "Day 3 of 5" for an event over several days, on one of them; null for a one-day event. */
export function dayOf(e: { startsOn: string; endsOn: string; today: string }) {
  const of = daysBetween(e.startsOn, e.endsOn) + 1;
  return of > 1 ? `Day ${daysBetween(e.startsOn, e.today) + 1} of ${of}` : null;
}

/** "Parking lot: 3 of 4 checked in". */
export const jobCountLine = (job: string, checkedIn: number, signedUp: number) => `${job}: ${checkedIn} of ${signedUp} checked in`;

/** A draft's jobs line: "No volunteer jobs yet", or "3 of 9 jobs have no shifts". Null when every job has something. */
export function jobsNote(jobs: number, empty: number) {
  if (jobs === 0) return "No volunteer jobs yet";
  if (!empty) return null;
  return `${empty} of ${jobs} ${jobs === 1 ? "job" : "jobs"} ${empty === 1 ? "has" : "have"} no shifts`;
}

/**
 * A draft's ◆ line says what's missing, not what to do (built check, severity 1): the step bar's "Add a deadline"
 * reads "No registration deadline yet" here. The "Next: …" link under it says what to do.
 */
const PROBLEM: Record<string, string> = {
  "Add a job": "No volunteer jobs yet",
  "No jobs yet": "No volunteer jobs yet",
  "Add a deadline": "No registration deadline yet",
  "Add a classification": "No classification yet",
  "Add a classification and a deadline": "No classification or registration deadline yet",
  "Add a classification and pick a new deadline": "No classification yet, and the registration deadline has passed",
  "Pick a new deadline: it has passed": "The registration deadline has passed",
  "Add your day and hours": "Day and hours not set yet",
  "Add your weekly hours and dates": "Weekly hours and dates not set yet",
  "Add your weekly hours": "Weekly hours not set yet",
  "Add a room": "No rooms yet",
  "Put a room in the rotation": "No room in the rotation yet",
};
export const problemLine = (note: string) => PROBLEM[note] ?? note;

export type DraftStepInfo = { n: number; of: number; label: string; note: string | null };
export type CopyInfo = { from: string; newDates: number };

/**
 * The lines a draft's card shows, in order. A copy that still has last time's date shows only that (and where it was
 * duplicated from): no step line, which would say it's further along than it is (built check finding 3).
 */
export function draftLines(step: DraftStepInfo | null, copy: CopyInfo | undefined, eventType: string | null = null) {
  const oldDate = Boolean(copy?.newDates);
  return {
    // Volunteer events say "Copied"; other kinds keep "Duplicated" (owner row 46).
    from: copy ? `${words(eventType).copy.Past} from ${copy.from}` : null,
    /** "◆ Still has last time's date": the one line that blocks publishing. */
    oldDate,
    // "of" is 0 while the number of steps isn't known yet (a volunteer draft with nothing checked: "Step 1: Details").
    step: !oldDate && step ? { lead: step.of ? `Step ${step.n} of ${step.of}:` : `Step ${step.n}:`, label: step.label } : null,
    /** The ◆ line: what the step is missing. */
    problem: !oldDate && step?.note ? problemLine(step.note) : null,
  };
}

/**
 * Who has signed up, by kind: "8 bands registered", "No booths added yet". A past event's line never says "yet"
 * ("No volunteers signed up"): it's over (built check finding 10).
 */
export function signupLine(type: string | null, n: number, past = false) {
  const plural = (one: string, many: string) => (n === 1 ? one : many);
  const none = (words: string) => `No ${words}${past ? "" : " yet"}`;
  if (!type || type === "band_contest" || type === "group_event") {
    const [one, many] = type === "group_event" ? ["group", "groups"] : ["band", "bands"];
    return n ? `${n} ${plural(one, many)} registered` : none(`${many} registered`);
  }
  if (type === "school_visit") return n ? `${n} ${plural("family", "families")} registered` : none("families registered");
  if (type === "conference" || type === "meeting") return n ? `${n} ${plural("meeting", "meetings")} booked` : none("meetings booked");
  if (type === "fair") return n ? `${n} ${plural("booth", "booths")} added` : none("booths added");
  return n ? `${n} ${plural("volunteer", "volunteers")} signed up` : none("volunteers signed up");
}

/** "Hosting for A, B, and C" (Oxford comma, brand voice). */
export function listWords(names: string[]) {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
}

/** A director's contest stays in Your groups until 10 days after it, like a helper's access to an event (decision 14). */
export const GROUPS_KEEP_DAYS = 10;
export const keepInGroups = (e: { endsOn: string; today: string }) => daysBetween(e.endsOn, e.today) <= GROUPS_KEEP_DAYS;
