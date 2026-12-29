import { EVENT_TYPES } from "./event-types.ts";
import { normalizePhone } from "./phone.ts";
import type { IconName } from "./icons";

// Two pilot end dates (owner, docs/design-decisions/2026-12-02-pilot-dates.md; the second moved from January 1 to
// February 1 on 2026-12-29). Both are the last free day, as a
// Chicago date. There's no organization-type field: the website says who qualifies in words, and the admin decides
// per account (the free-until date on each invitation and account).
/** Schools, PTOs, and booster clubs, on every package except Schedule Command: free through June 30, 2027. */
export const SCHOOL_PILOT_END = "2027-06-30";
export const SCHOOL_PILOT_END_LABEL = "June 30, 2027";
/** Schedule Command on its own, and other groups (congregations, clubs, and the like): free through February 1, 2027. */
export const SCHEDULE_PILOT_END = "2027-02-01";
export const SCHEDULE_PILOT_END_LABEL = "February 1, 2027";
/** Who the school pilot is for, in the website's words. */
export const PILOT_GROUPS = "schools, PTOs, and booster clubs";
/** "Schools, PTOs, and booster clubs", to start a sentence. */
export const PILOT_GROUPS_CAP = `${PILOT_GROUPS[0].toUpperCase()}${PILOT_GROUPS.slice(1)}`;
/** Schedule Command, on public pages other than /pricing (Content, wording check 2026-12-04: the package name is unknown there). */
export const MEETING_SCHEDULING = "meeting scheduling";

/**
 * Where the pilot stands on a Chicago date: "both" through February 1, 2027 (both pilots on); "schools" from February 2
 * through June 30, 2027 (only the school pilot); "over" after that. src/lib/site-pricing.ts pilotPhase() asks for today.
 */
export type PilotPhase = "both" | "schools" | "over";
export function pilotPhaseOn(day: string): PilotPhase {
  if (day <= SCHEDULE_PILOT_END) return "both";
  if (day <= SCHOOL_PILOT_END) return "schools";
  return "over";
}

/**
 * The free-until date the admin's forms suggest for a package on `today` (a Chicago date; they can change it):
 * Schedule Command ends with the first pilot, Free Teacher has no end ("" leaves the date blank), and every other
 * package gets the school date. A date already past is never suggested: the date is left blank instead, so the admin
 * picks a trial or a package (wording check 2026-12-04, Content 11).
 */
export function suggestedFreeUntil(pkg: string | null | undefined, today: string): string {
  if (pkg === "free_teacher") return "";
  const end = pkg === "schedule" ? SCHEDULE_PILOT_END : SCHOOL_PILOT_END;
  return end >= today ? end : "";
}
/** A saved date to show in a form: "" once it's past, so a form never starts on a day that's gone. */
export const notPast = (day: string | null | undefined, today: string) => (day && day >= today ? day : "");

/**
 * The hint under that date, for the package picked, on `today`: it follows the calendar, and every date has its year.
 * `names`: package names as stored. `blankOk`: the form takes a blank date (an invitation); else Free Teacher's hint
 * points to "No plan".
 */
export function freeUntilHint(pkg: string | null | undefined, today: string, names?: Record<string, string>, blankOk = true): string {
  const phase = pilotPhaseOn(today);
  if (pkg === "free_teacher")
    return `${names?.free_teacher ?? "Free Teacher"} has no end date, so ${blankOk ? "leave this blank" : "choose No plan, and it stays free"}`;
  if (pkg === "schedule")
    return phase === "both"
      ? `${names?.schedule ?? "Schedule Command"} on its own: ${SCHEDULE_PILOT_END_LABEL}, for every group`
      : `${names?.schedule ?? "Schedule Command"}'s pilot ended ${SCHEDULE_PILOT_END_LABEL}. Pick a trial or a package`;
  if (phase === "both") return `${SCHOOL_PILOT_END_LABEL} is for ${PILOT_GROUPS}. Other groups: ${SCHEDULE_PILOT_END_LABEL}`;
  if (phase === "schools") return `${SCHOOL_PILOT_END_LABEL} is for ${PILOT_GROUPS}. Other groups aren't in the pilot now: pick a trial or a package`;
  return `The pilot ended ${SCHOOL_PILOT_END_LABEL}. Pick a trial or a package`;
}

/** The website's main pilot line, a fragment (add a period in a sentence). */
export const SCHOOL_PILOT_LINE = `Free for ${PILOT_GROUPS} through ${SCHOOL_PILOT_END_LABEL}`;
/**
 * The second line through February 1, 2027. Public pages say "meeting scheduling"; only the pricing page names the
 * package (`scheduleName`: Schedule Command's name as stored).
 */
export const otherGroupsLine = (scheduleName?: string) =>
  scheduleName
    ? `Other groups, and ${scheduleName} on its own, are free through ${SCHEDULE_PILOT_END_LABEL}.`
    : `Other groups, and anyone who only needs ${MEETING_SCHEDULING}, are free through ${SCHEDULE_PILOT_END_LABEL}.`;
/** From February 2 through June 30, 2027, in place of otherGroupsLine: other groups go to the packages. */
export const OTHER_GROUPS_PACKAGES = "Other groups choose the package that fits the events they run.";
/** The same, while the pricing page is hidden. */
export const OTHER_GROUPS_PRICES = "Other groups: tell us what you run, and we'll send you prices.";
/** What the website promises groups whose free period ends (owner decision 6): the daily job's reminder makes it true. */
export const EMAIL_BEFORE_END = "we'll email you before your free period ends";

