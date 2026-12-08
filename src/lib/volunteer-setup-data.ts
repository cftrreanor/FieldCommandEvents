import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Whether the event is live for saving: published, or unpublished with people signed up (the same rule as a
 * meetings event's More options). A live event's changes can email people, so they wait for an explicit Save.
 */
export async function volunteerLive(supabase: Supabase, eventId: string): Promise<{ published: boolean; signedUp: number }> {
  const [{ data: ev }, { data: shifts }, { data: items }] = await Promise.all([
    supabase.from("events").select("status").eq("id", eventId).maybeSingle(),
    supabase.from("shifts").select("registered_count").eq("event_id", eventId).gt("registered_count", 0),
    supabase.from("station_items").select("claimed_count").eq("event_id", eventId).gt("claimed_count", 0),
  ]);
  const signedUp =
    (shifts ?? []).reduce((n, r) => n + (r.registered_count as number), 0) + (items ?? []).reduce((n, r) => n + (r.claimed_count as number), 0);
  return { published: ev?.status === "published", signedUp };
}


export type SetupThing = { id: string; name: string; needed: number; claimed: number; note: string | null };
export type SetupList = {
  id: string;
  name: string;
  instructions: string | null;
  things: SetupThing[];
  /** Its details (spec 2026-12-08, 12a): where to drop off, Adults only, any Coordinator from before (N2: Remove only). */
  location?: string | null;
  adultsOnly?: boolean;
  leads?: SetupLead[];
};
export type SetupLead = { name: string; userId: string | null; invitationId: string | null; email: string | null; state: "on" | "invited" | "held" };
export type SetupJob = { id: string; name: string; shifts: number; spots: number; filled: number; leads: SetupLead[] };

/**
 * A volunteer event's jobs (shift jobs only), its things-to-bring lists, and each job's Coordinators (on the team, or
 * invited and not joined yet): shared by Items to bring, Coordinators, Publish, and the published screen, so every
 * count is worked out once (L1).
 */
export async function loadVolunteerSetup(supabase: Supabase, eventId: string): Promise<{ jobs: SetupJob[]; lists: SetupList[] }> {
  const [{ data: stations }, { data: shifts }, { data: items }, { data: leads }, { data: invites, error: inviteError }] = await Promise.all([
    supabase.from("stations").select("*").eq("event_id", eventId).order("sort_order").order("created_at"),
    supabase.from("shifts").select("station_id, max_capacity, registered_count").eq("event_id", eventId),
    supabase.from("station_items").select("id, station_id, name, needed, claimed_count, host_note, sort_order, created_at").eq("event_id", eventId).order("sort_order").order("created_at"),
    supabase.from("station_leads").select("station_id, user_id, profiles(full_name, email)").eq("event_id", eventId),
    supabase
      .from("invitations")
      .select("id, email, invitee_name, station_id, extra_station_ids, held_for_publish, expires_at")
      .eq("event_id", eventId)
      .eq("role", "section_lead")
      .is("accepted_at", null)
      .not("station_id", "is", null),
  ]);
  // Never quietly: a refused read here makes invited Coordinators vanish from every count (check finding 1).
  if (inviteError) console.error("Reading Coordinator invitations failed", inviteError.message);
  const leadsFor = (stationId: string): SetupLead[] => {
    const on = (leads ?? [])
      .filter((l) => l.station_id === stationId)
      .map((l) => {
        const p = l.profiles as unknown as { full_name: string | null; email: string | null } | null;
        return { name: p?.full_name || p?.email || "A team member", userId: l.user_id as string, invitationId: null, email: p?.email ?? null, state: "on" as const };
      });
    const invited = (invites ?? [])
      .filter((i) => i.station_id === stationId || (i.extra_station_ids as string[] | null)?.includes(stationId))
      .filter((i) => i.held_for_publish || Date.parse(i.expires_at as string) > Date.now())
      .map((i) => ({
        name: (i.invitee_name as string | null) || (i.email as string),
        userId: null,
        invitationId: i.id as string,
        email: i.email as string,
        state: i.held_for_publish ? ("held" as const) : ("invited" as const),
      }));
    return [...on, ...invited];
  };
  const all = stations ?? [];
  const jobs = all
    .filter((s) => s.signup_kind !== "items")
    .map((s) => {
      const own = (shifts ?? []).filter((x) => x.station_id === s.id);
      return {
        id: s.id as string,
        name: s.name as string,
        shifts: own.length,
        spots: own.reduce((n, x) => n + (x.max_capacity as number), 0),
        filled: own.reduce((n, x) => n + (x.registered_count as number), 0),
        leads: leadsFor(s.id as string),
      };
    });
  const lists = all
    .filter((s) => s.signup_kind === "items")
    .map((s) => ({
      id: s.id as string,
      name: s.name as string,
      instructions: (s.instructions as string | null) ?? null,
      location: (s.location as string | null) ?? null,
      adultsOnly: Boolean(s.adults_only),
      leads: leadsFor(s.id as string),
      things: (items ?? [])
        .filter((i) => i.station_id === s.id)
        .map((i) => ({ id: i.id as string, name: i.name as string, needed: i.needed as number, claimed: i.claimed_count as number, note: (i.host_note as string | null) ?? null })),
    }));
  return { jobs, lists };
}

/** Totals for Publish and the published screen. */
export function setupTotals(jobs: SetupJob[], lists: SetupList[]) {
  const things = lists.flatMap((l) => l.things);
  return {
    jobs: jobs.length,
    shifts: jobs.reduce((n, j) => n + j.shifts, 0),
    spots: jobs.reduce((n, j) => n + j.spots, 0),
    filled: jobs.reduce((n, j) => n + j.filled, 0),
    things: things.length,
    stillNeeded: things.reduce((n, t) => n + Math.max(0, t.needed - t.claimed), 0),
    coordinated: jobs.filter((j) => j.leads.length > 0).length,
  };
}
