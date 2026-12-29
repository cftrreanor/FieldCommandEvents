import { signupPreview } from "@/lib/signup-preview";
import type { Metadata } from "next";
import { FileLinks } from "@/components/file-links";
import { filesFor } from "@/lib/event-files";
import { EventHeaderBar, EventHeading } from "@/components/event-brand";
import { loadEventBrand } from "@/lib/event-brand";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Fragment } from "react";
import { Badge, Card } from "@/components/ui";
import { getUser } from "@/lib/auth";
import { opensLater, registrationIsOpen } from "@/lib/bands";
import { isSchemaError, missing } from "@/lib/schema-check";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { formatDate, formatDateRange, formatTime, formatTimeRange, utcToZonedDate, zoneAbbreviation, zoneName } from "@/lib/time";
import { readPass } from "@/lib/volunteer-pass";
import { groupWords, hasBands, hasBooths, hasConferences, hasParents, hasRooms } from "@/lib/event-types";
import { FestivalPublic } from "./festival-public";
import { closesAtLabel, parentRegistrationClosed } from "@/lib/parents";
import { ScheduleUpdateBanner } from "@/components/schedule-update-banner";
import { EventBannerSlot } from "@/components/event-banner-slot";
import { AutoRefresh, RefreshAt } from "@/components/auto-refresh";
import { signupDay, signupIsOpen, signupOpensAt, signupState, signupWhen } from "@/lib/volunteer-signup";
import { FairBooths, boothHosts, type PublicBooth } from "./fair-booths";
import { PresentedBy, SponsorLiveLine, SponsorThanks, partnersNotSponsors } from "./public-sponsors";
import { isSponsorKind, type PublicSponsor } from "@/lib/sponsors";
import { loadPublicSponsors } from "@/lib/sponsors-data";
import { LineIcon } from "@/components/line-icon";
import { VolunteerCard, openCountsLine, type VolunteerCardState } from "./volunteer-card";

type Params = { params: Promise<{ slug: string }> };

type ScheduleRow = {
  performance_order: number;
  perform_at: string | null;
  school_name: string;
  band_name: string;
  classification: string;
};
type FinalsRow = {
  slot_number: number;
  perform_at: string | null;
  school_name: string | null;
  band_name: string | null;
  classification: string | null;
};
type BreakRow = { starts_at: string; minutes: number; label: string };
/** One line of the public schedule, prelims or finals. */
type Line = {
  key: string;
  number: string;
  perform_at: string | null;
  title: string;
  subtitle: string | null;
  /** From the gate's taps on contest day (public_progress). */
  live?: { at_gate: boolean; performed: boolean; scratched: boolean };
};
type ProgressRow = { round: "prelims" | "finals"; number: number; at_gate: boolean; performed: boolean; scratched: boolean };

async function loadEvent(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("events")
    .select("id, name, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_name, venue_address, venue_place_id, public_notes, volunteer_signup_open, volunteer_signup_opens_on, volunteer_signup_opens_at, band_registration_open, band_registration_deadline, band_registration_opens_on, performance_order_published, finals_published, schedule_updated_at, parent_registration_open, parent_registration_closes_at, parent_walk_ins_allowed")
    .eq("slug", slug)
    .maybeSingle();
  return data;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const event = await loadEvent(slug);
  return { title: event?.name ?? "Event", ...(await signupPreview(slug)) };
}

/**
 * Who just performed and who's up next, from the gate's taps. Falls back to
 * the clock when the gate isn't tapping bands through (no taps yet).
 */
function liveNowAndNext(rows: Line[]) {
  const live = rows.some((r) => r.live?.performed || r.live?.at_gate);
  if (!live) return { ...nowAndNext(rows), live: false as const };
  const lastDone = rows.findLastIndex((r) => r.live?.performed);
  const next = rows.slice(lastDone + 1).find((r) => !r.live?.performed && !r.live?.scratched) ?? null;
  return { current: lastDone >= 0 ? rows[lastDone] : null, next, live: true as const };
}

