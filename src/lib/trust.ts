import { brand } from "@/lib/brand";
import { formatDate } from "@/lib/time";

// Trust signals on the public sign-up pages and their emails (docs/design-decisions/2026-12-17-trust-signals.md).
// The deletion rules match the daily clean-up (supabase/migrations/20270308000000_trust_signals.sql and the purges it
// redefines): details are kept for N days after the event's last day and deleted the day after that.

/** Days kept after the event's last day, by kind. */
export const KEEP_DAYS = {
  volunteers: 10,
  schoolVisit: 30,
  conference: 30,
  /** A director who chose "Don't keep my details after this contest". */
  directorForget: 30,
} as const;
/** Directors' details otherwise: 2 years, so the group can invite them back. */
export const DIRECTOR_KEEP_YEARS = 2;
/** Groups with volunteer tracking keep adults' names, emails, and shift counts this long. */
export const HISTORY_YEARS = 2;

/** The address of "How we handle your info". */
export const INFO_PATH = "/your-info";

/** The line under the event name. Directors confirm with a code, so they're told "No password needed". */
export const PROMISE = "No account needed, no ads, and no spam";
export const DIRECTOR_PROMISE = "No password needed, no ads, and no spam";
/** The smaller line under the group's name. */
export const BYLINE = `sign-ups by ${brand.name}`;

/** YYYY-MM-DD plus n days. */
export function plusDays(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** The day the clean-up deletes details kept `days` after `lastDay` ("May 5, 2027"). */
export function deletedOn(lastDay: string, days: number) {
  return formatDate(plusDays(lastDay, days + 1), { weekday: undefined, month: "long" });
}

/** A director's deletion day: 2 years after the contest, or 30 days when they opted out. */
export function directorDeletedOn(lastDay: string, forget: boolean) {
  if (forget) return deletedOn(lastDay, KEEP_DAYS.directorForget);
  const [y, m, d] = lastDay.split("-").map(Number);
  const later = new Date(Date.UTC(y + DIRECTOR_KEEP_YEARS, m - 1, d + 1)).toISOString().slice(0, 10);
  return formatDate(later, { weekday: undefined, month: "long" });
}

/** A day as the emails say it ("April 23"). */
export const longDay = (day: string) => formatDate(day, { weekday: undefined, month: "long", year: undefined });

/** "Riley", "Riley and Sam", "Riley, Sam, and Ava". */
export function joinNames(names: string[]) {
  return names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
}

/** The volunteer page's deletion line (without the info link, which follows it). */
export function volunteerKeptLine(o: { lastDay: string; organizer: string; keepsHistory: boolean; minors?: string[] }) {
  const on = deletedOn(o.lastDay, KEEP_DAYS.volunteers);
  const base = o.keepsHistory
    ? `Your phone number is kept for ${KEEP_DAYS.volunteers} days after the event ends, then deleted on ${on}. ${o.organizer} keeps your name, email, and shift count for ${HISTORY_YEARS} years.`
    : `Your details are kept for ${KEEP_DAYS.volunteers} days after the event ends, then deleted on ${on}.`;
  const minors = (o.minors ?? []).filter(Boolean);
  return minors.length ? `${base} The permission you gave for ${joinNames(minors)} is kept as a record.` : base;
}

/** Volunteers' email box. With a 2-year history, the group may also thank them or invite them back. */
export function volunteerEmailHint(organizer: string, keepsHistory: boolean) {
  return `For your confirmation, a day-before reminder, and any change, file, or urgent news about this event.${
    keepsHistory ? ` ${organizer} may also thank you or invite you back.` : " Nothing else."
  }`;
}

/** Volunteers' phone box: Hosts, Co-hosts, and Volunteer Leads any time; Coordinators on the day only (station_roster). */
export function volunteerPhoneHint(organizer: string) {
  return `${possessive(organizer)} organizers see it any time. Helpers running your job see it only on the day of your shift.`;
}

/** "Oak Hill PTO's", "Lone Star Band Boosters'". */
export function possessive(name: string) {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}
