import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import type { VideoProvider } from "@/lib/video-accounts";

// What the organizer's pages show about each booking's own video meeting (docs/design-specs/2026-12-20-video-links.md,
// slice 3). Read with the server's access: video_meetings and video_connections are server-only, so callers check
// first that the signed-in person runs the event.

export type BookingVideo = { state: string; join_url: string | null; passcode: string | null; owner_user: string; tries: number };

export type EventVideo = {
  byBooking: Map<string, BookingVideo>;
  /** The account that makes this event's meetings: connected, needs reconnecting (since when), or gone. */
  connection: { status: "connected" | "broken" | "missing"; brokenAt: string | null };
  ownerName: string | null;
};

export async function loadEventVideo(eventId: string, provider: VideoProvider, owner: string | null): Promise<EventVideo> {
  const admin = createAdminClient();
  const [{ data: rows }, { data: conn }, { data: profile }] = await Promise.all([
    admin.from("video_meetings").select("booking_id, state, join_url, passcode, owner_user, tries").eq("event_id", eventId).not("booking_id", "is", null),
    owner
      ? admin.from("video_connections").select("status, broken_at").eq("user_id", owner).eq("provider", provider).maybeSingle()
      : Promise.resolve({ data: null }),
    owner ? admin.from("profiles").select("full_name").eq("id", owner).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return {
    byBooking: new Map(((rows ?? []) as (BookingVideo & { booking_id: string })[]).map((r) => [r.booking_id, r])),
    connection: {
      status: !conn ? "missing" : conn.status === "connected" ? "connected" : "broken",
      brokenAt: (conn?.broken_at as string | null) ?? null,
    },
    ownerName: (profile?.full_name as string | null)?.trim() || null,
  };
}

/** The signed-in person's connections that need reconnecting, with how many upcoming bookings wait on each (My events). */
export async function myBrokenVideo(userId: string) {
  const admin = createAdminClient();
  const { data: broken } = await admin.from("video_connections").select("provider, broken_at").eq("user_id", userId).neq("status", "connected");
  const out: { provider: VideoProvider; brokenAt: string | null; waiting: number; events: string[] }[] = [];
  for (const c of (broken ?? []) as { provider: VideoProvider; broken_at: string | null }[]) {
    const { data: rows } = await admin
      .from("video_meetings")
      .select("event_id")
      .eq("owner_user", userId)
      .eq("provider", c.provider)
      .not("booking_id", "is", null)
      .is("join_url", null)
      .gt("target_start", new Date().toISOString());
    const eventIds = [...new Set((rows ?? []).map((r) => r.event_id as string))];
    const { data: events } = eventIds.length ? await admin.from("events").select("name").in("id", eventIds) : { data: [] };
    out.push({ provider: c.provider, brokenAt: c.broken_at, waiting: rows?.length ?? 0, events: (events ?? []).map((e) => e.name as string) });
  }
  return out;
}