/** Which band is on now and who's next, from the clock. */
function nowAndNext(rows: Line[]) {
  const now = Date.now();
  const timed = rows.filter((r) => r.perform_at);
  const started = timed.filter((r) => new Date(r.perform_at!).getTime() <= now);
  const current = started.at(-1) ?? null;
  const upcoming = timed.filter((r) => new Date(r.perform_at!).getTime() > now);
  return { current, next: upcoming[0] ?? null };
}

export default async function EventPublicPage({ params }: Params) {
  const { slug } = await params;
  const event = await loadEvent(slug);
  if (!event) missing();
  // A parent-teacher conference's page is its booking page.
  if (hasConferences(event.event_type)) redirect(`/e/${slug}/book`);

  // Volunteering isn't advertised to the public: hosts share the volunteer link
  // directly. People who already signed up (on this device, or with the
  // account they're signed in with) get a shortcut to their shifts.
  const isVolunteer = await volunteersHere(slug, event.id);

  const supabase = await createClient();
  // Festivals have their own section (festival-public.tsx): no band contest calls (speed).
  const roomsHere = hasRooms(event.event_type);
  const none = Promise.resolve({ data: [] as unknown[] });
  // Sponsors load here and only here (never the layout, shared headers, metadata, other pages, or emails).
  const sponsorKind = isSponsorKind(event.event_type) ? event.event_type : null;
  const [{ data: scheduleData }, { data: finalsData }, { data: breakData }, { data: progressData }, { data: boothData }, sponsors] = await Promise.all([
    roomsHere ? none : supabase.rpc("public_schedule", { p_slug: slug }),
    roomsHere ? none : supabase.rpc("public_finals", { p_slug: slug }),
    roomsHere ? none : supabase.rpc("public_breaks", { p_slug: slug }),
    roomsHere ? none : supabase.rpc("public_progress", { p_slug: slug }),
    hasBooths(event.event_type) && event.status === "published" ? supabase.rpc("public_fair_booths", { p_slug: slug }) : none,
    sponsorKind ? loadPublicSponsors(slug) : Promise.resolve([] as PublicSponsor[]),
  ]);
  const booths = (boothData ?? []) as PublicBooth[];
  const progress = (progressData ?? []) as ProgressRow[];
  const liveOf = (round: ProgressRow["round"], n: number) => {
    const p = progress.find((x) => x.round === round && x.number === n);
    return p ? { at_gate: p.at_gate, performed: p.performed, scratched: p.scratched } : undefined;
  };
  const schedule: Line[] = ((scheduleData ?? []) as ScheduleRow[]).map((r) => ({
    key: `p${r.performance_order}`,
    number: String(r.performance_order),
    perform_at: r.perform_at,
    title: r.band_name,
    subtitle: `${r.school_name} · ${r.classification}`,
    live: liveOf("prelims", r.performance_order),
  }));
  const finals: Line[] = ((finalsData ?? []) as FinalsRow[]).map((r) => ({
    key: `f${r.slot_number}`,
    number: `F${r.slot_number}`,
    perform_at: r.perform_at,
    title: r.band_name ?? `Finalist ${r.slot_number}`,
    subtitle: r.band_name ? `${r.school_name} · ${r.classification}` : "To be announced",
    live: liveOf("finals", r.slot_number),
  }));
  const breaks = (breakData ?? []) as BreakRow[];
  const files = event.status === "published" ? await filesFor([event.id], ["public"], () => event.timezone) : [];
  const bandsHere = hasBands(event.event_type);
  const words = groupWords(event.event_type);
  // Festivals show their own "Group directors" card.
  const bandsOpen = hasBands(event.event_type) && registrationIsOpen(event);
  // Registration set to open on a later day: directors see when.
  const bandsLater = hasBands(event.event_type) && event.band_registration_open && opensLater(event) ? event.band_registration_opens_on : null;
  const tz = event.timezone;
  const isEventDay = utcToZonedDate(new Date().toISOString(), tz) >= event.starts_on && utcToZonedDate(new Date().toISOString(), tz) <= event.ends_on;
  // On fair day, volunteers who show up are added at the desk, not online.
  const fairDay = hasBooths(event.event_type) && isEventDay;
  // A volunteer event's page is mostly about signing up.
  const vol = event.event_type === "volunteer";
  const parts = vol ? await volunteerParts(event.id) : { shifts: true, items: false, closed: false, shiftsClosed: false, itemsClosed: false };
  const canSignUp = !bandsHere && signupIsOpen(event) && !isVolunteer && !fairDay;
  const signUp = canSignUp && !parts.closed;
  const signupClosed = canSignUp && parts.closed;
  // Sign-up switched on and waiting for its day (in the event's time zone): the page says when.
  const signupLater = !bandsHere && !isVolunteer && !fairDay && signupState(event) === "later" ? event.volunteer_signup_opens_on! : null;
  // A volunteer event names only the parts it uses (L10): an items-only event never says "shifts".
  const itemsOnly = parts.items && !parts.shifts;
  const seeWhat = parts.shifts && parts.items ? "See the shifts and items" : itemsOnly ? "See the items to bring" : "See the shifts";
  const parentsClosed = hasParents(event.event_type) ? parentRegistrationClosed(event) : "draft";
  const parentsOpen = hasParents(event.event_type) && !parentsClosed;
  // Registration has closed, but parents who didn't register can still come with an ID.
  const parentWalkIns = (parentsClosed === "closed" || parentsClosed === "deadline") && event.parent_walk_ins_allowed;
  const { current, next, live } = liveNowAndNext([...schedule, ...finals]);
  const multiDay = event.starts_on !== event.ends_on;
  const mapUrl = `https://www.google.com/maps/search/?${new URLSearchParams({
    api: "1",
    query: event.venue_address,
    ...(event.venue_place_id ? { query_place_id: event.venue_place_id } : {}),
  })}`;
  const at = (iso: string) =>
    `${multiDay ? `${formatDate(utcToZonedDate(iso, tz), { year: undefined })} · ` : ""}${formatTime(iso, tz)}`;

  // With the account's color, the event name sits on a full-width band of it.
  const band = !!(await loadEventBrand(slug)).color;
  const published = event.status === "published";
  // On the day, one sponsor line ends the live part, and the thank-you section gets a way back up to it. Both end
  // with the day (in the event's time zone, on every day of a multi-day event).
  const festivalDay = roomsHere && isEventDay && event.performance_order_published;
  const liveAt =
    !sponsors.length || !published || !isEventDay
      ? null
      : bandsHere && (schedule.length > 0 || finals.length > 0)
        ? "schedule"
        : festivalDay
          ? "happening-now"
          : fairDay && booths.length > 0
            ? "whats-at-the-event"
            : null;
  // The same place on every kind: after the live list and the volunteer card. On a fair it follows the zone list,
  // set apart by a rule so it doesn't read as one of the zones.
  const liveLine = liveAt ? (
    <SponsorLiveLine sponsors={sponsors} className={liveAt === "whats-at-the-event" ? "mt-8 border-t border-border pt-4" : "mt-6"} />
  ) : null;
  // Fairs: one section for sponsors and the booths' community partners (a business that's both shows once).
  const partners = sponsors.length && hasBooths(event.event_type) ? partnersNotSponsors(boothHosts(booths), sponsors) : [];
  const heading = (
    <EventHeading band={band} title={event.name}>
      <PresentedBy slug={slug} sponsors={sponsors} />
      <p className="mt-2 text-muted">
        {/* A volunteer event on its day says so first (audit 2.5). */}
        {vol && isEventDay && <span className="font-semibold text-foreground">Today · </span>}
        {event.starts_on === event.ends_on && event.window_start && event.window_end
          ? `${formatDate(event.starts_on)} · ${formatTimeRange(event.window_start, event.window_end, tz)}`
          : formatDateRange(event.starts_on, event.ends_on)}
      </p>
      {isEventDay && <AutoRefresh status className="mt-1" />}
      {event.venue_address && (
        <p className="mt-1 text-muted">
          {[event.venue_name, event.venue_address].filter(Boolean).join(" · ")} ·{" "}
          <a
            href={mapUrl}
            target="_blank"
            rel="noreferrer"
            className={
              vol
                ? "py-3 font-medium text-brand underline underline-offset-4 dark:text-foreground"
                : "font-medium text-brand underline-offset-4 hover:underline"
            }
          >
            Directions
          </a>
        </p>
      )}
      {event.public_notes && <p className={vol ? "mt-3" : "mt-4 leading-7"}>{event.public_notes}</p>}
    </EventHeading>
  );

  // A volunteer event's one card (spec 2026-12-09, 10-15): where sign-up stands, with its open spots (426), and a quiet
  // card when the organizer switched sign-up off (427).
  let volState: VolunteerCardState | null = null;
  if (vol && published && !fairDay) {
    if (isVolunteer) volState = { kind: "mine", more: signupIsOpen(event) && !parts.closed };
    else if (signUp) {
      const counts = await volunteerOpenCounts(event.id, parts);
      volState = { kind: "open", counts: counts ? openCountsLine(counts.openSpots, counts.itemsNeeded) : null };
    } else if (signupClosed) volState = { kind: "closed" };
    else if (signupLater)
      volState = {
        kind: "later",
        when: signupWhen(event, { zone: true }),
        refreshAt: signupOpensAt(signupLater, tz, event.volunteer_signup_opens_at).toISOString(),
      };
    else if (signupState(event) === "closed") volState = { kind: "off", contact: await closedContact(event.id) };
  }
  const volCard = volState && (
    <VolunteerCard slug={slug} state={volState} itemsOnly={itemsOnly} hasItems={parts.items} seeWhat={seeWhat} today={isEventDay} />
  );

  const maps = (
    <>
      {files.length > 0 && (
        <section className="mt-10" aria-labelledby="maps-heading">
          <h2 id="maps-heading" className="text-xl font-semibold">
            Maps &amp; info
          </h2>
          <FileLinks files={files} className="mt-3" />
        </section>
      )}
    </>
  );
  const cards = vol ? (
    volCard
  ) : (
    <>
      {(isVolunteer || bandsOpen || bandsLater || signUp || signupClosed || signupLater || parentsOpen || parentWalkIns) && event.status === "published" && (
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {parentWalkIns && (
            <Link href={`/e/${slug}/parents`} className="block">
              <Card className="h-full border-brand transition hover:bg-brand-soft">
                <p className="font-semibold text-brand">Parents: you can still attend</p>
                <p className="mt-1 text-sm text-muted">
                  Registration is closed, but you can come during the event with a valid government-issued photo ID.
                </p>
              </Card>
            </Link>
          )}
          {parentsOpen && (
            <Link href={`/e/${slug}/parents`} className="block">
              <Card className="h-full border-brand transition hover:bg-brand-soft">
                <p className="font-semibold text-brand">Parents: register to attend</p>
                <p className="mt-1 text-sm text-muted">
                  {isEventDay ? "Register now, then bring your photo ID to the door" : "Register before you come"}
                  {event.parent_registration_closes_at ? ` (closes ${closesAtLabel(event.parent_registration_closes_at, event.timezone)})` : ""}
                  {isEventDay ? "." : ", and bring a government-issued photo ID."}
                </p>
              </Card>
            </Link>
          )}
          {signUp && (
            <Link href={`/e/${slug}/volunteer`} className="block">
              <Card className="h-full border-brand transition hover:bg-brand-soft">
                <p className="font-semibold text-brand">{itemsOnly ? "Sign up to bring an item" : "Sign up to volunteer"}</p>
                <p className="mt-1 text-sm text-muted">
                  {itemsOnly ? "Pick something to bring" : parts.items ? "Pick a shift or something to bring" : "Pick a shift that works for you"}. It takes about a minute.
                </p>
              </Card>
            </Link>
          )}
          {signupClosed && (
            <Link href={`/e/${slug}/volunteer`} className="block">
              <Card className="h-full transition hover:border-brand">
                <p className="font-semibold">{itemsOnly ? "Item sign-up is closed" : "Volunteer sign-up is closed"}</p>
                <p className="mt-2 text-sm font-semibold text-brand underline underline-offset-4">
                  {seeWhat} <span aria-hidden>→</span>
                </p>
              </Card>
            </Link>
          )}
          {signupLater && (
            <Link href={`/e/${slug}/volunteer`} className="block">
              {/* Looks tappable: the brand border and title, and a "See the shifts" link line, like a button. Named for
                  what the event uses. */}
              <Card className="h-full border-brand transition hover:bg-brand-soft">
                <p className="font-semibold text-brand">{itemsOnly ? "Sign-up" : "Volunteer sign-up"} opens {event.event_type === "volunteer" ? signupWhen(event, { zone: true }) : signupDay(signupLater)}</p>
                <p className="mt-1 text-sm text-muted">
                  {seeWhat} now, and come back {signupWhen(event)} to sign up.
                </p>
                <p className="mt-2 text-sm font-semibold text-brand underline underline-offset-4">
                  {seeWhat} <span aria-hidden>→</span>
                </p>
                <RefreshAt at={signupOpensAt(signupLater, tz, event.volunteer_signup_opens_at).toISOString()} />
              </Card>
            </Link>
          )}
          {isVolunteer && (
            <Link href="/my" className="block">
              <Card className="h-full transition hover:border-brand">
                <p className="font-semibold">{itemsOnly ? "Your sign-up" : "Your volunteer shifts"}</p>
                <p className="mt-1 text-sm text-muted">
                  {itemsOnly
                    ? "See what you're bringing."
                    : signupIsOpen(event) && !fairDay
                      ? "See your shifts, or sign up for more."
                      : "See your shifts and who to report to."}
                </p>
              </Card>
            </Link>
          )}
          {bandsLater && (
            <Card className="h-full">
              <p className="font-semibold">{words.One} directors</p>
              <p className="mt-1 text-sm text-muted">Registration opens on {formatDate(bandsLater)}.</p>
            </Card>
          )}
          {bandsOpen && (
            <Link href={`/e/${slug}/bands`} className="block">
              <Card className="h-full transition hover:border-brand">
                <p className="font-semibold">{words.One} directors</p>
                <p className="mt-1 text-sm text-muted">
                  {roomsHere ? "Register your group for this festival." : "Register your ensemble for this contest."}
                </p>
              </Card>
            </Link>
          )}
        </div>
      )}
    </>
  );

  return (
    <>
    <EventHeaderBar slug={slug} />
    {band && heading}
    {(bandsHere || roomsHere) && event.status === "published" && <ScheduleUpdateBanner slug={slug} version={event.schedule_updated_at} />}
    {/* A volunteer event follows the spacing standard (2026-12-09): header bar to first line py-4 sm:py-8. */}
    <main className={`mx-auto w-full max-w-2xl flex-1 px-4 ${vol ? "py-4 sm:py-8" : "py-8 sm:py-12"}`}>
      {event.status !== "published" && (
        <Card className="mt-6 bg-brand-soft">
          <p className="text-sm">Preview: this page isn&apos;t public yet. Only your team can see it.</p>
        </Card>
      )}

      {!band && (vol && event.status === "published" ? <div className="[&>header]:mt-0">{heading}</div> : heading)}

      <EventBannerSlot eventId={event.id} audience="public" tz={tz} className="mt-6" />

      {/* A fair's attraction list is long: point volunteers to the sign-up first. */}
      {hasBooths(event.event_type) && (signUp || signupLater) && event.status === "published" && (
        <p className="mt-6 rounded-lg border border-brand bg-brand-soft px-4 py-3 text-sm">
          <span className="font-semibold">Volunteers needed</span> ·{" "}
          <Link href={`/e/${slug}/volunteer`} className="font-semibold text-brand underline">
            {signupLater ? `Sign-up opens ${signupWhen(event)}` : "Sign up for a shift"}
          </Link>
        </p>
      )}

      {hasBooths(event.event_type) && published && (
        <FairBooths booths={booths} partnersThanked={sponsors.length > 0} after={liveAt === "whats-at-the-event" && liveLine} />
      )}

      {!festivalDay && cards}

      {!festivalDay && maps}

      {roomsHere && event.status === "published" && <FestivalPublic slug={slug} event={event} />}

      {/* A festival on its day leads with Happening now and Find a group; the volunteer card comes after, then the day's sponsor line. */}
      {festivalDay && cards}
      {liveAt === "happening-now" && liveLine}
      {festivalDay && maps}

      {bandsHere && (
      <section id="schedule" className="mt-10 scroll-mt-6">
        <h2 className="text-xl font-semibold">Performance schedule</h2>
        {schedule.length === 0 && finals.length === 0 ? (
          <p className="mt-2 text-muted">The performance order hasn&apos;t been posted yet. Check back soon.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">
              All times {zoneName(tz)} (
              {zoneAbbreviation([...schedule, ...finals].find((r) => r.perform_at)?.perform_at ?? new Date().toISOString(), tz)})
              {isEventDay && " · updates automatically"}
            </p>
            {isEventDay && (current || next) && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {current && (
                  <Card className="border-brand">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">{live ? "Just performed" : "On the field"}</p>
                    <p className="mt-1 text-lg font-semibold">{current.title}</p>
                    <p className="text-sm text-muted">{current.subtitle}</p>
                  </Card>
                )}
                {next && (
                  <Card>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                      Up next{next.live?.at_gate ? " · at the gate" : next.perform_at ? ` · ${formatTime(next.perform_at, tz)}` : ""}
                    </p>
                    <p className="mt-1 text-lg font-semibold">{next.title}</p>
                    <p className="text-sm text-muted">{next.subtitle}</p>
                  </Card>
                )}
              </div>
            )}
            {schedule.length > 0 && finals.length > 0 && <h3 className="mt-8 text-lg font-semibold">Preliminaries</h3>}
            {schedule.length > 0 && (
              <ScheduleList lines={schedule} breaks={breaks} currentKey={isEventDay ? (live ? next?.key : current?.key) : undefined} currentLabel={live ? "Up next" : "Now"} at={at} />
            )}
            {finals.length > 0 && (
              <>
                <h3 className="mt-8 text-lg font-semibold"><LineIcon name="trophy" inline />Finals</h3>
                <ScheduleList lines={finals} breaks={breaks} currentKey={isEventDay ? (live ? next?.key : current?.key) : undefined} currentLabel={live ? "Up next" : "Now"} at={at} />
              </>
            )}
            {liveAt === "schedule" && liveLine}
          </>
        )}
      </section>
      )}

      {sponsorKind && (
        <SponsorThanks slug={slug} kind={sponsorKind} sponsors={sponsors} eventName={event.name} partners={partners} backTo={liveAt ?? undefined} />
      )}
    </main>
    </>
  );
}

