import { PublishPay, type PlanBlock } from "@/components/publish-pay";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui";
import { SetupBar } from "@/components/setup-parts";
import { VolunteerCopyButton } from "@/components/volunteer-copy-button";
import { brand } from "@/lib/brand";
import { asksChildName, loadConferenceSettings } from "@/lib/conference-settings";
import { meetingStarts, meetingSummary, modesLabel, modesOf, weeklyMeetingCount, weeklySummary, type ConferenceSettings } from "@/lib/conferences";
import { getOrigin } from "@/lib/data";
import { conferenceBookedCount, upcomingBookedCount } from "@/lib/conference-access";
import { eventTypeLabel } from "@/lib/event-types";
import { isSchemaError, missing } from "@/lib/schema-check";
import { loadSetupFacts } from "@/lib/setup-facts";
import type { createClient } from "@/lib/supabase/server";
import { formatDate, utcToZonedTime, zoneName } from "@/lib/time";
import { bookingState, dayNoYear, meetingsLine, sharedWeeklyHours, shortDay, todayCard, todayIn, type CardBooking } from "@/lib/today-card";
import { publishAndOpen } from "../../actions";
import { ActionButton } from "./forms";
import { Info } from "./volunteer-publish-parts";
import { saveMeetingContact } from "./conferences/actions";
import { GatedPublishBar, PublishContactEmail, PublishGate, type SetupKind } from "./conferences/conference-steps";
import { setupWords } from "@/lib/kind-words";
import { oneAtATime } from "./conferences/load";
import { BookingQr, PublishedArrival, TodayCardView } from "./conference-home";

type Supabase = Awaited<ReturnType<typeof createClient>>;
export type ConferenceEvent = {
  id: string;
  organization_id: string;
  slug: string;
  name: string;
  event_type: string;
  timezone: string;
  starts_on: string;
  ends_on: string;
  window_start: string | null;
  window_end: string | null;
  venue_name: string | null;
  venue_address: string | null;
};

// Copies of setup-parts' classes: a server component can't read a client module's strings.
const FILLED = "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover";
const OUTLINE =
  "inline-flex min-h-11 items-center justify-center rounded-md border-[1.5px] border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";
const CARD = "rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6";
const AMBER = "rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm";
const CALM = "rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm";
// R14: the Unpublished note is neutral (the published note is green), with its warning inside it.
const NEUTRAL = "rounded-lg border border-border bg-background px-4 py-3 text-sm";
const CARD_TITLE = "text-lg leading-tight font-semibold";
const PLAIN_LINK = "inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground";
const ROW = "flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-brand-soft";

const day = (d: string) => formatDate(d, { year: undefined });

/** "Wed, Jan 20", or a weekly range "Mon, Jan 4 – Wed, May 26, 2027"; the year shows when it isn't this year (round 3 polish). */
function dates(e: Pick<ConferenceEvent, "starts_on" | "ends_on">, today: string) {
  if (e.starts_on === e.ends_on) return shortDay(e.starts_on, today);
  const sameYear = e.starts_on.slice(0, 4) === e.ends_on.slice(0, 4);
  return `${sameYear ? day(e.starts_on) : formatDate(e.starts_on)} – ${shortDay(e.ends_on, today)}`;
}

/**
 * The line under the name, led by the kind of event (spec 2.1, 3.4): "Meetings · Wed, Jan 20 · Cedar Ridge High", or
 * "Meetings · Day and hours not set yet" before the times are saved (never a draft's placeholder hours).
 */
function sub(e: ConferenceEvent, timesSaved: boolean, place: boolean, today: string) {
  return [eventTypeLabel(e.event_type), timesSaved ? dates(e, today) : "Day and hours not set yet", place && timesSaved ? e.venue_name || e.venue_address : null].filter(Boolean).join(" · ");
}

/** "10 times · 3:00 PM – 6:45 PM · Thu, Feb 11", or the weekly hours, from today's saved settings. */
function summary(e: ConferenceEvent, s: ConferenceSettings | null, dateFirst = false) {
  if (!s) return null;
  if (s.schedule === "weekly") return `${weeklyMeetingCount(s.weekly_hours, s)} times each week · ${weeklySummary(s.weekly_hours)}`;
  if (!e.window_start || !e.window_end) return null;
  const starts = meetingStarts(utcToZonedTime(e.window_start, e.timezone), utcToZonedTime(e.window_end, e.timezone), s);
  const times = meetingSummary(starts, s.meeting_minutes);
  return dateFirst ? `${day(e.starts_on)} · ${times}` : `${times} · ${day(e.starts_on)}`;
}

