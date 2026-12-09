import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { eventPhase, kindLabel, sortStations, type CheckpointKind } from "@/lib/contest-day";
import { getEventAccess } from "@/lib/data";
import { rosterPhone } from "@/lib/roster-phone";
import { missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatTime, formatTimeRange, utcToZonedDate } from "@/lib/time";
import { Info } from "../volunteer-publish-parts";
import { addWalkUp, releaseSpot, setCheckedIn } from "./actions";
import { Desk, DeskBreadcrumb, type DeskStation } from "./desk";

export const metadata: Metadata = { title: "Volunteer check-in" };

type StationRow = { id: string; name: string; checkpoint_kind: CheckpointKind | null; checkpoint_order: number | null; adults_only: boolean };
type ShiftRow = { id: string; station_id: string; title: string; starts_at: string; ends_at: string; max_capacity: number };
/** A station_roster row (20270226000000): the phone rule is the database's (never an under-18's own number). */
type Row = {
  assignment_id: string;
  shift_id: string;
  volunteer_name: string;
  email: string | null;
  phone: string | null;
  checked_in_at: string | null;
  minor: boolean;
  signed_up_by: string | null;
  guardian_confirmed: boolean;
  adult_name?: string | null;
  adult_phone?: string | null;
  walk_up?: boolean | null;
};

/** The volunteer desk on the day of the event: a list of jobs, check-in, walk-ups and no-shows. */
export default async function VolunteersPage({ params }: PageProps<"/dashboard/events/[eventId]/volunteers">) {
  const { eventId } = await params;
  const access = await getEventAccess(eventId);
  if (!access.canManage) redirect(`/dashboard/events/${eventId}`);

  const supabase = await createClient();
  const { data: event } = await supabase
    .from("events")
    .select("id, name, timezone, starts_on, ends_on, event_type")
    .eq("id", eventId)
    .maybeSingle();
  if (!event) missing();

  const [{ data: stationData }, { data: shiftData }] = await Promise.all([
    supabase
      .from("stations")
      // Every column: showing arrives with the 20270105000000 update.
      .select("*")
      .eq("event_id", eventId)
      .order("sort_order")
      .order("created_at"),
    supabase.from("shifts").select("id, station_id, title, starts_at, ends_at, max_capacity").eq("event_id", eventId).order("starts_at"),
  ]);
  // Who's on each shift, through station_roster: phones by the roster's rule (B1, E14), never read from the table.
  const withShifts = ((stationData ?? []) as { id: string }[]).filter((st) => ((shiftData ?? []) as ShiftRow[]).some((sh) => sh.station_id === st.id));
  const rosters = await Promise.all(withShifts.map((st) => supabase.rpc("station_roster", { p_station_id: st.id })));
  const failed = rosters.find((r) => r.error);
  if (failed?.error) {
    console.error("Loading the check-in desk's roster failed", failed.error);
    missing();
  }
  const tz = event.timezone;
  const multiDay = event.starts_on !== event.ends_on;
  const now = new Date();
  const eventDay = eventPhase(event, now) === "day";
  // Check-in and walk-ups from the day before (setup, a practice run) through the event, not weeks ahead.
  const today = utcToZonedDate(now.toISOString(), event.timezone);
  const dayBefore = new Date(Date.parse(`${event.starts_on}T00:00:00Z`) - 864e5).toISOString().slice(0, 10);
  const open = today >= dayBefore && today <= event.ends_on;
  const rows = rosters.flatMap((r) => (r.data ?? []) as Row[]);
  const shifts = (shiftData ?? []) as ShiftRow[];

  // Same station order as everywhere else: the bands' check-in path first.
  // Stations without shifts (a gate run by its lead alone) have no one to check in.
  // Hidden jobs take no sign-ups or walk-ups, so the desk leaves them out.
  const stations: DeskStation[] = sortStations((stationData ?? []) as (StationRow & { showing?: boolean })[])
    .filter((st) => st.showing !== false && shifts.some((sh) => sh.station_id === st.id))
    .map((st) => ({
    id: st.id,
    name: st.name,
    kind: st.checkpoint_kind ? kindLabel(st.checkpoint_kind) : null,
    adultsOnly: st.adults_only,
    shifts: shifts
      .filter((sh) => sh.station_id === st.id)
      .map((sh) => {
        const started = eventDay && new Date(sh.starts_at) <= now;
        const over = eventDay && new Date(sh.ends_at) <= now;
        return {
          id: sh.id,
          title: sh.title,
          time: `${multiDay ? `${formatDate(utcToZonedDate(sh.starts_at, tz), { year: undefined })} · ` : ""}${formatTimeRange(sh.starts_at, sh.ends_at, tz)}`,
          starts: `${multiDay ? `${formatDate(utcToZonedDate(sh.starts_at, tz), { year: undefined })} · ` : ""}${formatTime(sh.starts_at, tz)}`,
          capacity: sh.max_capacity,
          started,
          now: started && !over,
          over,
          volunteers: rows
            .filter((r) => r.shift_id === sh.id)
            .map((r) => {
              const p = rosterPhone(r);
              return {
                assignmentId: r.assignment_id,
                name: r.volunteer_name,
                phone: p.tel,
                phoneDisplay: p.display,
                phoneWhose: p.whose,
                email: r.email,
                walkUp: Boolean(r.walk_up),
                minor: r.minor,
                signedUpBy: r.signed_up_by,
                guardianConfirmed: r.guardian_confirmed,
                checkedIn: Boolean(r.checked_in_at),
              };
            })
            .sort((a, b) => a.name.localeCompare(b.name)),
        };
      }),
  }));

  // A volunteer event follows the spacing standard (2026-12-09, SP1); other kinds keep their spacing for now.
  const sp1 = event.event_type === "volunteer";
  return (
    <div data-sp1={sp1 || undefined}>
      {/* "← <event name>", like the other volunteer pages; "← All jobs" in its place while a job is open (owner CD4). */}
      <DeskBreadcrumb
        eventHref={`/dashboard/events/${eventId}`}
        eventName={event.name}
        jobIds={stations.length > 1 ? stations.map((st) => st.id) : []}
        tight={sp1}
      />
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Volunteer check-in</h1>
      {/* One line on a phone (light check D2); the walk-up note sits behind the ⓘ (L37). */}
      <Info
        className={sp1 ? "mt-1 mb-2" : "mt-1 mb-6"}
        lineClassName="text-muted"
        name="About walk-ups"
        line={
          <>
            Tap <strong className="text-foreground">Check in</strong> as people arrive
          </>
        }
      >
        <p>Someone new wants to help? Add them as a walk-up on a shift with open spots.</p>
      </Info>
      <AutoRefresh seconds={10} status className={sp1 ? "mb-3 sm:mb-4" : "-mt-4 mb-6"} />
      <Desk
        stations={stations}
        eventDay={eventDay}
        open={open}
        opensOn={formatDate(dayBefore)}
        toggle={setCheckedIn.bind(null, eventId)}
        addWalkUp={addWalkUp.bind(null, eventId)}
        release={releaseSpot.bind(null, eventId)}
        tight={sp1}
      />
    </div>
  );
}