/** Numbered schedule rows, with any break that falls between two performances. */
function ScheduleList({
  lines,
  breaks,
  currentKey,
  currentLabel,
  at,
}: {
  lines: Line[];
  breaks: BreakRow[];
  currentKey: string | undefined;
  currentLabel: string;
  at: (iso: string) => string;
}) {
  return (
    <ol className="mt-4 divide-y divide-border rounded-xl border border-border bg-surface">
      {lines.map((r, i) => {
        const prev = lines[i - 1]?.perform_at;
        const between =
          prev && r.perform_at ? breaks.filter((b) => b.starts_at >= prev && b.starts_at < r.perform_at!) : [];
        const isCurrent = currentKey === r.key;
        return (
          <Fragment key={r.key}>
            {between.map((b) => (
              <li key={b.starts_at} className="flex items-center gap-3 bg-background px-4 py-2 text-sm text-muted">
                <span aria-hidden className="flex w-8 shrink-0 justify-center"><LineIcon name="coffee" className="size-5" /></span>
                <span className="flex-1 font-medium">{b.label}</span>
                <span className="shrink-0 tabular-nums">
                  {at(b.starts_at)} · {b.minutes} min
                </span>
              </li>
            ))}
            <li className={`flex items-center gap-3 px-4 py-3 ${isCurrent ? "bg-brand-soft" : ""}`}>
              <span className="w-8 shrink-0 text-center text-sm font-semibold text-muted">{r.number}</span>
              <div className="min-w-0 flex-1">
                <p className={`truncate font-medium ${r.live?.scratched ? "text-muted line-through" : ""}`}>{r.title}</p>
                {r.subtitle && <p className="truncate text-sm text-muted">{r.subtitle}</p>}
              </div>
              <div className="shrink-0 text-right">
                <p className="font-medium tabular-nums">{r.perform_at ? at(r.perform_at) : "TBA"}</p>
                {isCurrent && <Badge tone="brand">{currentLabel}</Badge>}
                {r.live?.scratched ? (
                  <p className="text-xs text-muted">Withdrawn</p>
                ) : (
                  r.live?.performed && <p className="text-xs font-medium text-success">✓ Performed</p>
                )}
              </div>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

/** Has this visitor volunteered for this event, from this device or with their account? */
/** Which parts a volunteer event uses (20270220000000). Before that migration runs, every event is shifts only. */
type Parts = { shifts: boolean; items: boolean; closed: boolean; shiftsClosed: boolean; itemsClosed: boolean };
async function volunteerParts(eventId: string): Promise<Parts> {
  const { data, error } = await (await createClient())
    .from("events")
    .select("uses_shifts, uses_items, shifts_signup_closed, items_signup_closed")
    .eq("id", eventId)
    .maybeSingle();
  if (error) {
    if (!isSchemaError(error)) console.error("Reading which parts the event uses failed", error);
    return { shifts: true, items: false, closed: false, shiftsClosed: false, itemsClosed: false };
  }
  const shifts = data?.uses_shifts !== false;
  const items = data?.uses_items === true;
  // Every part in use closed on its own: no "Sign up" card (the sign-up page says it's closed).
  const shiftsClosed = data?.shifts_signup_closed === true;
  const itemsClosed = data?.items_signup_closed === true;
  return { shifts, items, closed: (!shifts || shiftsClosed) && (!items || itemsClosed), shiftsClosed, itemsClosed };
}

/**
 * Open spots and items still needed (New, owner VS3, issue 426): the same counts the sign-up sheet shows, read the way
 * it reads them (the same public reads as an anonymous visitor: jobs that show, shifts not over, items), only for the
 * parts still taking sign-ups. Null when the reads fail: the card then leaves the line off.
 */
async function volunteerOpenCounts(eventId: string, parts: Parts): Promise<{ openSpots: number | null; itemsNeeded: number | null } | null> {
  const supabase = await createClient();
  const wantShifts = parts.shifts && !parts.shiftsClosed;
  const wantItems = parts.items && !parts.itemsClosed;
  const none = Promise.resolve({ data: [] as never[], error: null });
  const [stations, shifts, items] = await Promise.all([
    // Every column, as the sheet reads it: showing arrives with the 20270105000000 update.
    supabase.from("stations").select("*").eq("event_id", eventId),
    wantShifts
      ? supabase.from("shifts").select("station_id, max_capacity, registered_count").eq("event_id", eventId).gt("ends_at", new Date().toISOString())
      : none,
    wantItems ? supabase.from("station_items").select("station_id, needed, claimed_count").eq("event_id", eventId) : none,
  ]);
  const failed = stations.error ?? shifts.error ?? items.error;
  if (failed) {
    console.error("Reading the open spots for the volunteer card failed", failed);
    return null;
  }
  type Station = { id: string; showing?: boolean; signup_kind?: string | null };
  const showing = new Map(((stations.data ?? []) as Station[]).filter((st) => st.showing !== false).map((st) => [st.id, st]));
  const openSpots = ((shifts.data ?? []) as { station_id: string; max_capacity: number; registered_count: number }[])
    .filter((sh) => showing.has(sh.station_id) && showing.get(sh.station_id)?.signup_kind !== "items")
    .reduce((n, sh) => n + Math.max(sh.max_capacity - sh.registered_count, 0), 0);
  const itemsNeeded = ((items.data ?? []) as { station_id: string; needed: number; claimed_count: number }[])
    .filter((it) => showing.has(it.station_id))
    .reduce((n, it) => n + Math.max(it.needed - it.claimed_count, 0), 0);
  return { openSpots: wantShifts ? openSpots : null, itemsNeeded: wantItems ? itemsNeeded : null };
}

/** Who to ask when sign-up is switched off: the page's contact, or a reply-to the organizer typed (as the sheet's note). */
async function closedContact(eventId: string) {
  const { data, error } = await createAdminClient().rpc("signup_closed_contact", { p_event: eventId });
  if (error) {
    console.error("Reading the sign-up contact failed", error);
    return null;
  }
  return (data as string | null) ?? null;
}

async function volunteersHere(slug: string, eventId: string) {
  if ((await readPass()).e.includes(slug)) return true;
  const user = await getUser();
  if (!user?.email) return false;
  const { count } = await (await createClient())
    .from("volunteers")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .eq("email", user.email);
  return Boolean(count);
}
