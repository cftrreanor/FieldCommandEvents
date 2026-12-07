"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { friendlyDbError } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { getOrigin } from "@/lib/data";
import { tellAccountHostDatesMoved } from "@/lib/dates-moved";
import { createClient } from "@/lib/supabase/server";
import { isValidTimezone, zonedToUtc } from "@/lib/time";
import { loadCalendarEntries, sendShiftUpdates } from "@/lib/volunteer-emails";
import { MAX_PASTED_JOBS, toClock } from "@/lib/volunteer-setup";
import { volunteerLive } from "@/lib/volunteer-setup-data";

// Volunteer event setup, steps 1 and 2 (docs/design-specs/2026-12-06-volunteer-setup.md). Every action re-checks
// who is signed in; the database (20270217000000_volunteer_setup_part1.sql and Row Level Security) decides the rest.

type Fail = { ok: false; error: string };
const fail = (error: { code?: string; message: string } | string): Fail => ({ ok: false, error: typeof error === "string" ? error : friendlyDbError(error) });

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export type DetailsInput = {
  /** Null until the first save makes the draft. */
  eventId: string | null;
  organizationId: string;
  /** One per page: a second tap (or a retry) of the first save finds the same draft. */
  requestId: string;
  name: string;
  startsOn: string;
  /** The last day; the same as startsOn for a one-day event. */
  endsOn: string;
  /** "HH:MM", or "" when not filled in yet. */
  startTime: string;
  endTime: string;
  timezone: string;
  venueName: string;
  venueAddress: string;
  venuePlaceId: string;
  venueLat: number | null;
  venueLng: number | null;
  description: string;
  /** "What do you need help with?": goes in with the first save only; later changes go through setVolunteerNeeds. */
  usesShifts?: boolean;
  usesItems?: boolean;
  /** What this page last saved (or read): a save made over someone else's newer change is refused. Null before the first save. */
  base: DetailsBase | null;
  /**
   * The form is still on the new-event page, though the address bar now names the draft's own page. Its saves don't
   * refresh the page: a refresh loads the address bar's page (the draft's) in place of this one, remounting the form and
   * losing what's typed in it. The step bar there follows the form itself.
   */
  onNewPage?: boolean;
};

/** The parts of step 1 two people are most likely to change at once, as saved. */
export type DetailsBase = { name: string; startsOn: string; endsOn: string; venueAddress: string | null };

/**
 * Step 1 saves by itself once there's a name and a date (owner decision 13): the first save makes the draft (once
 * per request id), later ones update it. Times and the place can wait until publishing.
 */
