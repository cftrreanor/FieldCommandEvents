import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui";
import { zoneName } from "@/lib/time";
import { copyAsWeekly, saveMeetingTimes } from "../actions";
import { MeetingTimesForm } from "../conference-forms";
import { ConferenceTimesForm } from "../conference-steps";
import { bookedTimes, loadMeetingSetup } from "../load";
import { ConferenceStepPage, StepPage } from "../step-page";

export const metadata: Metadata = { title: "Meeting times" };

/** Setup step 2: the day and hours, and how long each meeting is. Saves itself (nobody has booked yet). */
export default async function MeetingTimesStep({ params, searchParams }: PageProps<"/dashboard/events/[eventId]/conferences/times">) {
  const { eventId } = await params;
  const s = await loadMeetingSetup(eventId);
  // Parent-teacher conferences (spec 2026-12-08-conference-setup.md): the same step page before and after publishing.
  // Once published, or with families booked, it does what today's Meeting setup tab did: changes wait for Save.
  if (!s.meeting) {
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
          weeklyIncluded={s.plan?.weekly_hours ?? true}
          planName={s.plan?.active_name ?? null}
          zone={zoneName(s.tz)}
          draft={live ? undefined : { next: { href: `${s.base}/place`, label: "Where you'll meet" }, optionsHref: `${s.base}/options` }}
          copyAction={live ? copyAsWeekly.bind(null, eventId) : undefined}
          bookedTimes={live ? await bookedTimes(s.supabase, eventId, s.tz) : undefined}
        />
      </ConferenceStepPage>
    );
  }
  // Once published, people may have booked: changes wait for Save, on Meeting setup.
  // Published, or unpublished with people still booked: changes wait for Save, on Meeting setup.
  if (s.published || s.booked > 0) redirect(`${s.base}?tab=times`);
  return (
    <StepPage
      eventId={eventId}
      eventName={s.event.name}
      title="Meeting times"
      intro={`The day and hours you're free, how long each meeting is, and any breaks. Your hours are cut into times ${s.meeting ? "people" : "families"} can book. All times are ${zoneName(s.tz)}.`}
    >
      <Card>
        <MeetingTimesForm
          action={saveMeetingTimes.bind(null, eventId)}
          initial={s.settings}
          date={s.event.starts_on}
          endDate={s.event.ends_on}
          start={s.start}
          end={s.end}
          booked={s.booked}
          weeklyIncluded={s.plan?.weekly_hours ?? true}
          planName={s.plan?.active_name ?? null}
          meeting={s.meeting}
          part="basics"
          autosave={{ next: { href: `${s.base}/place`, label: "Next up: Where you'll meet" } }}
        />
      </Card>
    </StepPage>
  );
}