const Chevron = () => (
  <span aria-hidden className="text-xl text-muted">
    ›
  </span>
);

/** "Your meetings", with one line of counts and an optional "Next" line (S9: no progress bar): the way to the meetings page. */
function MeetingsRow({ eventId, line, next }: { eventId: string; line: string | null; next?: string }) {
  return (
    <Link
      href={`/dashboard/events/${eventId}/conferences/meetings`}
      className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 shadow-card hover:bg-brand-soft"
    >
      <span>
        <span className={`block ${CARD_TITLE}`}>Your meetings</span>
        {line && <span className="block text-sm text-muted tabular-nums">{line}</span>}
        {next && <span className="block text-sm tabular-nums">{next}</span>}
      </span>
      <Chevron />
    </Link>
  );
}

/**
 * A conference or meetings draft's Publish step (specs 2026-12-08 and 2026-12-10, screens 50–59): the first thing
 * missing, the one-at-a-time limit, or the booking page with its optional contact email and what publishing does. The
 * one filled button is in the pinned bar, and publishing does what today's Publish event button does (publishAndOpen).
 * A draft with bookings was published before (only a published event takes bookings): it says it's unpublished.
 */
export async function ConferencePublishStep({ supabase, event }: { supabase: Supabase; event: ConferenceEvent }) {
  const [facts, { saved }, child, limit, everBooked, booked] = await Promise.all([
    loadSetupFacts(event.id),
    loadConferenceSettings(supabase, event.id),
    asksChildName(supabase, event.id),
    oneAtATime(supabase, event.id, event.organization_id, event.event_type),
    conferenceBookedCount(supabase, event.id),
    upcomingBookedCount(supabase, event.id),
  ]);
  const base = `/dashboard/events/${event.id}`;
  const timesMissing = facts?.conferenceTimesMissing ?? null;
  const placeMissing = facts?.conferencePlaceMissing ?? null;
  const kind: SetupKind = event.event_type === "meeting" ? "meeting" : "conference";
  // Any booking at all means it was published once; the note and the bar count only the meetings still to come.
  const unpublished = everBooked > 0;
  const label = unpublished ? "Publish again" : "Publish and open booking";
  // Spec 3.4: every missing step, each a link, with what it needs; the bar's button goes to the first, named for the job
  // (R7: "Add your day and hours", "Choose how you'll meet").
  const noModes = modesOf(saved).length === 0;
  const placeAction = placeMissing ? (noModes ? "Choose how you'll meet" : placeMissing.replace(/\.$/, "")) : null;
  const missingSteps = [
    ...(timesMissing ? [{ step: "Meeting times", need: "Not set yet", href: `${base}/conferences/times`, action: timesMissing.replace(/\.$/, "") }] : []),
    ...(placeAction ? [{ step: "Where you'll meet", need: noModes ? "Not chosen yet" : placeAction, href: `${base}/conferences/place`, action: placeAction }] : []),
  ];
  const first = missingSteps[0] ? { label: missingSteps[0].action, href: missingSteps[0].href } : null;
  return (
    <ConferencePublishView
      event={event}
      saved={saved}
      first={first}
      missing={missingSteps}
      placeMissing={Boolean(placeMissing)}
      planBlock={first ? null : (facts?.planBlock ?? null)}
      limit={limit}
      child={child}
      booked={booked}
      unpublished={unpublished}
      publishButton={
        <ActionButton action={publishAndOpen.bind(null, event.id)} pendingText="Publishing…" className="shrink-0">
          {label}
        </ActionButton>
      }
      contact={<PublishContactEmail action={saveMeetingContact.bind(null, event.id)} initial={saved?.contact_email ?? null} kind={kind} />}
    />
  );
}

