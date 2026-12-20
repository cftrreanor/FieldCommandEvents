import "server-only";
import { randomInt } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { createAdminClient } from "@/lib/supabase/server";
import { openToken, sealToken } from "@/lib/video-crypto";
import type { VideoProvider } from "@/lib/video-accounts";
import { sendOwedLink } from "@/lib/video-links";
import { emailConnectionBroken } from "@/lib/video-broken";

// The worker that makes, moves, and removes each booking's own meeting (docs/design-specs/2026-12-20-video-links.md,
// slice 2). The database decides what's due (video_meetings, kept in step with bookings by a trigger); this is the
// only code that calls Zoom or Google. Every meeting gets a waiting room, a passcode, join-before-host off, and recording off
// (decision V3), and a title with the organizer's name and nothing about the family.

type Row = {
  id: string;
  booking_id: string | null;
  event_id: string;
  provider: VideoProvider;
  owner_user: string;
  state: "making" | "removing";
  target_start: string;
  meeting_id: string | null;
};

class Broken extends Error {}

// ---------------------------------------------------------------------------------------------------------------
// Keys: a short-lived access key, refreshed by one caller at a time (Zoom's refresh key works only once)
// ---------------------------------------------------------------------------------------------------------------

async function zoomRefresh(refreshToken: string) {
  const res = await fetch("https://zoom.us/oauth/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${process.env.ZOOM_CLIENT_ID}:${process.env.ZOOM_CLIENT_SECRET}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
    cache: "no-store",
  });
  // Zoom says no to a key the organizer removed, or one too old: the connection needs reconnecting.
  if (res.status === 400 || res.status === 401) throw new Broken(`Zoom refused the key: ${res.status}`);
  if (!res.ok) throw new Error(`Zoom refresh failed: ${res.status}`);
  const t = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!t.access_token || !t.refresh_token) throw new Error("Zoom refresh returned no keys");
  return { access: t.access_token, refresh: t.refresh_token, expiresIn: t.expires_in ?? 3600 };
}

async function googleRefresh(refreshToken: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
    }),
    cache: "no-store",
  });
  // invalid_grant: the organizer removed our access in their Google account, or it expired.
  if (res.status === 400 || res.status === 401) throw new Broken(`Google refused the key: ${res.status}`);
  if (!res.ok) throw new Error(`Google refresh failed: ${res.status}`);
  const t = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!t.access_token) throw new Error("Google refresh returned no key");
  // Google usually keeps the same refresh key; it sends a new one only sometimes.
  return { access: t.access_token, refresh: t.refresh_token ?? refreshToken, expiresIn: t.expires_in ?? 3600 };
}

async function markBroken(userId: string, provider: VideoProvider) {
  const { data, error } = await createAdminClient()
    .from("video_connections")
    .update({ status: "broken", broken_at: new Date().toISOString(), access_token_enc: null, access_expires_at: null, refreshing_until: null })
    .eq("user_id", userId)
    .eq("provider", provider)
    .eq("status", "connected")
    .select("user_id");
  if (error) console.error("Marking the video connection broken failed", error);
  // Only the moment it breaks: one email, never one per retry (decision V2).
  if (data?.length) {
    try {
      await emailConnectionBroken(userId, provider);
    } catch (e) {
      Sentry.captureException(e);
    }
  }
}