export async function saveVolunteerDetails(v: DetailsInput): Promise<{ ok: true; id: string; base: DetailsBase } | (Fail & { conflict?: true })> {
  await requireUser();
  const name = v.name.trim();
  if (!name || !DATE.test(v.startsOn)) return fail("Add a name and date to save.");
  if (name.length > 120) return fail("Keep the name under 120 characters.");
  const endsOn = DATE.test(v.endsOn) && v.endsOn >= v.startsOn ? v.endsOn : v.startsOn;
  if (!isValidTimezone(v.timezone)) return fail("Pick a time zone.");
  const description = v.description.trim();
  if (description.length > 4000) return fail(`Keep the description to 4,000 characters. It has ${description.length.toLocaleString("en-US")}.`);
  // Both times, or neither yet. An end time earlier than the start runs past midnight on a one-day event's day.
  const both = CLOCK.test(v.startTime) && CLOCK.test(v.endTime);
  if (both && v.startTime === v.endTime) return fail("End time must be after the start time.");
  const windowStart = both ? zonedToUtc(v.startsOn, v.startTime, v.timezone) : null;
  let windowEnd = both ? zonedToUtc(endsOn, v.endTime, v.timezone) : null;
  if (windowStart && windowEnd && windowEnd <= windowStart) windowEnd = new Date(windowEnd.getTime() + 24 * 3600_000);
  const place = {
    venue_name: v.venueName.trim() || null,
    venue_address: v.venueAddress.trim() || null,
    venue_place_id: v.venuePlaceId.trim() || null,
    venue_lat: v.venuePlaceId ? v.venueLat : null,
    venue_lng: v.venuePlaceId ? v.venueLng : null,
  };
  const supabase = await createClient();

  if (!v.eventId) {
    const { data, error } = await supabase.rpc("create_volunteer_draft", {
      p_org: v.organizationId,
      p_request_id: v.requestId,
      p_name: name,
      p_starts_on: v.startsOn,
      p_ends_on: endsOn,
      p_timezone: v.timezone,
      p_window_start: windowStart?.toISOString() ?? null,
      p_window_end: windowEnd?.toISOString() ?? null,
      p_venue_name: place.venue_name,
      p_venue_address: place.venue_address,
      p_venue_place_id: place.venue_place_id,
      p_venue_lat: place.venue_lat,
      p_venue_lng: place.venue_lng,
      p_public_notes: description || null,
      p_uses_shifts: v.usesShifts === true,
      p_uses_items: v.usesItems === true,
    });
    if (error || !data) return fail(error ?? "Couldn't save. Your changes are still here.");
    revalidatePath("/dashboard");
    return { ok: true, id: data as string, base: { name, startsOn: v.startsOn, endsOn, venueAddress: place.venue_address } };
  }

  const { data: before } = await supabase.from("events").select("status, organization_id, name, starts_on, ends_on, venue_address").eq("id", v.eventId).maybeSingle();
  if (!before) return fail("Only the event's host can change its details.");
  // Saving by itself is for drafts nobody has signed up for: a live event's changes can email volunteers, so they
  // wait for Save in Event settings.
  const live = await volunteerLive(supabase, v.eventId);
  if (live.published || live.signedUp > 0) return fail("People can sign up for this event now. Reload the page to edit it.");
  // Someone else saved these details since this page did: theirs stay, and this page says so.
  if (
    v.base &&
    (before.name !== v.base.name || before.starts_on !== v.base.startsOn || before.ends_on !== v.base.endsOn || (before.venue_address ?? null) !== v.base.venueAddress)
  )
    return { ...fail("Someone else changed these details. Reload the page to see their changes, then try again."), conflict: true };
  // Only while it's still a draft (publishing at the same moment wins).
  const details = await supabase
    .from("events")
    .update({ name, public_notes: description || null, ...place })
    .eq("id", v.eventId)
    .eq("status", "draft")
    .select("id");
  if (details.error) return fail(details.error);
  if (!details.data?.length) return fail("This event is live now, or you can't change it. Reload the page to see it.");
  const { error } = await supabase.rpc("reschedule_event", {
    p_event_id: v.eventId,
    p_starts_on: v.startsOn,
    p_ends_on: endsOn,
    p_window_start: windowStart?.toISOString() ?? null,
    p_window_end: windowEnd?.toISOString() ?? null,
    p_timezone: v.timezone,
  });
  if (error) return fail(error);
  // Saving as they type: the Account Host hears once the last day stops changing, not at every step.
  if (endsOn > before.ends_on) await tellAccountHostDatesMoved(v.eventId, before.organization_id, before.ends_on, endsOn, { settleSeconds: 30 });
  if (!v.onNewPage) revalidatePath(`/dashboard/events/${v.eventId}`, "layout");
  return { ok: true, id: v.eventId, base: { name, startsOn: v.startsOn, endsOn, venueAddress: place.venue_address } };
}

/** One shift to make: its day, and its start and end in minutes from that day's midnight (an end past 24:00 runs past midnight). */
export type ShiftSpec = { day: string; start: number; end: number; people: number; description?: string | null };

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** One clock time on a day ("minutes" may run past midnight into the next day), as a real instant in the zone. */
function at(day: string, minutes: number, timezone: string) {
  return zonedToUtc(addDays(day, Math.floor(minutes / 1440)), toClock(((minutes % 1440) + 1440) % 1440), timezone);
}

/**
 * Each shift's start and end from its day and clock times, in the event's time zone. Built from the clock time, not
 * from midnight plus minutes, so a shift on a daylight-saving day still starts at the time on the clock.
 */
async function shiftRows(eventId: string, specs: ShiftSpec[]) {
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("timezone").eq("id", eventId).maybeSingle();
  if (!ev) return null;
  return specs.map((s) => ({
    starts_at: at(s.day, s.start, ev.timezone).toISOString(),
    ends_at: at(s.day, s.end, ev.timezone).toISOString(),
    max_capacity: s.people,
    description: s.description ?? null,
  }));
}