/**
 * The pilot's dates as full sentences, for answers and search data: the school date, then who else ("" once the
 * pilot is over). `live`: the pricing page is on (other groups are pointed to it from February 2, 2027).
 * `scheduleName`: only on the pricing page, which names the package.
 */
export function pilotDatesSentences(phase: PilotPhase, live: boolean, scheduleName?: string): string {
  if (phase === "over") return "";
  const school = `During the pilot, it's free for ${PILOT_GROUPS} through ${SCHOOL_PILOT_END_LABEL}.`;
  return `${school} ${phase === "both" ? otherGroupsLine(scheduleName) : live ? OTHER_GROUPS_PACKAGES : OTHER_GROUPS_PRICES}`;
}

/** Under the first "Join the pilot" button on the website: what joining means, said gently (owner, 2026-11-10). */
export const PILOT_NOTE = `${SCHOOL_PILOT_LINE}. A person on our team replies within a day to help you get set up.`;

// Once the school pilot ends (src/lib/site-pricing.ts pilotOver()), whether or not the pricing page is on, the
// website's pilot words switch to these (docs/design-decisions/2026-11-22-pricing-page.md, built check, decision 2).
// The meetings page (Schedule Command's) switches after February 1, 2027 (schedulePilotOver()).

/**
 * What the owner's emails and admin lists call a request from the website's form: "Pilot request", then "Get started
 * request" once the school pilot ends (owner decision, follow-up check 2). Only the words change; it's the same list.
 */
export const requestWord = (afterPilot: boolean) => (afterPilot ? "Get started request" : "Pilot request");

/** Every button to the request form: "Join the pilot", then "Get started" once the pilot ends. */
export const pilotCta = (afterPilot: boolean) => (afterPilot ? "Get started" : "Join the pilot");
/** Under a hero's button once the pilot ends, in place of PILOT_NOTE (Content F1). */
export const AFTER_PILOT_NOTE = "A person on our team replies within a day to help you get set up.";
/** The closing band's line once the pilot ends, in place of "Free for … through …". */
export const AFTER_PILOT_CLOSING = "Choose the package that fits the events you run. A real person replies within a day.";
/** The closing band's line during the pilot. */
export const PILOT_CLOSING = `${SCHOOL_PILOT_LINE}. Spots are limited.`;

// The order of the event-type cards on the home page, so the form matches them; conferences and meetings last.
const HOME_ORDER = ["volunteer", "band_contest", "group_event", "fair", "school_visit", "conference", "meeting"];

// The website's names for each kind, so the form says what the cards above it say (panel, 2026-11-10).
const WEBSITE_NAMES: Record<string, string> = {
  volunteer: "Volunteers and sign-ups",
  band_contest: "Band contests",
  group_event: "Choir, orchestra, and group festivals",
  fair: "School fairs and fundraisers",
  school_visit: "Visitor registration and check-in",
  conference: "Parent-teacher conferences",
  meeting: "Meetings",
};

/** The event types a pilot request can ask about (every kind, plus "something else"). */
export const PILOT_EVENT_TYPES: { value: string; label: string; icon: IconName }[] = [
  // Teachers ask for parent-teacher conferences here too: every account is set up by us.
  ...EVENT_TYPES.map((t) => ({ value: t.value as string, label: WEBSITE_NAMES[t.value] ?? t.label, icon: t.icon as IconName })).sort(
    (a, b) => HOME_ORDER.indexOf(a.value) - HOME_ORDER.indexOf(b.value),
  ),
  { value: "other", label: "Something else", icon: "sparkle" },
];

export const pilotEventTypeLabels = (values: readonly string[] | null | undefined) =>
  (values ?? []).map((v) => PILOT_EVENT_TYPES.find((t) => t.value === v)?.label ?? v);

/** A pilot request's answers, checked and tidied. */
export type PilotRequest = {
  name: string;
  email: string;
  phone: string;
  organization: string;
  eventTypes: string[];
  notes: string;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Checks every answer on the "Join the pilot" form at once, so the
 * browser can point at each problem before sending and the server can
 * check again. `fieldErrors` is keyed by the input's name.
 */
export function checkPilotRequest(form: FormData): { request?: PilotRequest; fieldErrors: Record<string, string> } {
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const name = text("name");
  const email = text("email").toLowerCase();
  const organization = text("organization");
  const notes = text("notes");
  const phone = normalizePhone(text("phone"));
  const known = new Set(PILOT_EVENT_TYPES.map((t) => t.value));
  const eventTypes = [...new Set(form.getAll("eventTypes").map(String))].filter((v) => known.has(v));

  const fieldErrors: Record<string, string> = {};
  if (name.length < 2) fieldErrors.name = "Please enter your name.";
  else if (name.length > 200) fieldErrors.name = "Please keep your name under 200 characters.";
  if (!EMAIL.test(email) || email.length > 254) fieldErrors.email = "Please enter a valid email address, like name@example.org.";
  if (!phone) fieldErrors.phone = "Please enter a 10-digit phone number, including the area code.";
  if (organization.length < 2) fieldErrors.organization = "Please enter your school or group.";
  else if (organization.length > 200) fieldErrors.organization = "Please keep this under 200 characters.";
  if (!eventTypes.length) fieldErrors.eventTypes = "Please pick at least one kind of event.";
  if (notes.length > 2000) fieldErrors.notes = "Please keep your answer under 2,000 characters.";

  if (Object.keys(fieldErrors).length || !phone) return { fieldErrors };
  return { request: { name, email, phone, organization, eventTypes, notes }, fieldErrors };
}
