"use server";

import { revalidatePath } from "next/cache";
import { friendlyDbError, type ActionState } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { eventForShare, shareLink } from "@/lib/share";
import { createClient } from "@/lib/supabase/server";
import { zonedToUtc } from "@/lib/time";

/**
 * At the door, after looking at one adult's photo ID (or undo). Refused for someone sent to the front office.
 * `already`: someone else had checked them in first, so this phone offers no quick Undo of the other person's tap.
 */
export async function setParentCheckedIn(eventId: string, adultId: string, checkedIn: boolean): Promise<ActionState & { already?: boolean }> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_parent_adult_checked_in", { p_adult: adultId, p_in: checkedIn });
  if (error) return { error: error.code === "P0001" ? error.message : friendlyDbError(error) };
  let already = false;
  if (checkedIn) {
    const { data, error: whoError } = await supabase.from("parent_registration_adults").select("checked_in_by").eq("id", adultId).maybeSingle();
    if (whoError) console.error("Reading who checked an adult in failed", whoError);
    already = Boolean(data?.checked_in_by && data.checked_in_by !== user.id);
  }
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true, already };
}

/**
 * Hosts and Co-hosts: "Send to the front office" (on) or "Let Ben check in" (off), from Parent Registration or the
 * door. The door shows "Send to the front office. Please ask Ben to go there." instead of Check in. Marking someone
 * already checked in clears their check-in. No reason is saved.
 */
export async function setParentFrontOffice(eventId: string, adultId: string, on: boolean): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_parent_adult_front_office", { p_adult: adultId, p_on: on });
  if (error) return { error: error.code === "P0001" ? error.message : friendlyDbError(error) };
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true };
}

/** Hosts and Co-hosts at the door: "Let Ben check in" (the database refuses anyone else). */
export async function letParentCheckIn(eventId: string, adultId: string): Promise<ActionState> {
  return setParentFrontOffice(eventId, adultId, false);
}

/** Hosts and Co-hosts: "Save name" (the split they chose or typed, confirmed). */
export async function saveParentAdultName(eventId: string, adultId: string, first: string, last: string): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_parent_adult_name", { p_adult: adultId, p_first: first, p_last: last });
  if (error) return { error: error.code === "P0001" ? error.message : friendlyDbError(error) };
  revalidatePath(`/dashboard/events/${eventId}/parents`);
  return { ok: true };
}

/** The report's Print button: notes "printed or downloaded by" (the download itself is noted by the download route). */
export async function noteParentReportPrinted(eventId: string, rows: number): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_parent_download", { p_event: eventId, p_kind: "report_print", p_rows: rows });
  if (error) return { error: friendlyDbError(error) };
  revalidatePath(`/dashboard/events/${eventId}/parents`);
  return { ok: true };
}

/** Hosts and Co-hosts, after the event: "Our school has a copy" of the visitor check-in report. */
export async function confirmParentReportCopy(eventId: string): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_parent_report_copy", { p_event: eventId });
  if (error) return { error: error.code === "P0001" ? error.message : friendlyDbError(error) };
  revalidatePath(`/dashboard/events/${eventId}/parents`, "layout");
  return { ok: true };
}

/** Hosts and Co-hosts, until the deletion date: undo "Our school has a copy" (the save warning comes back). */
export async function undoParentReportCopy(eventId: string): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("undo_parent_report_copy", { p_event: eventId });
  if (error) return { error: friendlyDbError(error) };
  revalidatePath(`/dashboard/events/${eventId}/parents`, "layout");
  return { ok: true };
}

/** Hosts open or close parent registration. */
export async function setParentRegistrationOpen(eventId: string, open: boolean): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("events").update({ parent_registration_open: open }).eq("id", eventId).select("id");
  if (error) return { error: friendlyDbError(error) };
  if (!data?.length) return { error: "Only the event's host can open or close registration." };
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  const event = open ? await eventForShare(eventId) : null;
  if (!event) return { ok: true };
  return {
    ok: true,
    share: await shareLink(
      "Parent registration is open",
      `/e/${event.slug}/parents`,
      "Send this link to families, or put the QR code in your newsletter. Parents register each child who's coming.",
    ),
  };
}

/**
 * Registration settings, saved together: when registration closes on its own
 * (blank for never; in the event's time zone) and whether parents who didn't
 * register can still come.
 */
export async function saveParentSettings(eventId: string, timezone: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const date = String(formData.get("date") ?? "").trim();
  const time = String(formData.get("time") ?? "").trim();
  const walkIns = formData.get("walkIns") === "yes";
  const supabase = await createClient();
  const { data: event } = await supabase.from("events").select("parent_registration_closes_at").eq("id", eventId).maybeSingle();
  if (!event) return { error: "Only the event's host can change this." };
  let closesAt: string | null = null;
  if (date || time) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Pick a date and a time, or leave both blank." };
    const at = zonedToUtc(date, time, timezone);
    if (Number.isNaN(at.getTime())) return { error: "Pick a date and a time." };
    closesAt = at.toISOString();
    // A closing time that's already passed can stay as it is, but not be newly picked.
    const unchanged = event.parent_registration_closes_at && new Date(event.parent_registration_closes_at).getTime() === at.getTime();
    if (!unchanged && at <= new Date()) return { error: "Pick a closing time that hasn't passed yet." };
  }
  const { data, error } = await supabase
    .from("events")
    .update({ parent_registration_closes_at: closesAt, parent_walk_ins_allowed: walkIns })
    .eq("id", eventId)
    .select("id");
  if (error) return { error: friendlyDbError(error) };
  if (!data?.length) return { error: "Only the event's host can change this." };
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true, message: "Registration settings saved." };
}
