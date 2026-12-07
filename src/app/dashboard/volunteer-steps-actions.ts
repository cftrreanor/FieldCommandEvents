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

// ---------------------------------------------------------------------------------------------------------------
// Things to bring
// ---------------------------------------------------------------------------------------------------------------

/** A new things-to-bring list (a job whose sign-up is things, not shifts). The first one is "Things to bring". */
export async function addThingList(eventId: string, name: string): Promise<{ ok: true; id: string } | Fail> {
  await requireUser();
  const clean = name.trim().slice(0, 80);
  if (!clean) return fail("Add the list's name");
  const supabase = await createClient();
  const { count } = await supabase.from("stations").select("id", { count: "exact", head: true }).eq("event_id", eventId);
  const { data, error } = await supabase
    .from("stations")
    .insert({ event_id: eventId, name: clean, signup_kind: "items", sort_order: count ?? 0 })
    .select("id")
    .single();
  if (error || !data) return fail(error ?? "Only the event's hosts and Volunteer Leads can change this.");
  done(eventId);
  return { ok: true, id: data.id };
}

export async function renameThingList(eventId: string, listId: string, name: string): Promise<{ ok: true } | Fail> {
  await requireUser();
  const clean = name.trim().slice(0, 80);
  if (!clean) return fail("Add the list's name");
  const supabase = await createClient();
  const { data, error } = await supabase.from("stations").update({ name: clean }).eq("id", listId).eq("event_id", eventId).select("id");
  if (error) return fail(error);
  if (!data?.length) return fail("Only the event's hosts and Volunteer Leads can change this.");
  done(eventId);
  return { ok: true };
}

/**
 * Adds a thing (count 1 unless given) to a list, making the event's first list when there's none yet. Adding the same
 * name to the same list twice (a second tap) gives back the one already there.
 */
export async function addThing(eventId: string, listId: string | null, name: string, needed = 1): Promise<{ ok: true; id: string; listId: string } | Fail> {
  await requireUser();
  const clean = name.trim();
  if (!clean) return fail("Add the thing's name");
  if (clean.length > 100) return fail("Keep it to 100 characters");
  if (!Number.isInteger(needed) || needed < 1 || needed > 500) return fail("Between 1 and 500");
  const supabase = await createClient();
  let list = listId;
  if (!list) {
    const { data: first } = await supabase.from("stations").select("id").eq("event_id", eventId).eq("signup_kind", "items").order("sort_order").limit(1).maybeSingle();
    if (first) list = first.id;
    else {
      const made = await addThingList(eventId, "Things to bring");
      if (!made.ok) return made;
      list = made.id;
    }
  }
  const { data: same } = await supabase.from("station_items").select("id, name").eq("station_id", list!);
  const twin = (same ?? []).find((t) => t.name.trim().toLowerCase() === clean.toLowerCase());
  if (twin) return { ok: true, id: twin.id, listId: list! };
  const { data, error } = await supabase
    .from("station_items")
    .insert({ station_id: list, event_id: eventId, name: clean, needed, sort_order: same?.length ?? 0 })
    .select("id")
    .single();
  if (error || !data) return fail(error ?? "Only the event's hosts and Volunteer Leads can change this.");
  done(eventId);
  return { ok: true, id: data.id, listId: list! };
}

export async function setThingNeeded(eventId: string, itemId: string, needed: number): Promise<{ ok: true } | Fail> {
  await requireUser();
  if (!Number.isInteger(needed) || needed < 1 || needed > 500) return fail("Between 1 and 500");
  const supabase = await createClient();
  const { data, error } = await supabase.from("station_items").update({ needed }).eq("id", itemId).eq("event_id", eventId).select("id");
  if (error) return fail(error);
  if (!data?.length) return fail("Only the event's hosts and Volunteer Leads can change this.");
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
  if (!data?.length) return fail("Only the event's hosts and Volunteer Leads can change this.");
  done(eventId);
  return { ok: true };
}

