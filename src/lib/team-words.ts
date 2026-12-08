// The team's words, said one way everywhere (docs/design-decisions/2026-11-10-my-team.md).

import { utcToZonedDate } from "./time.ts";

/** Volunteer Leads and Coordinators keep access this many days after their event (20270117000000). */
export const ACCESS_DAYS = 10;

/**
 * Where an event stands for its team, by the calendar day where it's held (E6): the same line as the database's
 * `(now() at time zone e.timezone)::date <= e.ends_on + 10`. Over once its last day has passed; access open through
 * day 10 after it, closed from day 11.
 */
export function eventAccess(endsOn: string, timezone: string, nowIso: string = new Date().toISOString()) {
  const today = utcToZonedDate(nowIso, timezone || "America/Chicago");
  const d = new Date(`${endsOn}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ACCESS_DAYS);
  const accessUntil = d.toISOString().slice(0, 10);
  return { ended: endsOn < today, accessUntil, accessOpen: accessUntil >= today };
}

/**
 * After an Undo, who was told, by name (re-check R8): "We've let Colin and Lena Okafor know Colin is back." The person
 * put back is said by first name; "know Colin is back" is left off only when they're the one told.
 */
export function undoToldWords(first: string, toThem: boolean, others: string[]): string {
  const told = [...(toThem ? [first] : []), ...others];
  if (!told.length) return "";
  const list = told.length < 3 ? told.join(" and ") : `${told.slice(0, -1).join(", ")}, and ${told[told.length - 1]}`;
  return `We've let ${list} know${told.length > 1 || !toThem ? ` ${first} is back` : ""}.`;
}

/** What a co-host can do: the one sentence used on My team and in team setup. */
export const CO_HOST_POWERS =
  "Co-hosts can do everything the Account Host can on the events they co-host, except invite or remove co-hosts, or delete events.";

/** The same, for the person invited: the work first, then the access. */
export const CO_HOST_INVITE =
  "As a co-host, you'll help run every event on the account: setting up and publishing events, sign-ups, volunteers, and the event day. You'll have the same access as the Account Host, except inviting or removing co-hosts, or deleting events.";

/** Pointing away from co-host when someone only needs help with one event. */
export const ONE_EVENT_HINT = "To add a co-host for one event, or a Volunteer Lead or Coordinator, use that event's Team setup.";
/** The same, for a package without Volunteer Leads and Coordinators (Free): only a co-host of one event. */
export const ONE_EVENT_HINT_NO_STAFF = "To add a co-host for one event, use that event's Team setup.";

/** What removing someone does, under every list of people who can be removed. */
export const REMOVAL_NOTE = "Removing someone takes away their access right away. You choose whether we email them.";

/** How long a removed person stays in "Removed or left recently". */
export const REMOVED_RECENTLY_DAYS = 90;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Where a screen puts our address as a mailto link (EmailWords in src/components/email-words.tsx). */
export const EMAIL_SLOT = "{email}";
/** The subjects of those emails, so we know what each is about. */
export const SUBJECT_LICENSES = "Package with more licenses";
export const SUBJECT_STAFF = "Package with Volunteer Leads and Coordinators";
/** The calm blue note every "can't add" message uses (never amber, never a box that looks like an input). */
export const CALM_NOTE = "rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm leading-6";

/**
 * When the account is on Free because its package, pilot, trial, or free period ended, and its team uses all of
 * Free's licenses or more (2026-12-06 decisions): what the limit is, that nobody lost access, and the way forward,
 * the package first and then the exact number to remove. Word for word the database's message (team_add_reason in
 * 20270215000000_free_limits.sql); `linked` puts EMAIL_SLOT after "write to us at", for screens.
 */
export function endedLicenseWords(s: { used: number; invited: number; max: number; plan: string }, linked = false) {
  const invited = Math.min(s.invited, s.used);
  const people = count(s.used - invited, "person", "people");
  const us = linked ? `write to us at ${EMAIL_SLOT}` : "write to us";
  const lead = invited
    ? `Your team uses ${s.used} licenses (${people} and ${count(invited, "invitation", "invitations")}), and the ${s.plan} package includes ${s.max}.`
    : `Your team has ${people}, and the ${s.plan} package includes ${count(s.max, "license", "licenses")}.`;
  const keep = invited ? "Everyone on it keeps their access, and invitations already sent still work." : "Everyone on it keeps their access.";
  // To add one, the team gets down to one under the limit (the Account Host can't be removed, so never below 1).
  const target = s.max - 1;
  const remove = toGo(s.used, s.max);
  const what = invited ? (remove === 1 ? "person or invitation" : "people or invitations") : remove === 1 ? "person" : "people";
  const fix =
    target >= 1
      ? `To add someone, ${us} about a package with more licenses, or make room: the ${s.plan} package includes ${count(s.max, "license", "licenses")} and your team is using ${s.used}. Remove ${remove} ${what}, and you'll have room for someone new.`
      : `To add someone, ${us} about a package with more licenses.`;
  return { lead, keep, fix, target, remove, what, text: `${lead} ${keep} ${fix}` };
}

/** The same for Volunteer Leads and Coordinators, which Free doesn't include (the database's message too). */
export function endedStaffWords(plan: string, haveSome: boolean, linked = false) {
  return `You can't add Volunteer Leads or Coordinators on the ${plan} package.${haveSome ? " The ones you have keep their access." : ""} Write to us${
    linked ? ` at ${EMAIL_SLOT}` : ""
  } about a package that includes them.`;
}

/**
 * Why nobody new can be a Volunteer Lead or Coordinator on the package the account is on now: the words for event
 * team setup and for adding a Coordinator from a job. Hosts get the database's words; a Volunteer Lead is pointed to
 * the Account Host. `many` is the event's word for Coordinators.
 */
export function staffClosedWords(o: {
  plan: string;
  ended: boolean;
  isHost: boolean;
  haveSome: boolean;
  many: string;
  accountHost?: string | null;
  linked?: boolean;
  /** A co-host who isn't the Account Host: only the Account Host changes the package. */
  askHost?: boolean;
}) {
  if (!o.ended) return `You can't add Volunteer Leads or ${o.many} on the ${o.plan} package. To add them, see your package on the Account page.`;
  if (o.isHost && o.askHost)
    return `You can't add Volunteer Leads or ${o.many} on the ${o.plan} package.${o.haveSome ? " The ones you have keep their access." : ""} Ask ${
      o.accountHost || "the Account Host"
    } about a package that includes them.`;
  if (o.isHost) return endedStaffWords(o.plan, o.haveSome, o.linked);
  return `You can't add ${o.many} on the ${o.plan} package. The ones you have keep their access. Ask ${o.accountHost || "the Account Host"} about a package that includes them.`;
}

/** On a package without them, removing a Volunteer Lead or Coordinator can't be undone by inviting them again. */
export const noWayBackWords = (plan: string) => `On the ${plan} package, you can't add a Volunteer Lead or Coordinator back after removing them`;

/** My team's count when a team is over its package's licenses. */
export function overCountWords(s: { used: number; invited: number; max: number; plan: string }) {
  const invited = Math.min(s.invited, s.used);
  const parts = invited ? `${count(s.used - invited, "person", "people")} and ${count(invited, "open invitation", "open invitations")}` : count(s.used, "person", "people");
  return {
    count: `${s.used} licenses in use`,
    rest: `: ${parts} (Volunteer Leads and Coordinators each use one). The ${s.plan} package includes ${s.max}. A license is one spot on your team.`,
  };
}

/** "Licenses: 6 in use, and the Free package includes 2" when a team is over its package's licenses; else null. */
export function overLicensesLine(used: number, max: number | null, plan: string): string | null {
  return max !== null && used > max ? `Licenses: ${used} in use, and the ${plan} package includes ${max}` : null;
}

// ---------------------------------------------------------------------------------------------
// My team, phone first (docs/design-specs/2026-12-06-my-team.md, rounds 3 and 4)
// ---------------------------------------------------------------------------------------------

/**
 * How many people or invitations to remove before one more fits: licenses in use − (included − 1). The same as the
 * database's number (team_add_reason); "Remove 5", "remove 4 more to make room for someone new", and 0 means "you have
 * room for someone new" (L1, L38).
 */
export const toGo = (used: number, max: number) => Math.max(0, used - (max - 1));

/** What ended, for the short line on My team: "Your free Event Command pilot ended Nov 30." (owner rows 7 and 15). */
export type EndedKind = "pilot" | "trial" | "offer" | "lapsed";
export function endedShortLine(o: { kind: EndedKind; packageName: string; day: string | null; campaign?: string | null }) {
  const on = o.day ? ` ended ${o.day}.` : " ended.";
  if (o.kind === "offer" && o.campaign) return `Your ${o.campaign} free period for ${o.packageName}${on}`;
  if (o.kind === "pilot" || o.kind === "trial" || o.kind === "offer") return `Your free ${o.packageName} ${o.kind === "trial" ? "trial" : "pilot"}${on}`;
  return `Your ${o.packageName} package${on}`;
}

/** The account's licenses, as the page knows them (team_spots). */
export type SpotsNow = { used: number; max: number | null; plan: string; eventStaff: boolean };

/**
 * Could someone be added now: the page's copy of team_can_add (20270227000000_my_team.sql), for removals worked out
 * before they happen. `leaving`: the person being removed counts as gone. The database answers the same (E6, tested).
 */
export function canAddNow(s: SpotsNow, staff: boolean, leaving = false) {
  if (staff && !s.eventStaff) return false;
  return s.max === null || s.used - (leaving ? 1 : 0) < s.max;
}

/**
 * What a number to remove is for (L38): "remove 4 more to make room for someone new". `start`: at the start of a
 * sentence. 0 means there's room already.
 */
export function roomWords(n: number, start = true) {
  const s = n > 0 ? `remove ${n} more to make room for someone new` : "you have room for someone new";
  return start ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** The license line on a confirm that frees one: "A license opens up", or what's still to remove when over. */
export function freesWords(s: SpotsNow): string | null {
  if (s.max === null) return null;
  if (s.used <= s.max) return "A license opens up";
  const n = toGo(s.used - 1, s.max);
  return `Your team will use ${s.used - 1} ${s.used - 1 === 1 ? "license" : "licenses"}. The ${s.plan} package includes ${s.max}, ${n > 0 ? `so ${roomWords(n, false)}` : "so you'll have room for someone new"}`;
}

/**
 * What a removal says about undoing it (light check C): from the package and whether the team stays at or over the
 * limit, never from "over" alone. `leavesTeam`: the removal frees their license, so putting them back needs a spot.
 * `strong` marks the line that can't be undone (shown in bold).
 */
export function undoWords(s: SpotsNow, staff: boolean, leavesTeam: boolean, minutes: number): { text: string; strong: boolean } {
  if (staff && !s.eventStaff) return { text: `You can't undo this. On the ${s.plan} package, you can't add a Volunteer Lead or Coordinator back.`, strong: true };
  if (leavesTeam && !canAddNow(s, staff, true)) return { text: "You can undo this only if your team ends up under the limit", strong: false };
  return { text: `You can undo this for ${minutes} minutes, or invite them again later from Removed or left recently`, strong: false };
}

/** A Coordinator or Volunteer Lead leaving (owner decision 17): whether, and why not, they could be invited back. */
export function leaveBackWords(o: { canComeBack: boolean; staffIncluded: boolean; role: "Coordinator" | "Volunteer Lead"; accountHost: string }) {
  if (o.canComeBack) return { text: `To come back, ask ${o.accountHost} to invite you again`, strong: false };
  if (!o.staffIncluded)
    return { text: `Your account is on the Free package, which doesn't include ${o.role}s, so you can't be invited back.`, strong: true };
  return { text: `There's been a change to the account, so you can't be invited back right now. Ask ${o.accountHost} if you have questions.`, strong: true };
}
