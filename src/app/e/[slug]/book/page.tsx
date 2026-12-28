import { signupPreview } from "@/lib/signup-preview";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { EventHeaderBar } from "@/components/event-brand";
import { Card } from "@/components/ui";
import { formatDuration } from "@/lib/schedule";
import { missing } from "@/lib/schema-check";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { boothCaller } from "@/lib/booth-server";
import { meetingStarts, modesLabel, modesOf, weeklySummary } from "@/lib/conferences";
import { formatDate, formatTime, formatTimeRange, utcToZonedDate, utcToZonedTime, zonedToUtc, zoneName } from "@/lib/time";
import { bookingWords } from "@/lib/event-types";
import { bookConference } from "./actions";
import { BookingForm } from "./booking-form";
import { loadConference } from "./data";
import { InfoLink } from "@/components/info-link";
import { TrustLine } from "@/components/trust-line";
import { bookingKeptLine, bookingWhoSees } from "@/lib/trust";

type Params = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const conf = await loadConference({ slug });
  return { title: conf ? `Book a time: ${conf.event.name}` : "Book a time", ...(await signupPreview(slug)) };
}

/** Families book a parent-teacher conference, or anyone books a meeting: only open times are shown. */
export default async function BookConferencePage({ params, searchParams }: Params) {
  const { slug } = await params;
  const { canceled } = await searchParams;
  const conf = await loadConference({ slug });
  if (!conf) {
    const supabase = await createClient();
    const { data } = await supabase.from("events").select("id").eq("slug", slug).maybeSingle();
    if (data) redirect(`/e/${slug}`);
    missing();
  }
  const { event, settings, teacher, askChild } = conf;
  const published = event.status === "published";
  const { data: org } = await createAdminClient().from("organizations").select("name").eq("id", event.organization_id).maybeSingle();
  const group = org?.name?.trim() || null;
  const words = bookingWords(event.event_type);
  const whoSees = bookingWhoSees(teacher.name, group, teacher.shared);
  const supabase = await createClient();
  // A draft is only previewed by the teacher (who can read it), like any event page.
  if (!published && !(await supabase.from("events").select("id").eq("id", event.id).maybeSingle()).data) missing();
  const { data: open } = published ? await supabase.rpc("conference_open_times", { p_slug: slug }) : { data: [] };
  // A one-day draft, previewed by its organizer: its times as they'll be offered (decisions 2026-11-08).
  const previewTimes =
    !published && settings.schedule !== "weekly" && settings.times_saved_at
      ? meetingStarts(utcToZonedTime(event.window_start, event.timezone), utcToZonedTime(event.window_end, event.timezone), settings).map((t) => ({
          starts_at: zonedToUtc(event.starts_on, t, event.timezone).toISOString(),
        }))
      : [];
  const times = ((published ? (open ?? []) : previewTimes) as { starts_at: string }[]).map((t) => {
    const day = utcToZonedDate(t.starts_at, event.timezone);
    return { value: t.starts_at, label: formatTime(t.starts_at, event.timezone), day, dayLabel: formatDate(day, { year: undefined }) };
  });
  // From a prize page at our convention booth: their name and email are filled in.
  const caller = published ? await boothCaller() : null;
  const weekly = settings.schedule === "weekly";
  const school = [event.venue_name, event.venue_address].filter(Boolean).join(", ");
  // Where to meet: with one way, its details; with more, the family picks below.
  const place = [settings.room, school].filter(Boolean).join(", ");
  const modes = modesOf(settings);
  const only: Record<string, string> = {
    in_person: place ? `In person: ${place}` : "In person",
    video: "Video. You'll get the details when you book.",
    phone: `Phone call. ${teacher.name} calls you at the number you give.`,
  };
  // No "you choose below": after booking, or when every time is booked, there's nothing below to choose.
  const ways = modes.length > 1 ? (modesLabel(modes) ?? "") : (only[modes[0]] ?? "");
  const summary: [string, ReactNode][] = [
    [
      "When",
      weekly ? (
        <>
          Every week: {weeklySummary(settings.weekly_hours)}
          <span className="block text-muted">Through {formatDate(event.ends_on, { year: undefined })}</span>
        </>
      ) : (
        `${formatDate(event.starts_on)} · ${formatTimeRange(event.window_start, event.window_end, event.timezone)}`
      ),
    ],
    ["Meetings", `${formatDuration(settings.meeting_minutes)} each`],
    ["How you'll meet", ways],
  ];

  return (
    <>
      <EventHeaderBar slug={slug} />
      {/* Once booked, the event's hours step aside so the person's own time leads (decisions 2026-11-08). */}
      {/* Booked: "You're booked" and the time are the first big text, so the label goes and the title shrinks. */}
      {/* 16 px under the header bar on phones (spacing standard 2026-12-09). */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-4 sm:py-8 [&:has([data-booked])_[data-event-summary]]:hidden [&:has([data-booked])_[data-booking-kicker]]:hidden [&:has([data-booked])_h1]:text-xl [&:has([data-booked])_h1]:font-semibold">
        <header>
          <p data-booking-kicker className="text-sm font-medium text-muted">{words.child ? "Parent-teacher conference" : "Book a meeting"}</p>
          <h1 className="mt-1 text-3xl font-medium leading-tight tracking-tight sm:text-5xl">{event.name}</h1>
          {/* Who's behind it: the person, then their group (trust signals, 2026-12-17). */}
          <p className="mt-1 text-lg font-medium">with {teacher.name}</p>
          <TrustLine organizer={group ?? teacher.name} />
          <dl data-event-summary className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-border pt-3 sm:mt-4 sm:pt-4">
            {summary.map(([term, value]) => (
              <div key={term} className="contents">
                <dt className="text-sm font-semibold text-muted sm:text-base">{term}</dt>
                <dd className="text-sm sm:text-base">{value}</dd>
              </div>
            ))}
          </dl>
          {event.public_notes && <p className="mt-3 leading-7 sm:mt-4">{event.public_notes}</p>}
        </header>

        {canceled === "1" && (
          <Card className="mt-4 bg-brand-soft sm:mt-6" role="status">
            <p className="font-medium">Your {words.child ? "conference" : "meeting"} was canceled. You can book another time below.</p>
          </Card>
        )}

        <div className="mt-6 sm:mt-8">
          {published ? (
            <BookingForm
              action={bookConference.bind(null, event.id)}
              times={times}
              modes={modes}
              teacher={teacher.name}
              place={place}
              zone={zoneName(event.timezone)}
              askChild={askChild}
              calendar={weekly}
              meeting={!words.child}
              person={caller}
              // Only an email the organizer chose to show, and not once it's over (decisions 2026-11-08).
              contact={times.length || utcToZonedDate(new Date().toISOString(), event.timezone) > event.ends_on ? null : (settings.contact_email ?? null)}
              // At the form's end, above the pinned Book bar, and under "You're booked". Nothing to say about a
              // booking when there's none to make (the form leaves it out when every time is booked).
              privacy={
                <p className="text-sm text-muted">
                  {bookingKeptLine({ endsOn: event.ends_on, weekly, conference: words.child })} <InfoLink slug={slug} role="booking" />
                </p>
              }
              whoSees={whoSees}
            />
          ) : times.length ? (
            <BookingForm
              action={bookConference.bind(null, event.id)}
              times={times}
              modes={modes}
              teacher={teacher.name}
              place={place}
              zone={zoneName(event.timezone)}
              askChild={askChild}
              calendar={weekly}
              meeting={!words.child}
              whoSees={whoSees}
              preview
            />
          ) : (
            <Card>
              <p className="font-medium">Preview: booking opens when {teacher.name} publishes these {words.event}.</p>
            </Card>
          )}
        </div>
      </main>
    </>
  );
}
