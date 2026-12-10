import type { Metadata } from "next";
import { zoneName } from "@/lib/time";
import { copyAsWeekly, saveMeetingTimes } from "../actions";
import { ConferenceTimesForm } from "../conference-steps";
import { bookedTimes, loadMeetingSetup } from "../load";
import { ConferenceStepPage } from "../step-page";

export const metadata: Metadata = { title: "Meeting times" };

/**
 * Setup step 2: the day and hours, and how long each meeting is. Conferences and meetings (specs 2026-12-08 and
 * 2026-12-10): the same step page before and after publishing. A draft nobody has booked saves itself; once published,
 * or with people booked, changes wait for Save, as the old Meeting setup tab did.
 */
export default async function MeetingTimesStep({ params, searchParams }: PageProps<"/dashboard/events/[eventId]/conferences/times">) {
  const { eventId } = await params;
  const s = await loadMeetingSetup(eventId);
  const live = s.published || s.booked > 0;
  const { copy } = await searchParams;
  return (
    <ConferenceStepPage eventId={eventId} title="Meeting times" back={s.published ? { href: `/dashboard/events/${eventId}`, label: s.event.name } : undefined}>
      {copy === "failed" && (
        <p role="status" className="mb-3 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm">
          We couldn&apos;t make a weekly copy. Making a new event takes the account&apos;s Account Host or a co-host on the account. Ask them to make it.
        </p>
      )}
      <ConferenceTimesForm
        action={saveMeetingTimes.bind(null, eventId)}
        initial={s.settings}
        date={s.event.starts_on}
        endDate={s.event.ends_on}
        start={s.start}
        end={s.end}
        booked={s.booked}
        upcoming={s.upcoming}
        weeklyIncluded={s.plan?.weekly_hours ?? true}
        planName={s.plan?.active_name ?? null}
        zone={zoneName(s.tz)}
        draft={live ? undefined : { next: { href: `${s.base}/place`, label: "Where you'll meet" }, optionsHref: `${s.base}/options` }}
        copyAction={live ? copyAsWeekly.bind(null, eventId) : undefined}
        bookedTimes={live ? await bookedTimes(s.supabase, eventId, s.tz) : undefined}
        kind={s.meeting ? "meeting" : "conference"}
      />
    </ConferenceStepPage>
  );
}
