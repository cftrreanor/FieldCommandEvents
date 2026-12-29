import { signupPreview } from "@/lib/signup-preview";
import type { Metadata } from "next";
import { EventHeaderBar, EventHeading } from "@/components/event-brand";
import { loadEventBrand, loadOrganizerName } from "@/lib/event-brand";
import { TrustLine } from "@/components/trust-line";
import { TrustProvider } from "@/components/trust-context";
import Link from "next/link";
import { Card } from "@/components/ui";
import { missing } from "@/lib/schema-check";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { reportTo } from "@/lib/report-to";
import { formatDate, formatDateRange, formatTimeRange, utcToZonedDate, zoneName } from "@/lib/time";
import { signupDay, signupIsOpen, signupOpensAt, signupOpensClock, signupState, signupWhen } from "@/lib/volunteer-signup";
import { RefreshAt } from "@/components/auto-refresh";
import { LineIcon } from "@/components/line-icon";
import { currentSpots, signUpVolunteer } from "./actions";
import { eventPhase, sortStations } from "@/lib/contest-day";
import { hasBooths } from "@/lib/event-types";
import { SignupForm, type PublicStation } from "./signup-form";
import { LINK_SHIFTS_MAX } from "@/lib/group-signup";
import { helpLinkSource } from "@/lib/help-link-source";
import { cache, Suspense } from "react";
import { formatTime } from "@/lib/time";
import { confirmWithPass, forgetDevice } from "./actions";
import { ConfirmStep, type ConfirmShift } from "./confirm-step";
import { MoreWays } from "./more-ways";
import type { MoreMode } from "./more-ways-block";
import { loadRemembered, maskEmail, phoneEnding } from "./remembered";
import { ClampedNotes, SheetHeading } from "./sheet-heading";

type Params = { params: Promise<{ slug: string }> };

const loadEvent = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("events")
    .select("id, name, status, event_type, timezone, starts_on, ends_on, venue_name, venue_address, venue_place_id, window_start, window_end, volunteer_signup_open, volunteer_signup_opens_on, volunteer_signup_opens_at, public_notes, uses_shifts, uses_items, shifts_signup_closed, items_signup_closed")
    .eq("slug", slug)
    .maybeSingle();
  return data;
});

/** Whether this event's account keeps a 2-year volunteer history (only packages with volunteer tracking do). */
async function keepsVolunteerHistory(eventId: string) {
  const { data } = await createAdminClient()
    .from("events")
    .select("organizations(plan_tiers(volunteer_history))")
    .eq("id", eventId)
    .maybeSingle();
  const org = data?.organizations as { plan_tiers?: { volunteer_history?: boolean } | null } | null | undefined;
  return org?.plan_tiers?.volunteer_history === true;
}

/**
 * The account's organization page is on (a full shift then points down to "More ways to help", and the page asks
 * search engines not to list it). Once per request: the metadata and the page share it.
 */
const orgPageOn = cache(async (eventId: string) => {
  const { data, error } = await createAdminClient().from("events").select("organizations(org_page_on)").eq("id", eventId).maybeSingle();
  if (error) return false;
  return (data?.organizations as { org_page_on?: boolean } | null | undefined)?.org_page_on === true;
});

/** Who to ask when sign-up is closed: the page's contact, or a reply-to the organizer typed; never a sign-in email. */
async function closedContact(eventId: string) {
  const { data, error } = await createAdminClient().rpc("signup_closed_contact", { p_event: eventId });
  return error ? null : ((data as string | null) ?? null);
}

