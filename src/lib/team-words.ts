// The team's words, said one way everywhere (docs/design-decisions/2026-11-10-my-team.md).

/** What a co-host can do: the one sentence used on My team and in team setup. */
export const CO_HOST_POWERS =
  "Co-hosts can do everything the Account Host can on the events they co-host, except invite or remove co-hosts, or delete events.";

/** The same, for the person invited: the work first, then the access. */
export const CO_HOST_INVITE =
  "As a co-host, you'll help run every event on the account: setting up and publishing events, sign-ups, volunteers, and the event day. You'll have the same access as the Account Host, except inviting or removing co-hosts, or deleting events.";

/** Pointing away from co-host when someone only needs help with one event. */
export const ONE_EVENT_HINT = "To add a co-host for one event, or a Volunteer Lead or Coordinator, use that event's team setup.";
/** The same, for a package without Volunteer Leads and Coordinators (Free): only a co-host of one event. */
export const ONE_EVENT_HINT_NO_STAFF = "To add a co-host for one event, use that event's team setup.";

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
  const remove = s.used - s.max + 1;
  const what = invited ? (remove === 1 ? "person or invitation" : "people or invitations") : remove === 1 ? "person" : "people";
  const fix =
    target >= 1
      ? `To add someone, ${us} about a package with more licenses, or get your team down to ${count(target, "license", "licenses")} by removing ${remove} ${what}.`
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
