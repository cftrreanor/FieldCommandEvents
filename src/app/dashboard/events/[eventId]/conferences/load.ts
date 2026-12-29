import "server-only";
import { redirect } from "next/navigation";
import { conferenceBookedCount, upcomingBookedCount } from "@/lib/conference-access";
import { loadConferenceSettings } from "@/lib/conference-settings";
import { notReady, placeMissing, waitingRoomHours, type BookedTime } from "@/lib/conferences";
import { getEventAccess } from "@/lib/data";
import { hasConferences, isMeeting } from "@/lib/event-types";
import { loadAccountPlan } from "@/lib/plan";
import { missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";
import { utcToZonedDate, utcToZonedTime } from "@/lib/time";
import { videoOwnerConnected } from "@/lib/video-accounts";

/** What Meeting setup and its steps need: the event, its settings, and where setup stands. */
export async function loadMeetingSetup(eventId: string) {
  const access = await getEventAccess(eventId);
  if (!access.isHost) redirect(`/dashboard/events/${eventId}`);
  const supabase = await createClient();
  const { data: event } = await supabase
    .from("events")
    .select("id, organization_id, slug, name, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_name, venue_address, venue_place_id, venue_lat, venue_lng")
    .eq("id", eventId)
    .maybeSingle();
  if (!event) missing();
  if (!hasConferences(event.event_type)) redirect(`/dashboard/events/${eventId}`);
  const { saved, settings, error } = await loadConferenceSettings(supabase, eventId);
  if (error) missing();
  const tz = event.timezone;
  const start = utcToZonedTime(event.window_start, tz);
  const end = utcToZonedTime(event.window_end, tz);
  const weekly = settings.schedule === "weekly";
  const [booked, upcoming, plan, videoConnected] = await Promise.all([
    conferenceBookedCount(supabase, eventId),
    upcomingBookedCount(supabase, eventId),
    loadAccountPlan(supabase, event.organization_id),
    videoOwnerConnected(saved),
  ]);
  return {
    supabase,
    event,
    saved,
    settings,
    meeting: isMeeting(event.event_type),
    tz,
    start,
    end,
    weekly,
    // The waiting room's hours: the first meeting's start to the last one's end (spec 2026-12-10, M3 4).
    hours: waitingRoomHours(settings.schedule, start, end, settings),
    booked,
    // Booked meetings still to come: the number the steps say (every count on the steps agrees with Your meetings).
    upcoming,
    plan,
    published: event.status === "published",
    timesDone: Boolean(saved?.times_saved_at) && !(weekly && !settings.weekly_hours.length),
    videoConnected,
    placeTodo: placeMissing(saved, event.venue_address, event.event_type, videoConnected),
    missingNow: notReady(saved, event.venue_address, event.event_type, videoConnected),
    base: `/dashboard/events/${eventId}/conferences`,
  };
}

/** The room and directions from the account's most recent other conference or meeting, if any. */
export async function lastRoom(supabase: Awaited<ReturnType<typeof createClient>>, orgId: string, eventId: string) {
  const { data: others } = await supabase
    .from("events")
    .select("id")
    .eq("organization_id", orgId)
    .in("event_type", ["conference", "meeting"])
    .neq("id", eventId);
  if (!others?.length) return null;
  const { data } = await supabase
    .from("conference_settings")
    .select("room")
    .in("event_id", others.map((e) => e.id))
    .not("room", "is", null)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.room ?? null;
}

/**
 * The one-conference-at-a-time rule, when it's what stops this draft publishing: the package's name (from the
 * database's own message, org_publish_reason) and the published one with the day it ends. Null otherwise, or when
 * the read fails (the database still checks when they publish).
 */
export async function oneAtATime(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string, orgId: string, type: string) {
  const { data: reason, error } = await supabase.rpc("org_can_publish", { p_event: eventId });
  if (error || typeof reason !== "string" || !reason.includes("at a time")) return null;
  const pkg = /^Your (.+?) (?:package|plan) publishes one/.exec(reason)?.[1] ?? null;
  const { data } = await supabase
    .from("events")
    .select("id, name, ends_on, timezone")
    .eq("organization_id", orgId)
    .eq("event_type", type)
    .eq("status", "published")
    .neq("id", eventId)
    .order("starts_on");
  const other = (data ?? []).find((e) => e.ends_on >= utcToZonedDate(new Date().toISOString(), e.timezone));
  if (!other) return null;
  return { reason, pkg, other: { id: other.id as string, name: other.name as string, endsOn: other.ends_on as string } };
}

/** The room from the account's most recent other conference, with that conference's name ("From Winter conferences"). */
export async function lastRoomFrom(supabase: Awaited<ReturnType<typeof createClient>>, orgId: string, eventId: string) {
  const { data: others } = await supabase
    .from("events")
    .select("id, name")
    .eq("organization_id", orgId)
    .in("event_type", ["conference", "meeting"])
    .neq("id", eventId);
  if (!others?.length) return null;
  const { data } = await supabase
    .from("conference_settings")
    .select("room, event_id")
    .in("event_id", others.map((e) => e.id))
    .not("room", "is", null)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data?.room) return null;
  return { room: data.room as string, from: (others.find((e) => e.id === data.event_id)?.name as string | undefined) ?? null };
}

/** Each booked meeting's person, day, and start, in the event's time zone (to name any new times leave out). */
export async function bookedTimes(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string, tz: string): Promise<BookedTime[]> {
  const { data } = await supabase
    .from("conference_bookings")
    .select("id, starts_at, child_name, parents")
    .eq("event_id", eventId)
    .gte("starts_at", new Date().toISOString())
    .order("starts_at");
  return ((data ?? []) as { id: string; starts_at: string; child_name: string | null; parents: { name: string }[] }[]).map((b) => ({
    id: b.id,
    who: b.child_name || b.parents[0]?.name || "Someone",
    date: utcToZonedDate(b.starts_at, tz),
    time: utcToZonedTime(b.starts_at, tz),
  }));
}