/** The Publish step from its facts (also drawn with made-up data for the built check). */
export function ConferencePublishView({
  event,
  saved,
  first,
  missing: missingList,
  placeMissing,
  planBlock,
  limit,
  child,
  booked = 0,
  unpublished = false,
  publishButton,
  contact,
}: {
  event: ConferenceEvent;
  saved: ConferenceSettings | null;
  first: { label: string; href: string } | null;
  /** Every step still missing (spec 3.4), in order; without it, the first one alone. */
  missing?: { step: string; need: string; href: string }[];
  placeMissing: boolean;
  planBlock: PlanBlock | null;
  limit: { pkg: string | null; other: { id: string; name: string; endsOn: string } } | null;
  child: boolean;
  /** Families still booked on an unpublished conference: their meetings stay one tap away (as the old page had). */
  booked?: number;
  /** Was published, then unpublished in Event settings (spec 2026-12-10, M2 panel 2): said in Event settings' words. */
  unpublished?: boolean;
  publishButton: ReactNode;
  contact: ReactNode;
}) {
  const meeting = event.event_type === "meeting";
  const w = setupWords(event.event_type);
  const line = summary(event, saved);
  const modes = modesLabel(modesOf(saved));
  const weekly = saved?.schedule === "weekly";
  const today = todayIn(new Date(), event.timezone);
  const missing = missingList?.length ? missingList : first ? [{ step: first.label, need: "", href: first.href }] : [];

  const bar = first ? (
    <SetupBar
      stack="lines"
      status={{ kind: "held", head: "Not ready yet", sub: `${w.Bookers} can't see it yet`, warn: true }}
      action={
        <Link href={first.href} className={`${FILLED} shrink-0`}>
          {first.label}
        </Link>
      }
    />
  ) : planBlock ? (
    <SetupBar stack="lines" status={{ kind: "held", head: "Can't publish yet", sub: "Your draft is saved" }} />
  ) : unpublished ? (
    <GatedPublishBar status={{ kind: "held", head: "Unpublished", sub: booked ? `${booked} booked` : "Your draft is saved" }} action={publishButton} />
  ) : (
    <GatedPublishBar status={{ kind: "ready", line: "Ready to publish" }} action={publishButton} />
  );

  return (
    // data-sp1: the spacing standard (2026-12-09, SP1): 16 px under the header bar on phones, 12 under the step bar.
    <PublishGate>
    <div className="mx-auto flex min-h-[calc(100dvh-12rem)] max-w-5xl flex-col" data-sp1>
      <h1 className="text-3xl font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{event.name}</h1>
      <p className="mt-1 text-sm text-muted">{sub(event, Boolean(saved?.times_saved_at), !first && !placeMissing, today)}</p>
      <div className="mt-2 mb-4 flex-1 sm:mt-3">
        {unpublished && !first && !planBlock && (
          // Spec 2.6 with R8, R14, and L50: two lines, the rest behind the ⓘ; the warning says what's true today (the daily
          // reminder job sends only for published events, api/cron/daily).
          <div className={`${NEUTRAL} mb-3 sm:mb-4`}>
            <Info
              name="About unpublishing"
              line={
                <>
                  <span className="font-semibold">Unpublished</span> · New bookings are stopped
                </>
              }
            >
              <p>Your booking page is hidden.</p>
              <p>Publish again and the same link works.</p>
            </Info>
            {booked > 0 && (
              <p className="mt-1 text-warning">
                <span aria-hidden>◆ </span>
                The{" "}
                {booked === 1
                  ? `${w.booker} who booked keeps their time and isn't told it's unpublished`
                  : `${booked} ${w.bookers} who booked keep their times and aren't told it's unpublished`}
                . Reminders aren&apos;t sent while it&apos;s unpublished. They&apos;re listed in Your meetings below
              </p>
            )}
          </div>
        )}
        {first ? (
          <div className={`${CARD} space-y-3 sm:space-y-4`}>
            <div className={AMBER} role="status">
              <p className="font-semibold">
                <span aria-hidden className="text-warning">
                  ◆{" "}
                </span>
                {missing.length === 1 ? "1 step before you can publish" : `${missing.length} steps before you can publish`}
              </p>
              {/* L30: each missing step's name links to it; what it needs, muted. */}
              <ul className="mt-1">
                {missing.map((m) => (
                  <li key={m.step}>
                    <Link href={m.href} className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4 dark:text-foreground">
                      {m.step}
                    </Link>
                    {m.need && <span className="text-muted"> · {m.need}</span>}
                  </li>
                ))}
              </ul>
              <p>Nothing else is needed to publish</p>
            </div>
            {line && <p className="text-sm tabular-nums">{line}</p>}
          </div>
        ) : planBlock?.pay ? (
          <PublishPay eventId={event.id} event={event.name} block={planBlock} />
        ) : planBlock ? (
          <div className={`${CARD} space-y-3 sm:space-y-4`}>
            {limit ? (
              <>
                <h2 className="text-lg leading-tight font-semibold">{w.OneAtATime}</h2>
                <Info
                  name={`About ${w.oneAtATime}`}
                  className={CALM}
                  line={
                    <>
                      Your {limit.pkg ?? "current"} package publishes one at a time. Publish this one after {limit.other.name} ends{" "}
                      {formatDate(limit.other.endsOn, { weekday: undefined, year: undefined })}
                    </>
                  }
                >
                  <p>Your draft is saved, and you can keep setting it up.</p>
                  <p>
                    Need two at once? Write to us at{" "}
                    <a href={`mailto:${brand.supportEmail}`} className="font-semibold underline underline-offset-4">
                      {brand.supportEmail}
                    </a>
                  </p>
                </Info>
                <Link href={`/dashboard/events/${limit.other.id}`} className={OUTLINE}>
                  Open {limit.other.name}
                </Link>
              </>
            ) : (
              <>
                <h2 className="text-lg leading-tight font-semibold">Can&apos;t publish yet</h2>
                {/* Any other limit, in the database's own words (org_publish_reason). */}
                <div className={CALM}>
                  <p>{planBlock.reason}</p>
                  <p className="mt-1">
                    Write to us at{" "}
                    <a href={`mailto:${brand.supportEmail}`} className="font-semibold underline underline-offset-4">
                      {brand.supportEmail}
                    </a>
                  </p>
                </div>
                {planBlock.other && (
                  <Link href={`/dashboard/events/${planBlock.other.id}`} className={OUTLINE}>
                    Open {planBlock.other.name}
                  </Link>
                )}
              </>
            )}
          </div>
        ) : (
          <div className={`${CARD} space-y-3 sm:space-y-4`}>
            <h2 className="text-lg leading-tight font-semibold">Your booking page</h2>
            <p className="text-sm tabular-nums">{[line, modes].filter(Boolean).join(" · ")}</p>
            {/* Owner S10: a plain link that opens a new tab, not a row with an arrow. */}
            <a href={`/e/${event.slug}/book`} target="_blank" className={PLAIN_LINK}>
              Preview the booking page<span aria-hidden>↗</span>
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            {/* One day only, as today: a weekly conference keeps its contact email in More options. */}
            {!weekly && contact}
            <Info
              name="About publishing"
              line={
                unpublished ? (
                  <>
                    <span className="font-semibold">When you publish again,</span> your booking page goes back online
                  </>
                ) : (
                  <>
                    <span className="font-semibold">When you publish,</span> your booking page goes online, and you can unpublish later
                  </>
                )
              }
            >
              <ul className="list-disc pl-5">
                <li>Anyone with the link can book. It isn&apos;t listed anywhere</li>
                <li>
                  {meeting ? "One upcoming meeting per person, and people see only open times" : child ? "One meeting per child, and families see only open times" : "Families see only open times"}
                </li>
                <li>Each {w.booker} gets a confirmation with the room or video link, and a reminder the day before</li>
                <li>You can keep editing everything. Unpublish is in Event settings</li>
              </ul>
            </Info>
          </div>
        )}
        {booked > 0 && (
          <div className="mt-3 sm:mt-4">
            <MeetingsRow eventId={event.id} line={`${booked} booked`} />
          </div>
        )}
      </div>
      {bar}
    </div>
    </PublishGate>
  );
}

