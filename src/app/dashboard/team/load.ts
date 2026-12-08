import "server-only";
import { isOfferedPackage, loadTiers } from "@/lib/package-names";
import { freeStatusLong } from "@/lib/admin";
import { accountCampaign } from "@/lib/campaign-server";
import { endedPackageSentence } from "@/lib/plan";
import { isSchemaError, missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";
import { REMOVED_RECENTLY_DAYS, type EndedKind } from "@/lib/team-words";
import { formatDate, utcToZonedDate } from "@/lib/time";

// Everything My team shows, worked out once (docs/design-lessons.md, L1). What each person
// may read is limited by the database; this only arranges it.

export type StaffRole = "volunteer_director" | "section_lead" | "co_host";
export type Profile = { full_name: string; email: string; phone: string | null };
export type TeamEvent = {
  id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  timezone: string;
  ended: boolean;
  /** The last day its Volunteer Leads and Coordinators can see it: 10 days after it ends (20270117000000). */
  accessUntil: string;
  /** Still within those 10 days. */
  accessOpen: boolean;
};

/** One role someone has on one event. */
export type RoleOn = {
  event: TeamEvent;
  role: StaffRole;
  /** The jobs they lead (Coordinators). */
  jobs: string[];
  /** Jobs nobody else leads: they'll need a new Coordinator. */
  soleJobs: string[];
  /** The event's only Volunteer Lead. */
  soleLead: boolean;
};
export type Person = { userId: string; profile: Profile; roles: RoleOn[] };
export type Invite = {
  id: string;
  email: string;
  role: StaffRole | null;
  asHost: boolean;
  event: TeamEvent | null;
  job: string | null;
  link: string;
  sentAt: string | null;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
};
export type Removal = {
  id: string;
  role: "co_host" | StaffRole;
  email: string;
  name: string;
  event: TeamEvent | null;
  removedAt: string;
  left: boolean;
  /** You removed them in the last few minutes: until when Undo puts them back. */
  undoUntil: string | null;
  /** A co-host of one event (not one of every event taken off one): invited again to that event only. */
  oneEvent?: boolean;
  /** The jobs a Coordinator led there (team_removal_job_names): "Coordinator of Pancake Breakfast, leading Coffee bar". */
  jobs: string[];
};

/** How long Undo stays offered after removing someone. */
export const UNDO_MINUTES = 10;

/** An open offer of the Account Host role. */
/** Dates are calendar days in the account's time zone ("2026-11-21"). */
export type HostOffer = { userId: string; name: string; offeredOn: string; expiresOn: string };
/** How your last offer of the Account Host role ended, for a week afterward. */
export type OfferOutcome = { name: string; outcome: "accepted" | "declined" | "expired" | "left" | "ended"; on: string };
export type Spots = {
  used: number;
  invited: number;
  max: number | null;
  plan: string | null;
  eventStaff: boolean;
  /** The smallest package with more licenses, and the smallest with Volunteer Leads and Coordinators. */
  bigger: string | null;
  withStaff: string | null;
  /** On Free now because its package, pilot, trial, or free period ended (20270215000000_free_limits.sql). */
  ended: boolean;
  /** Volunteer Leads and Coordinators the account has now (on events that aren't over, or invited). */
  staff: number;
  /** Why the account is on Free, when it ended: "Your free pilot of the Event Command package ended November 30, 2026" (K2). */
  endedWhy: string | null;
};
export type Host = { userId: string; role: "owner" | "admin"; profile: Profile };
/** Your own role on someone else's event (or your own, as a Volunteer Lead or Coordinator). */
export type MyRole = RoleOn & {
  accountHost: { name: string; email: string } | null;
  /** The event's Volunteer Leads (other than you): who a Coordinator asks on the day. */
  leads: { name: string; email: string }[];
  /** A co-host of one event's or a Volunteer Lead's event: its team, as the database lets them see it. */
  team?: { people: Person[]; invites: Invite[] };
};

/** Your own roles on an account where you're on event teams (owner decision 17, team_can_add). */
export type HelperView = {
  accountHost: { name: string; email: string } | null;
  /** The package the account is on now includes Volunteer Leads and Coordinators (a yes or no only). */
  staffIncluded: boolean;
  /** Whether you could be invited back after leaving, as a Volunteer Lead or Coordinator, or as a co-host. */
  backAsStaff: boolean;
  backAsCoHost: boolean;
  /** Whether a new Volunteer Lead or Coordinator could be added now (Invite on a lead's or co-host's card). */
  canAddStaff: boolean;
  /** Each event's jobs, for inviting a Coordinator. */
  jobs: EventJobs;
  /** Removed from your events, or left them, in the last 90 days: a Volunteer Lead's Coordinators, and everyone but co-hosts on an event you co-host. */
  removed: Removal[];
};

/** A job on an upcoming event, for giving a Coordinator one when inviting them. */
export type Job = { id: string; name: string; led: boolean };
export type EventJobs = Record<string, Job[]>;

export type HostView = {
  /** The Account Host's open offer of their role to a co-host, if any. */
  offer: HostOffer | null;
  /** An open offer of the Account Host role to you (a co-host), with its link. */
  offerToMe: { token: string; from: string; expiresOn: string } | null;
  /** Your last offer's outcome (accepted, declined, expired, or ended because they left). */
  lastOffer: OfferOutcome | null;
  /** Each upcoming event's jobs. */
  jobs: EventJobs;
  /**
   * Jobs left with no Coordinator after one left or was removed in the last 30 days, minus jobs with an open
   * invitation (the database can't say who left which job, so the job is named, not the person).
   */
  gaps: { event: TeamEvent; job: Job }[];
  /** Whether someone could be added now: as a Volunteer Lead or Coordinator, or as a co-host (team_can_add). */
  canAdd: { staff: boolean; cohost: boolean };
  /** On Free since something ended: what ended, and when (the short line), and a key for "What you can do". */
  ended: { kind: EndedKind; packageName: string; day: string | null; campaign: string | null; key: string } | null;
  kind: "host";
  org: { id: string; name: string; timezone: string };
  isAccountHost: boolean;
  accountHost: Host | null;
  hosts: Host[];
  coHostInvites: Invite[];
  /** Volunteer Leads and Coordinators on events that aren't over. */
  people: Person[];
  /** Invitations to events that aren't over. */
  eventInvites: Invite[];
  /** Helpers whose events are all over: they don't hold a license. */
  past: Person[];
  /** Events that are over, newest first, with everyone who was on their team. */
  pastEvents: { event: TeamEvent; people: Person[] }[];
  removed: Removal[];
  /** Events that aren't over, for adding people. */
  upcoming: TeamEvent[];
  spots: Spots;
};
/** An account you're on: as its Account Host, a co-host, or on one of its event teams. */
export type TeamAccount = {
  id: string;
  name: string;
  role: "owner" | "admin" | "team";
  /** For an event-team account: your roles there ("Volunteer Lead", "Coordinator"). */
  label?: string;
};
export type MyTeam = {
  me: string;
  /** Every account you're on, the ones you own first. */
  accounts: TeamAccount[];
  /** The account shown (picked from the menu, or the first). */
  current: TeamAccount | null;
  host: HostView | null;
  myRoles: MyRole[];
  helper: HelperView | null;
};

type EventRow = { id: string; name: string; starts_on: string; ends_on: string; timezone: string };
type StaffRow = { user_id: string; role: StaffRole; event_id: string; profiles: Profile | null };
type LeadRow = { user_id: string; event_id: string; stations: { name: string } | null };
type InviteRow = {
  id: string;
  email: string;
  role: StaffRole | null;
  as_host: boolean;
  event_id: string | null;
  token: string;
  created_at: string;
  sent_at: string | null;
  expires_at: string;
  stations: { name: string } | null;
};
type RemovalRow = {
  id: string;
  role: "co_host" | StaffRole;
  user_id: string;
  email: string;
  full_name: string;
  removed_by: string | null;
  removed_at: string;
  event_id: string | null;
};

const NO_PROFILE: Profile = { full_name: "", email: "", phone: null };
export const personName = (p: Profile) => p.full_name || p.email || "Team member";

/** Over once its last day has passed where it's held. */
function toEvent(e: EventRow): TeamEvent {
  const today = utcToZonedDate(new Date().toISOString(), e.timezone || "America/Chicago");
  const accessUntil = addDays(e.ends_on, ACCESS_DAYS);
  return { id: e.id, name: e.name, starts_on: e.starts_on, ends_on: e.ends_on, timezone: e.timezone, ended: e.ends_on < today, accessUntil, accessOpen: accessUntil >= today };
}

/** Volunteer Leads and Coordinators keep access this many days after their event (20270117000000). */
export const ACCESS_DAYS = 10;
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const byStart = (a: { event: TeamEvent }, b: { event: TeamEvent }) => a.event.starts_on.localeCompare(b.event.starts_on);
const byName = (a: Person, b: Person) => personName(a.profile).localeCompare(personName(b.profile));

/** Each person once, with every role they have, and what removing them would leave empty. */
function groupPeople(staff: StaffRow[], leads: LeadRow[], events: Map<string, TeamEvent>): Person[] {
  // Counted once, then looked up: who leads what, and how many lead each job and event.
  const key = (...parts: string[]) => parts.join(":");
  const ledBy = new Map<string, string[]>();
  const leadersOfJob = new Map<string, number>();
  for (const l of leads) {
    const job = l.stations?.name ?? "";
    ledBy.set(key(l.user_id, l.event_id), [...(ledBy.get(key(l.user_id, l.event_id)) ?? []), job]);
    leadersOfJob.set(key(l.event_id, job), (leadersOfJob.get(key(l.event_id, job)) ?? 0) + 1);
  }
  const directorsOf = new Map<string, number>();
  for (const s of staff) if (s.role === "volunteer_director") directorsOf.set(s.event_id, (directorsOf.get(s.event_id) ?? 0) + 1);

  const people = new Map<string, Person>();
  for (const s of staff) {
    const event = events.get(s.event_id);
    if (!event) continue;
    const jobs = s.role === "section_lead" ? (ledBy.get(key(s.user_id, s.event_id)) ?? []).filter(Boolean) : [];
    const soleJobs = jobs.filter((job) => leadersOfJob.get(key(s.event_id, job)) === 1);
    const soleLead = s.role === "volunteer_director" && directorsOf.get(s.event_id) === 1;
    const person = people.get(s.user_id) ?? { userId: s.user_id, profile: s.profiles ?? NO_PROFILE, roles: [] };
    person.roles.push({ event, role: s.role, jobs, soleJobs, soleLead });
    people.set(s.user_id, person);
  }
  for (const p of people.values()) p.roles.sort(byStart);
  return [...people.values()].sort(byName);
}

function toInvite(i: InviteRow, events: Map<string, TeamEvent>, origin: string): Invite {
  return {
    id: i.id,
    email: i.email,
    role: i.role,
    asHost: i.as_host,
    event: i.event_id ? (events.get(i.event_id) ?? null) : null,
    job: i.stations?.name ?? null,
    link: `${origin}/invite/${i.token}`,
    sentAt: i.sent_at,
    createdAt: i.created_at,
    expiresAt: i.expires_at,
    expired: new Date(i.expires_at) < new Date(),
  };
}

/** Removed in the last 90 days, and not back on the team or invited again. */
function recentRemovals(rows: RemovalRow[], events: Map<string, TeamEvent>, back: (r: RemovalRow) => boolean, me: string): Removal[] {
  const undoFrom = Date.now() - UNDO_MINUTES * 60_000;
  const seen = new Set<string>();
  return rows
    .filter((r) => !back(r))
    .filter((r) => {
      // One row per person and role (the newest).
      const key = `${r.user_id}:${r.role}:${r.event_id ?? ""}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((r) => ({
      id: r.id,
      role: r.role,
      email: r.email,
      name: r.full_name || r.email,
      event: r.event_id ? (events.get(r.event_id) ?? null) : null,
      removedAt: r.removed_at,
      left: r.removed_by === r.user_id,
      oneEvent: r.role === "co_host" && !!r.event_id && !(r as { was_every?: boolean }).was_every,
      jobs: [],
      undoUntil:
        r.removed_by === me && r.removed_by !== r.user_id && new Date(r.removed_at).getTime() >= undoFrom
          ? new Date(new Date(r.removed_at).getTime() + UNDO_MINUTES * 60_000).toISOString()
          : null,
    }));
}

/** The jobs removed Coordinators led, filled in on the removals (the database says only what the viewer may see). */
async function withJobs(removed: Removal[]): Promise<Removal[]> {
  const ids = removed.filter((r) => r.role === "section_lead").map((r) => r.id);
  if (!ids.length) return removed;
  const res = await (await createClient()).rpc("team_removal_job_names", { p_ids: ids });
  check([res]);
  const rows = (res.data ?? []) as { removal_id: string; job: string }[];
  return removed.map((r) => ({ ...r, jobs: rows.filter((x) => x.removal_id === r.id).map((x) => x.job) }));
}

/** A failed load never shows as an empty team: say a database update is needed, or show the error page. */
function check(results: { error: { code?: string; message: string } | null }[]) {
  const failed = results.find((r) => r.error)?.error;
  if (!failed) return;
  if (isSchemaError(failed)) missing();
  throw new Error(`My team couldn't load: ${failed.message}`);
}

const removedSince = () => new Date(Date.now() - REMOVED_RECENTLY_DAYS * 86_400_000).toISOString();

export async function loadMyTeam(userId: string, origin: string, accountId?: string | null): Promise<MyTeam> {
  const supabase = await createClient();
  const [membersRes, mineRes] = await Promise.all([
    supabase.from("organization_members").select("organization_id, role, organizations(name, default_timezone)").eq("user_id", userId),
    supabase
      .from("event_staff")
      .select("role, event_id, events(id, name, starts_on, ends_on, timezone, organization_id)")
      .eq("user_id", userId),
  ]);
  check([membersRes, mineRes]);
  const [memberData, mine] = [membersRes.data, mineRes.data];
  const memberships = (memberData ?? []) as unknown as {
    organization_id: string;
    role: "owner" | "admin";
    organizations: { name: string; default_timezone: string | null } | null;
  }[];
  // Events up to 10 days past: their Volunteer Leads and Coordinators can still see them (owner row 13).
  const myStaff = ((mine ?? []) as unknown as { role: StaffRole; event_id: string; events: (EventRow & { organization_id: string }) | null }[]).filter(
    (s) => s.events && toEvent(s.events).accessOpen,
  );

  // Accounts where you're only on an event team: their names and Account Hosts (which you can't read yourself).
  const hostIds = new Set(memberships.map((m) => m.organization_id));
  const teamIds = [...new Set(myStaff.map((s) => s.events!.organization_id))].filter((id) => !hostIds.has(id));
  const { hosts: owners, names: teamNames, staffIncluded } = await accountContacts(teamIds);
  const rank = { owner: 0, admin: 1, team: 2 } as const;
  const roleName = (r: StaffRole) => (r === "volunteer_director" ? "Volunteer Lead" : r === "co_host" ? "co-host" : "Coordinator");
  const accounts: TeamAccount[] = [
    ...memberships.map((m) => ({ id: m.organization_id, name: m.organizations?.name ?? "Your account", role: m.role })),
    ...teamIds.map((id) => ({
      id,
      name: teamNames.get(id) ?? "Another account",
      role: "team" as const,
      label: [...new Set(myStaff.filter((st) => st.events!.organization_id === id).map((st) => roleName(st.role)))]
        .join(" and ")
        .replace(/^co-host/, "Co-host"),
    })),
  ].sort((x, y) => rank[x.role] - rank[y.role] || x.name.localeCompare(y.name));
  const current = accounts.find((a) => a.id === accountId) ?? accounts[0] ?? null;
  if (!current) return { me: userId, accounts, current, host: null, myRoles: [], helper: null };

  if (current.role !== "team") {
    const timezone = memberships.find((m) => m.organization_id === current.id)?.organizations?.default_timezone || "America/Chicago";
    return { me: userId, accounts, current, host: await loadHostView({ ...current, timezone }, userId, origin), myRoles: [], helper: null };
  }

  // An account where you're on event teams: your events, with their teams where you run them.
  const here = myStaff.filter((s) => s.events!.organization_id === current.id);
  const ids = here.map((s) => s.event_id);
  const [myLeadsRes, leadsRes, backStaffRes, backHostRes, addStaffRes] = await Promise.all([
    // The jobs you lead there, so leaving can name them.
    supabase.from("station_leads").select("event_id, stations(name)").eq("user_id", userId).in("event_id", ids),
    // Each event's Volunteer Leads, by name and email (event_volunteer_leads(): only for its team, up to 10 days after).
    supabase.rpc("event_volunteer_leads", { p_events: ids }),
    // Whether you could be invited back after leaving (team_can_add counts your license as gone), and whether a new
    // Volunteer Lead or Coordinator could be added now (owner decision 17; yes or no only).
    supabase.rpc("team_can_add", { p_org: current.id, p_staff: true, p_leaving: userId }),
    supabase.rpc("team_can_add", { p_org: current.id, p_staff: false, p_leaving: userId }),
    supabase.rpc("team_can_add", { p_org: current.id, p_staff: true }),
  ]);
  check([myLeadsRes, leadsRes, backStaffRes, backHostRes, addStaffRes]);
  const myJobs = (myLeadsRes.data ?? []) as unknown as { event_id: string; stations: { name: string } | null }[];
  const eventLeads = (leadsRes.data ?? []) as { event_id: string; user_id: string; full_name: string; email: string }[];
  // Events you run a team for (a co-host of one event, or a Volunteer Lead), while they aren't over.
  const managed = here.filter((s) => (s.role === "co_host" || s.role === "volunteer_director") && !toEvent(s.events!).ended);
  const teams = await loadManagedTeams(
    managed.map((s) => ({ event: toEvent(s.events!), coHost: s.role === "co_host" })),
    origin,
    userId,
  );
  const myRoles: MyRole[] = here
    .map((s) => ({
      event: toEvent(s.events!),
      role: s.role,
      jobs: s.role === "section_lead" ? myJobs.filter((j) => j.event_id === s.event_id).map((j) => j.stations?.name ?? "").filter(Boolean) : [],
      soleJobs: [],
      soleLead: false,
      accountHost: owners.get(current.id) ?? null,
      leads: eventLeads.filter((l) => l.event_id === s.event_id && l.user_id !== userId).map((l) => ({ name: l.full_name, email: l.email })),
      team: managed.includes(s) ? teams.byEvent.get(s.event_id) : undefined,
    }))
    .sort(byStart);
  // Whether the package includes Volunteer Leads and Coordinators is never guessed (built check, Engineer 7): no
  // answer means the database update hasn't been run.
  const included = staffIncluded.get(current.id);
  if (included === undefined) missing();
  return {
    me: userId,
    accounts,
    current,
    host: null,
    myRoles,
    helper: {
      accountHost: owners.get(current.id) ?? null,
      staffIncluded: included,
      backAsStaff: backStaffRes.data === true,
      backAsCoHost: backHostRes.data === true,
      canAddStaff: addStaffRes.data === true,
      jobs: teams.jobs,
      removed: teams.removed,
    },
  };
}

/**
 * The teams of the events you run without being a host: a co-host of one event sees everyone on it, a Volunteer Lead
 * its Coordinators (the database's rules). Removed or left recently: the Coordinators of the events you lead.
 */
async function loadManagedTeams(managed: { event: TeamEvent; coHost: boolean }[], origin: string, userId: string) {
  const byEvent = new Map<string, { people: Person[]; invites: Invite[] }>();
  if (!managed.length) return { byEvent, jobs: {} as EventJobs, removed: [] as Removal[] };
  const supabase = await createClient();
  const ids = managed.map((m) => m.event.id);
  const events = new Map(managed.map((m) => [m.event.id, m.event]));
  const results = await Promise.all([
    supabase.from("event_staff").select("user_id, role, event_id, profiles(full_name, email, phone)").in("event_id", ids).order("created_at"),
    supabase.from("station_leads").select("user_id, event_id, stations(name)").in("event_id", ids),
    supabase
      .from("invitations")
      .select("id, email, role, as_host, event_id, token, created_at, sent_at, expires_at, stations(name)")
      .not("token", "is", null)
      .in("event_id", ids)
      .is("accepted_at", null)
      .order("created_at"),
    supabase
      .from("team_removals")
      .select("id, role, user_id, email, full_name, removed_by, removed_at, event_id")
      .in("event_id", ids)
      .neq("role", "co_host")
      .gte("removed_at", removedSince())
      .order("removed_at", { ascending: false }),
  ]);
  check(results);
  const [{ data: staffData }, { data: leadData }, { data: inviteData }, { data: removalData }] = results;
  const staff = (staffData ?? []) as unknown as StaffRow[];
  const leads = (leadData ?? []) as unknown as LeadRow[];
  const invites = ((inviteData ?? []) as unknown as InviteRow[]).map((i) => toInvite(i, events, origin));
  for (const m of managed) {
    // A Volunteer Lead sees Coordinators; a co-host of one event, everyone on this event, you too (your "(you)" row).
    const mine = staff.filter((st) => st.event_id === m.event.id && (m.coHost || (st.role === "section_lead" && st.user_id !== userId)));
    byEvent.set(m.event.id, {
      people: groupPeople(mine, leads, events),
      invites: invites.filter((i) => i.event?.id === m.event.id && (m.coHost || i.role === "section_lead")),
    });
  }
  const invited = new Set(invites.map((i) => i.email.toLowerCase()));
  const leadEvents = new Map(managed.filter((m) => !m.coHost).map((m) => [m.event.id, m.event]));
  const coHostEvents = new Set(managed.filter((m) => m.coHost).map((m) => m.event.id));
  return {
    byEvent,
    jobs: await loadJobs(ids),
    removed: await withJobs(
      recentRemovals(
        // A Volunteer Lead's Coordinators; everyone (but co-hosts) on an event you co-host, so Undo is there as promised.
        ((removalData ?? []) as RemovalRow[]).filter(
          (r) => r.event_id && (coHostEvents.has(r.event_id) || (r.role === "section_lead" && leadEvents.has(r.event_id))),
        ),
        events,
        (r) => invited.has(r.email.toLowerCase()) || staff.some((st) => st.user_id === r.user_id && st.event_id === r.event_id && st.role === r.role),
        userId,
      ),
    ),
  };
}

/** Each event's jobs, in setup order, and whether someone leads each one. */
async function loadJobs(eventIds: string[]): Promise<EventJobs> {
  if (!eventIds.length) return {};
  const supabase = await createClient();
  const results = await Promise.all([
    supabase.from("stations").select("id, name, event_id").in("event_id", eventIds).order("sort_order").order("created_at"),
    supabase.from("station_leads").select("station_id").in("event_id", eventIds),
  ]);
  check(results);
  const [{ data: stations }, { data: leads }] = results;
  const led = new Set((leads ?? []).map((l) => l.station_id));
  const jobs: EventJobs = {};
  for (const st of stations ?? []) (jobs[st.event_id] ??= []).push({ id: st.id, name: st.name, led: led.has(st.id) });
  return jobs;
}

async function loadHostView(org: { id: string; name: string; timezone: string }, userId: string, origin: string): Promise<HostView> {
  const supabase = await createClient();
  const [members, eventsRes, invitesRes, removalsRes, spotsRes, staffAddRes, hostAddRes, offersRes] = await Promise.all([
    supabase.from("organization_members").select("user_id, role, profiles(full_name, email, phone)").eq("organization_id", org.id).order("created_at"),
    supabase.from("events").select("id, name, starts_on, ends_on, timezone").eq("organization_id", org.id).order("starts_on"),
    supabase
      .from("invitations")
      .select("id, email, role, as_host, event_id, token, created_at, sent_at, expires_at, stations(name)")
      // Held for publishing (a duplicated event's Coordinators): no link yet, shown with the copy's Coordinators.
      .not("token", "is", null)
      .eq("organization_id", org.id)
      .is("accepted_at", null)
      .order("created_at"),
    supabase
      .from("team_removals")
      .select("id, role, user_id, email, full_name, removed_by, removed_at, event_id, was_every")
      .eq("organization_id", org.id)
      .gte("removed_at", removedSince())
      .order("removed_at", { ascending: false }),
    supabase.rpc("team_spots", { p_org: org.id }),
    // Whether someone could be added now (20270224000000_my_team.sql): Invite again, the cancel confirm, Undo.
    supabase.rpc("team_can_add", { p_org: org.id, p_staff: true }),
    supabase.rpc("team_can_add", { p_org: org.id, p_staff: false }),
    // Offers of the Account Host role from the last few weeks: the open one, and how the last one ended.
    supabase
      .from("account_host_handoffs")
      .select("to_user, offered_by, created_at, expires_at, accepted_at, cancelled_at, closed_reason")
      .eq("organization_id", org.id)
      .gte("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString())
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  // A failed load never shows as an empty team or a team with no limit.
  const failed = [members, eventsRes, invitesRes, removalsRes, spotsRes, staffAddRes, hostAddRes, offersRes].find((r) => r.error)?.error;
  if (failed) {
    // Before the My team database update has been run: say so.
    if (isSchemaError(failed)) missing();
    throw new Error(`My team couldn't load: ${failed.message}`);
  }
  const [memberData, eventData, inviteData, removalData, spotData] = [members.data, eventsRes.data, invitesRes.data, removalsRes.data, spotsRes.data];
  const events = new Map(((eventData ?? []) as EventRow[]).map((e) => [e.id, toEvent(e)]));
  // Helpers on events that ended over a year ago aren't listed (and aren't loaded): it keeps
  // the page quick for accounts with years of events.
  const yearAgo = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
  const ids = [...events.values()].filter((e) => !e.ended || e.ends_on >= yearAgo).map((e) => e.id);
  const teamRes = ids.length
    ? await Promise.all([
        supabase.from("event_staff").select("user_id, role, event_id, profiles(full_name, email, phone)").in("event_id", ids).order("created_at"),
        supabase.from("station_leads").select("user_id, event_id, stations(name)").in("event_id", ids),
      ])
    : [];
  check(teamRes);
  const [{ data: staffData }, { data: leadData }] = teamRes.length ? teamRes : [{ data: [] }, { data: [] }];
  const staff = (staffData ?? []) as unknown as StaffRow[];
  const leads = (leadData ?? []) as unknown as LeadRow[];

  const hosts = ((memberData ?? []) as unknown as { user_id: string; role: "owner" | "admin"; profiles: Profile | null }[])
    .map((m) => ({ userId: m.user_id, role: m.role, profile: m.profiles ?? NO_PROFILE }))
    .sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"));
  const accountHost = hosts.find((h) => h.role === "owner") ?? null;

  const current = groupPeople(staff.filter((s) => !events.get(s.event_id)?.ended), leads, events);
  const onTeam = new Set(current.map((p) => p.userId));
  const past = groupPeople(staff.filter((s) => events.get(s.event_id)?.ended && !onTeam.has(s.user_id)), leads, events);
  // Past events, newest first, each with everyone who was on its team (Past events on My team).
  const pastEvents = [...events.values()]
    .filter((e) => e.ended && e.ends_on >= yearAgo)
    .sort((a, b) => b.ends_on.localeCompare(a.ends_on))
    .map((event) => ({ event, people: groupPeople(staff.filter((s) => s.event_id === event.id && s.role !== "co_host"), leads, events) }))
    .filter((p) => p.people.length > 0);

  const invites = ((inviteData ?? []) as unknown as InviteRow[]).map((i) => toInvite(i, events, origin));
  const coHostInvites = invites.filter((i) => i.asHost);
  const eventInvites = invites.filter((i) => !i.asHost && i.event && !i.event.ended);

  const invited = new Set(invites.map((i) => i.email.toLowerCase()));
  const removed = await withJobs(
    recentRemovals(
      (removalData ?? []) as RemovalRow[],
      events,
      (r) =>
        invited.has(r.email.toLowerCase()) ||
        (r.role === "co_host" ? hosts.some((h) => h.userId === r.user_id) : staff.some((s) => s.user_id === r.user_id && s.event_id === r.event_id && s.role === r.role)),
      userId,
    ),
  );

  const upcoming = [...events.values()].filter((e) => !e.ended);
  const jobs = await loadJobs(upcoming.map((e) => e.id));
  const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
  // Upgrade hints name only packages still offered (on the website, not retired), as the database's do.
  const packages = (await loadTiers()).filter(isOfferedPackage);
  type OfferRow = {
    to_user: string;
    offered_by: string | null;
    created_at: string;
    expires_at: string;
    accepted_at: string | null;
    cancelled_at: string | null;
    closed_reason: string | null;
  };
  const offerRows = (offersRes.data ?? []) as OfferRow[];
  const now = new Date().toISOString();
  const localDay = (iso: string) => utcToZonedDate(iso, org.timezone);
  const openOffer = offerRows.find((o) => !o.accepted_at && !o.cancelled_at && o.expires_at > now) ?? null;
  const offeredTo = openOffer ? hosts.find((h) => h.userId === openOffer.to_user) : null;
  // The token of an offer to you comes from the server (my_account_host_offer), never the table.
  const myToken = openOffer?.to_user === userId ? ((await supabase.rpc("my_account_host_offer", { p_org: org.id })).data as string | null) : null;
  // Your last offer, if it ended in the past week (not the ones you withdrew or replaced yourself).
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const last = offerRows.find((o) => o.offered_by === userId && o !== openOffer);
  const lastEnd = last ? (last.accepted_at ?? last.cancelled_at ?? last.expires_at) : null;
  const lastOutcome: OfferOutcome["outcome"] | null = !last
    ? null
    : last.accepted_at
      ? "accepted"
      : last.closed_reason === "declined"
        ? "declined"
        : // Ended because they left, unless they're back (Undo): then it just ended.
          last.closed_reason === "left"
          ? hosts.some((h) => h.userId === last.to_user)
            ? "ended"
            : "left"
        : !last.cancelled_at && last.expires_at <= now
          ? "expired"
          : null;
  const lastName = last ? (hosts.find((h) => h.userId === last.to_user) ? personName(hosts.find((h) => h.userId === last.to_user)!.profile) : "the co-host") : "";
  const s = (spotData ?? {}) as { used?: number; invited?: number; max?: number | null; plan?: string | null; event_staff?: boolean; ended?: boolean; staff?: number; package_name?: string | null };
  // On Free since something ended: say what, the way the Account page does (light check K2, 2026-12-06).
  let endedWhy: string | null = null;
  let ended: HostView["ended"] = null;
  if (s.ended && s.package_name) {
    const [{ data: o }, campaign] = await Promise.all([
      supabase.from("organizations").select("subscription_status, free_until, subscription_period_end, default_timezone").eq("id", org.id).maybeSingle(),
      accountCampaign(supabase, org.id),
    ]);
    if (o) {
      const f = freeStatusLong(o as { subscription_status: string; free_until: string | null; default_timezone: string });
      endedWhy = endedPackageSentence({ packageName: s.package_name, status: o.subscription_status as string, freeEnded: !!f?.ended, day: f?.day ?? null, campaign });
      // The short line on My team: "Your free Event Command pilot ended Nov 30." A lapsed package's date is the end of
      // its last paid period, when we have it (owner row 15).
      const freeEnded = !!f?.ended && !!o.free_until;
      const endedOn = freeEnded
        ? (o.free_until as string)
        : o.subscription_period_end
          ? utcToZonedDate(o.subscription_period_end as string, (o.default_timezone as string) || org.timezone)
          : null;
      const kind: EndedKind = !freeEnded ? "lapsed" : campaign && o.subscription_status === "comped" ? "offer" : o.subscription_status === "trialing" ? "trial" : "pilot";
      ended = {
        kind,
        packageName: s.package_name,
        day: endedOn ? formatDate(endedOn, { weekday: undefined, year: endedOn.slice(0, 4) === localDay(new Date().toISOString()).slice(0, 4) ? undefined : "numeric" }) : null,
        campaign: kind === "offer" ? campaign : null,
        key: `${org.id}:${endedOn ?? "ended"}`,
      };
    }
  }
  return {
    kind: "host",
    org: { id: org.id, name: org.name, timezone: org.timezone },
    offer:
      openOffer && offeredTo
        ? { userId: openOffer.to_user, name: personName(offeredTo.profile), offeredOn: localDay(openOffer.created_at), expiresOn: localDay(new Date(new Date(openOffer.expires_at).getTime() - 1000).toISOString()) }
        : null,
    offerToMe:
      openOffer && myToken && accountHost
        ? { token: myToken, from: personName(accountHost.profile), expiresOn: localDay(new Date(new Date(openOffer.expires_at).getTime() - 1000).toISOString()) }
        : null,
    lastOffer: last && lastOutcome && lastEnd && lastEnd >= weekAgo ? { name: lastName, outcome: lastOutcome, on: localDay(lastEnd) } : null,
    isAccountHost: accountHost?.userId === userId,
    accountHost,
    hosts,
    coHostInvites,
    people: current,
    eventInvites,
    past,
    removed,
    upcoming,
    jobs,
    // One list, worked out once (L1): jobs with no Coordinator after one left or was removed, unless someone has an
    // open invitation to lead it.
    gaps: upcoming.flatMap((event) => {
      const gone = removed.some((r) => r.role === "section_lead" && r.event?.id === event.id && r.removedAt >= monthAgo);
      if (!gone) return [];
      const invitedTo = new Set(eventInvites.filter((i) => i.event?.id === event.id && !i.expired && i.job).map((i) => i.job));
      return (jobs[event.id] ?? []).filter((j) => !j.led && !invitedTo.has(j.name)).map((job) => ({ event, job }));
    }),
    canAdd: { staff: staffAddRes.data === true, cohost: hostAddRes.data === true },
    ended,
    pastEvents,
    spots: {
      used: s.used ?? hosts.length,
      invited: s.invited ?? 0,
      max: s.max ?? null,
      plan: s.plan ?? null,
      eventStaff: s.event_staff ?? true,
      bigger: packages.find((t) => s.max != null && (t.max_team === null || t.max_team > s.max))?.name ?? null,
      withStaff: packages.find((t) => t.event_staff)?.name ?? null,
      ended: s.ended ?? false,
      staff: s.staff ?? 0,
      endedWhy,
    },
  };
}

/**
 * Who to ask about an account, for the people on its event teams (who can't read the account
 * itself): its name, its Account Host's name and email, and whether its package includes Volunteer Leads and
 * Coordinators. The database limits this to accounts where one of your events is at most 10 days over
 * (account_contacts(), 20270224000000_my_team.sql).
 */
async function accountContacts(orgIds: string[]) {
  const hosts = new Map<string, { name: string; email: string }>();
  const names = new Map<string, string>();
  const staffIncluded = new Map<string, boolean>();
  if (!orgIds.length) return { hosts, names, staffIncluded };
  const res = await (await createClient()).rpc("account_contacts", { p_orgs: orgIds });
  check([res]);
  const data = res.data;
  for (const row of (data ?? []) as { organization_id: string; organization: string; host_name: string | null; host_email: string | null; staff_included?: boolean | null }[]) {
    names.set(row.organization_id, row.organization);
    // Before the database update the answer isn't there: say so, never guess yes (built check, Engineer 7).
    if (typeof row.staff_included !== "boolean") missing();
    staffIncluded.set(row.organization_id, row.staff_included);
    if (row.host_email) hosts.set(row.organization_id, { name: row.host_name ?? row.host_email, email: row.host_email });
  }
  return { hosts, names, staffIncluded };
}

/** Whether to show My team in the menu: hosts, co-hosts, and anyone on an event's team. */
export async function hasTeamPage(userId: string) {
  const supabase = await createClient();
  const [members, staff] = await Promise.all([
    supabase.from("organization_members").select("user_id", { count: "exact", head: true }).eq("user_id", userId),
    // Event teams up to 10 days after the event (the database lets them see it that long; a day's slack for time zones).
    supabase
      .from("event_staff")
      .select("user_id, events!inner(ends_on)", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("events.ends_on", new Date(Date.now() - (ACCESS_DAYS + 1) * 86_400_000).toISOString().slice(0, 10)),
  ]);
  // A failed count is logged (E5); the menu then leaves My team out rather than guess.
  for (const r of [members, staff]) if (r.error) console.error("Checking for My team failed", r.error.message);
  return (members.count ?? 0) + (staff.count ?? 0) > 0;
}