const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const event = await loadEvent((await params).slug);
  if (!event) return { title: "Volunteer sign-up" };
  // "More ways to help" puts the account's other events on this page, so while it can show, search engines are asked
  // not to list the page (owner, 2026-11-21).
  const block = event.status === "published" && (await orgPageOn(event.id));
  return {
    title: `Volunteer: ${event.name}`,
    ...(await signupPreview((await params).slug)),
    ...(block ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function VolunteerSignupPage({
  params,
  searchParams,
}: Params & {
  searchParams: Promise<{ via?: string | string[]; shift?: string | string[]; fresh?: string | string[]; form?: string | string[]; minor?: string | string[]; who?: string | string[] }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  // Where the visitor came from ("More ways to help" or the organization page), for the names-free count.
  const via = helpLinkSource(query.via);
  const viaShort = via === "more_ways" ? "more" : via === "org_page" ? "org" : null;
  const event = await loadEvent(slug);
  if (!event) missing();

  const supabase = await createClient();
  const [{ data: stations }, { data: shifts }, { data: items }] = await Promise.all([
    supabase
      .from("stations")
      // Every column: showing arrives with the 20270105000000 update.
      .select("*")
      .eq("event_id", event.id)
      .order("sort_order")
      .order("created_at"),
    supabase
      .from("shifts")
      // Every column: adults_only and min_age arrive with the 20270102000000 update, and the page works without them.
      .select("*")
      .eq("event_id", event.id)
      .gt("ends_at", new Date().toISOString())
      .order("starts_at"),
    supabase.from("station_items").select("id, station_id, name, needed, claimed_count, host_note").eq("event_id", event.id).order("sort_order").order("created_at"),
    // Who's bringing what stays with the event's team (owner II2): the public sees only how many are still needed.
  ]);
  // Only jobs volunteers can sign up for. (Every job shows now; this keeps out any left hidden from before.)
  const showing = (stations ?? []).filter((st) => (st as { showing?: boolean }).showing !== false);

  const tz = event.timezone;
  const multiDay = event.starts_on !== event.ends_on;
  // Spots saved for adults that each shift still needs (counts only; after the 20270110000000 update).
  const { data: needRows } = await supabase.rpc("shift_adult_needs", { p_event_id: event.id });
  const adultsNeeded = new Map(((needRows ?? []) as { shift_id: string; adults_needed: number }[]).map((r) => [r.shift_id, r.adults_needed]));
  // Check-in stations first, in the host's order: they matter most on the day.
  const publicStations: PublicStation[] = sortStations(showing)
    .map((st) => ({
      // Only what the form shows (the query reads every column).
      id: st.id,
      name: st.name,
      // A volunteer event's place: "Report to" for a job once it's checked on More options, "Drop-off" for a list (one
      // rule, reportTo: B4, P3); other kinds show theirs as today.
      location: event.event_type === "volunteer" ? (reportTo(st, event.event_type)?.text ?? null) : st.location,
      placeLabel: event.event_type === "volunteer" ? (reportTo(st, event.event_type)?.label ?? null) : null,
      instructions: st.instructions,
      adults_only: st.adults_only,
      // "1 spot per shift kept for an adult (18+)" under a job (C3); lists have no adults needed (N5 changed).
      minAdults: event.event_type === "volunteer" && st.signup_kind !== "items" && !st.adults_only ? (st.min_adults ?? null) : null,
      // An items station takes items to bring, never time slots.
      shifts: (st.signup_kind === "items" ? [] : (shifts ?? []))
        .filter((s) => s.station_id === st.id)
        .map((s) => ({
          id: s.id,
          title: s.title,
          description: s.description,
          when: `${multiDay ? `${formatDate(utcToZonedDate(s.starts_at, tz), { year: undefined })} · ` : ""}${formatTimeRange(s.starts_at, s.ends_at, tz)}`,
          startsAt: s.starts_at,
          endsAt: s.ends_at,
          spotsLeft: s.max_capacity - s.registered_count,
          adultsOnly: st.adults_only || Boolean((s as { adults_only?: boolean }).adults_only),
          minAge: (s as { min_age?: number | null }).min_age ?? null,
          adultsNeeded: adultsNeeded.get(s.id) ?? 0,
        })),
      items: (items ?? [])
        .filter((i) => i.station_id === st.id)
        .map((i) => ({
          id: i.id,
          name: i.name,
          left: i.needed - i.claimed_count,
          needed: i.needed,
          note: (i as { host_note?: string | null }).host_note ?? null,
        })),
    }))
    .filter((st) => st.shifts.length > 0 || st.items.length > 0);

  // A volunteer event's closed part (spec 2026-12-07, R3-B10): its shifts or items stay in view, and can't be picked.
  const vol = event.event_type === "volunteer";
  const itemsClosed = vol && event.items_signup_closed;
  const shiftsClosed = vol && event.shifts_signup_closed;
  const formStations = publicStations
    .map((st) => ({ ...st, shifts: shiftsClosed ? [] : st.shifts, items: itemsClosed ? [] : st.items }))
    .filter((st) => st.shifts.length > 0 || st.items.length > 0);
  const partClosed = (itemsClosed || shiftsClosed) && publicStations.length > 0;
  // Every part this page offers is closed: no form, as when sign-up is closed.
  const allPartsClosed = partClosed && formStations.length === 0;
  const itemsOnly = vol && event.uses_items && !event.uses_shifts;
  // On fair day, volunteers who show up are added at the volunteer desk instead.
  const fairDay = hasBooths(event.event_type) && eventPhase(event, new Date()) === "day";
  const isOpen = signupIsOpen(event) && !fairDay;
  // Switched on and waiting for its day (in the event's time zone): the page says when.
  const opensOn = !fairDay && signupState(event) === "later" ? event.volunteer_signup_opens_on! : null;
  const mapUrl = `https://www.google.com/maps/search/?${new URLSearchParams({
    api: "1",
    query: event.venue_address,
    ...(event.venue_place_id ? { query_place_id: event.venue_place_id } : {}),
  })}`;

  // Every shift (and item to bring) taken: the page leads with "More ways to help" instead of a form.
  const allTaken =
    publicStations.length > 0 &&
    publicStations.every((st) => st.shifts.every((sh) => sh.spotsLeft <= 0) && st.items.every((it) => it.left <= 0));
  const published = event.status === "published";
  const closed = published && ((!isOpen && !opensOn) || allPartsClosed);
  const mode: MoreMode = closed ? "closed" : isOpen && allTaken ? "full" : "open";
  const [keepsHistory, pageOn, contact, organizerName] = await Promise.all([
    keepsVolunteerHistory(event.id),
    published ? orgPageOn(event.id) : false,
    closed && !fairDay ? closedContact(event.id) : null,
    loadOrganizerName(slug),
  ]);
  const organizer = organizerName ?? event.name;
  // Trust signals (2026-12-17): the group's name under the event's, and the facts the form's words need. History is
  // only for shift sign-ups.
  const trust = { organizer, lastDay: event.ends_on, slug, keepsHistory: keepsHistory && !itemsOnly };
  const more = published ? (
    <Suspense fallback={null}>
      <MoreWays eventId={event.id} mode={mode} />
    </Suspense>
  ) : null;

  // The confirm step: another event's "More ways to help" (or the organization page) chose a shift here. Never a
  // shift already under way.
  const now = new Date();
  const shiftList: ConfirmShift[] = publicStations.flatMap((st) =>
    st.shifts.filter((sh) => new Date(sh.startsAt) > now).map((sh) => ({
      id: sh.id,
      job: st.name,
      when: `${formatDate(utcToZonedDate(sh.startsAt, tz), { year: undefined })} · ${formatTimeRange(sh.startsAt, sh.endsAt, tz)}`,
      clock: formatTime(sh.startsAt, tz),
      spotsLeft: sh.spotsLeft,
      startsAt: sh.startsAt,
    })),
  );
  // "Signing up your child?" and the under-13 link (`?who=children`): only children, with the link's shift going to the
  // first child. `who` is read only as "children"; a plain `?shift=` without it (or without `via`) stays ignored.
  const forChildren = query.who === "children";
  // The under-13 link can carry several shifts (`shift` repeated, at most LINK_SHIFTS_MAX): all go to the first child.
  const linkShifts = (Array.isArray(query.shift) ? query.shift : query.shift ? [query.shift] : []).slice(0, LINK_SHIFTS_MAX).filter((id) => isUuid(id));
  const wanted = (viaShort || forChildren) && isOpen && linkShifts.length ? shiftList.find((sh) => sh.id === linkShifts[0]) : undefined;
  const moreShifts = forChildren && wanted ? linkShifts.slice(1).filter((id) => shiftList.some((sh) => sh.id === id)) : [];
  const fresh = query.fresh === "1";
  // "Under 18? Use the full sign-up form" (and "Use different details" from there): the full form, shift checked.
  const fullForm = query.form === "full" || forChildren;
  const remembered = viaShort && !fresh ? await loadRemembered(event.id) : null;
  // Under-18s (and anyone adding people) use the full form, with the shift checked.
  const confirmStep = wanted && !remembered?.minor && !fullForm;
  const stepHref = (extra: Record<string, string>) => `/e/${slug}/volunteer?${new URLSearchParams({ ...(wanted ? { shift: wanted.id } : {}), via: viaShort ?? "", ...extra })}`;

  // With the account's color, the event name sits on a full-width band of it. The confirm step's band is short, so
  // its button shows without scrolling on a phone.
  const band = !!(await loadEventBrand(slug)).color;
  // A volunteer event's open sheet is a step-through (spec 2026-12-09): its heading is in full on the first screens and
  // short after, and the event's notes show two lines with Show more (L37).
  const stepped = vol && mode === "open" && !opensOn && publicStations.length > 0;
  const dayLine = (
    <>
      {/* The day and the event's hours, with the zone (built check); without hours yet, the zone alone. */}
      {formatDateRange(event.starts_on, event.ends_on)} ·{" "}
      {vol && event.window_start && event.window_end ? formatTimeRange(event.window_start, event.window_end, tz) : `All times ${zoneName(tz)}`}
    </>
  );
  const volHeading = (
    <EventHeading band={band} eyebrow={itemsOnly ? "Sign-up" : "Volunteer sign-up"} title={event.name}>
      <TrustLine organizer={organizer} />
      <p className="mt-3 text-muted">{dayLine}</p>
      <p className="text-muted">
        {[event.venue_name, event.venue_address].filter(Boolean).join(" · ")} ·{" "}
        <a
          href={mapUrl}
          target="_blank"
          rel="noreferrer"
          aria-label="Map, opens in a new tab"
          className="py-3 font-medium text-brand underline underline-offset-4"
        >
          Map
        </a>
      </p>
      {event.public_notes && <ClampedNotes text={event.public_notes} />}
    </EventHeading>
  );
  const heading = confirmStep ? (
    <EventHeading band={band} title={event.name} compact>
      <TrustLine organizer={organizer} />
      <p className="mt-2 text-sm text-muted">
        {formatDateRange(event.starts_on, event.ends_on)} · {[event.venue_name, event.venue_address].filter(Boolean).join(" · ")}
      </p>
    </EventHeading>
  ) : stepped ? (
    <SheetHeading
      full={volHeading}
      short={
        <EventHeading band={band} eyebrow={itemsOnly ? "Sign-up" : "Volunteer sign-up"} title={event.name} compact>
          <TrustLine organizer={organizer} promise={false} />
          <p className="mt-2 text-muted">{dayLine}</p>
        </EventHeading>
      }
    />
  ) : vol ? (
    volHeading
  ) : (
    <EventHeading band={band} eyebrow={itemsOnly ? "Sign-up" : "Volunteer sign-up"} title={event.name}>
      <TrustLine organizer={organizer} />
      <p className="mt-3 text-muted">
        {/* The day and the event's hours, with the zone (built check); without hours yet, the zone alone. */}
        {formatDateRange(event.starts_on, event.ends_on)} ·{" "}
        {vol && event.window_start && event.window_end ? formatTimeRange(event.window_start, event.window_end, tz) : `All times ${zoneName(tz)}`}
      </p>
      <p className="mt-1 text-muted">
        {[event.venue_name, event.venue_address].filter(Boolean).join(" · ")} ·{" "}
        <a href={mapUrl} target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-4 hover:underline">
          Map
        </a>
      </p>
      {event.public_notes && <p className="mt-4 leading-7">{event.public_notes}</p>}
    </EventHeading>
  );

  // Under the sheet it's the sheet's last line (content to what's under it); on its own it's a new section (spacing
  // standard 2026-12-09).
  const alreadySignedAt = (under: boolean) => (
    <p className={vol ? `${under ? "mt-3" : "mt-6 sm:mt-8"} text-center text-sm` : "mt-10 text-center text-sm text-muted"}>
      Already signed up?{" "}
      <Link
        href="/my"
        className={
          vol
            ? "py-3 font-semibold text-brand underline underline-offset-4"
            : "font-medium text-brand underline-offset-4 hover:underline"
        }
      >
        Go to My volunteering
      </Link>
    </p>
  );
  const alreadySigned = alreadySignedAt(false);

  if (confirmStep && wanted) {
    return (
      <TrustProvider value={trust}>
        <EventHeaderBar slug={slug} />
        {band && heading}
        <main className={`mx-auto w-full max-w-2xl flex-1 px-4 ${vol ? "py-4 sm:py-8" : "py-4 sm:py-10"}`}>
          {!band && (vol ? <div className="[&_header]:mt-0">{heading}</div> : heading)}
          <div className={band ? "" : vol ? "mt-4" : "mt-5"}>
            <ConfirmStep
              action={confirmWithPass.bind(null, event.id)}
              forget={forgetDevice}
              shift={wanted}
              shifts={shiftList}
              remembered={
                remembered
                  ? {
                      name: remembered.fullName,
                      email: maskEmail(remembered.email),
                      phoneEnding: phoneEnding(remembered.phone),
                      from: remembered.eventId === event.id ? null : remembered.eventName,
                    }
                  : null
              }
              needs={{ name: !remembered, email: !remembered, phone: !remembered?.phone }}
              via={viaShort!}
              pickHref={`/e/${slug}/volunteer?via=${viaShort}`}
              underHref={stepHref({ form: "full", minor: "1", fresh: "1" })}
              childHref={stepHref(remembered ? { form: "full", who: "children" } : { form: "full", fresh: "1", who: "children" })}
              differentHref={stepHref({ fresh: "1" })}
              backHref={stepHref({})}
              startsFull={wanted.spotsLeft <= 0}
              more={more}
              vol={vol}
            />
          </div>
        </main>
      </TrustProvider>
    );
  }

  const topNote = (title: string, body: React.ReactNode) => (
    <Card className={`${vol ? "mt-4 sm:mt-6" : "mt-8"} bg-brand-soft`}>
      <p className="font-medium">{title}</p>
      {body && <div className={`mt-1 text-sm ${vol ? "" : "leading-6"}`}>{body}</div>}
    </Card>
  );

  return (
    <TrustProvider value={trust}>
    {/* An items-only page has no Sign in (spec 2026-12-07, screen 21): nobody needs an account to bring something. */}
    <EventHeaderBar slug={slug}>{itemsOnly ? <span /> : undefined}</EventHeaderBar>
    {band && heading}
    <main className={`mx-auto w-full max-w-2xl flex-1 px-4 ${vol ? "py-4 sm:py-8" : "py-8 sm:py-12"}`}>
      {!band && (vol ? <div className="[&_header]:mt-0">{heading}</div> : heading)}

      {opensOn && (
        <Card className={`${vol ? "mt-4 sm:mt-6" : "mt-8"} border-2 border-brand`}>
          <p className="text-lg font-semibold">
            <LineIcon name="calendar" inline />
            Volunteer sign-up opens {signupWhen(event)}
          </p>
          <p className="mt-1 text-sm text-muted">
            {vol
              ? `Opens ${signupWhen(event, { zone: true })}. You can look over the shifts now.`
              : `Opens at ${signupOpensClock(tz)}, the start of ${signupDay(opensOn)}. You can look over the shifts now.`}
          </p>
          {/* A calendar file for the opening day, linking back here (nothing is emailed). */}
          <a
            href={`/e/${slug}/volunteer/opens`}
            className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4"
          >
            Add a reminder to my calendar
          </a>
          <RefreshAt at={signupOpensAt(opensOn, tz, event.volunteer_signup_opens_at).toISOString()} />
        </Card>
      )}
      {!published &&
        topNote(
          "Preview: this page isn't public yet.",
          <p className="text-muted">Only your team can see it. Publish the event and open volunteer sign-up to start taking sign-ups.</p>,
        )}
      {published && isOpen && partClosed &&
        [itemsClosed && publicStations.some((st) => st.items.length > 0) ? "items" : null, shiftsClosed && publicStations.some((st) => st.shifts.length > 0) ? "shifts" : null]
          .filter(Boolean)
          .map((part) => (
            <div key={part}>
              {topNote(
                part === "items" ? "Item sign-up is closed" : "Shift sign-up is closed",
                <p>
                  {part === "items"
                    ? "The organizer isn't taking new items. If you already signed up, you're still on the list"
                    : "The organizer isn't taking new shift sign-ups. If you already signed up, you're still on the list"}
                </p>,
              )}
            </div>
          ))}
      {closed && !(isOpen && allPartsClosed) &&
        topNote(
          fairDay ? "Online sign-up is closed on fair day." : "Volunteer sign-up is closed.",
          fairDay ? (
            <p>Want to help today? Find the volunteer desk at the fair, and they&apos;ll add you to a shift.</p>
          ) : contact ? (
            <p>
              Questions? Email the organizer at{" "}
              <a href={`mailto:${contact}`} className="font-semibold text-brand underline underline-offset-4 [overflow-wrap:anywhere]">
                {contact}
              </a>
            </p>
          ) : null,
        )}
      {mode === "full" && topNote("Every shift is full.", <p>Thank you to everyone who signed up.</p>)}

      {mode !== "open" ? (
        // Full or closed: "More ways to help" right under the note; this event's shifts read-only behind a disclosure.
        <>
          {more}
          {publicStations.length > 0 && <ClosedShifts vol={vol} stations={publicStations} />}
        </>
      ) : (
        <div className={stepped ? "mt-4" : vol ? "mt-6 sm:mt-8" : "mt-8"}>
          {publicStations.length === 0 ? (
            <>
              <Card>
                <p className="text-muted">Nothing is open for sign-up right now.</p>
              </Card>
              {more}
            </>
          ) : (
            <SignupForm
              action={signUpVolunteer.bind(null, event.id)}
              spots={currentSpots.bind(null, event.id)}
              stations={formStations}
              vol={vol}
              disabled={!isOpen}
              opensOn={opensOn ? signupWhen(event) : undefined}
              via={via === "direct" ? undefined : via}
              more={more}
              moreBelow={pageOn}
              initialShift={wanted?.id}
              // Remembered details fill in the form from these links (name and email, and "Phone ending 0142": the
              // number stays on the server, which reads it again when the form is sent).
              prefill={
                remembered && !remembered.minor
                  ? {
                      name: remembered.fullName,
                      email: remembered.email,
                      phoneEnding: phoneEnding(remembered.phone),
                      differentHref: stepHref({ fresh: "1", ...(fullForm ? { form: "full" } : {}) }),
                    }
                  : undefined
              }
              startMinor={fullForm && query.minor === "1"}
              startChild={forChildren}
              moreShifts={moreShifts}
              footer={alreadySignedAt(true)}
              tz={tz}
              zone={zoneName(tz)}
            />
          )}
        </div>
      )}

      {(mode !== "open" || publicStations.length === 0) && alreadySigned}
    </main>
    </TrustProvider>
  );
}

/** Full or closed: this event's shifts and items to bring, read-only, behind a line named for what's in it. */
function ClosedShifts({ stations, vol }: { stations: PublicStation[]; vol: boolean }) {
  const shifts = stations.some((st) => st.shifts.length > 0);
  const items = stations.some((st) => st.items.length > 0);
  return (
    <details className={`group ${vol ? "mt-6 sm:mt-8" : "mt-10"} rounded-lg border border-border bg-surface`}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{!vol ? "See the shifts" : shifts && items ? "See the shifts and items" : items ? "See the items to bring" : "See the shifts"}</span>
        <svg aria-hidden viewBox="0 0 20 20" className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="space-y-4 border-t border-border p-4">
        {stations.map((st) => (
          <div key={st.id}>
            <h3 className="font-semibold">{st.name}</h3>
            <ul className="mt-2 space-y-2">
              {st.shifts.map((s) => (
                <li key={s.id} className={`flex ${vol ? "min-h-11 py-2" : "min-h-14 py-2.5"} items-center gap-3 rounded-lg border border-border px-3`}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{s.when}</span>
                    <span className="block text-sm text-muted">{s.title}</span>
                  </span>
                  <span className="shrink-0 text-sm font-medium">{s.spotsLeft <= 0 ? "Full" : vol ? `${s.spotsLeft} ${s.spotsLeft === 1 ? "spot" : "spots"} left` : `${s.spotsLeft} left`}</span>
                </li>
              ))}
              {st.items.map((it) => (
                <li key={it.id} className={`flex min-h-11 items-center gap-3 rounded-lg border border-border px-3 ${vol ? "py-2" : "py-2.5"}`}>
                  <span className="min-w-0 flex-1 font-medium">{it.name}</span>
                  <span className="shrink-0 text-sm font-medium">{it.left <= 0 ? "Covered" : `${it.left} of ${it.needed} still needed`}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}
