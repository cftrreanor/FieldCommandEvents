import "server-only";
import { createAdminClient } from "@/lib/supabase/server";

// Each booking's own video link (video_meetings, 20270311000000), read for the family's page and every email. Kept
// apart from lib/video-links so the booking emails can read it without importing their own callers.

export type OwnLink = { link: string | null; passcode: string | null };

/** The bookings' own links, by booking id. A booking with a row but no link yet maps to { link: null }. */
export async function ownLinksFor(bookingIds: string[]): Promise<Map<string, OwnLink>> {
  const map = new Map<string, OwnLink>();
  if (!bookingIds.length) return map;
  const { data, error } = await createAdminClient().from("video_meetings").select("booking_id, join_url, passcode").in("booking_id", bookingIds);
  // Before the 20270311000000 update there's no table: nobody has their own link.
  if (error) return map;
  for (const r of data ?? []) if (r.booking_id) map.set(r.booking_id, { link: r.join_url ?? null, passcode: r.passcode ?? null });
  return map;
}

