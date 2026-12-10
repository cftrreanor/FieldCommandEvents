import Link from "next/link";
import type { ReactNode } from "react";
import QRCode from "qrcode";
import { Badge } from "@/components/ui";
import { SetupBar } from "@/components/setup-parts";
import { VolunteerCopyButton } from "@/components/volunteer-copy-button";
import { brand } from "@/lib/brand";
import { asksChildName, loadConferenceSettings } from "@/lib/conference-settings";
import { meetingStarts, meetingSummary, modesLabel, modesOf, weeklyMeetingCount, weeklySummary, type ConferenceSettings } from "@/lib/conferences";
import { getOrigin } from "@/lib/data";
import { conferenceBookedCount } from "@/lib/conference-access";
import { loadSetupFacts } from "@/lib/setup-facts";
import type { createClient } from "@/lib/supabase/server";
import { formatDate, formatTimeRange, utcToZonedTime } from "@/lib/time";
import { publishAndOpen } from "../../actions";
import { ActionButton } from "./forms";
import { Info } from "./volunteer-publish-parts";
import { saveMeetingContact } from "./conferences/actions";
import { GatedPublishBar, PublishContactEmail, PublishGate, type SetupKind } from "./conferences/conference-steps";
import { setupWords } from "@/lib/kind-words";
import { oneAtATime } from "./conferences/load";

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
const ROW = "flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-brand-soft";

const day = (d: string) => formatDate(d, { year: undefined });

/**
 * "Thu, Feb 11 · Cedar Ridge Elementary". The hours show only before times are saved: once they are, the card below
 * says the times families can book, and two different ranges would read as a mismatch.
 */
