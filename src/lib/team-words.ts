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

/**
 * When the account is on Free because its package, pilot, trial, or free period ended, and its team uses all of
 * Free's licenses or more (2026-12-06 decisions): what the limit is, that nobody lost access, and the way forward.
 * Word for word the database's message (team_add_reason in 20270215000000_free_limits.sql); `writeTo` puts our
 * address in, for screens (an email link always shows the address, L10).
 */
export function endedLicenseWords(s: { used: number; invited: number; max: number; plan: string }, writeTo?: string) {
  const invited = Math.min(s.invited, s.used);
  const people = count(s.used - invited, "person", "people");
  const us = writeTo ? `write to us at ${writeTo}` : "write to us";
  const lead = invited
    ? `Your team uses ${s.used} licenses (${people} and ${count(invited, "invitation", "invitations")}), and the ${s.plan} package includes ${s.max}.`
    : `Your team has ${people}, and the ${s.plan} package includes ${count(s.max, "license", "licenses")}.`;
  const keep = invited ? "Everyone on it keeps their access, and invitations already sent still work." : "Everyone on it keeps their access.";
  const fix = invited
    ? `To add someone, remove people or cancel invitations until there's room, or ${us} about a package with more licenses.`
    : `To add someone, remove people until there's room, or ${us} about a package with more licenses.`;
  // On a screen that already shows the count: the same sentence, standing on its own.
  const keepTeam = keep.replace("Everyone on it", "Everyone on your team");
  return { lead, keep, keepTeam, fix, text: `${lead} ${keep} ${fix}` };
}

/** The same for Volunteer Leads and Coordinators, which Free doesn't include (the database's message too). */
export function endedStaffWords(plan: string, haveSome: boolean, writeTo?: string) {
  return `The ${plan} package doesn't include Volunteer Leads and Coordinators.${haveSome ? " The ones you have keep their access." : ""} Write to us${
    writeTo ? ` at ${writeTo}` : ""
  } about a package that includes them.`;
}

/**
 * Why nobody new can be a Volunteer Lead or Coordinator on the package the account is on now: the words for event
 * team setup and for adding a Coordinator from a job. Hosts get the database's words; a Volunteer Lead is pointed to
 * the Account Host. `many` is the event's word for Coordinators.
 */
export function staffClosedWords(o: { plan: string; ended: boolean; isHost: boolean; haveSome: boolean; many: string; accountHost?: string | null; writeTo?: string }) {
  if (!o.ended) return `Your ${o.plan} package doesn't include Volunteer Leads and ${o.many}. To add them, see your package on the Account page.`;
  if (o.isHost) return endedStaffWords(o.plan, o.haveSome, o.writeTo);
  return `The ${o.plan} package doesn't include ${o.many}, so you can't add one right now. The ones you have keep their access. Ask ${o.accountHost || "the Account Host"} about a package that includes them.`;
}

/** "Licenses: 6 in use. Free includes 2" when a team is over its package's licenses; null when it isn't. */
export function overLicensesLine(used: number, max: number | null, plan: string): string | null {
  return max !== null && used > max ? `Licenses: ${used} in use. ${plan} includes ${max}` : null;
}
