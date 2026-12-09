import type { ReactNode } from "react";
import { isPlacesConfigured } from "@/lib/places";
import { utcToZonedTime } from "@/lib/time";
import { VolunteerDetails } from "./volunteer-details";

type EventRow = {
  id: string;
  name: string;
  timezone: string;
  starts_on: string;
  ends_on: string;
  window_start: string | null;
  window_end: string | null;
  venue_name: string | null;
  venue_address: string | null;
  venue_place_id: string | null;
  venue_lat: number | null;
  venue_lng: number | null;
  public_notes: string | null;
  uses_shifts?: boolean | null;
  uses_items?: boolean | null;
};

/**
 * A volunteer event's step 1, before it exists (/dashboard/events/new?type=volunteer) and as a draft's Details
 * step: the title, then the form that saves itself from a name and a date.
 */
export function VolunteerStepOne({
  organizationId,
  event,
  timezone,
  day,
  limit,
  more,
  copy,
  from,
  copiedLine,
  children,
}: {
  organizationId: string;
  /** The draft, once there is one. */
  event: EventRow | null;
  /** A new event's time zone (the account's). */
  timezone: string;
  /** A new event's date, kept from before (?on=). */
  day?: string;
  limit?: ReactNode;
  more?: ReactNode;
  copy?: ReactNode;
  /** A copy's source event name, while its answer is still the copied one. */
  from?: string | null;
  /** A copy not yet published: where it came from and where its shifts moved. */
  copiedLine?: string;
  /** Under the title (a new event's "Change the kind of event"). */
  children?: ReactNode;
}) {
  const tz = event?.timezone ?? timezone;
  const clock = (iso: string | null) => (iso ? utcToZonedTime(iso, tz).slice(0, 5) : "");
  return (
    <div className="flex min-h-[calc(100dvh-9rem)] flex-col" data-sp1>
      <h1 className="text-3xl font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl">Volunteer event details</h1>
      <p className="mt-1 text-sm text-muted">
        Boxes marked * are required
        {children && (
          <>
            {" "}
            · <span className="whitespace-nowrap">{children}</span>
          </>
        )}
      </p>
      <div className="mt-2 flex flex-1 flex-col sm:mt-3">
        <VolunteerDetails
          organizationId={organizationId}
          eventId={event?.id ?? null}
          placesOn={isPlacesConfigured}
          limit={limit}
          more={more}
          copy={copy}
          from={from}
          copiedLine={copiedLine}
          needs={{ shifts: event?.uses_shifts === true, items: event?.uses_items === true }}
          initial={{
            name: event?.name ?? "",
            startsOn: event?.starts_on ?? day ?? "",
            endsOn: event?.ends_on ?? day ?? "",
            startTime: clock(event?.window_start ?? null),
            endTime: clock(event?.window_end ?? null),
            timezone: tz,
            venueName: event?.venue_name ?? "",
            venueAddress: event?.venue_address ?? "",
            venuePlaceId: event?.venue_place_id ?? "",
            venueLat: event?.venue_lat ?? null,
            venueLng: event?.venue_lng ?? null,
            description: event?.public_notes ?? "",
          }}
        />
      </div>
    </div>
  );
}
