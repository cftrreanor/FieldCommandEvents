import "server-only";
import { kindLabel, eventPhase, type CheckpointKind } from "@/lib/contest-day";
import { rosterPhone } from "@/lib/roster-phone";
import type { createClient } from "@/lib/supabase/server";
import { isSchemaError, missing } from "@/lib/schema-check";
import { eachDate, formatDate, formatTimeRange, utcToZonedDate } from "@/lib/time";
import { jobNote, windowPhase, type DayStatus } from "@/lib/volunteer-day";
import type { JobTab } from "@/components/job-bar";
import type { DayShift } from "./contest-day/volunteer-day";
import type { LeadStation } from "./lead-stations";
import type { RosterEntry, Shift } from "./station-panel";

type StationRow = {
  id: string;
  name: string;
  checkpoint_kind: CheckpointKind | null;
  checkpoint_order: number | null;
  location: string | null;
  instructions: string | null;
  /** Volunteers can see it (after the 20270105000000 update). */
  showing?: boolean;
};

/**
 * What a Coordinator sees for each sign-up they lead: its shifts and who's on
 * them. Contact details come from station_roster(), which only releases them
 * on event day.
 */
export async function loadLeadStations(
  supabase: Awaited<ReturnType<typeof createClient>>,
  stations: StationRow[],
  event: { timezone: string; starts_on: string; ends_on: string },
): Promise<LeadStation[]> {
  if (stations.length === 0) return [];
  const [{ data: shiftData }, rosters] = await Promise.all([
    supabase
      .from("shifts")
      .select("id, station_id, title, description, starts_at, ends_at, max_capacity, registered_count")
      .in(
        "station_id",
        stations.map((s) => s.id),
      )
      .order("starts_at"),
    Promise.all(
      stations.map(async (s) => ((await supabase.rpc("station_roster", { p_station_id: s.id })).data ?? []) as RosterEntry[]),
    ),
  ]);
  const shifts = (shiftData ?? []) as Shift[];
  const tz = event.timezone;
  const multiDay = event.starts_on !== event.ends_on;
  const now = new Date();
  const day = eventPhase(event, now) === "day";

  return stations.map((station, i) => ({
    id: station.id,
    name: station.name,
    checkpoint: station.checkpoint_kind ? `Check-in stop ${station.checkpoint_order} · ${kindLabel(station.checkpoint_kind)}` : null,
    location: station.location,
    instructions: station.instructions,
    shifts: shifts
      .filter((sh) => sh.station_id === station.id)
      .map((sh) => ({
        id: sh.id,
        title: sh.title,
        time: `${multiDay ? `${formatDate(utcToZonedDate(sh.starts_at, tz), { year: undefined })} · ` : ""}${formatTimeRange(sh.starts_at, sh.ends_at, tz)}`,
        capacity: sh.max_capacity,
        now: day && new Date(sh.starts_at) <= now && now < new Date(sh.ends_at),
        over: day && new Date(sh.ends_at) <= now,
        volunteers: rosters[i]
          .filter((v) => v.shift_id === sh.id)
          .sort((a, b) => a.volunteer_name.localeCompare(b.volunteer_name))
          .map((v) => {
            // The roster's phone rule (B2, E14): an under-18's adult, labeled, never their own number.
            const p = rosterPhone(v);
            return {
            assignmentId: v.assignment_id,
            name: v.volunteer_name,
            phone: p.tel,
            phoneDisplay: p.display,
            phoneWhose: p.whose,
            checkedIn: Boolean(v.checked_in_at),
            minor: Boolean(v.minor),
            signedUpBy: v.signed_up_by ?? null,
            guardianConfirmed: Boolean(v.guardian_confirmed),
            };
          }),
      })),
  }));
}

type DayRow = RosterEntry & { starts_at: string; ends_at: string; no_show_at?: string | null; status_changed_at?: string | null };
type JobRow = { station_id: string; on_now: boolean; not_here: number; next_starts_at: string | null; came: number; signed_up: number };

