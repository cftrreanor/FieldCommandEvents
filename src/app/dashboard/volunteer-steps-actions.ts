"use server";

import { revalidatePath } from "next/cache";
import { friendlyDbError } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { getOrigin } from "@/lib/data";
import { emailLayout, sendEmail } from "@/lib/email";
import { changePublished } from "@/lib/publish-event";
import { isUnpublishedCopy } from "@/lib/duplicate-event";
import { sendInvitation } from "@/lib/send-invitation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { utcToZonedDate } from "@/lib/time";
import { JOB_NAME_MAX } from "@/lib/volunteer-setup";
import { signupLastDay, signupRangeMessage } from "@/lib/volunteer-signup";
import { publishCopy } from "@/app/dashboard/duplicate-actions";

// A volunteer event's part 2 steps (spec docs/design-specs/2026-12-06-volunteer-setup.md, owner rows 1–20): Things to
// bring, Coordinators, and Publish. Every write goes through the signed-in person's own access (RLS), as the rest of
// setup does; nothing here reads more than they can.

type Fail = { ok: false; error: string };
const fail = (e: { message?: string; code?: string } | string): Fail => ({
  ok: false,
  error: typeof e === "string" ? e : e.code === "P0001" ? (e.message ?? "Couldn't save.") : friendlyDbError(e as { message: string; code?: string }),
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const done = (eventId: string) => revalidatePath(`/dashboard/events/${eventId}`, "layout");
const NOT_ALLOWED = "Only the event's hosts and Volunteer Leads can change this.";

// ---------------------------------------------------------------------------------------------------------------
// Items to bring (owner row 21; the database keeps its "station_items" names)
// ---------------------------------------------------------------------------------------------------------------

const requestId = (id: string | undefined) => (id && UUID.test(id) ? id : null);

/** A new list of items (a job whose sign-up is items, not shifts). One request id makes one list, however often it's sent. */
export async function addThingList(eventId: string, name: string, request?: string): Promise<{ ok: true; id: string } | Fail> {
  await requireUser();
  const clean = name.trim();
  if (!clean) return fail("Add the list's name");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_item_list", { p_event: eventId, p_name: clean.slice(0, 80), p_request_id: requestId(request) });
  if (error || !data) return fail(error ?? NOT_ALLOWED);
  done(eventId);
  return { ok: true, id: data as string };
}

export async function renameThingList(eventId: string, listId: string, name: string): Promise<{ ok: true } | Fail> {
  await requireUser();
  const clean = name.trim().slice(0, 80);
  if (!clean) return fail("Add the list's name");
  const supabase = await createClient();
  // Lists of items only: a job's name goes through rename_job and its one-name-per-event check (built check B14).
  const { data, error } = await supabase.from("stations").update({ name: clean }).eq("id", listId).eq("event_id", eventId).eq("signup_kind", "items").select("id");
  if (error) return fail(error);
  if (!data?.length) return fail(NOT_ALLOWED);
  done(eventId);
  return { ok: true };
}

/**
 * Adds an item (count 1 unless given) to a list, making the event's first list when there's none yet. The same name
 * on the same list twice gives back the one already there, and one request id adds one item however often it's sent.
 */
export async function addThing(
  eventId: string,
  listId: string | null,
  name: string,
  needed = 1,
  request?: string,
): Promise<{ ok: true; id: string; listId: string } | Fail> {
  await requireUser();
  const clean = name.trim();
  if (!clean) return fail("Add the item's name");
  if (clean.length > 100) return fail("Keep it to 100 characters");
  if (!Number.isInteger(needed) || needed < 1 || needed > 500) return fail("Enter a number from 1 to 500");
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("add_item", { p_event: eventId, p_list: listId && UUID.test(listId) ? listId : null, p_name: clean, p_needed: needed, p_request_id: requestId(request) })
    .single();
  const row = data as { item_id: string; list_id: string } | null;
  if (error || !row) return fail(error ?? NOT_ALLOWED);
  done(eventId);
  return { ok: true, id: row.item_id, listId: row.list_id };
}

export async function setThingNeeded(eventId: string, itemId: string, needed: number): Promise<{ ok: true } | Fail> {
  await requireUser();
  if (!Number.isInteger(needed) || needed < 1 || needed > 500) return fail("Enter a number from 1 to 500");
  const supabase = await createClient();
  const { data, error } = await supabase.from("station_items").update({ needed }).eq("id", itemId).eq("event_id", eventId).select("id");
  if (error) return fail(error);
  if (!data?.length) return fail(NOT_ALLOWED);
  done(eventId);
  return { ok: true };
}

/** A thing's note for volunteers (owner rows 11, 12, and 15): up to 300 characters; blank removes it. */
export async function saveThingNote(eventId: string, itemId: string, note: string): Promise<{ ok: true } | Fail> {
  await requireUser();
  const clean = note.trim();
  if (clean.length > 300) return fail("Keep the note to 300 characters");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("station_items")
    .update({ host_note: clean || null })
    .eq("id", itemId)
    .eq("event_id", eventId)
    .select("id");
  if (error) return fail(error);
  if (!data?.length) return fail(NOT_ALLOWED);
  done(eventId);
  return { ok: true };
}

/** Why a rename was refused, for the field's own words: blank, too long, or a name already used there. */
export type RenameWhy = "empty" | "long" | "duplicate" | "gone" | "denied";
type RenameResult = { ok: true; name: string } | { ok: false; error: string; why: RenameWhy };

async function rename(fn: "rename_thing" | "rename_job", eventId: string, id: string, name: string, max: number): Promise<RenameResult> {
  await requireUser();
  const clean = name.trim();
  if (!clean) return { ok: false, error: "Add the name", why: "empty" };
  if (clean.length > max) return { ok: false, error: `Keep it to ${max} characters`, why: "long" };
  if (!UUID.test(id)) return { ok: false, error: NOT_ALLOWED, why: "denied" };
  const supabase = await createClient();
  const args = fn === "rename_thing" ? { p_thing: id, p_name: clean } : { p_job: id, p_name: clean };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    const hint = (error as { hint?: string }).hint;
    if (error.code === "P0001" && (hint === "empty" || hint === "long" || hint === "duplicate" || hint === "gone")) return { ok: false, error: error.message, why: hint };
    if (error.code !== "42501") console.error(`${fn} failed`, error);
    return { ok: false, error: error.code === "42501" ? NOT_ALLOWED : friendlyDbError(error), why: "denied" };
  }
  done(eventId);
  return { ok: true, name: (data as string | null) ?? clean };
}

/**
 * An item's name, fixed where it shows (spec 2026-12-08 B1): only the name changes (its count, note, and sign-ups stay),
 * nobody is emailed (owner VF1), and the database refuses a name already on the same list.
 */
export async function renameThing(eventId: string, thingId: string, name: string): Promise<RenameResult> {
  return rename("rename_thing", eventId, thingId, name, 100);
}

/**
 * A job's name, fixed where it shows (spec 2026-12-08 B2): only the name changes; one name per job in the event; up to
 * 120 characters, the same as adding one (owner VB5).
 */
export async function renameJob(eventId: string, jobId: string, name: string): Promise<RenameResult> {
  return rename("rename_job", eventId, jobId, name, JOB_NAME_MAX);
}

/** Removes an item nobody has signed up to bring. The database refuses one with sign-ups (signups_block_delete). */
export async function removeThing(eventId: string, itemId: string): Promise<{ ok: true } | Fail> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("station_items").delete().eq("id", itemId).eq("event_id", eventId).select("id");
  if (error) return fail(error);
  if (!data?.length) return fail(NOT_ALLOWED);
  done(eventId);
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------
// Coordinators
// ---------------------------------------------------------------------------------------------------------------

const COORD_FAIL = "Couldn't change the Coordinator. Reload the page and try again.";

/**
 * Someone on the team coordinates these jobs (the first is the one the drawer was opened for; the rest are "Also
 * coordinates"). They're added first, then anyone else from the team comes off the first job only: "Also
 * coordinates" adds and never takes anyone off. The email goes only for jobs they weren't already coordinating.
 */
export async function assignCoordinator(eventId: string, jobIds: string[], userId: string): Promise<{ ok: true } | Fail> {
  const me = await requireUser();
  if (!jobIds.length || !jobIds.every((id) => UUID.test(id)) || !UUID.test(userId)) return fail("Pick someone to save");
  const supabase = await createClient();
  const { data: jobs } = await supabase.from("stations").select("id, name").eq("event_id", eventId).in("id", jobIds);
  if ((jobs ?? []).length !== new Set(jobIds).size) return fail("Those jobs aren't all in this event.");
  const first = jobIds[0];
  const { data: had } = await supabase.from("station_leads").select("station_id").eq("event_id", eventId).eq("user_id", userId).in("station_id", jobIds);
  const already = new Set((had ?? []).map((r) => r.station_id as string));
  const fresh = jobIds.filter((id) => !already.has(id));
  if (fresh.length) {
    const { error } = await supabase.from("station_leads").insert(fresh.map((id) => ({ station_id: id, user_id: userId, event_id: eventId })));
    if (error && error.code !== "23505") return fail(error.code === "P0001" ? error : COORD_FAIL);
  }
  const { error: off } = await supabase.from("station_leads").delete().eq("station_id", first).neq("user_id", userId);
  if (off) return fail(COORD_FAIL);
  done(eventId);
  if (userId !== me.id && fresh.length) await tellCoordinator(eventId, userId, (jobs ?? []).filter((j) => fresh.includes(j.id)).map((j) => j.name));
  return { ok: true };
}

/** The email a team member gets when they're made a job's Coordinator ("We'll email Sam Lee now"). */
async function tellCoordinator(eventId: string, userId: string, jobNames: string[]) {
  const admin = createAdminClient();
  const [{ data: person }, { data: ev }] = await Promise.all([
    admin.from("profiles").select("email, full_name").eq("id", userId).maybeSingle(),
    admin.from("events").select("name").eq("id", eventId).maybeSingle(),
  ]);
  if (!person?.email || !ev) return;
  const jobs = jobNames.length <= 1 ? (jobNames[0] ?? "a job") : `${jobNames.slice(0, -1).join(", ")}${jobNames.length > 2 ? "," : ""} and ${jobNames.at(-1)}`;
  const { html, text } = emailLayout({
    heading: `You're the Coordinator for ${jobs}`,
    paragraphs: [
      `You're the Coordinator for ${jobs} at ${ev.name}. You'll see who signs up, and their phone numbers, on event day.`,
      "Volunteers will see your name and phone number on the sign-up page.",
    ],
    button: { label: "Open the event", url: `${await getOrigin()}/dashboard/events/${eventId}` },
    footer: "You're getting this because you're on this event's team.",
  });
  try {
    await sendEmail({ to: person.email, subject: `You're the Coordinator for ${jobs} at ${ev.name}`, html, text });
  } catch (e) {
    console.error("The Coordinator email didn't go", e instanceof Error ? e.message : e);
  }
}

/**
 * Someone new coordinates these jobs: one invitation for all of them, with their name, emailed now. A second tap (or
 * a retry) finds the invitation already there and doesn't email twice.
 */
export async function inviteCoordinatorFor(eventId: string, jobIds: string[], name: string, email: string): Promise<{ ok: true; sent: boolean } | Fail> {
  const me = await requireUser();
  const who = name.trim().slice(0, 80);
  const address = email.trim().toLowerCase();
  if (!who) return fail("Add their name");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) return fail("Add an email address like name@example.com");
  if (address === me.email.toLowerCase()) return fail("That's your own email. Pick yourself from the team instead.");
  if (!jobIds.length || !jobIds.every((id) => UUID.test(id))) return fail("Pick a job");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invitations")
    .insert({
      event_id: eventId,
      email: address,
      role: "section_lead",
      as_host: false,
      station_id: jobIds[0],
      extra_station_ids: jobIds.slice(1),
      invitee_name: who,
      invited_by: me.id,
    })
    .select("id")
    .single();
  if (error?.code === "23505") {
    // Already invited to this event: add these jobs to that invitation, without a second email.
    const { data: open } = await supabase
      .from("invitations")
      .select("id, station_id, extra_station_ids, held_for_publish, expires_at")
      .eq("event_id", eventId)
      .eq("email", address)
      .eq("role", "section_lead")
      .is("accepted_at", null)
      .maybeSingle();
    if (!open) return fail("They already have an invitation to this event's team.");
    const all = [...new Set([open.station_id, ...(open.extra_station_ids ?? []), ...jobIds].filter(Boolean))] as string[];
    const { error: more } = await supabase.rpc("invitation_set_jobs", { p_invitation: open.id, p_stations: all });
    if (more) return fail(COORD_FAIL);
    done(eventId);
    // An expired invitation can't be accepted any more: send it again, with every job it now covers.
    if (!open.held_for_publish && open.expires_at && Date.parse(open.expires_at) <= Date.now()) {
      const again = await sendInvitation(open.id);
      if (again !== true) return fail("Saved, but the email didn't go. Try again from My team.");
      return { ok: true, sent: true };
    }
    return { ok: true, sent: false };
  }
  if (error || !data) return fail(error ?? "Couldn't send the invitation.");
  const sent = await sendInvitation(data.id);
  done(eventId);
  if (sent !== true) {
    if (typeof sent === "string") console.error("A Coordinator invitation email didn't go", sent);
    return fail("Saved, but the email didn't go. Try again from My team.");
  }
  return { ok: true, sent: true };
}