type BookingRow = { id: string; starts_at: string; child_name: string | null; parents: { name: string }[] | null; meeting_mode: string; outcome?: "met" | "no_show" | null };

/**
 * The bookings as Your meetings reads them (the database shows them only to who may see who booked): who, how they
 * meet, and Met / No-show when the outcomes update is in. For the Today card and Your meetings line only; every count
 * of booked and open times stays the live page's own (R1).
 */
async function loadCardBookings(supabase: Supabase, event: ConferenceEvent, saved: ConferenceSettings | null): Promise<CardBooking[]> {
  const read = (columns: string) => supabase.from("conference_bookings").select(columns).eq("event_id", event.id).order("starts_at");
  let res = await read("id, starts_at, child_name, parents, meeting_mode, outcome");
  const outcomesReady = !isSchemaError(res.error);
  if (!outcomesReady) res = await read("id, starts_at, child_name, parents, meeting_mode");
  if (res.error) {
    if (isSchemaError(res.error)) missing();
    console.error("Reading the bookings for the event page failed", res.error);
    throw new Error("Couldn't load this event");
  }
  const meeting = event.event_type === "meeting";
  const showMode = modesOf(saved).length > 1;
  return ((res.data ?? []) as unknown as BookingRow[]).map((b) => {
    const parent = b.parents?.[0]?.name ?? null;
    // Conferences say "Minh Nguyen's family" (finding 19), as Your meetings and the waiting room do.
    const who = meeting ? parent || b.child_name || "Someone" : b.child_name ? `${b.child_name}'s family` : parent || "A family";
    const how = b.meeting_mode === "phone" ? "Phone call" : showMode ? (b.meeting_mode === "video" ? "Video" : "In person") : null;
    return { id: b.id, startsAt: b.starts_at, who, how, outcome: outcomesReady ? (b.outcome ?? null) : undefined };
  });
}

