"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { friendlyDbError } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { getOrigin } from "@/lib/data";
import { sendSignupChangeEmails } from "@/lib/signup-change-emails";
import { createClient } from "@/lib/supabase/server";
import { rosterPhone } from "@/lib/roster-phone";
import { formatDate, formatTimeRange, utcToZonedDate } from "@/lib/time";

// A volunteer job's More options, a list's details, What they do, and Release spot (More options spec 2026-12-08,
// B3, B5, B11, B18, B19, B22). Every save goes through save_job_options (20270226000000), which writes only the fields
// sent, one column each (S1, E12), checks what the screen checks, and queues the "what changed" email in the same
// step when asked (P1, E3). The emails go after the answer; whatever doesn't send now, the daily sweep sends.

export type OptionField = "location" | "instructions" | "adults_only" | "min_adults";
export type OptionChanges = Partial<{ location: string; instructions: string; adults_only: boolean; min_adults: number | null }>;
export type OptionResult =
  | { ok: true; changed: string[]; minors: number; shiftsOver: number; emailed: number; noEmail: number }
  | { ok: false; error: string; field?: OptionField; gone?: boolean; offline?: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FIELDS: OptionField[] = ["location", "instructions", "adults_only", "min_adults"];

function failFrom(error: { code?: string; message: string; hint?: string }): OptionResult {
  if (error.code === "P0001") {
    const field = FIELDS.includes(error.hint as OptionField) ? (error.hint as OptionField) : undefined;
    return { ok: false, error: error.message, field, gone: error.hint === "gone" };
  }
  if (error.code === "42501") return { ok: false, error: "Only the event's hosts and Volunteer Leads can change this" };
  console.error("Saving a job's options failed", error);
  return { ok: false, error: friendlyDbError(error) };
}

/** Saves the fields given (one, as the draft page saves as you go, or several, as Save changes and a drawer do). */
export async function saveJobOptions(eventId: string, jobId: string, changes: OptionChanges, notify = false, request?: string): Promise<OptionResult> {
  await requireUser();
  if (!UUID.test(eventId) || !UUID.test(jobId)) return { ok: false, error: "Something went wrong. Reload the page and try again" };
  const clean: Record<string, unknown> = {};
  for (const k of FIELDS) if (k in changes) clean[k] = changes[k] ?? null;
  if (!Object.keys(clean).length) return { ok: true, changed: [], minors: 0, shiftsOver: 0, emailed: 0, noEmail: 0 };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_job_options", {
    p_event: eventId,
    p_job: jobId,
    p_changes: clean,
    p_notify: notify,
    p_request: request && UUID.test(request) ? request : null,
  });
  if (error) return failFrom(error);
  const r = data as { changed: string[]; minors: number; shifts_over: number; batch: string | null; emailed: number; no_email: number };
  if (r.batch) {
    const batch = r.batch;
    const origin = await getOrigin();
    after(() => sendSignupChangeEmails(batch, undefined, origin).catch((e) => console.error("Sending what-changed emails failed", e)));
  }
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true, changed: r.changed ?? [], minors: r.minors ?? 0, shiftsOver: r.shifts_over ?? 0, emailed: r.emailed ?? 0, noEmail: r.no_email ?? 0 };
}

export async function saveJobOption(eventId: string, jobId: string, field: OptionField, value: string | boolean | number | null, notify = false, request?: string) {
  return saveJobOptions(eventId, jobId, { [field]: value } as OptionChanges, notify, request);
}

/**
 * Release spot for an under-18 who signed up before an age rule (N8, C2). The database emails exactly the people the
 * roster named in the confirm (release_recipients) and says who was queued: `emailed` holds their names (empty when
 * nobody has an address), read from the function's answer, never assumed (L11, E3).
 */
export async function releaseMinorSpot(
  eventId: string,
  assignmentId: string,
  request: string,
): Promise<{ ok: true; emailed: string[]; who: string | null } | { ok: false; error: string }> {
  await requireUser();
  if (!UUID.test(assignmentId) || !UUID.test(request)) return { ok: false, error: "Something went wrong. Reload the page and try again" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("release_minor_spot", { p_assignment: assignmentId, p_request: request });
  if (error) {
    if (error.code === "P0001") return { ok: false, error: error.message.replace(/\.$/, "") };
    if (error.code === "42501") return { ok: false, error: "Only the event's hosts and Volunteer Leads can release a spot" };
    console.error("Releasing a spot failed", error);
    return { ok: false, error: friendlyDbError(error) };
  }
  const r = data as { batch: string | null; emailed: number; to_names?: string[] | null; who?: string | null };
  if (r.batch) {
    const batch = r.batch;
    after(() => sendSignupChangeEmails(batch).catch((e) => console.error("Sending the released-spot email failed", e)));
  }
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true, emailed: (r.to_names ?? []).filter((n) => typeof n === "string"), who: r.who ?? null };
}