/** A working access key for the organizer's account, or null when they aren't connected. Throws Broken. */
async function accessToken(userId: string, provider: VideoProvider): Promise<string | null> {
  const admin = createAdminClient();
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data: c, error } = await admin
      .from("video_connections")
      .select("status, refresh_token_enc, access_token_enc, access_expires_at")
      .eq("user_id", userId)
      .eq("provider", provider)
      .maybeSingle();
    if (error) throw new Error(`Reading the video connection failed: ${error.message}`);
    if (!c) return null;
    if (c.status !== "connected") throw new Broken("The connection needs reconnecting");
    if (c.access_token_enc && c.access_expires_at && new Date(c.access_expires_at).getTime() > Date.now() + 60_000) {
      return openToken(c.access_token_enc);
    }

    const { data: won, error: lockError } = await admin.rpc("begin_video_token_refresh", { p_user: userId, p_provider: provider });
    if (lockError) throw new Error(`Refresh lock failed: ${lockError.message}`);
    if (!won) {
      // Someone else is refreshing it: wait for their new key.
      await new Promise((r) => setTimeout(r, 1000));
      continue;
    }
    try {
      const t = await (provider === "zoom" ? zoomRefresh : googleRefresh)(openToken(c.refresh_token_enc));
      const { error: saveError } = await admin
        .from("video_connections")
        .update({
          refresh_token_enc: sealToken(t.refresh),
          access_token_enc: sealToken(t.access),
          access_expires_at: new Date(Date.now() + t.expiresIn * 1000).toISOString(),
          refreshing_until: null,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId)
        .eq("provider", provider);
      if (saveError) throw new Error(`Saving the new key failed: ${saveError.message}`);
      return t.access;
    } catch (e) {
      if (e instanceof Broken) await markBroken(userId, provider);
      else await admin.from("video_connections").update({ refreshing_until: null }).eq("user_id", userId).eq("provider", provider);
      throw e;
    }
  }
  throw new Error("Timed out waiting for a fresh key");
}

// ---------------------------------------------------------------------------------------------------------------
// Zoom's meetings
// ---------------------------------------------------------------------------------------------------------------

const ZOOM = "https://api.zoom.us/v2";

/** Zoom wants "2027-01-13T21:20:00Z" (no milliseconds). */
const zoomTime = (iso: string) => new Date(iso).toISOString().replace(/\.\d{3}Z$/, "Z");

function zoomBody(m: { topic: string; start: string; minutes: number; timezone: string }) {
  return {
    topic: m.topic,
    type: 2,
    start_time: zoomTime(m.start),
    duration: m.minutes,
    timezone: m.timezone,
    settings: { waiting_room: true, join_before_host: false, auto_recording: "none", approval_type: 2, meeting_authentication: false },
  };
}