/**
 * A published conference or meetings event's page for its hosts (spec 2026-12-10 setup shared fixes, section 2 as
 * round 3 overrides it): one page every time, with the published note on arrival, the Today card on a meeting day, the
 * booking card, Your meetings, and the step rows. `under` is what the full page put under Links to share (the
 * announcements line and a copy's "not emailed" line); `savedBy` its "Last change" line.
 */
export async function ConferencePublished({
  supabase,
  event,
  arrival = false,
  savedBy,
  under,
}: {
  supabase: Supabase;
  event: ConferenceEvent;
  arrival?: boolean;
  savedBy?: ReactNode;
  under?: ReactNode;
}) {
  const [{ saved }, booked] = await Promise.all([loadConferenceSettings(supabase, event.id), conferenceBookedCount(supabase, event.id)]);
  const bookings = await loadCardBookings(supabase, event, saved);
  const url = `${await getOrigin()}/e/${event.slug}/book`;
  return <ConferencePublishedView event={event} saved={saved} url={url} booked={booked} bookings={bookings} now={new Date().toISOString()} arrival={arrival} savedBy={savedBy} under={under} />;
}

/** The page from its facts. */
export function ConferencePublishedView({
  event,
  saved,
  url,
  booked = 0,
  bookings,
  now,
  arrival = false,
  savedBy,
  under,
}: {
  event: ConferenceEvent;
  saved: ConferenceSettings | null;
  url: string;
  booked?: number;
  bookings: CardBooking[];
  now: string;
  arrival?: boolean;
  savedBy?: ReactNode;
  under?: ReactNode;
}) {
  const base = `/dashboard/events/${event.id}`;
  const meetingsHref = `${base}/conferences/meetings`;
  const tz = event.timezone;
  const zone = zoneName(tz);
  const today = todayIn(now, tz);
  const weekly = saved?.schedule === "weekly";
  const days = { startsOn: event.starts_on, endsOn: event.ends_on, weekly };
  // The live page's counts (R1): a one-day event's times minus bookings; weekly events have no open-times count.
  const starts = !weekly && saved && event.window_start && event.window_end ? meetingStarts(utcToZonedTime(event.window_start, tz), utcToZonedTime(event.window_end, tz), saved) : null;
  const total = starts ? starts.length : null;
  const open = total === null ? null : Math.max(total - booked, 0);
  const card = saved ? todayCard({ bookings, minutes: saved.meeting_minutes, gap: saved.gap_minutes, now, timeZone: tz, days, open }) : null;
  const meetings = meetingsLine({ bookings, booked, open, now, timeZone: tz, days });
  const state = bookingState({ today, endsOn: event.ends_on, total, open });
  const over = state === "closed";
  // R3: Copy is the filled button only when sharing is the job: no Today card, or nobody booked today.
  const copyMain = !over && (!card || card.main === "quiet");
  const shown = url.replace(/^https?:\/\//, "");
  const modes = modesOf(saved);
  const rows = [
    {
      href: `${base}/conferences/times`,
      title: "Meeting times",
      // Round 3 polish: weekly hours in one line when the days share them.
      sub: weekly ? (sharedWeeklyHours(saved?.weekly_hours ?? []) ?? weeklySummary(saved?.weekly_hours ?? [])) : starts && saved ? `${dayNoYear(event.starts_on)} · ${meetingSummary(starts, saved.meeting_minutes)}` : null,
      sub2: zone,
    },
    {
      href: `${base}/conferences/place`,
      title: "Where you'll meet",
      sub: modesLabel(modes),
      sub2: modes.includes("in_person") ? saved?.room?.trim() || event.venue_address : null,
    },
    { href: `${base}/conferences/options`, title: "More options", sub: weekly ? "Days off and contact email" : "Contact email", sub2: null },
    // Spec section 6: Description and unpublish named, as they're what people come looking for.
    { href: `${base}/edit?section=details`, title: "Event settings", sub: "Description, Co-hosts, emails, and unpublish", sub2: null },
  ];

  const yourMeetings = <MeetingsRow eventId={event.id} line={meetings.line} next={meetings.next} />;
  const bookingCard = over ? (
    // R5 and owner S9: once booking has closed, the card is one row, opening the booking page in a new tab.
    <a href={url} target="_blank" className={`${ROW} rounded-lg border border-border bg-surface shadow-card`}>
      <span className="min-w-0">
        <span className="block font-semibold">Your booking page</span>
        <span className="block text-muted">Booking closed</span>
      </span>
      <span aria-hidden className="text-lg text-muted">
        ↗
      </span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  ) : (
    <div className="rounded-lg border border-border bg-surface px-4 py-3 shadow-card">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={CARD_TITLE}>Your booking page</span>
        {state === "open" ? <Badge tone="live">Booking open</Badge> : <Badge tone="neutral">Fully booked</Badge>}
      </p>
      {/* R11: under 400 px each button has its own row, so "See booking page ↗" never wraps; one row from 640. */}
      <div className="mt-2 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:flex sm:items-start">
        <VolunteerCopyButton
          url={url}
          label="Copy booking link"
          copiedWords="Booking link copied"
          boxLabel="Booking link"
          className={`${copyMain ? FILLED : OUTLINE} w-full min-[400px]:col-span-2 sm:w-auto`}
        />
        <BookingQr url={url} slug={event.slug} />
        <a href={url} target="_blank" className={`${OUTLINE} w-full gap-1 whitespace-nowrap sm:w-auto`}>
          See booking page<span aria-hidden>↗</span>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
      {/* L39: the link written out, breaking only after "/". */}
      <p className="mt-2 text-sm text-muted">
        {shown.split("/").map((p, i) => (
          <span key={i}>
            {i > 0 && "/"}
            <wbr />
            <span className="whitespace-nowrap">{p}</span>
          </span>
        ))}
      </p>
    </div>
  );

  return (
    // data-sp1: the spacing standard (2026-12-09, SP1); one column capped at 760 px, no side rail (spec 2.1).
    <div className="mx-auto flex max-w-[760px] flex-col space-y-3 sm:space-y-4" data-sp1>
      <div>
        <Link href="/dashboard" className="inline-flex min-h-11 items-center text-sm text-muted">
          ← My events
        </Link>
        <h1 className="text-3xl font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{event.name}</h1>
        <p className="mt-1 text-sm text-muted">{sub(event, true, true, today)}</p>
        {savedBy}
      </div>
      <PublishedArrival arrival={arrival} bookers={setupWords(event.event_type).Bookers} />
      {card && <TodayCardView card={card} zone={zone} readAt={now} timeZone={tz} meetingsHref={meetingsHref} />}
      {/* R4: Your meetings stays on meeting days, short, under Today. R5: once it's over, results come first. */}
      {(card || over) && yourMeetings}
      {bookingCard}
      {under}
      {!card && !over && yourMeetings}
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
        {rows.map((r) => (
          <li key={r.title}>
            <Link href={r.href} className={ROW}>
              <span className="min-w-0">
                <span className="block font-semibold">{r.title}</span>
                {r.sub && <span className="block text-muted tabular-nums">{r.sub}</span>}
                {r.sub2 && <span className="block text-muted">{r.sub2}</span>}
              </span>
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
