/**
 * Signing up a group (20270102000000_group_signup.sql): the rules the sign-up
 * page shows, matching what the database enforces.
 */

/** How many people one booker can add besides themselves. */
export const MAX_OTHERS = 6;

/**
 * Only an adult can sign up a volunteer under this age (owner, 2026-11-29). Someone under 18 filling in the form
 * for themselves must be at least this old, and can't add anyone younger (sign_up_volunteer and sign_up_group,
 * 20270212000000_privacy_live_fixes.sql). An adult can still add a child of any age from 5 to 17, with or without a shift
 * for themselves.
 */
export const ADULT_SIGNS_UP_UNDER = 13;

/** Whether this age, typed by someone under 18 about themselves or someone they add, needs an adult to sign up. */
export function needsAdult(age: string | number | null | undefined) {
  if (age === null || age === undefined || age === "") return false;
  const n = Number(age);
  return Number.isFinite(n) && n < ADULT_SIGNS_UP_UNDER;
}

/** The guardian checkbox, word for word. It's saved as shown with each minor's record. */
export const GUARDIAN_CONSENT =
  "I confirm I am this volunteer's parent or legal guardian, or have their permission to sign them up.";

/** Why someone can't take a shift ("Adults only", "Ages 16 and up"), or null when they can (shift_ineligible() in the database). */
export function ineligibleReason(
  person: { minor: boolean; age: number | null },
  shift: { adultsOnly: boolean; minAge: number | null },
): string | null {
  if (!person.minor) return null;
  if (shift.adultsOnly) return "Adults only";
  if (shift.minAge != null && (person.age == null || person.age < shift.minAge)) return `Ages ${shift.minAge} and up`;
  return null;
}

/** Whether two shifts' times overlap. Back-to-back shifts (one ends at 11:00, the next starts at 11:00) don't. */
export function shiftsOverlap(a: { startsAt: string; endsAt: string }, b: { startsAt: string; endsAt: string }) {
  return Date.parse(a.startsAt) < Date.parse(b.endsAt) && Date.parse(b.startsAt) < Date.parse(a.endsAt);
}

/**
 * The group's count while adding people: "You + 2 others · room for 4 more". `withMe` false: the booker takes no shift
 * (a parent signing up only their child), so only the people added count: "1 person added · room for 5 more".
 */
export function groupProgress(others: number, withMe = true) {
  const who = withMe
    ? others === 0
      ? "Just you"
      : `You + ${others} other${others === 1 ? "" : "s"}`
    : `${others} ${others === 1 ? "person" : "people"} added`;
  const left = MAX_OTHERS - others;
  return `${who} · ${left <= 0 ? "that's the most for one sign-up" : `room for ${left} more`}`;
}

/** "Maya", "Maya and Sam", "Maya, Sam, and Ava": first names, with the Oxford comma. */
export function firstNames(names: string[]) {
  const firsts = names.map((n) => n.trim().split(/\s+/)[0]);
  return firsts.length <= 2 ? firsts.join(" and ") : `${firsts.slice(0, -1).join(", ")}, and ${firsts.at(-1)}`;
}

/**
 * Who sees a volunteer's phone number, on every sign-up form: Hosts, Co-hosts, and Volunteer Leads any time, and
 * Coordinators on event day only (station_roster).
 */
export const PHONE_SEEN_BY = "Only the people running this event see it. Helpers on the day see it only on event day.";

/**
 * Sent as the booker's phone when the form uses the number this device's earlier sign-up gave ("Phone ending 0142"):
 * the server reads the real number again (pass_contact) and never takes it from the page.
 */
export const PHONE_ON_FILE = "on-file";