export type RosterPerson = {
  assignmentId: string;
  name: string;
  minor: boolean;
  /** Who to call: the person, or for an under-18 the adult who signed them up (never the teen's own number, P2). */
  callName: string | null;
  phone: string | null;
  /** The number to dial (+15555550100), for the tel: link. */
  tel: string | null;
  /** An under-18's line: "Signed up by Grace Lin, parent or guardian", on their own, or from a spreadsheet (C1). */
  adultLine: string | null;
  checkedIn: boolean;
  /** Signed up before an age rule that would now turn them away: Release spot (S3, N8). */
  beforeRule: "adults_only" | "adults_needed" | null;
  /** Who Release spot would email, from the database's rule (an empty name: an address with no one in particular). */
  releaseTo: string[] | null;
};
export type RosterShift = { id: string; time: string; startsAt: string; endsAt: string; people: number; adultsNeeded: number; list: RosterPerson[] };
export type JobRoster = {
  shifts: RosterShift[];
  /** Phone numbers shown to this viewer now (Hosts and Volunteer Leads any day, a Coordinator on event day). */
  phones: boolean;
  /** Check in and Release spot: the event's hosts and Volunteer Leads. */
  manage: boolean;
  /** The check-in desk's window: the day before through the event (P4). */
  deskOpen: boolean;
  /** "Sat, Oct 17": the event's first day, for the phone rule's line. */
  firstDay: string;
  now: string;
  /** The event's time zone: the desk's clock reads in it, wherever the phone is. */
  timezone: string;
};

/** A job's Who's signed up (12b): the roster with the phone rule applied in the database (`station_roster`, B25). */
export async function loadJobRoster(eventId: string, jobId: string): Promise<{ ok: true; roster: JobRoster } | { ok: false; error: string }> {
  await requireUser();
  if (!UUID.test(eventId) || !UUID.test(jobId)) return { ok: false, error: "Something went wrong. Reload the page and try again" };
  const supabase = await createClient();
  const [{ data: ev }, { data: st }, { data: shiftData }, { data: rows, error }, { data: manage }] = await Promise.all([
    supabase.from("events").select("timezone, starts_on, ends_on").eq("id", eventId).maybeSingle(),
    supabase.from("stations").select("adults_only, min_adults").eq("id", jobId).eq("event_id", eventId).maybeSingle(),
    supabase.from("shifts").select("id, starts_at, ends_at, max_capacity, adults_only").eq("station_id", jobId).order("starts_at"),
    supabase.rpc("station_roster", { p_station_id: jobId }),
    supabase.rpc("can_manage_volunteers", { ev: eventId }),
  ]);
  if (error || !ev || !st) {
    if (error && error.code !== "42501") console.error("Loading a job's roster failed", error);
    return { ok: false, error: "Couldn't load who's signed up. Check your connection" };
  }
  const tz = ev.timezone as string;
  const now = new Date();
  const today = utcToZonedDate(now.toISOString(), tz);
  const dayBefore = new Date(Date.parse(`${ev.starts_on}T00:00:00Z`) - 864e5).toISOString().slice(0, 10);
  type Row = {
    assignment_id: string;
    shift_id: string;
    volunteer_name: string;
    phone: string | null;
    checked_in_at: string | null;
    contact_locked: boolean;
    minor: boolean;
    signed_up_by: string | null;
    adult_name: string | null;
    adult_phone: string | null;
    imported: boolean | null;
    release_to?: string[] | null;
  };
  const all = (rows ?? []) as Row[];
  const min = st.adults_only ? 0 : (st.min_adults ?? 0);
  const shifts: RosterShift[] = ((shiftData ?? []) as { id: string; starts_at: string; ends_at: string; max_capacity: number; adults_only: boolean | null }[]).map((s) => {
    const people = all.filter((r) => r.shift_id === s.id);
    const minors = people.filter((r) => r.minor).length;
    // More under-18s than the spots adults needed leaves: every under-18 on the shift can be released.
    const over = !st.adults_only && !s.adults_only && min > 0 && minors > Math.max(s.max_capacity - min, 0);
    return {
      id: s.id,
      time: formatTimeRange(s.starts_at, s.ends_at, tz, { zone: false }),
      startsAt: s.starts_at,
      endsAt: s.ends_at,
      people: s.max_capacity,
      adultsNeeded: st.adults_only || s.adults_only ? 0 : min,
      list: people.map((r) => {
        const adult = r.minor ? (r.adult_name ?? r.signed_up_by) : null;
        // The roster's phone rule, through the one helper every reader uses (E14).
        const ph = rosterPhone(r);
        return {
          assignmentId: r.assignment_id,
          name: r.volunteer_name,
          minor: r.minor,
          callName: r.minor ? ph.adult : null,
          phone: ph.display,
          tel: ph.tel,
          adultLine: !r.minor
            ? null
            : adult
              ? `Signed up by ${adult}, parent or guardian`
              : r.imported
                ? "Added from a spreadsheet · no adult's number"
                : "Signed up on their own · no adult's number",
          checkedIn: Boolean(r.checked_in_at),
          beforeRule: r.minor && (st.adults_only || s.adults_only) ? "adults_only" : r.minor && over ? "adults_needed" : null,
          releaseTo: r.release_to ?? null,
        };
      }),
    };
  });
  return {
    ok: true,
    roster: {
      shifts,
      phones: !all.some((r) => r.contact_locked),
      manage: manage === true,
      deskOpen: today >= dayBefore && today <= ev.ends_on,
      firstDay: formatDate(ev.starts_on, { year: undefined }),
      now: now.toISOString(),
      timezone: tz,
    },
  };
}
