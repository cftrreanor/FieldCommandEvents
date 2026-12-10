import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { saveDaysOff, saveMeetingContact, saveMeetingTimes } from "../actions";
import { ConferenceOptions } from "../conference-steps";
import { loadMeetingSetup } from "../load";
import { ConferenceStepPage } from "../step-page";

export const metadata: Metadata = { title: "More options" };

/**
 * Setup step 4, optional: the extras (decisions 2026-11-07 and 2026-11-08), for conferences and meetings (specs
 * 2026-12-08 and 2026-12-10). A draft with weekly hours: days off, how far ahead people book, and the contact email,
 * each saving itself under one bar. A one-day draft has no More options (its contact email is on Publish, owner
 * 2026-11-09). Published (or booked): today's Days off (Save) and contact email (saves itself); the booking window
 * saves with Meeting times.
 */
export default async function MeetingOptionsStep({ params }: PageProps<"/dashboard/events/[eventId]/conferences/options">) {
  const { eventId } = await params;
  const s = await loadMeetingSetup(eventId);
  const live = s.published || s.booked > 0;
  if (!live && !s.weekly) redirect(`/dashboard/events/${eventId}#publish`);
  return (
    <ConferenceStepPage eventId={eventId} title="More options" back={s.published ? { href: `/dashboard/events/${eventId}`, label: s.event.name } : undefined}>
      <ConferenceOptions
        daysOff={saveDaysOff.bind(null, eventId)}
        times={saveMeetingTimes.bind(null, eventId)}
        contact={saveMeetingContact.bind(null, eventId)}
        initial={s.settings}
        closedDates={s.settings.closed_dates}
        contactEmail={s.settings.contact_email ?? null}
        next={{ href: `/dashboard/events/${eventId}#publish`, label: "Publish" }}
        live={live}
        weekly={s.weekly}
        kind={s.meeting ? "meeting" : "conference"}
      />
    </ConferenceStepPage>
  );
}