/** The guided Add a job flow's Save job: the job and its shifts together, or nothing (B4). */
export async function addJobWithShifts(eventId: string, name: string, duties: string, shifts: ShiftSpec[], requestId: string): Promise<{ ok: true; id: string } | Fail> {
  await requireUser();
  if (!name.trim()) return fail("Add the job's name.");
  if (!shifts.length) return fail("Add a shift.");
  const rows = await shiftRows(eventId, shifts);
  if (!rows) return fail("Event not found.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_job_with_shifts", {
    p_event: eventId,
    p_name: name.trim(),
    p_instructions: duties.trim() || null,
    p_shifts: rows,
    p_request_id: UUID.test(requestId) ? requestId : null,
  });
  if (error || !data) return fail(error ?? "Couldn't save. Your changes are still here.");
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true, id: data as string };
}

/** Pasted names, or names typed and not added yet: each a job with no shifts, in order (B4). */
export async function addJobs(eventId: string, names: string[], requestId: string): Promise<{ ok: true; jobs: { id: string; name: string }[] } | Fail> {
  await requireUser();
  const clean = names.map((n) => n.trim()).filter(Boolean);
  if (!clean.length) return fail("Add a job name.");
  if (clean.length > MAX_PASTED_JOBS) return fail(`Add up to ${MAX_PASTED_JOBS} jobs at a time. This list has ${clean.length}.`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_jobs", { p_event: eventId, p_names: clean, p_request_id: UUID.test(requestId) ? requestId : null });
  if (error) return fail(error);
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true, jobs: ((data ?? []) as { job_id: string; job_name: string }[]).map((r) => ({ id: r.job_id, name: r.job_name })) };
}

/** Undo "Added 8 jobs": takes back the ones just added, while they still have nothing in them. */
export async function undoAddedJobs(eventId: string, ids: string[]): Promise<{ ok: true; kept: number } | Fail> {
  await requireUser();
  if (!ids.length) return { ok: true, kept: 0 };
  const supabase = await createClient();
  const [{ data: withShifts }, { data: withItems }] = await Promise.all([
    supabase.from("shifts").select("station_id").in("station_id", ids),
    supabase.from("station_items").select("station_id").in("station_id", ids),
  ]);
  const busy = new Set([...(withShifts ?? []), ...(withItems ?? [])].map((r) => r.station_id as string));
  const empty = ids.filter((id) => !busy.has(id));
  if (empty.length) {
    const { error } = await supabase.from("stations").delete().eq("event_id", eventId).in("id", empty);
    if (error) return fail(error);
  }
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true, kept: ids.length - empty.length };
}

/** Add shifts to one job or several (never replacing the ones there). */
export async function addShifts(eventId: string, jobIds: string[], shifts: ShiftSpec[], requestId: string): Promise<{ ok: true; added: number } | Fail> {
  await requireUser();
  if (!jobIds.length || !shifts.length) return fail("Add a shift.");
  const rows = await shiftRows(eventId, shifts);
  if (!rows) return fail("Event not found.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_shifts", { p_stations: jobIds, p_shifts: rows, p_request_id: UUID.test(requestId) ? requestId : null });
  if (error) return fail(error);
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true, added: (data as number) ?? rows.length };
}

export type ShiftNow = { version: number; by: string; mine: boolean; startsAt: string; endsAt: string; people: number; description: string | null; signedUp: number };

/**
 * Edit shift's save, from the version the page read. Someone else saved first: nothing is saved, and the page gets
 * what they changed, by name, to choose from. On a live event, volunteers already signed up get an updated invite.
 */
export async function saveShift(
  eventId: string,
  input: { id: string; version: number; day: string; start: number; end: number; people: number; description: string },
): Promise<{ ok: true; version: number } | { ok: false; conflict: ShiftNow } | Fail> {
  await requireUser();
  const [row] = (await shiftRows(eventId, [{ day: input.day, start: input.start, end: input.end, people: input.people }])) ?? [];
  if (!row) return fail("Event not found.");
  const supabase = await createClient();
  const { data: before } = await supabase.from("shifts").select("starts_at, ends_at, registered_count").eq("id", input.id).maybeSingle();
  if (before && input.people < before.registered_count)
    return fail(`At least ${before.registered_count}, because that many have signed up. Remove a volunteer first to make it smaller.`);
  const { data, error } = await supabase.rpc("save_shift", {
    p_shift: input.id,
    p_version: input.version,
    p_starts_at: row.starts_at,
    p_ends_at: row.ends_at,
    p_capacity: input.people,
    p_description: input.description,
  });
  if (error?.code === "40001") {
    const now = await shiftNow(input.id);
    // The newer version is this person's own (a second tap, or a save that went through before a retry): saved.
    if (now?.mine && now.people === input.people && Date.parse(now.startsAt) === Date.parse(row.starts_at) && Date.parse(now.endsAt) === Date.parse(row.ends_at))
      return { ok: true, version: now.version };
    return now ? { ok: false, conflict: now } : fail("Someone else changed this shift first. Reload the page to see it.");
  }
  if (error) return fail(error);
  const moved =
    before && (new Date(before.starts_at).getTime() !== new Date(row.starts_at).getTime() || new Date(before.ends_at).getTime() !== new Date(row.ends_at).getTime());
  if (moved && before.registered_count > 0) await sendUpdatedInvites([input.id]);
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true, version: data as number };
}

