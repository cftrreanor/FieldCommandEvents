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

/**
 * The permission box, word for word, in two versions (owner, 2026-12-01). Whichever is shown is saved with each
 * under-18 volunteer's permission record (minor_consents), so the record says exactly what was confirmed.
 */
export const GUARDIAN_CONSENT =
  "I'm the parent or legal guardian of each volunteer under 18 in this sign-up, or I have their parent or guardian's permission to sign them up.";
/** The guardian version for an adult adding one child, by first name. */
export function namedConsent(name: string) {
  const first = name.trim().split(/\s+/)[0] || "this child";
  return `I'm ${first}'s parent or legal guardian, or I have their permission to sign ${first} up.`;
}
/** A teen signing up with no one else under 18 in the sign-up. */
export const TEEN_CONSENT = "My parent or legal guardian has given me permission to sign up.";

/**
 * Which permission words a sign-up shows and saves, or null when no one in it is under 18. A teen whose sign-up has
 * no one else under 18 (alone, or with adults) confirms their own parent's permission. Anyone else under 18 in it (an
 * adult's child, or a friend a teen adds) needs the adult version: it covers each of them, the teen included ("or I
 * have their parent or guardian's permission"), where the teen version would say nothing about the friend.
 */
export function consentWording(bookerMinor: boolean, othersMinor: boolean, minorNames: string[] = []): string | null {
  // An adult adding one child names them (signup start, round 5): the words saved are the words shown.
  if (othersMinor && !bookerMinor && minorNames.length === 1) return namedConsent(minorNames[0]);
  if (othersMinor) return GUARDIAN_CONSENT;
  return bookerMinor ? TEEN_CONSENT : null;
}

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
 * The group's count while adding people: "You + 2 others · room for 4 more". Only people already saved count (their
 * shifts picked); `adding` says one more is on the way: "You + 1 other · adding 1 more · room for 5 more". `withMe`
 * false: the booker takes no shift (a parent signing up only their child), so only the children count: "Adding your
 * first child · room for 6", "1 child added · room for 5 more".
 */
export function groupProgress(saved: number, withMe = true, adding = false) {
  const left = MAX_OTHERS - saved;
  const room = left <= 0 ? "that's the most for one sign-up" : saved === 0 && !withMe ? `room for ${left}` : `room for ${left} more`;
  if (!withMe && saved === 0) return `${adding ? "Adding your first child" : "No children added yet"} · ${room}`;
  const who = withMe
    ? saved === 0
      ? "Just you"
      : `You + ${saved} other${saved === 1 ? "" : "s"}`
    : `${saved} ${saved === 1 ? "child" : "children"} added`;
  return [who, adding ? "adding 1 more" : null, room].filter(Boolean).join(" · ");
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
export const PHONE_SEEN_BY = "Organizers see it, and helpers on event day";
/** The ⓘ behind PHONE_SEEN_BY: the same rule, said in full. */
export const PHONE_SEEN_MORE = "Organizers see it any time. Helpers on the day see it only on event day.";

/**
 * Where the confirm step leaves what was typed for "Signing up your child?" (this tab's session storage, keyed to the
 * page), so the full form can fill it in without putting contact details in the address.
 */
/** The most shifts the under-13 link carries (`?shift=` repeated); the page reads no more than this. */
export const LINK_SHIFTS_MAX = 10;

export const carryKey = (pagePath: string) => `signup-carry:${pagePath}`;

/**
 * Sent as the booker's phone when the form uses the number this device's earlier sign-up gave ("Phone ending 0142"):
 * the server reads the real number again (pass_contact) and never takes it from the page.
 */
export const PHONE_ON_FILE = "on-file";
