"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { getEventAccess } from "@/lib/data";
import { linkFrom, passcodeFrom } from "@/lib/meeting-link";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { sendOwedLink } from "@/lib/video-links";
import { runVideoMeetings, zoomStartUrl } from "@/lib/video-meetings";

// Your meetings' video buttons (docs/design-specs/2026-12-20-video-links.md, slice 3, screens 12–14): try again, paste
// a link made by hand, resend a link, and Start on event day. Only the event's Hosts and Co-hosts, who can already see
// its bookings; Start only for the organizer whose account made the meetings (decision V4).

const page = (eventId: string) => `/dashboard/events/${eventId}/conferences/meetings`;

/** The booking is this event's and the signed-in person may see it (the database only shows it to its hosts). */
async function canSee(eventId: string, bookingId: string) {
  await requireUser();
  const { data } = await (await createClient()).from("conference_bookings").select("id").eq("id", bookingId).eq("event_id", eventId).maybeSingle();
  return Boolean(data);
}

/** Email the link to them (again), with an updated calendar invite. */
async function emailLink(videoMeetingId: string) {
  try {
    await sendOwedLink(videoMeetingId);
    return true;
  } catch (e) {
    Sentry.captureException(e);
    return false;
  }
}

/** Try every missing link on this event again, now. */
export async function tryVideoLinksAgain(eventId: string): Promise<ActionState> {
  await requireUser();
  if (!(await getEventAccess(eventId)).isHost) return { error: "You don't have permission to do that." };
  const admin = createAdminClient();
  const { data: rows, error } = await admin
    .from("video_meetings")
    .update({ state: "needed", tries: 0, next_try_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("event_id", eventId)
    .not("booking_id", "is", null)
    .is("join_url", null)
    .in("state", ["needed", "failed"])
    .select("booking_id");
  if (error) return { error: "That didn't go through. Try again in a minute." };
  let made = 0;
  for (const r of (rows ?? []).slice(0, 10)) {
    try {
      made += (await runVideoMeetings({ booking: r.booking_id as string })).made;
    } catch (e) {
      Sentry.captureException(e);
    }
  }
  revalidatePath(page(eventId));
  const missing = (rows?.length ?? 0) - made;
  if (!rows?.length) return { ok: true, message: "Every link is made or on its way." };
  return missing
    ? { error: made ? `Made ${made}, and ${missing} still didn't work. We'll keep trying, or paste a link.` : "It still didn't work. We'll keep trying, or paste a link." }
    : { ok: true, message: made === 1 ? "Made it, and emailed them the link" : `Made ${made}, and emailed each their link` };
}

/** A link the organizer made themselves: saved as this booking's, and emailed to them. */
export async function pasteVideoLink(eventId: string, bookingId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await canSee(eventId, bookingId))) return { error: "You don't have permission to do that." };
  const pasted = String(formData.get("link") ?? "");
  const link = linkFrom(pasted);
  const passcode = String(formData.get("passcode") ?? "").trim() || passcodeFrom(pasted) || "";
  if (!/^https:\/\/\S+$/.test(link) || link.length > 500) return { error: "Paste the whole link. It starts with https://", fieldErrors: { link: "Paste the whole link. It starts with https://" } };
  if (passcode.length > 50 || /\s/.test(passcode)) return { error: "Enter just the passcode, with no spaces.", fieldErrors: { passcode: "Just the passcode, with no spaces" } };
  const admin = createAdminClient();
  const { data: row } = await admin.from("video_meetings").select("id, target_start").eq("booking_id", bookingId).eq("event_id", eventId).maybeSingle();
  if (!row) return { error: "This booking doesn't need its own link." };
  const { error } = await admin
    .from("video_meetings")
    .update({
      join_url: link,
      passcode: passcode || null,
      state: "made",
      made_start: row.target_start,
      last_error: null,
      link_owed: true,
      link_emailed_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", row.id);
  if (error) return { error: "That didn't save. Try again." };
  const sent = await emailLink(row.id);
  revalidatePath(page(eventId));
  return sent ? { ok: true, message: "Saved, and emailed them the link" } : { error: "Saved, but the email didn't go. Use Resend link." };
}

/** The "Your meeting link" email again, with an updated calendar invite. */
export async function resendVideoLink(eventId: string, bookingId: string): Promise<ActionState> {
  if (!(await canSee(eventId, bookingId))) return { error: "You don't have permission to do that." };
  const admin = createAdminClient();
  const { data: rows, error } = await admin
    .from("video_meetings")
    .update({ link_owed: true, link_emailed_at: null, updated_at: new Date().toISOString() })
    .eq("booking_id", bookingId)
    .eq("event_id", eventId)
    .not("join_url", "is", null)
    .select("id");
  if (error || !rows?.length) return { error: "There's no link to send yet." };
  return (await emailLink(rows[0].id)) ? { ok: true, message: "Sent them the link again" } : { error: "The email didn't go. Try again in a minute." };
}

/**
 * Event day's Start: the link that opens the meeting as host, asked for fresh (Zoom's lasts about two hours), never
 * stored. Only the organizer whose account made it; Google Meet and pasted links open their usual link.
 */
export async function startVideoMeeting(eventId: string, bookingId: string): Promise<{ url?: string; error?: string }> {
  const user = await requireUser();
  if (!(await canSee(eventId, bookingId))) return { error: "You don't have permission to do that." };
  const { data: row } = await createAdminClient()
    .from("video_meetings")
    .select("owner_user, provider, meeting_id, join_url")
    .eq("booking_id", bookingId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!row?.join_url) return { error: "This meeting doesn't have a link yet." };
  if (row.owner_user !== user.id) return { error: "Only the organizer whose account made it can start it. Use Copy link." };
  if (row.provider !== "zoom" || !row.meeting_id) return { url: row.join_url };
  const url = await zoomStartUrl(user.id, row.meeting_id);
  return url ? { url } : { error: "Zoom didn't answer. Try again, or open Zoom and start it there." };
}
