import { brand } from "./brand.ts";
import { formatDate } from "./time.ts";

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
/** Groups with volunteer tracking keep adults' names, emails, and how many times they've helped this long. */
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
  // Same as Postgres's ends_on + interval '2 years': Feb 29 becomes Feb 28, then the day after.
  const lastOfMonth = new Date(Date.UTC(y + DIRECTOR_KEEP_YEARS, m, 0)).getUTCDate();
  const kept = `${y + DIRECTOR_KEEP_YEARS}-${String(m).padStart(2, "0")}-${String(Math.min(d, lastOfMonth)).padStart(2, "0")}`;
  return formatDate(plusDays(kept, 1), { weekday: undefined, month: "long" });
}

/** A day as the emails say it ("April 23"). */
export const longDay = (day: string) => formatDate(day, { weekday: undefined, month: "long", year: undefined });

/** "Riley", "Riley and Sam", "Riley, Sam, and Ava". */
export function joinNames(names: string[]) {
  return names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
}

/** With volunteer history: what goes on the date, and what the group keeps (design review 2026-12-18). */
export function historyKept(on: string, organizer: string) {
  return `Your phone and sign-ups are kept for ${KEEP_DAYS.volunteers} days after the event ends, then deleted on ${on}. ${organizer} keeps your name, email, and how many times you've helped for ${HISTORY_YEARS} years after your last event.`;
}

/** Every email box's last words (owner, 2026-12-18). */
export const NO_SPAM = "No spam or targeted ads.";

/** The volunteer page's deletion line (without the info link, which follows it). */
export function volunteerKeptLine(o: { lastDay: string; organizer: string; keepsHistory: boolean; minors?: string[] }) {
  const on = deletedOn(o.lastDay, KEEP_DAYS.volunteers);
  const base = o.keepsHistory
    ? historyKept(on, o.organizer)
    : `Your details are kept for ${KEEP_DAYS.volunteers} days after the event ends, then deleted on ${on}.`;
  const minors = (o.minors ?? []).filter(Boolean);
  return minors.length ? `${base} The permission you gave for ${joinNames(minors)} is kept as a record.` : base;
}

/** Volunteers' email box. With a 2-year history, the group may also thank them or invite them back. */
export function volunteerEmailHint(organizer: string, keepsHistory: boolean) {
  return `For your confirmation, a day-before reminder, and any change, file, or urgent news about this event.${
    keepsHistory ? ` ${organizer} may also thank you or invite you back.` : ""
  } ${NO_SPAM}`;
}

/** Volunteers' phone box: Hosts, Co-hosts, and Volunteer Leads any time; Coordinators on the day only (station_roster). */
export function volunteerPhoneHint(organizer: string) {
  return `${possessive(organizer)} organizers see it any time. Helpers running your job see it only on the day of your shift.`;
}

/** "Oak Hill PTO's", "Lone Star Band Boosters'". */
export function possessive(name: string) {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

/** "March 11 and 12", "March 31 and April 1", "March 11 to 13": the door staff's days (starts_on − 1 to ends_on). */
export function doorDays(startsOn: string, endsOn: string) {
  const from = plusDays(startsOn, -1);
  const fmt = (d: string) => formatDate(d, { weekday: undefined, month: "long", year: undefined });
  const sameMonth = from.slice(0, 7) === endsOn.slice(0, 7);
  const to = sameMonth ? String(Number(endsOn.slice(8))) : fmt(endsOn);
  const twoDays = plusDays(from, 1) === endsOn;
  return `${fmt(from)} ${twoDays ? "and" : "to"} ${to}`;
}

/**
 * School visits, behind "Why do we need this?" (owner, 2026-12-23): what the email and phone are for and who sees them
 * (organizers any time; door staff from the day before, parent_door_window).
 */
export const PARENT_EMAIL_WHY = "for your confirmation, a link to change or cancel, and a day-before reminder.";
export function parentPhoneWhy(organizer: string, startsOn: string, endsOn: string) {
  return `optional, in case ${organizer} needs to contact you. Its organizers see it. Door staff see it only on ${doorDays(startsOn, endsOn)}.`;
}
export const NO_ACCOUNT_WHY = "You're not creating an account, and we won't send you ads, spam, or targeted emails.";

/** School visits: under Register (without the info link, which follows it). */
export function parentKeptLine(endsOn: string) {
  return `The school may copy names, phone numbers, and emails into its own visitor system, under its own rules. Your family's details are kept for ${KEEP_DAYS.schoolVisit} days after the visit, then deleted on ${deletedOn(endsOn, KEEP_DAYS.schoolVisit)}.`;
}

/**
 * Conferences and meetings: who sees a booking. Every Host and Co-host of the account does (is_conference_teacher),
 * so a school's account names its organizers; a teacher's own account (no group, or the group is the teacher) names the
 * people helping run it. `shared`: the hosts also send booking emails to other addresses.
 */
export function bookingWhoSees(teacher: string, group: string | null, shared = false) {
  const own = !group || group === teacher;
  const notify = "the people chosen to get booking emails";
  if (own) return shared ? `${teacher}, the people helping run this, and ${notify}` : `${teacher} and the people helping run this`;
  return shared ? `${teacher}, ${possessive(group)} organizers, and ${notify}` : `${teacher} and ${possessive(group)} organizers`;
}
export const BOOKING_EMAIL_HINT = `For your confirmation, a calendar invite, a day-before reminder, and any change to your time. ${NO_SPAM}`;

/** Above the Book bar (without the info link, which follows it). Weekly hours: kept from each meeting's day. */
export function bookingKeptLine(o: { endsOn: string; weekly: boolean; conference: boolean }) {
  if (o.weekly) return `Your booking is kept for ${KEEP_DAYS.conference} days after your meeting, then deleted, or right away if you cancel.`;
  const after = o.conference ? "the conference ends" : "the last meeting day";
  return `Your booking is kept for ${KEEP_DAYS.conference} days after ${after}, then deleted on ${deletedOn(o.endsOn, KEEP_DAYS.conference)}, or right away if you cancel.`;
}

/** Directors (band contests and festivals). `word`: "contest" or "festival". */
export const directorPhoneHint = (organizer: string) => `Only ${possessive(organizer)} organizers see it.`;
export function directorEmailHint(organizer: string, word: string, guest: boolean) {
  return `${guest ? "For your code, then this" : "For this"} ${word}'s news: your times, rooms, files, and urgent messages. ${organizer} may also invite you to future ${word}s.`;
}
export const forgetLabel = (word: string) => `Don't keep my details after this ${word}`;
export const forgetHint = (organizer: string) =>
  `Your account access to this registration ends when your details are deleted, so you can't get back into it, and ${organizer} can't invite you back.`;
/** Under Register (without the info link, which follows it). */
export function directorKeptLine(o: { lastDay: string; organizer: string; word: string; forget: boolean }) {
  const on = directorDeletedOn(o.lastDay, o.forget);
  return o.forget
    ? `Your details are kept for ${KEEP_DAYS.directorForget} days after the ${o.word}, then deleted on ${on}.`
    : `Your details are kept for ${DIRECTOR_KEEP_YEARS} years after the ${o.word}, then deleted on ${on}, so ${o.organizer} can invite you back.`;
}