async function shiftNow(id: string): Promise<ShiftNow | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("shift_last_change", { p_shift: id });
  const r = (data as
    | {
        version: number;
        changed_by_name: string;
        mine: boolean;
        starts_at: string;
        ends_at: string;
        max_capacity: number;
        description: string | null;
        registered_count: number;
      }[]
    | null)?.[0];
  return r
    ? { version: r.version, by: r.changed_by_name, mine: r.mine, startsAt: r.starts_at, endsAt: r.ends_at, people: r.max_capacity, description: r.description, signedUp: r.registered_count }
    : null;
}

/** Updated calendar invites for everyone signed up for these shifts, after the response is sent. */
async function sendUpdatedInvites(shiftIds: string[]) {
  const supabase = await createClient();
  const { data } = await supabase.from("volunteer_assignments").select("id").in("shift_id", shiftIds);
  const ids = (data ?? []).map((a) => a.id as string);
  if (!ids.length) return;
  const origin = await getOrigin();
  after(async () => {
    const entries = await loadCalendarEntries(ids, true);
    await sendShiftUpdates(entries, entries[0]?.timezone ?? "America/Chicago", origin);
  });
}

export async function deleteShift(eventId: string, shiftId: string): Promise<{ ok: true } | Fail> {
  await requireUser();
  const supabase = await createClient();
  const { data: shift } = await supabase.from("shifts").select("registered_count").eq("id", shiftId).maybeSingle();
  if (shift && shift.registered_count > 0) return fail(`Can't delete: ${shift.registered_count} ${shift.registered_count === 1 ? "person" : "people"} signed up. Change its time or volunteers instead.`);
  const { error } = await supabase.from("shifts").delete().eq("id", shiftId);
  if (error) return fail(error);
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true };
}

export async function deleteJob(eventId: string, jobId: string): Promise<{ ok: true } | Fail> {
  await requireUser();
  const supabase = await createClient();
  const [{ data: shifts }, { data: items }] = await Promise.all([
    supabase.from("shifts").select("registered_count").eq("station_id", jobId),
    supabase.from("station_items").select("claimed_count").eq("station_id", jobId),
  ]);
  const people = (shifts ?? []).reduce((n, s) => n + (s.registered_count as number), 0) + (items ?? []).reduce((n, s) => n + (s.claimed_count as number), 0);
  if (people > 0) return fail(`Can't delete: ${people} ${people === 1 ? "person" : "people"} signed up. Change its shifts or volunteers instead.`);
  const { error } = await supabase.from("stations").delete().eq("id", jobId).eq("event_id", eventId);
  if (error) return fail(error);
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true };
}

/** The jobs' order on the sign-up page, as the list shows it (B5). */
export async function reorderJobs(eventId: string, ids: string[]): Promise<{ ok: true } | Fail> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("reorder_stations", { p_event: eventId, p_ids: ids });
  if (error) return fail(error);
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true };
}

/** A job's name and what volunteers do, from its page. */
export async function saveJobText(eventId: string, jobId: string, name: string, duties: string): Promise<{ ok: true } | Fail> {
  await requireUser();
  if (!name.trim()) return fail("Add the job's name.");
  if (name.trim().length > 120) return fail("Keep the name under 120 characters.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stations")
    .update({ name: name.trim(), instructions: duties.trim() || null })
    .eq("id", jobId)
    .eq("event_id", eventId)
    .select("id");
  if (error) return fail(error);
  if (!data?.length) return fail("You don't have permission to do that.");
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true };
}