/** Takes a Coordinator off one job: a team member's place, or an invitation's (canceled if it was their only job). */
export async function removeCoordinator(eventId: string, jobId: string, lead: { userId: string | null; invitationId: string | null }): Promise<{ ok: true } | Fail> {
  await requireUser();
  const supabase = await createClient();
  if (lead.userId) {
    const { data, error } = await supabase.from("station_leads").delete().eq("station_id", jobId).eq("user_id", lead.userId).eq("event_id", eventId).select("station_id");
    if (error) return fail(COORD_FAIL);
    if (!data?.length) return fail(COORD_FAIL);
  } else if (lead.invitationId) {
    const { data: inv } = await supabase.from("invitations").select("station_id, extra_station_ids").eq("id", lead.invitationId).eq("event_id", eventId).maybeSingle();
    if (!inv) return fail(COORD_FAIL);
    const left = [inv.station_id, ...(inv.extra_station_ids ?? [])].filter((id) => id && id !== jobId) as string[];
    const { error } = await supabase.rpc("invitation_set_jobs", { p_invitation: lead.invitationId, p_stations: left });
    if (error) return fail(COORD_FAIL);
  }
  done(eventId);
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------
// Publish
// ---------------------------------------------------------------------------------------------------------------

const CANT_PUBLISH = "Couldn't publish. Reload the page, or ask a Host to publish.";

/**
 * Publishes a volunteer event from its Publish step: sign-up opens when it publishes, or on a day (and time) picked
 * there. A copy also emails the Coordinators checked on the page. Nothing is emailed otherwise.
 */
export async function publishVolunteer(
  eventId: string,
  choice: { when: "now" | "day"; day?: string; time?: string; send?: string[] },
): Promise<{ ok: true; emailed: string[] } | Fail> {
  await requireUser();
  const supabase = await createClient();
  const { data: ev } = await supabase
    .from("events")
    .select("status, event_type, timezone, starts_on, ends_on, volunteer_signup_open, volunteer_signup_opens_on, volunteer_signup_opens_at")
    .eq("id", eventId)
    .maybeSingle();
  if (!ev) return fail(CANT_PUBLISH);
  if (ev.status === "published") return { ok: true, emailed: [] };
  // When sign-up opens, saved on the draft just before publishing, and put back if publishing doesn't go through.
  let opens: { volunteer_signup_opens_on: string | null; volunteer_signup_opens_at: string | null; volunteer_signup_open: boolean };
  if (choice.when === "day") {
    const day = (choice.day ?? "").trim();
    const time = (choice.time ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail("Pick the day sign-up opens");
    if (time && !/^\d{2}:\d{2}$/.test(time)) return fail("Pick a valid time");
    const today = utcToZonedDate(new Date().toISOString(), ev.timezone);
    const last = signupLastDay(ev);
    if (day < today || day > last) return fail(signupRangeMessage(ev, last));
    opens = { volunteer_signup_opens_on: day, volunteer_signup_opens_at: time || null, volunteer_signup_open: true };
  } else opens = { volunteer_signup_opens_on: null, volunteer_signup_opens_at: null, volunteer_signup_open: true };
  const before = {
    volunteer_signup_opens_on: ev.volunteer_signup_opens_on ?? null,
    volunteer_signup_opens_at: ev.volunteer_signup_opens_at ?? null,
    volunteer_signup_open: ev.volunteer_signup_open,
  };
  const putBack = async () => {
    const { error } = await supabase.from("events").update(before).eq("id", eventId).eq("status", "draft");
    if (error) console.error("Putting back when sign-up opens failed", error.message);
  };
  const { data: set, error: setError } = await supabase.from("events").update(opens).eq("id", eventId).eq("status", "draft").select("id");
  if (setError) return fail(setError);
  if (!set?.length) {
    // Published by someone else a moment ago, or not this person's to publish.
    const { data: now } = await supabase.from("events").select("status").eq("id", eventId).maybeSingle();
    return fail(now?.status === "published" ? "Already published. Reload the page to see it." : CANT_PUBLISH);
  }

  if (await isUnpublishedCopy(eventId)) {
    const r = await publishCopy(eventId, (choice.send ?? []).filter((id) => UUID.test(id)), "now");
    if (r.error) {
      await putBack();
      return fail(r.error);
    }
    return { ok: true, emailed: (r.emailed ?? []).map((p) => p.name) };
  }
  const r = await changePublished(eventId, true, true);
  if (r.error) {
    await putBack();
    return fail(r.error);
  }
  return { ok: true, emailed: [] };
}