async function zoomCall(token: string, method: string, path: string, body?: unknown) {
  return fetch(`${ZOOM}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
}

async function zoomCreate(token: string, m: Parameters<typeof zoomBody>[0]) {
  // Our own 6-digit passcode, so every meeting has one whatever the account's defaults are.
  const password = String(randomInt(100000, 1000000));
  const res = await zoomCall(token, "POST", "/users/me/meetings", { ...zoomBody(m), password });
  if (res.status === 401) throw new Broken("Zoom refused the access key");
  if (!res.ok) throw new Error(`Zoom create failed: ${res.status}`);
  const made = (await res.json()) as { id?: number | string; join_url?: string; password?: string };
  if (!made.id || !made.join_url) throw new Error("Zoom create returned no meeting");
  return { meetingId: String(made.id), joinUrl: made.join_url, passcode: made.password ?? password };
}

/** Moves the meeting; false when Zoom no longer has it (the organizer deleted it), so a new one is made. */
async function zoomMove(token: string, meetingId: string, m: Parameters<typeof zoomBody>[0]) {
  const res = await zoomCall(token, "PATCH", `/meetings/${encodeURIComponent(meetingId)}`, zoomBody(m));
  if (res.status === 404) return false;
  if (res.status === 401) throw new Broken("Zoom refused the access key");
  if (!res.ok) throw new Error(`Zoom update failed: ${res.status}`);
  return true;
}

async function zoomRemove(token: string, meetingId: string) {
  const res = await zoomCall(token, "DELETE", `/meetings/${encodeURIComponent(meetingId)}`);
  if (res.status === 401) throw new Broken("Zoom refused the access key");
  if (!res.ok && res.status !== 404) throw new Error(`Zoom delete failed: ${res.status}`);
}

// ---------------------------------------------------------------------------------------------------------------
// Google Meet: a private event in the organizer's primary calendar, with no guests, carries the Meet link. With no
// guests, everyone who opens the link asks to join and the organizer lets them in (the waiting room). Meet has no
// passcode, and nothing records unless the organizer starts it.
// ---------------------------------------------------------------------------------------------------------------

const CAL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

function googleBody(m: Parameters<typeof zoomBody>[0]) {
  const end = new Date(new Date(m.start).getTime() + m.minutes * 60_000).toISOString();
  return {
    summary: m.topic,
    description: "Made by Field Command Events for a booking. Changes made here aren't seen there: reschedule or cancel in Field Command Events.",
    start: { dateTime: m.start, timeZone: m.timezone },
    end: { dateTime: end, timeZone: m.timezone },
    visibility: "private",
    guestsCanInviteOthers: false,
    guestsCanSeeOtherGuests: false,
  };
}

async function googleCall(token: string, method: string, url: string, body?: unknown) {
  return fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
}

type GoogleEvent = { id?: string; hangoutLink?: string; conferenceData?: { createRequest?: { status?: { statusCode?: string } } } };

async function googleCreate(token: string, m: Parameters<typeof zoomBody>[0], requestId: string) {
  const res = await googleCall(token, "POST", `${CAL}?conferenceDataVersion=1&sendUpdates=none`, {
    ...googleBody(m),
    conferenceData: { createRequest: { requestId, conferenceSolutionKey: { type: "hangoutsMeet" } } },
  });
  if (res.status === 401) throw new Broken("Google refused the access key");
  if (!res.ok) throw new Error(`Google event create failed: ${res.status}`);
  let ev = (await res.json()) as GoogleEvent;
  const id = ev.id;
  if (!id) throw new Error("Google event create returned no event");
  // The Meet link is usually there at once; now and then Google is still making it.
  for (let i = 0; !ev.hangoutLink && ev.conferenceData?.createRequest?.status?.statusCode === "pending" && i < 4; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const again = await googleCall(token, "GET", `${CAL}/${encodeURIComponent(id)}`);
    if (again.ok) ev = (await again.json()) as GoogleEvent;
  }
  if (!ev.hangoutLink) {
    // No link after all: take the event away again, so a retry doesn't leave one behind.
    await googleRemove(token, id).catch(() => undefined);
    throw new Error("Google didn't make a Meet link");
  }
  return { meetingId: id, joinUrl: ev.hangoutLink, passcode: null };
}

/** Moves the event; false when Google no longer has it (the organizer deleted it), so a new one is made. */
async function googleMove(token: string, eventId: string, m: Parameters<typeof zoomBody>[0]) {
  const res = await googleCall(token, "PATCH", `${CAL}/${encodeURIComponent(eventId)}?sendUpdates=none`, googleBody(m));
  if (res.status === 404 || res.status === 410) return false;
  if (res.status === 401) throw new Broken("Google refused the access key");
  if (!res.ok) throw new Error(`Google event update failed: ${res.status}`);
  return true;
}

async function googleRemove(token: string, eventId: string) {
  const res = await googleCall(token, "DELETE", `${CAL}/${encodeURIComponent(eventId)}?sendUpdates=none`);
  if (res.status === 401) throw new Broken("Google refused the access key");
  if (!res.ok && res.status !== 404 && res.status !== 410) throw new Error(`Google event delete failed: ${res.status}`);
}

/**
 * The link that opens a Zoom meeting as its host, asked for fresh each time and never stored or emailed (decision V4).
 * Only for the account that made the meeting; null when Zoom no longer has it or the account isn't connected.
 */
export async function zoomStartUrl(userId: string, meetingId: string): Promise<string | null> {
  try {
    const token = await accessToken(userId, "zoom");
    if (!token) return null;
    const res = await zoomCall(token, "GET", `/meetings/${encodeURIComponent(meetingId)}`);
    if (res.status === 401) {
      // A refused key: forget it, so the next tap refreshes it.
      await createAdminClient().from("video_connections").update({ access_token_enc: null, access_expires_at: null }).eq("user_id", userId).eq("provider", "zoom");
      return null;
    }
    if (!res.ok) return null;
    const m = (await res.json()) as { start_url?: string };
    return m.start_url ?? null;
  } catch (e) {
    if (!(e instanceof Broken)) Sentry.captureException(e);
    return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The worker
// ---------------------------------------------------------------------------------------------------------------

/** What each meeting is called and how long it is: the organizer's name, never the family's. */
async function meetingFacts(eventId: string, ownerUser: string) {
  const admin = createAdminClient();
  const [{ data: event }, { data: settings }, { data: owner }] = await Promise.all([
    admin.from("events").select("event_type, timezone").eq("id", eventId).maybeSingle(),
    admin.from("conference_settings").select("meeting_minutes").eq("event_id", eventId).maybeSingle(),
    admin.from("profiles").select("full_name").eq("id", ownerUser).maybeSingle(),
  ]);
  const word = event?.event_type === "meeting" ? "Meeting" : "Conference";
  const name = owner?.full_name?.trim();
  return {
    topic: name ? `${word} with ${name}` : word,
    minutes: settings?.meeting_minutes ?? 15,
    timezone: event?.timezone ?? "UTC",
  };
}

async function workOne(row: Row): Promise<"made" | "needed" | "removed" | "retry"> {
  const admin = createAdminClient();
  try {
    const token = await accessToken(row.owner_user, row.provider);
    if (!token) {
      // Disconnected: what was made stays in their account for them to delete (the disconnect confirm says so).
      if (row.state === "removing") {
        await admin.from("video_meetings").delete().eq("id", row.id).eq("state", "removing");
        return "removed";
      }
      await admin.rpc("retry_video_meeting", { p_id: row.id, p_error: "Not connected" });
      return "retry";
    }
    if (row.state === "removing") {
      if (row.meeting_id) await (row.provider === "zoom" ? zoomRemove : googleRemove)(token, row.meeting_id);
      const { error } = await admin.from("video_meetings").delete().eq("id", row.id).eq("state", "removing");
      if (error) throw new Error(`Forgetting the removed meeting failed: ${error.message}`);
      return "removed";
    }
    const facts = await meetingFacts(row.event_id, row.owner_user);
    const m = { ...facts, start: row.target_start };
    let made: { meetingId: string; joinUrl: string; passcode: string | null } | null = null;
    const move = row.provider === "zoom" ? zoomMove : googleMove;
    if (row.meeting_id && (await move(token, row.meeting_id, m))) {
      const { data } = await admin.from("video_meetings").select("join_url, passcode").eq("id", row.id).maybeSingle();
      made = { meetingId: row.meeting_id, joinUrl: data?.join_url ?? "", passcode: data?.passcode ?? null };
    }
    if (!made) made = row.provider === "zoom" ? await zoomCreate(token, m) : await googleCreate(token, m, `${row.id}-${Date.now()}`);
    const { data: state, error } = await admin.rpc("finish_video_meeting", {
      p_id: row.id,
      p_for_start: row.target_start,
      p_meeting_id: made.meetingId,
      p_join_url: made.joinUrl,
      p_passcode: made.passcode,
    });
    if (error) throw new Error(`Saving the meeting failed: ${error.message}`);
    if (state === "made") await afterMade(row.id);
    return state === "made" ? "made" : "needed";
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (!(e instanceof Broken)) Sentry.captureException(e);
    // Zoom refused the access key: forget it, so the next try refreshes it (and marks the connection broken if that
    // fails too) instead of reusing it until it expires.
    else
      await admin
        .from("video_connections")
        .update({ access_token_enc: null, access_expires_at: null })
        .eq("user_id", row.owner_user)
        .eq("provider", row.provider);
    const { error } = await admin.rpc("retry_video_meeting", { p_id: row.id, p_error: message });
    if (error) console.error("retry_video_meeting failed", error);
    return "retry";
  }
}

async function afterMade(id: string) {
  try {
    await sendOwedLink(id);
  } catch (e) {
    Sentry.captureException(e);
  }
}

/**
 * Works through what's due: every due row (the sweep every few minutes), or one booking's row right after it's
 * booked. Returns how many of each outcome, for the cron log.
 */
export async function runVideoMeetings(opts: { limit?: number; booking?: string } = {}) {
  const { data, error } = await createAdminClient().rpc("claim_video_meetings", {
    p_limit: opts.limit ?? 25,
    ...(opts.booking ? { p_booking: opts.booking } : {}),
  });
  if (error) throw new Error(`claim_video_meetings failed: ${error.message}`);
  const counts = { made: 0, needed: 0, removed: 0, retry: 0 };
  for (const row of (data ?? []) as Row[]) counts[await workOne(row)]++;
  // The sweep also retries "Your meeting link" emails that couldn't be sent when their meeting was made.
  if (!opts.booking) {
    const { data: owed } = await createAdminClient()
      .from("video_meetings")
      .select("id")
      .eq("state", "made")
      .eq("link_owed", true)
      .is("link_emailed_at", null)
      .limit(20);
    for (const r of owed ?? []) await afterMade(r.id);
  }
  return counts;
}
