import type { Metadata } from "next";
import { EventHeaderBar } from "@/components/event-brand";
import { Card } from "@/components/ui";
import { tagBoothCall } from "@/lib/booth-server";
import { meetingPlace, meetingWhen } from "@/lib/conference-bookings";
import { isMeeting } from "@/lib/event-types";
import { modesOf } from "@/lib/conferences";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatTime, utcToZonedDate, zoneName } from "@/lib/time";
import { cancelBooking, changeBooking } from "../../actions";
import { loadBooking, loadConference } from "../../data";
import { PrivacyNote } from "../../privacy-note";
import { CancelBookingButton, ChangeBookingForm } from "./manage-forms";

export const metadata: Metadata = { title: "Your booking" };

type Params = { params: Promise<{ slug: string; token: string }> };

/** A family's own page, from the link in their emails: see, change or cancel their conference (or meeting). */
export default async function ManageBookingPage({ params }: Params) {
  const { slug, token } = await params;
  const booking = await loadBooking(token);
  const conf = booking ? await loadConference({ id: booking.event_id }) : null;

  if (!booking || !conf) {
    return (
      <>
        <EventHeaderBar slug={slug} />
        <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-4 sm:py-8">
          <Card>
            <p className="font-medium">This booking was canceled, or the link isn&apos;t complete.</p>
            <a href={`/e/${slug}/book`} className="mt-2 inline-block font-medium text-brand underline underline-offset-4">
              Book a time
            </a>
          </Card>
        </main>
      </>
    );
  }

  // Booked before they opened their prize page at our booth (or the first try failed): it counts now.
  await tagBoothCall(token);

  const { event, settings, teacher } = conf;
  const tz = event.timezone;
  const meeting = isMeeting(event.event_type);
  // From the day-before reminder on, a link that's still missing reads as the reminder said: the organizer sends it (V1).
  const place = meetingPlace(booking, event, settings, teacher, { reminder: new Date(booking.starts_at).getTime() - new Date().getTime() < 36 * 3_600_000 });
  const started = new Date(booking.starts_at) <= new Date();
  const { data: open } = started ? { data: [] } : await (await createClient()).rpc("conference_open_times", { p_slug: event.slug });
  // Weekly hours span many days, so each time says its day.
  const label = (iso: string) =>
    settings.schedule === "weekly" ? `${formatDate(utcToZonedDate(iso, tz), { year: undefined })} · ${formatTime(iso, tz)}` : formatTime(iso, tz);
  const times = ((open ?? []) as { starts_at: string }[]).map((t) => ({ value: t.starts_at, label: label(t.starts_at) }));

  return (
    <>
      <EventHeaderBar slug={event.slug} />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-4 sm:py-8">
        <p className="text-sm font-medium text-muted">
          {meeting ? "Meeting" : "Parent-teacher conference"} with {teacher.name}
        </p>
        <h1 className="mt-1 text-4xl font-medium tracking-tight sm:text-5xl">{booking.child_name ?? (meeting ? "Your meeting" : "Your conference")}</h1>

        <Card className="mt-2 space-y-3 sm:mt-3 sm:space-y-4">
          <div>
            <p className="text-sm font-semibold text-muted">When</p>
            <p className="text-lg font-medium">{meetingWhen(booking.starts_at, settings.meeting_minutes, tz)}</p>
          </div>
          <div>
            <p className="text-sm font-semibold text-muted">{place.title}</p>
            {place.lines.map((l) => (
              <p key={l}>
                {l}
              </p>
            ))}
            {place.passcode && (
              <p>
                Passcode: <strong>{place.passcode}</strong>
              </p>
            )}
            {place.link && (
              <a
                href={place.link}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex min-h-11 items-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover"
              >
                {place.joinLabel ?? "Join the meeting"}
              </a>
            )}
          </div>
          <div>
            <p className="text-sm font-semibold text-muted">Coming</p>
            <p>{booking.parents.map((p) => p.name).join(", ")}</p>
          </div>
          {booking.note && (
            <div>
              <p className="text-sm font-semibold text-muted">Your note</p>
              <p className="whitespace-pre-line">{booking.note}</p>
            </div>
          )}
        </Card>

        {started ? (
          <p className="mt-6 text-muted sm:mt-8">This meeting has started or passed, so it can&apos;t be changed here.</p>
        ) : (
          <>
            <section className="mt-6 sm:mt-8" aria-labelledby="change-heading">
              <h2 id="change-heading" className="text-xl leading-tight font-semibold">
                Change your time
              </h2>
              <p className="mt-1 text-sm text-muted">
                Only open times are listed. All times are {zoneName(tz)}. Everyone on this booking gets an updated invite.
              </p>
              <div className="mt-2 sm:mt-3">
                <ChangeBookingForm
                  action={changeBooking.bind(null, token)}
                  current={{ value: booking.starts_at, label: label(booking.starts_at) }}
                  times={times}
                  mode={booking.meeting_mode}
                  modes={modesOf(settings)}
                  teacher={meeting ? teacher.name : undefined}
                />
              </div>
            </section>
            <section className="mt-4 border-t border-border pt-4 sm:mt-6 sm:pt-6" aria-labelledby="cancel-heading">
              <h2 id="cancel-heading" className="text-xl leading-tight font-semibold">
                Can&apos;t make it?
              </h2>
              <p className="mt-1 mb-3 text-sm text-muted sm:mb-4">Canceling frees your time for {meeting ? "someone else" : "another family"}.</p>
              <CancelBookingButton action={cancelBooking.bind(null, token)} child={booking.child_name} meeting={meeting} />
            </section>
          </>
        )}
        <div className="mt-6 sm:mt-8">
          <PrivacyNote teacher={teacher.name} weekly={settings.schedule === "weekly" || meeting} askChild={Boolean(booking.child_name)} shared={teacher.shared} />
        </div>
      </main>
    </>
  );
}
