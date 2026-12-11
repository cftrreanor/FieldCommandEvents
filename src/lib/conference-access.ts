import "server-only";
import { isSchemaError } from "@/lib/schema-check";
import type { createClient } from "@/lib/supabase/server";

// Who reads conference and meeting bookings: everyone who runs the event, the
// account's Hosts and the event's Co-hosts (is_conference_teacher is
// is_event_admin since 20261228000000_reschedule_meetings.sql). Anyone else on
// the event sees how many times are booked, not who. Booking emails, with names,
// also go to the people chosen to notify (notify-recipients.ts).

type Client = Awaited<ReturnType<typeof createClient>>;

/** Whether the signed-in person may read this event's bookings (a Host or Co-host). Before the update is run, every host is. */
export async function isConferenceTeacher(supabase: Client, eventId: string) {
  const { data, error } = await supabase.rpc("is_conference_teacher", { ev: eventId });
  if (error) return isSchemaError(error);
  return Boolean(data);
}

/** How many times are booked, for anyone who runs the event. */
export async function conferenceBookedCount(supabase: Client, eventId: string) {
  const { data, error } = await supabase.rpc("conference_booked_count", { ev: eventId });
  if (!error) return (data as number | null) ?? 0;
  if (!isSchemaError(error)) return 0;
  const { count } = await supabase.from("conference_bookings").select("id", { count: "exact", head: true }).eq("event_id", eventId);
  return count ?? 0;
}

/**
 * How many booked meetings are still to come: the number the setup steps say ("The 4 people who booked…"), the same
 * count as Where you'll meet's list (load.ts bookedTimes). Read as the teacher reads Your meetings, so it agrees with it.
 */
export async function upcomingBookedCount(supabase: Client, eventId: string) {
  const { count } = await supabase
    .from("conference_bookings")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .gte("starts_at", new Date().toISOString());
  return count ?? 0;
}