export async function removeThing(eventId: string, itemId: string): Promise<{ ok: true } | Fail> {
  await requireUser();
  const supabase = await createClient();
  const { data: item } = await supabase.from("station_items").select("claimed_count").eq("id", itemId).maybeSingle();
  if (item?.claimed_count) return fail("People have signed up to bring this, so it can't be removed. Lower how many are needed instead.");
  const { error } = await supabase.from("station_items").delete().eq("id", itemId).eq("event_id", eventId);
  if (error) return fail(error);
  done(eventId);
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------
// Coordinators
// ---------------------------------------------------------------------------------------------------------------

/**
 * Someone on the team coordinates these jobs (the first is the one the drawer was opened for; the rest are "Also
 * coordinates"). They replace whoever from the team coordinated the first job, and get an email saying so.
 */
export async function assignCoordinator(eventId: string, jobIds: string[], userId: string): Promise<{ ok: true } | Fail> {
  const me = await requireUser();
  if (!jobIds.length || !jobIds.every((id) => UUID.test(id)) || !UUID.test(userId)) return fail("Pick someone to save");
  const supabase = await createClient();
  const { data: jobs } = await supabase.from("stations").select("id, name").eq("event_id", eventId).in("id", jobIds);
  if ((jobs ?? []).length !== new Set(jobIds).size) return fail("Those jobs aren't all in this event.");
  const first = jobIds[0];
  const { error: off } = await supabase.from("station_leads").delete().eq("station_id", first).neq("user_id", userId);
  if (off) return fail(off);
  const { error } = await supabase
    .from("station_leads")
    .upsert(
      jobIds.map((id) => ({ station_id: id, user_id: userId, event_id: eventId })),
      { onConflict: "station_id,user_id", ignoreDuplicates: true },
    );
  if (error) return fail(error);
  done(eventId);
  if (userId !== me.id) await tellCoordinator(eventId, userId, (jobs ?? []).map((j) => j.name));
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
      `You're now coordinating ${jobs} at ${ev.name}. You'll see who signs up, and volunteers' phone numbers on event day.`,
      "Volunteers see your name and phone number on the sign-up page.",
    ],
    button: { label: "Open the event", url: `${await getOrigin()}/dashboard/events/${eventId}` },
    footer: "You're getting this because you're on this event's team.",
  });
  await sendEmail({ to: person.email, subject: `You're coordinating ${jobs} at ${ev.name}`, html, text }).catch(() => {});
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
  if (address === me.email.toLowerCase()) return fail("That's your own email. Pick yourself from the team instead");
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
      .select("id, station_id, extra_station_ids")
      .eq("event_id", eventId)
      .eq("email", address)
      .eq("role", "section_lead")
      .is("accepted_at", null)
      .maybeSingle();
    if (!open) return fail("They already have an invitation to this event's team.");
    const all = [...new Set([open.station_id, ...(open.extra_station_ids ?? []), ...jobIds].filter(Boolean))] as string[];
    const { error: more } = await supabase.rpc("invitation_set_jobs", { p_invitation: open.id, p_stations: all });
    if (more) return fail(more);
    done(eventId);
    return { ok: true, sent: false };
  }
  if (error || !data) return fail(error ?? "Couldn't send the invitation.");
  const sent = await sendInvitation(data.id);
  done(eventId);
  if (sent !== true) return fail(typeof sent === "string" ? `Saved, but the email didn't go: ${sent}` : "Saved, but the email didn't go. Try again from My team.");
  return { ok: true, sent: true };
}

/** Takes a Coordinator off one job: a team member's place, or an invitation's (cancelled if it was their only job). */
export async function removeCoordinator(eventId: string, jobId: string, lead: { userId: string | null; invitationId: string | null }): Promise<{ ok: true } | Fail> {
  await requireUser();
  const supabase = await createClient();
  if (lead.userId) {
    const { data, error } = await supabase.from("station_leads").delete().eq("station_id", jobId).eq("user_id", lead.userId).eq("event_id", eventId).select("station_id");
    if (error) return fail(error);
    if (!data?.length) return fail("Only the event's hosts can change Coordinators.");
  } else if (lead.invitationId) {
    const { data: inv } = await supabase.from("invitations").select("station_id, extra_station_ids").eq("id", lead.invitationId).eq("event_id", eventId).maybeSingle();
    if (!inv) return fail("Only the event's hosts can change Coordinators.");
    const left = [inv.station_id, ...(inv.extra_station_ids ?? [])].filter((id) => id && id !== jobId) as string[];
    const { error } = await supabase.rpc("invitation_set_jobs", { p_invitation: lead.invitationId, p_stations: left });
    if (error) return fail(error);
  }
  done(eventId);
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------
// Publish
// ---------------------------------------------------------------------------------------------------------------

/**
 * Publishes a volunteer event from its Publish step: sign-up opens when it publishes, or on a day (and time) picked
 * there. A copy also emails the Coordinators ticked on the page. Nothing is emailed otherwise.
 */
export async function publishVolunteer(
  eventId: string,
  choice: { when: "now" | "day"; day?: string; time?: string; send?: string[] },
): Promise<{ ok: true; emailed: string[] } | Fail> {
  await requireUser();
  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("status, event_type, timezone, starts_on, ends_on").eq("id", eventId).maybeSingle();
  if (!ev) return fail("Only this event's hosts can publish it.");
  if (ev.status === "published") return { ok: true, emailed: [] };
  // When sign-up opens, saved first (a draft only, so publishing elsewhere at the same moment wins).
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
  const { data: set, error: setError } = await supabase.from("events").update(opens).eq("id", eventId).eq("status", "draft").select("id");
  if (setError) return fail(setError);
  if (!set?.length) return fail("Only this event's hosts can publish it.");

  if (await isUnpublishedCopy(eventId)) {
    const r = await publishCopy(eventId, (choice.send ?? []).filter((id) => UUID.test(id)), "now");
    if (r.error) return fail(r.error);
    return { ok: true, emailed: (r.emailed ?? []).map((p) => p.name) };
  }
  const r = await changePublished(eventId, true, true);
  if (r.error) return fail(r.error);
  return { ok: true, emailed: [] };
}