function sub(e: ConferenceEvent, placeMissing: boolean, timesSaved: boolean) {
  return [
    e.starts_on === e.ends_on ? day(e.starts_on) : `${day(e.starts_on)} – ${formatDate(e.ends_on)}`,
    !timesSaved && e.starts_on === e.ends_on && e.window_start && e.window_end ? formatTimeRange(e.window_start, e.window_end, e.timezone, { zone: false }) : null,
    placeMissing ? "Place not added yet" : e.venue_name || e.venue_address,
  ]
    .filter(Boolean)
    .join(" · ");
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

/** "Your meetings", with how many are booked when any are: the way to the teacher's meetings page. */
function MeetingsRow({ eventId, booked }: { eventId: string; booked: number }) {
  return (
    <Link
      href={`/dashboard/events/${eventId}/conferences/meetings`}
      className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 shadow-card hover:bg-brand-soft"
    >
      <span>
        <span className="block text-lg font-semibold">Your meetings</span>
        {booked > 0 && <span className="block text-sm text-muted tabular-nums">{booked} booked</span>}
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
  const [facts, { saved }, child, limit, booked] = await Promise.all([
    loadSetupFacts(event.id),
    loadConferenceSettings(supabase, event.id),
    asksChildName(supabase, event.id),
    oneAtATime(supabase, event.id, event.organization_id, event.event_type),
    conferenceBookedCount(supabase, event.id),
  ]);
  const base = `/dashboard/events/${event.id}`;
  const timesMissing = facts?.conferenceTimesMissing ?? null;
  const placeMissing = facts?.conferencePlaceMissing ?? null;
  const kind: SetupKind = event.event_type === "meeting" ? "meeting" : "conference";
  const unpublished = booked > 0;
  const label = unpublished ? "Publish again" : "Publish and open booking";
  const first = timesMissing
    ? { label: timesMissing.replace(/\.$/, ""), href: `${base}/conferences/times` }
    : placeMissing
      ? { label: placeMissing.replace(/\.$/, ""), href: `${base}/conferences/place` }
      : null;
  return (
    <ConferencePublishView
      event={event}
      saved={saved}
      first={first}
      placeMissing={Boolean(placeMissing)}
      planBlock={first ? null : (facts?.planBlock ?? null)}
      limit={limit}
      child={child}
      booked={booked}
      unpublished={unpublished}
      publishLabel={label}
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
  placeMissing,
  planBlock,
  limit,
  child,
  booked = 0,
  unpublished = false,
  publishLabel = "Publish and open booking",
  publishButton,
  contact,
}: {
  event: ConferenceEvent;
  saved: ConferenceSettings | null;
  first: { label: string; href: string } | null;
  placeMissing: boolean;
  planBlock: { reason: string; other?: { id: string; name: string } | null } | null;
  limit: { pkg: string | null; other: { id: string; name: string; endsOn: string } } | null;
  child: boolean;
  /** Families still booked on an unpublished conference: their meetings stay one tap away (as the old page had). */
  booked?: number;
  /** Was published, then unpublished in Event settings (spec 2026-12-10, M2 panel 2): said in Event settings' words. */
  unpublished?: boolean;
  /** The publish button's words ("Publish again" when unpublished), for the muted button while Publish waits. */
  publishLabel?: string;
  publishButton: ReactNode;
  contact: ReactNode;
}) {
  const meeting = event.event_type === "meeting";
  const w = setupWords(event.event_type);
  const line = summary(event, saved);
  const modes = modesLabel(modesOf(saved));
  const weekly = saved?.schedule === "weekly";

  const bar = first ? (
    <SetupBar
      status={{ kind: "held", head: "Not ready yet", sub: `${w.Bookers} can't see it yet`, warn: true }}
      action={
        <Link href={first.href} className={`${FILLED} shrink-0`}>
          {first.label}
        </Link>
      }
    />
  ) : planBlock ? (
    <SetupBar status={{ kind: "held", head: "Can't publish yet", sub: "Your draft is saved" }} />
  ) : unpublished ? (
    <GatedPublishBar status={{ kind: "held", head: "Unpublished", sub: booked ? `${booked} booked` : "Your draft is saved" }} action={publishButton} label={publishLabel} />
  ) : (
    <GatedPublishBar status={{ kind: "ready", line: "Ready to publish" }} action={publishButton} label={publishLabel} />
  );

  return (
    // data-sp1: the spacing standard (2026-12-09, SP1): 16 px under the header bar on phones, 12 under the step bar.
    <PublishGate>
    <div className="mx-auto flex min-h-[calc(100dvh-12rem)] max-w-5xl flex-col" data-sp1>
      <h1 className="text-3xl font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{event.name}</h1>
      <p className="mt-1 text-sm text-muted">{sub(event, placeMissing, Boolean(saved?.times_saved_at)) || "Add your day and hours in Meeting times"}</p>
      <div className="mt-2 mb-4 flex-1 sm:mt-3">
        {unpublished && !first && !planBlock && (
          <div className={`${CALM} mb-3 sm:mb-4`} role="status">
            <p className="font-semibold">Unpublished</p>
            <p>
              Your booking page is hidden and new bookings are stopped.
              {booked
                ? ` The ${booked === 1 ? `${w.booker} who booked keeps their time` : `${booked} ${w.bookers} who booked keep their times`}, and nobody was emailed. They get no reminder while it's unpublished`
                : " Nobody was emailed"}
            </p>
          </div>
        )}
        {first ? (
          <div className={`${CARD} space-y-3 sm:space-y-4`}>
            <div className={AMBER} role="status">
              <p className="font-semibold">
                <span aria-hidden className="text-warning">
                  ◆{" "}
                </span>
                {first.label}
              </p>
              <p>Everything else can wait</p>
            </div>
            {line && <p className="text-sm tabular-nums">{line}</p>}
          </div>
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
            <div>
              <h2 className="text-lg leading-tight font-semibold">Your booking page</h2>
              <p className="mt-1 text-sm tabular-nums">{[line, modes].filter(Boolean).join(" · ")}</p>
            </div>
            <a
              href={`/e/${event.slug}/book`}
              target="_blank"
              className="flex min-h-11 items-center justify-between rounded-lg border border-border px-3 text-sm font-semibold hover:bg-brand-soft"
            >
              <span>
                Preview the booking page<span className="sr-only"> (opens in a new tab)</span>
              </span>
              <span aria-hidden className="text-xl font-normal text-muted">
                ›
              </span>
            </a>
            {/* One day only, as today: a weekly conference keeps its contact email in More options. */}
            {!weekly && contact}
            <Info
              name="About publishing"
              line={
                unpublished ? (
                  <>
                    <span className="font-semibold">When you publish again,</span> your booking page goes back online. Nobody is emailed
                  </>
                ) : (
                  <>
                    <span className="font-semibold">When you publish,</span> your booking page goes online. Nobody is emailed, and you can unpublish later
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
            <MeetingsRow eventId={event.id} booked={booked} />
          </div>
        )}
      </div>
      {bar}
    </div>
    </PublishGate>
  );
}

/**
 * Right after publishing (spec screens 55–56): what happened, the booking link to copy, its QR code, the meetings,
 * and the step pages to change times or place. The event's full page is the usual page from then on.
 */
export async function ConferencePublished({ supabase, event }: { supabase: Supabase; event: ConferenceEvent }) {
  const [{ saved }, booked] = await Promise.all([loadConferenceSettings(supabase, event.id), conferenceBookedCount(supabase, event.id)]);
  const url = `${await getOrigin()}/e/${event.slug}/book`;
  const [qrSvg, qrPng] = await Promise.all([
    QRCode.toString(url, { type: "svg", margin: 1, width: 160 }),
    QRCode.toDataURL(url, { margin: 2, width: 1024 }),
  ]);
  return <ConferencePublishedView event={event} saved={saved} url={url} qrSvg={qrSvg} qrPng={qrPng} booked={booked} />;
}

/** The published moment from its facts (also drawn with made-up data for the built check). */
export function ConferencePublishedView({
  event,
  saved,
  url,
  qrSvg,
  qrPng,
  booked = 0,
}: {
  event: ConferenceEvent;
  saved: ConferenceSettings | null;
  url: string;
  qrSvg: string;
  qrPng: string;
  booked?: number;
}) {
  const base = `/dashboard/events/${event.id}`;
  const weekly = saved?.schedule === "weekly";
  const shown = url.replace(/^https?:\/\//, "");
  const rows = [
    { href: `${base}/conferences/times`, title: "Meeting times", sub: weekly ? weeklySummary(saved?.weekly_hours ?? []) : summary(event, saved, true) },
    { href: `${base}/conferences/place`, title: "Where you'll meet", sub: modesLabel(modesOf(saved)) },
    { href: `${base}/conferences/options`, title: "More options", sub: weekly ? "Days off and contact email" : "Contact email" },
    { href: `${base}/edit?section=details`, title: "Event settings", sub: "Co-hosts, emails, and more" },
  ];
  return (
    // data-sp1: the spacing standard (2026-12-09, SP1): 16 px under the header bar on phones; blocks 12 apart (16 from sm).
    <div className="mx-auto flex max-w-5xl flex-col space-y-3 sm:space-y-4" data-sp1>
      <div>
        <Link href="/dashboard" className="inline-flex min-h-11 items-center text-sm text-muted">
          ← My events
        </Link>
        <h1 className="text-3xl font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{event.name}</h1>
        <p className="mt-1 text-sm text-muted">{sub(event, false, Boolean(saved?.times_saved_at))}</p>
      </div>
      <div role="status" className="rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-sm">
        <p className="font-semibold">
          <span aria-hidden className="text-success">
            ✓{" "}
          </span>
          Published. {setupWords(event.event_type).Bookers} can book now
        </p>
        <p className="text-muted">Nobody was emailed. Share your link when you&apos;re ready</p>
      </div>
      <div className="rounded-lg border border-border bg-surface px-4 py-3 shadow-card">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <Badge tone="live">Booking open</Badge>
          <span className="font-semibold">Your booking page</span>
        </p>
        <div className="mt-2">
          <VolunteerCopyButton url={url} label="Copy booking link" copiedWords="Booking link copied" boxLabel="Booking link" className={`${FILLED} w-full`} />
        </div>
        {/* Tucked away as today, to show or download the code. */}
        <details className="group mt-2">
          <summary className={`${OUTLINE} w-full cursor-pointer list-none`}>QR code</summary>
          <div className="mt-2 flex flex-col items-start gap-2">
            <div className="rounded-lg border border-border bg-white p-2" aria-label="QR code for the booking link" role="img" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <a href={qrPng} download={`${event.slug}-booking-qr.png`} className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4 dark:text-foreground">
              Download QR code
            </a>
          </div>
        </details>
        <p className="mt-2 text-sm break-words text-muted">
          {shown.split("/").map((p, i) => (
            <span key={i}>
              {i > 0 && "/"}
              <wbr />
              {p}
            </span>
          ))}
        </p>
      </div>
      <MeetingsRow eventId={event.id} booked={booked} />
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
        {rows.map((r) => (
          <li key={r.title}>
            <Link href={r.href} className={ROW}>
              <span>
                <span className="block font-semibold">{r.title}</span>
                {r.sub && <span className="text-muted tabular-nums">{r.sub}</span>}
              </span>
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
