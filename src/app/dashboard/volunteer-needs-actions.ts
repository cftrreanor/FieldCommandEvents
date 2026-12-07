"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { friendlyDbError } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { sendSignupChangeEmails } from "@/lib/signup-change-emails";
import { createClient } from "@/lib/supabase/server";
import { formatTimeRange } from "@/lib/time";
import { loadVolunteerSetup } from "@/lib/volunteer-setup-data";

// "What do you need help with?" on a volunteer event (docs/design-specs/2026-12-07-volunteer-needs.md). Every change to
// an existing event's checks goes through set_volunteer_needs (20270220000000_volunteer_needs.sql), which decides who
// may, cancels a dropped part's sign-ups, and stores the emails, all in one step.

export type Part = "shifts" | "items";
export type Needs = { shifts: boolean; items: boolean };
type Fail = { ok: false; error: string };

/** One person whose sign-ups a change cancels: their name, what they picked, and the sign-up ids (for the stale check). */
export type DropPerson = { key: string; name: string; line: string; ids: string[] };

/** What unchecking a part would hide or cancel, for its confirm. */
export type DropInfo = {
  part: Part;
  /** Jobs (with shifts) or items that would be hidden. */
  jobs: number;
  shifts: number;
  items: number;
  /** Coordinators of the jobs being hidden (shifts only). */
  coordinators: { name: string; jobs: string[] }[];
  /** Everyone signed up for this part: empty means nobody is emailed (the plain confirm). */
  people: DropPerson[];
  signups: number;
  /** People signed up for the other part, who aren't emailed. */
  others: number;
  /** How many addresses get the email (a parent who signed up two children gets one). */
  emails: number;
  /** People canceled who have no email anywhere, by name: the organizer tells them (row 45). */
  noEmail: string[];
  /** Shift sign-ups that stay: the shift has started or the person is checked in (row 44). */
  kept: number;
  /** The shifts those are on. */
  keptShifts: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Vol = { id: string; full_name: string | null } | null;

function readFailed(what: string, error: unknown): Fail {
  console.error(what, error);
  return { ok: false, error: "Couldn't load who signed up. Check your connection and try again." };
}

/** The confirm's facts, read as the signed-in host (Row Level Security decides what they can read). */
export async function needsDropInfo(eventId: string, part: Part): Promise<{ ok: true; info: DropInfo } | Fail> {
  await requireUser();
  if (!UUID.test(eventId)) return { ok: false, error: "Event not found." };
  const supabase = await createClient();
  const { data: host, error: hostError } = await supabase.rpc("is_event_admin", { ev: eventId });
  if (hostError) return readFailed("Checking who may change the checks failed", hostError);
  if (host !== true) return { ok: false, error: "Only the event's hosts can change what you need help with." };
  const { data: ev, error: evError } = await supabase.from("events").select("timezone").eq("id", eventId).maybeSingle();
  if (evError) return readFailed("Reading the event failed", evError);
  if (!ev) return { ok: false, error: "Event not found." };
  const { jobs, lists } = await loadVolunteerSetup(supabase, eventId);
  const [{ data: items, error: itemsError }, { data: shifts, error: shiftsError }, { data: rule, error: ruleError }] = await Promise.all([
    supabase.from("item_signups").select("id, volunteer_id, created_at, station_items(name, station_id, stations(signup_kind)), volunteers(id, full_name)").eq("event_id", eventId).order("created_at"),
    supabase
      .from("volunteer_assignments")
      .select("id, volunteer_id, shift_id, created_at, shifts!inner(starts_at, ends_at, event_id, stations(name, signup_kind)), volunteers(id, full_name)")
      .eq("shifts.event_id", eventId)
      .order("created_at"),
    // Which sign-ups go and where each email goes: the same rule set_volunteer_needs uses (20270221000000).
    supabase.rpc("volunteer_part_signups", { p_event: eventId, p_part: part }),
  ]);
  // A failed read must not look like "nobody signed up" (which would show the plain confirm).
  if (itemsError || shiftsError || ruleError) return readFailed("Reading who signed up failed", itemsError ?? shiftsError ?? ruleError);
  type Rule = { signup_id: string; volunteer_id: string; to_email: string | null; stays: boolean };
  const rules = new Map(((rule ?? []) as Rule[]).map((r) => [r.signup_id, r]));
  type ItemRow = { id: string; volunteer_id: string; created_at: string; station_items: { name: string; stations: { signup_kind: string } | null } | null; volunteers: Vol };
  type ShiftRow = {
    id: string;
    volunteer_id: string;
    shift_id: string;
    created_at: string;
    shifts: { starts_at: string; ends_at: string; stations: { name: string; signup_kind: string } | null } | null;
    volunteers: Vol;
  };
  const itemRows = ((items ?? []) as unknown as ItemRow[]).filter((r) => r.station_items?.stations?.signup_kind === "items");
  const shiftRows = ((shifts ?? []) as unknown as ShiftRow[]).filter((r) => r.shifts?.stations?.signup_kind !== "items");
  const kept = new Set([...rules.values()].filter((r) => r.stays).map((r) => r.signup_id));
  const keptShifts = new Set(shiftRows.filter((r) => kept.has(r.id)).map((r) => r.shift_id)).size;
  const all =
    part === "items"
      ? itemRows.map((r) => ({ id: r.id, v: r.volunteer_id, name: r.volunteers?.full_name, at: r.created_at, line: r.station_items?.name ?? "An item" }))
      : shiftRows.map((r) => ({
          id: r.id,
          v: r.volunteer_id,
          name: r.volunteers?.full_name,
          at: r.created_at,
          line: `${r.shifts?.stations?.name ?? "A job"}, ${r.shifts ? formatTimeRange(r.shifts.starts_at, r.shifts.ends_at, ev.timezone, { zone: false }) : ""}`,
        }));
  const lines = all.filter((l) => !kept.has(l.id));
  // One row per person, newest sign-up last (the page puts anyone new first).
  const by = new Map<string, DropPerson & { at: string }>();
  for (const l of lines) {
    const p = by.get(l.v) ?? { key: l.v, name: l.name || "A volunteer", line: "", ids: [], at: l.at };
    p.ids.push(l.id);
    p.line = p.line ? `${p.line}, ${l.line}` : l.line;
    if (l.at > p.at) p.at = l.at;
    by.set(l.v, p);
  }
  const otherPeople = new Set((part === "items" ? shiftRows : itemRows).map((r) => r.volunteer_id)).size;
  const coords = new Map<string, { name: string; jobs: string[] }>();
  if (part === "shifts")
    for (const j of jobs)
      for (const l of j.leads.filter((x) => x.state === "on")) {
        const c = coords.get(l.userId ?? l.name) ?? { name: l.name, jobs: [] };
        c.jobs.push(j.name);
        coords.set(l.userId ?? l.name, c);
      }
  return {
    ok: true,
    info: {
      part,
      jobs: jobs.length,
      shifts: jobs.reduce((n, j) => n + j.shifts, 0),
      items: lists.reduce((n, l) => n + l.things.length, 0),
      coordinators: [...coords.values()],
      people: [...by.values()].map(({ key, name, line, ids }) => ({ key, name, line, ids })),
      signups: lines.length,
      others: otherPeople,
      emails: new Set(lines.map((l) => rules.get(l.id)?.to_email?.toLowerCase()).filter(Boolean)).size,
      noEmail: [...new Set(lines.filter((l) => rules.has(l.id) && !rules.get(l.id)?.to_email).map((l) => l.v))].map((v) => by.get(v)?.name ?? "A volunteer"),
      kept: kept.size,
      keptShifts,
    },
  };
}

/**
 * Changes the checks. Unchecking a part with sign-ups cancels them and emails each person; `seenIds` are the sign-ups
 * the organizer was shown, and a different list is refused ("stale"), with nothing canceled.
 */
export async function setVolunteerNeeds(
  eventId: string,
  needs: Needs,
  seenIds: string[] = [],
): Promise<{ ok: true; changed: boolean; people: number; signups: number; kept: number; noEmail: number } | (Fail & { stale?: true })> {
  await requireUser();
  if (!UUID.test(eventId)) return { ok: false, error: "Event not found." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_volunteer_needs", {
    p_event: eventId,
    p_shifts: needs.shifts,
    p_items: needs.items,
    p_seen_ids: seenIds.filter((x) => UUID.test(x)),
  });
  if (error) {
    if (error.code === "FC409") return { ok: false, error: "The sign-up list changed. Check it before you continue", stale: true };
    return { ok: false, error: friendlyDbError(error) };
  }
  const r = (data ?? {}) as { changed?: boolean; batch?: string | null; people?: number; signups?: number; kept?: number; no_email?: number };
  // The emails go after the answer; whatever doesn't send now, the daily sweep sends.
  if (r.batch) {
    const batch = r.batch;
    after(() => sendSignupChangeEmails(batch).catch((e) => console.error("Sending sign-up change emails failed", e)));
  }
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true, changed: Boolean(r.changed), people: r.people ?? 0, signups: r.signups ?? 0, kept: r.kept ?? 0, noEmail: r.no_email ?? 0 };
}

/** "Close item sign-up instead" and "Reopen item sign-up": everyone keeps their sign-up, nobody is emailed. */
export async function setPartClosed(eventId: string, part: Part, closed: boolean): Promise<{ ok: true } | Fail> {
  await requireUser();
  if (!UUID.test(eventId)) return { ok: false, error: "Event not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_part_signup_closed", { p_event: eventId, p_part: part, p_closed: closed });
  if (error) return { ok: false, error: friendlyDbError(error) };
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true };
}
