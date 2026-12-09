import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui";
import { isPlacesConfigured } from "@/lib/places";
import { saveMeetingPlace } from "../actions";
import { MeetingPlaceForm } from "../conference-forms";
import { ConferencePlaceForm } from "../conference-steps";
import { lastRoom, lastRoomFrom, loadMeetingSetup } from "../load";
import { ConferenceStepPage, StepPage } from "../step-page";

export const metadata: Metadata = { title: "Where you'll meet" };

/** Setup step 3: in person (the place and room), video (one link), phone calls, or any mix. */
export default async function MeetingPlaceStep({ params }: PageProps<"/dashboard/events/[eventId]/conferences/place">) {
  const { eventId } = await params;
  const s = await loadMeetingSetup(eventId);
  // Parent-teacher conferences: the same step page before and after publishing (spec 2026-12-08-conference-setup.md).
  // Once published, or with families booked, it saves all or nothing with Save, and emails nobody, as today.
  if (!s.meeting) {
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
  if (s.published || s.booked > 0) redirect(`${s.base}?tab=place`);
  return (
    <StepPage
      eventId={eventId}
      eventName={s.event.name}
      title="Where you'll meet"
      intro="In person, on video, by phone, or any mix."
    >
      <Card>
        <MeetingPlaceForm
          action={saveMeetingPlace.bind(null, eventId)}
          initial={s.settings}
          hours={s.hours}
          venue={{ name: s.event.venue_name, address: s.event.venue_address, placeId: s.event.venue_place_id, lat: s.event.venue_lat, lng: s.event.venue_lng }}
          venueSearchEnabled={isPlacesConfigured}
          timezone={s.tz}
          meeting={s.meeting}
          lastRoom={s.settings.room ? null : await lastRoom(s.supabase, s.event.organization_id, eventId)}
          saved={!s.placeTodo}
          autosave={{
            next: s.weekly
              ? { href: `${s.base}/options`, label: "Next up: More options" }
              : // One day: no More options step, so straight on to Publish (owner, 2026-11-09).
                { href: `/dashboard/events/${eventId}#publish`, label: "Next up: Publish" },
          }}
        />
      </Card>
    </StepPage>
  );
}