/**
 * The volunteer event-day page for one job (spec 2026-12-11-volunteer-event-day, EV1-EV28): its shifts and who's on
 * them with each person's status, the phase of the window when a Coordinator sees phone numbers (event_phone_window(),
 * EV29: from the start of the event's calendar day, or 3 hours before the first shift if earlier, to 2 hours after the
 * last; the same rule as station_roster), and every job's status line for the job bar (lead_job_status(): counts only). Before the window opens:
 * `{ before }`, the time it opens, so the page keeps the built roster with numbers locked. A failed read: "failed" (the
 * page says so, with Try again); a database that needs an update goes to /update-needed (missing()).
 */
export async function loadVolunteerDay(
  supabase: Awaited<ReturnType<typeof createClient>>,
  {
    event,
    job,
    jobs,
  }: {
    event: { id: string; timezone: string; starts_on: string; ends_on: string };
    job: StationRow;
    jobs: { id: string; name: string; icon: JobTab["icon"]; href: string }[];
  },
) {
  const tz = event.timezone;
  const [win, shiftRes, rosterRes, jobRes] = await Promise.all([
    supabase.rpc("event_phone_window", { ev: event.id }).maybeSingle<{ opens: string; closes: string }>(),
    supabase.from("shifts").select("id, title, starts_at, ends_at, max_capacity").eq("station_id", job.id).order("starts_at"),
    supabase.rpc("station_roster", { p_station_id: job.id }),
    jobs.length > 1 ? supabase.rpc("lead_job_status", { ev: event.id }) : Promise.resolve({ data: [] as JobRow[], error: null }),
  ]);
  const errors = [win.error, shiftRes.error, rosterRes.error, jobRes.error].filter((e) => e != null);
  if (errors.length > 0) {
    console.error("Event day didn't load", errors);
    if (errors.some((e) => isSchemaError(e))) missing();
    return "failed" as const;
  }
  if (!win.data) missing();
  const now = Date.now();
  const phase = windowPhase(win.data, now);
  if (phase === "before") return { before: win.data.opens };

  const roster = (rosterRes.data ?? []) as DayRow[];
  const shifts: DayShift[] = ((shiftRes.data ?? []) as { id: string; title: string; starts_at: string; ends_at: string; max_capacity: number }[]).map((sh) => ({
    id: sh.id,
    title: sh.title,
    startsAt: sh.starts_at,
    endsAt: sh.ends_at,
    capacity: sh.max_capacity,
    people: roster
      .filter((v) => v.shift_id === sh.id)
      .map((v) => {
        // The roster's phone rule (B2, E14): an under-18's adult, never their own number.
        const p = rosterPhone(v);
        const status: DayStatus = v.checked_in_at ? "here" : v.no_show_at ? "no_show" : "waiting";
        return {
          assignmentId: v.assignment_id,
          name: v.volunteer_name,
          minor: Boolean(v.minor),
          guardianConfirmed: Boolean(v.guardian_confirmed),
          adult: p.adult,
          tel: p.tel,
          display: p.display,
          email: v.email ?? null,
          status,
          statusAt: v.status_changed_at ?? null,
          // A Coordinator before this shift's numbers open (M1): the page says when they will.
          locked: Boolean(v.contact_locked) && Date.parse(sh.ends_at) > now,
        };
      }),
  }));

  const facts = new Map(((jobRes.data ?? []) as JobRow[]).map((j) => [j.station_id, j]));
  const tabs: JobTab[] = jobs.map((j) => {
    const f = facts.get(j.id);
    const note = f
      ? jobNote({ phase, onNow: f.on_now, notHere: f.not_here, nextStartsAt: f.next_starts_at, came: f.came, signedUp: f.signed_up }, tz, now)
      : { note: "", needs: false };
    return { id: j.id, label: j.name, href: j.href, icon: j.icon, ...note };
  });

  return {
    tz,
    phase,
    job: { id: job.id, name: job.name, location: job.location, instructions: job.instructions },
    jobs: tabs,
    shifts,
    days: eachDate(event.starts_on, event.ends_on),
    serverNow: now,
  };
}
