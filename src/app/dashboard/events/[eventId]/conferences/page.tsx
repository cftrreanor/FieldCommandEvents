import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { placeMissing } from "@/lib/conferences";
import { loadMeetingSetup } from "./load";

export const metadata: Metadata = { title: "Setup" };

/**
 * The old Conference and Meeting setup address. Conferences and meetings set up on their step pages now (specs
 * 2026-12-08-conference-setup.md and 2026-12-10-meetings-setup.md), so this only sends people on: a draft to the step
 * still to do, a published event to its page, and an unpublished one with people booked to Meeting times.
 */
export default async function ConferencesPage({ params, searchParams }: PageProps<"/dashboard/events/[eventId]/conferences">) {
  const { eventId } = await params;
  const { copy } = await searchParams;
  const s = await loadMeetingSetup(eventId);
  if (s.published || s.booked > 0) {
    redirect(copy === "failed" ? `${s.base}/times?copy=failed` : s.published ? `/dashboard/events/${eventId}` : `${s.base}/times`);
  }
  redirect(!s.timesDone ? `${s.base}/times` : placeMissing(s.saved, s.event.venue_address, s.event.event_type) ? `${s.base}/place` : `/dashboard/events/${eventId}#publish`);
}
