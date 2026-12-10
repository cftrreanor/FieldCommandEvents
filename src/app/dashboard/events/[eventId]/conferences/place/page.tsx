import type { Metadata } from "next";
import { isPlacesConfigured } from "@/lib/places";
import { saveMeetingPlace } from "../actions";
import { ConferencePlaceForm } from "../conference-steps";
import { bookedTimes, lastRoomFrom, loadMeetingSetup } from "../load";
import { ConferenceStepPage } from "../step-page";

export const metadata: Metadata = { title: "Where you'll meet" };

/**
 * Setup step 3: in person (the place and room), video (one link), phone calls, or any mix. Conferences and meetings
 * (specs 2026-12-08 and 2026-12-10): the same step page before and after publishing. Once published, or with people
 * booked, it saves all or nothing with Save, and emails nobody, as before (issue 418).
 */
export default async function MeetingPlaceStep({ params }: PageProps<"/dashboard/events/[eventId]/conferences/place">) {
  const { eventId } = await params;
  const s = await loadMeetingSetup(eventId);
  const live = s.published || s.booked > 0;
  const last = s.settings.room ? null : await lastRoomFrom(s.supabase, s.event.organization_id, eventId);
  return (
    <ConferenceStepPage eventId={eventId} title="Where you'll meet" back={s.published ? { href: `/dashboard/events/${eventId}`, label: s.event.name } : undefined}>
      <ConferencePlaceForm
        action={saveMeetingPlace.bind(null, eventId)}
        initial={s.settings}
        hours={s.hours}
        venue={{ name: s.event.venue_name, address: s.event.venue_address, placeId: s.event.venue_place_id, lat: s.event.venue_lat, lng: s.event.venue_lng }}
        venueSearchEnabled={isPlacesConfigured}
        timezone={s.tz}
        lastRoom={last?.room ?? null}
        lastRoomFrom={last?.from ?? null}
        saved={!s.placeTodo}
        // People with an upcoming booking: who a change of place would reach (spec 2026-12-10, M3 interpretations).
        booked={live ? (await bookedTimes(s.supabase, eventId, s.tz)).length : 0}
        meetingsHref={`${s.base}/meetings`}
        kind={s.meeting ? "meeting" : "conference"}
        draft={
          live
            ? undefined
            : {
                next: s.weekly ? { href: `${s.base}/options`, label: "More options" } : { href: `/dashboard/events/${eventId}#publish`, label: "Publish" },
              }
        }
      />
    </ConferenceStepPage>
  );
}
