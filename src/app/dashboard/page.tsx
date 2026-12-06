import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Badge, Card } from "@/components/ui";
import { canDuplicateKind, duplicateHref } from "@/lib/duplicate-words";
import { requireUser } from "@/lib/auth";
import { registrationIsOpen } from "@/lib/bands";
import { getMyOrganization, type Organization } from "@/lib/data";
import { freeStatus, freeStatusLong } from "@/lib/admin";
import { accountCampaign, freeContents } from "@/lib/campaign-server";
import { dayWords } from "@/lib/campaign";
import { freeKindsWords, kindFullNoun } from "@/lib/pricing";
import { brand } from "@/lib/brand";
import { conferenceBookedCount } from "@/lib/conference-access";
import { createClient } from "@/lib/supabase/server";
import { invitedAs } from "@/lib/invited-as";
import { formatDate, formatDateRange, formatTime, utcToZonedDate, zoneAbbreviation } from "@/lib/time";
import { AutoRefresh } from "@/components/auto-refresh";
import { DayStatusPill } from "@/components/day-status";
import { eventPhase, type BandDay } from "@/lib/contest-day";
import { bandSteps, dayStatus, type DayStatus, type ProgressRow } from "@/lib/director-day";
import { groupState, type Mark, type Tone } from "@/lib/festival-day";
import { eventTypeLabel, groupWords, hasConferences, hasEnsembles, hasRooms } from "@/lib/event-types";
import type { createClient as CreateClient } from "@/lib/supabase/server";
import { RequestAccess } from "@/components/request-access";
import { OnboardingForm } from "./onboarding-form";
import { LockIcon, NewEventButton } from "@/components/event-type-picker";
import { endedSentence, holdingEvent, loadAccountHost, loadAccountPlan, pickerGroups, planEnded, spotTaken, startableTypes, typeNotes, typeWords, type AccountHost } from "@/lib/plan";
import { PlanAsk } from "@/components/plan-ask";
import { setupChecklist, type SetupChecklist, type SetupFacts } from "@/lib/setup-checklist";
import { loadSetupFacts } from "@/lib/setup-facts";
import { SuccessToast } from "@/components/toaster";
import { IconTile, LineIcon } from "@/components/line-icon";
import type { IconName } from "@/lib/icons";
import { signupDay, signupDayShort, signupOpensLaterOn } from "@/lib/volunteer-signup";
import { loadOrgPageAccounts } from "@/lib/org-page-summary";
import { OrgPageCards } from "@/components/org-page-cards";
import { pilotOver, pricingPageLive } from "@/lib/site-pricing";
import { startHref } from "@/components/site-prices";
import { pilotCta } from "@/lib/pilot";

export const metadata: Metadata = { title: "My events" };

type EventSummary = {
  id: string;
  name: string;
  status: string;
  timezone: string;
  starts_on: string;
  ends_on: string;
  venue_name: string | null;
  venue_address: string;
  event_type: string | null;
  organization_id: string;
  volunteer_signup_open: boolean;
  /** The day volunteer sign-up opens by itself (volunteer events and fairs), or null. */
  volunteer_signup_opens_on?: string | null;
  /** A meetings or conferences draft whose day and hours aren't picked yet: its dates are only placeholders. */
  timesUnset?: boolean;
};

type MyBand = {
  id: string;
  band_name: string;
  school_name: string;
  events:
    | (EventSummary & {
        band_registration_open: boolean;
        band_registration_deadline: string | null;
        band_registration_opens_on: string | null;
        performance_order_published: boolean;
        finalists_revealed: boolean;
        ready_minutes_before: number;
        finals_ready_minutes_before: number;
      })
    | null;
  // Only readable once the host publishes, so these double as "times are posted".
  performance_slots: { perform_at: string | null } | { perform_at: string | null }[] | null;
  finals_slots: { perform_at: string | null }[];
  /** Festivals: the group's room times (readable once posted). */
  room_slots?: { starts_at: string }[];
};

type DraftStatus = {
  /** The setup checklist (the soonest few drafts only). */
  checklist: SetupChecklist | null;
  planBlock: SetupFacts["planBlock"];
  /** The kind in plan words when the account's own package doesn't include it ("school fairs"). */
  kindLocked: string | null;
  daysAway: number;
  /** A line about the event pass publishing it would use. */
  pass: string | null;
};

/** Days until an event starts, in its own time zone. */
function daysUntil(e: { starts_on: string; timezone: string }) {
  const today = utcToZonedDate(new Date().toISOString(), e.timezone);
  return Math.round((Date.parse(e.starts_on) - Date.parse(today)) / 86_400_000);
}

/** Why the plan won't let a draft publish (no setup read): for drafts past the first few. */
async function publishBlockOnly(supabase: Awaited<ReturnType<typeof CreateClient>>, eventId: string): Promise<SetupFacts["planBlock"]> {
  const { data, error } = await supabase.rpc("org_can_publish", { p_event: eventId });
  return !error && typeof data === "string" ? { reason: data, other: null } : null;
}

/** How many drafts on My events show their next step (each reads that event's setup). */
const MAX_DRAFT_STEPS = 6;

type StaffEvent = { role: "volunteer_director" | "section_lead" | "co_host"; events: EventSummary | null };

const EVENT_COLUMNS = "id, organization_id, name, status, timezone, starts_on, ends_on, venue_name, venue_address, event_type, volunteer_signup_open, volunteer_signup_opens_on";

/** Has the event ended, in its own time zone? */
function isPast(e: { ends_on: string; timezone: string }) {
  return e.ends_on < utcToZonedDate(new Date().toISOString(), e.timezone);
}

/**
 * Within 4 weeks of its first day (owner decision, 2026-11-20): My events offers "Duplicate event" only on past events
 * and these, when planning next time's is likely. 4 weeks: about a month out, when organizers start on the next
 * one. Event settings and New event always offer it.
 */
const DUPLICATE_SOON_WEEKS = 4;
function isSoon(e: { starts_on: string; timezone: string }) {
  const today = utcToZonedDate(new Date().toISOString(), e.timezone);
  const until = Math.round((Date.parse(`${e.starts_on}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  return until <= DUPLICATE_SOON_WEEKS * 7;
}

/** Is it on today, in its own time zone? */
function isToday(e: { starts_on: string; ends_on: string; timezone: string }) {
  const today = utcToZonedDate(new Date().toISOString(), e.timezone);
  return e.starts_on <= today && today <= e.ends_on;
}

/**
 * Where a host goes on the day, by event type: the first job in the event-day bar
 * (src/lib/event-day-actions.ts), with the same words. Keep the two in step.
 */
const DAY_SCREEN: Record<string, { path: string; label: string }> = {
  band_contest: { path: "contest-day", label: "Check on every band" },
  group_event: { path: "event-day", label: "Mark groups arrived" },
  school_visit: { path: "parents/check-in", label: "Check in parents" },
  conference: { path: "conferences/meetings", label: "Run today's meetings" },
  fair: { path: "booths/check-in", label: "Check in booths and partners" },
  volunteer: { path: "volunteers", label: "Check in volunteers" },
};

/** Who has signed up so far, per event: the one number each kind of event runs on. */
async function signupCounts(supabase: Awaited<ReturnType<typeof CreateClient>>, events: EventSummary[]) {
  const ids = (match: (t: string | null) => boolean) => events.filter((e) => match(e.event_type)).map((e) => e.id);
  const tally = async (table: string, eventIds: string[], onlyActive = false) => {
    if (!eventIds.length) return [] as { event_id: string }[];
    let q = supabase.from(table).select("event_id").in("event_id", eventIds);
    if (onlyActive) q = q.is("scratched_at", null);
    return ((await q).data ?? []) as { event_id: string }[];
  };
  const rows = (
    await Promise.all([
      tally("bands", ids(hasEnsembles), true),
      tally("parent_registrations", ids((t) => t === "school_visit")),
      // Bookings are the teacher's alone; other hosts on the account get the count.
      Promise.all(
        ids(hasConferences).map(async (id) => Array.from({ length: await conferenceBookedCount(supabase, id) }, () => ({ event_id: id }))),
      ).then((r) => r.flat()),
      tally("fair_booths", ids((t) => t === "fair")),
      tally("volunteers", ids((t) => t === "volunteer")),
    ])
  ).flat();
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.event_id, (counts.get(r.event_id) ?? 0) + 1);
  return counts;
}

function signupLine(type: string | null, n: number) {
  const plural = (one: string, many: string) => (n === 1 ? one : many);
  if (hasEnsembles(type)) {
    const w = groupWords(type);
    return n ? `${n} ${plural(w.one, w.many)} registered` : `No ${w.many} registered yet`;
  }
  if (type === "school_visit") return n ? `${n} ${plural("family", "families")} registered` : "No families registered yet";
  if (hasConferences(type)) return n ? `${n} ${plural("meeting", "meetings")} booked` : "No meetings booked yet";
  if (type === "fair") return n ? `${n} ${plural("booth", "booths")} added` : "No booths added yet";
  return n ? `${n} ${plural("volunteer", "volunteers")} signed up` : "No volunteers signed up yet";
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const { deleted, withdrawn, stopped } = await searchParams;
  const user = await requireUser();
  const supabase = await createClient();
  const [org, { data: orgRows }, { data: staffRows }, { data: bandRows }] = await Promise.all([
    getMyOrganization(),
    // Every organization you host or co-host (RLS shows only your own).
    supabase.from("organizations").select("id, name").order("created_at"),
    supabase.from("event_staff").select(`role, events(${EVENT_COLUMNS})`).eq("user_id", user.id),
    supabase
      .from("bands")
      .select(
        `id, band_name, school_name,
         events(${EVENT_COLUMNS}, band_registration_open, band_registration_deadline, band_registration_opens_on, performance_order_published, finalists_revealed, ready_minutes_before, finals_ready_minutes_before),
         performance_slots(perform_at), finals_slots(perform_at), room_slots(starts_at)`,
      )
      .eq("director_user_id", user.id),
  ]);
  const myBands = ((bandRows ?? []) as unknown as MyBand[])
    .filter((b): b is MyBand & { events: NonNullable<MyBand["events"]> } => b.events != null)
    .sort((a, b) => a.events.starts_on.localeCompare(b.events.starts_on) || a.band_name.localeCompare(b.band_name));
  // On the day: each band's status at a glance (on track, coming up, running late).
  const now = new Date();
  const live = new Map(
    (
      await Promise.all(
        myBands
          .filter((b) => b.events.performance_order_published && eventPhase(b.events, now) === "day")
          .map(async (b) => [b.id, await liveStatus(b, now)] as const),
      )
    ).filter((x): x is readonly [string, LiveStatus] => x[1] != null),
  );
  const helping = ((staffRows ?? []) as unknown as StaffEvent[])
    .filter((r): r is StaffEvent & { events: EventSummary } => r.events != null)
    .sort((a, b) => a.events.starts_on.localeCompare(b.events.starts_on));

  // FieldCommand staff: a way in to the pilot requests from the home page.
  const { data: isAdmin } = await supabase.rpc("is_platform_admin");
  // New hosts are invited by FieldCommand (has_host_invitation); admins can always set one up.
  const mayHost = !org && (Boolean(isAdmin) || (await supabase.rpc("has_host_invitation")).data === true);
  const newRequests = isAdmin
    ? ((await supabase.from("pilot_requests").select("id", { count: "exact", head: true }).eq("status", "new")).count ?? 0)
    : 0;

  const orgs = orgRows ?? [];
  // Who can duplicate an event (the Account Host and Co-hosts of every event): Duplicate event on its card.
  const adminOrgs = new Set(
    (await Promise.all(orgs.map(async (o) => ((await supabase.rpc("is_org_admin", { org: o.id })).data ? o.id : null)))).filter(Boolean) as string[],
  );
  const hosted = orgs.length
    ? ((
        await supabase
          .from("events")
          .select(EVENT_COLUMNS)
          .in("organization_id", orgs.map((o) => o.id))
          .order("starts_on", { ascending: true })
      ).data ?? []) as EventSummary[]
    : [];

  // Meetings and conferences drafts with no day or hours picked: say so instead of a placeholder date.
  const bookingDrafts = hosted.filter((e) => e.status !== "published" && hasConferences(e.event_type)).map((e) => e.id);
  if (bookingDrafts.length) {
    const { data: saved } = await supabase.from("conference_settings").select("event_id").in("event_id", bookingDrafts).not("times_saved_at", "is", null);
    const set = new Set((saved ?? []).map((r) => r.event_id as string));
    for (const e of hosted) if (bookingDrafts.includes(e.id) && !set.has(e.id)) e.timesUnset = true;
  }
  // Today's events first, then the rest by date.
  hosted.sort((a, b) => Number(isToday(b)) - Number(isToday(a)));
  const counts = await signupCounts(
    supabase,
    hosted.filter((e) => e.status === "published" && !isPast(e)),
  );
  const mixedHosted = new Set(hosted.map((e) => e.event_type)).size > 1;
  const mixedHelping = new Set(helping.map((r) => r.events.event_type)).size > 1;
  // A director's bands at the same contest share one card.
  const byEvent = new Map<string, DirectorBand[]>();
  for (const b of myBands) byEvent.set(b.events.id, [...(byEvent.get(b.events.id) ?? []), b]);
  const bandsByEvent = [...byEvent.values()];

  if (!org && helping.length === 0 && myBands.length === 0) {
    // People who only volunteer belong on their shifts page, not host setup.
    const { count } = await supabase.from("volunteers").select("id", { count: "exact", head: true });
    if (count) redirect("/my");
    return (
      <div className={`mx-auto ${mayHost ? "max-w-lg" : "max-w-2xl"}`}>
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
          {mayHost ? "Welcome. Let's set up your account" : `Welcome to ${brand.name}`}
        </h1>
        {mayHost ? (
          <>
            <p className="mt-2 leading-7 text-muted">A few details, then you can create your first event. You can invite co-hosts later.</p>
            <Card className="mt-8">
              <OnboardingForm {...(await invitedAs(user.email))} />
            </Card>
          </>
        ) : (
          <div className="mt-8">
            <RequestAccess email={user.email} />
          </div>
        )}
        <p className="mt-6 text-sm text-muted">
          Registering a band for someone else&apos;s contest? Use the registration link the host sent you.
        </p>
      </div>
    );
  }

  const teacher = org?.account_kind === "teacher";
  // New event leads with the package's kinds plus any with an unused pass; any other kind can be tried.
  const plan = org ? await loadAccountPlan(supabase, org.id) : null;
  const included = plan ? startableTypes(plan) : teacher ? ["conference"] : undefined;
  const ownEvents = org ? hosted.filter((e) => e.organization_id === org.id) : [];
  // One sentence for what ended (a free pilot or trial, or a lapsed plan), used by the notice and the picker.
  // An account from a sign-up offer says so ("from the TMEA 2027 offer"), never "free pilot".
  const campaign = org ? await accountCampaign(supabase, org.id) : null;
  const ended = org ? endedSentence(plan, freeStatusLong(org), org.subscription_status, campaign) : null;
  const freeRow = campaign && org?.subscription_status === "comped" && freeStatus(org)?.ended ? await freeContents() : null;
  const freeOffer = freeRow ? { name: freeRow.name, kinds: freeKindsWords(freeRow, kindFullNoun) } : null;
  const newEvent = (
    <NewEventButton
      included={included}
      notes={plan ? typeNotes(plan, ownEvents) : undefined}
      lead={plan && planEnded(plan) ? "conference" : undefined}
      groups={pickerGroups(plan, included, ended)}
    />
  );
  // Each upcoming draft's next step, from the same checklist as its event page. Only the
  // soonest few read their whole setup; every draft gets the plan check (one call).
  const upcomingDrafts = ownEvents.filter((e) => e.status === "draft" && !isPast(e));
  const passFor = (type: string | null) => (plan && type && !plan.event_types.includes(type) ? (plan.passes_unused[type] ?? 0) : 0);
  // Drafts made by duplicating: where each came from, on its card until it's published (hosts read event_copies).
  const draftIds = ownEvents.filter((e) => e.status === "draft").map((e) => e.id);
  const { data: copyRows } = draftIds.length
    ? await supabase.from("event_copies").select("event_id, source_event_id").in("event_id", draftIds).is("first_published_at", null)
    : { data: [] as { event_id: string; source_event_id: string | null }[] };
  // The source's name and date from the event itself (what's stored about a copy keeps ids only).
  const sourceIds = [...new Set(((copyRows ?? []) as { source_event_id: string | null }[]).map((c) => c.source_event_id).filter(Boolean))] as string[];
  const { data: sourceRows } = sourceIds.length
    ? await supabase.from("events").select("id, name, starts_on").in("id", sourceIds)
    : { data: [] as { id: string; name: string; starts_on: string }[] };
  const copiedFrom = new Map(
    ((copyRows ?? []) as { event_id: string; source_event_id: string | null }[])
      .map((c) => [c.event_id, (sourceRows ?? []).find((r) => r.id === c.source_event_id)] as const)
      .filter(([, src]) => src)
      .map(([id, src]) => [id, `${src!.name} (${formatDate(src!.starts_on, { weekday: undefined })})`]),
  );
  // A copy with "[new date]" left can't publish yet: its card says so (the same fact as its event page).
  const newDatesLeft = new Map<string, number>(
    await Promise.all(
      [...copiedFrom.keys()].map(async (id) => {
        const { data } = await supabase.rpc("copy_new_date_spots", { p_event: id });
        return [id, ((data ?? []) as { count: number }[]).reduce((n, x) => n + x.count, 0)] as [string, number];
      }),
    ),
  );
  const drafts = new Map<string, DraftStatus>(
    await Promise.all(
      upcomingDrafts.map(async (e, i) => {
        const facts = i < MAX_DRAFT_STEPS ? await loadSetupFacts(e.id) : null;
        const planBlock = facts ? (facts.planBlock ?? null) : await publishBlockOnly(supabase, e.id);
        const type = e.event_type ?? "band_contest";
        // More drafts of a kind than unused passes: only the first one published gets the pass.
        const sharing = upcomingDrafts.filter((d) => d.event_type === e.event_type).length;
        const passes = planBlock ? 0 : passFor(e.event_type);
        return [
          e.id,
          {
            checklist: facts ? setupChecklist(facts) : null,
            planBlock,
            kindLocked: plan && !plan.own_event_types.includes(type) ? typeWords(type) : null,
            daysAway: daysUntil(e),
            pass: passes
              ? sharing > passes
                ? `You have ${passes} event ${passes === 1 ? "pass" : "passes"} for ${sharing} drafts like this: the first ${passes === 1 ? "one" : passes} you publish ${passes === 1 ? "uses it" : "use them"}`
                : "Publishing uses your event pass"
              : null,
          },
        ] as const;
      }),
    ),
  );
  // The conference using the one free spot after a plan ends, marked on its card.
  const spotHolder = plan && planEnded(plan) && plan.one_at_a_time.includes("conference") ? holdingEvent("conference", ownEvents) : undefined;
  // Who can get or renew the plan: the Account Host, or ask them. Only when there's something to say.
  const accountHost =
    org && (ended || freeStatus(org)?.soon || [...drafts.values()].some((d) => d.planBlock)) ? await loadAccountHost(supabase, org.id, user.id) : null;
  // The organization page at a glance, one card per account (the Account Host and Co-hosts of every event; not
  // teacher accounts).
  const orgPages = org && !teacher ? await loadOrgPageAccounts(supabase) : [];
  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">My events</h1>
        {deleted && <SuccessToast message="Event deleted." />}
        {withdrawn && <SuccessToast message="Registration withdrawn. The organizer has been emailed." />}
        {typeof stopped === "string" && <SuccessToast message={`You've stopped co-hosting ${stopped.slice(0, 120)}. We've told your Account Host.`} />}
        {isAdmin && (
          <Link
            href="/admin"
            className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-2 text-sm hover:border-brand/40"
          >
            <span className="font-semibold">Admin</span>
            <span className="whitespace-nowrap text-muted">
              {newRequests ? `${newRequests} new pilot request${newRequests === 1 ? "" : "s"} →` : "Open admin →"}
            </span>
          </Link>
        )}
      </div>
      {org && (
        <Section
          icon={teacher ? "apple" : "stadium"}
          title={teacher ? "Your conferences" : "Hosting"}
          description={
            teacher
              ? `Parent-teacher conferences you're running.${pilotOver() ? "" : " Free during the pilot."}`
              : `Events ${orgs.length > 1 ? orgs.map((o) => o.name).join(" and ") : org.name} ${orgs.length > 1 ? "are" : "is"} putting on.`
          }
          action={newEvent}
          notice={
            org && (
              <div className="space-y-4">
                <PlanNotice
                  org={org}
                  campaign={campaign}
                  freeOffer={freeOffer}
                  ended={ended}
                  spot={plan ? spotTaken(plan, ownEvents) : null}
                  accountHost={accountHost}
                  urgent={[...drafts.values()].some((d) => d.planBlock && d.daysAway >= 0 && d.daysAway <= 30)}
                />
                <OrgPageCards accounts={orgPages} />
              </div>
            )
          }
          items={hosted.map((e) => ({
            key: e.id,
            past: isPast(e),
            node: (
              <HostedCard
                event={e}
                showType={mixedHosted}
                signups={counts.get(e.id) ?? 0}
                draft={drafts.get(e.id)}
                spot={spotHolder?.id === e.id ? spotHolder.ends_on : null}
                ask={accountHost && org ? { host: accountHost, orgName: org.name } : null}
                duplicable={adminOrgs.has(e.organization_id) && canDuplicateKind(e.event_type) && (isPast(e) || (e.status !== "draft" && isSoon(e)))}
                copiedFrom={e.status === "draft" ? (copiedFrom.get(e.id) ?? null) : null}
                newDates={newDatesLeft.get(e.id) ?? 0}
              />
            ),
          }))}
          empty={
            <Card className="text-center">
              <h3 className="font-semibold">{teacher ? "No conferences yet" : "No events yet"}</h3>
              <p className="mx-auto mt-2 max-w-md leading-7 text-muted">
                {teacher
                  ? "Set up your first conference. Families can book once you publish it."
                  : "Create your first event. It stays a private draft until you publish it, so you can set everything up at your own pace."}
              </p>
              <div className="mt-4">
                {newEvent}
              </div>
            </Card>
          }
          nothingUpcoming={
            <Card className="text-center">
              <h3 className="font-semibold">{teacher ? "No upcoming conferences" : "No upcoming events"}</h3>
              <p className="mx-auto mt-2 max-w-md leading-7 text-muted">Your past ones are below.</p>
              <div className="mt-4">
                {newEvent}
              </div>
            </Card>
          }
        />
      )}

      {live.size > 0 && <AutoRefresh seconds={30} />}
      {myBands.length > 0 && (
        <Section
          icon={myBands.some((b) => hasRooms(b.events.event_type)) ? "group" : "band"}
          title={myBands.some((b) => hasRooms(b.events.event_type)) ? "Your groups" : "Competing"}
          description={
            myBands.some((b) => hasRooms(b.events.event_type)) ? "Festivals and contests your groups are registered for" : "Your bands' registrations at contests."
          }
          items={bandsByEvent.map((bands) => ({
            key: bands[0].events.id,
            past: isPast(bands[0].events),
            node: <BandCard bands={bands} live={live} />,
            wide: hasRooms(bands[0].events.event_type) && bands.length > 1,
          }))}
        />
      )}

      {helping.length > 0 && (
        <Section
          icon="volunteer"
          title="Helping run"
          description="Events where you're on the host's team."
          items={helping.map((r) => ({
            key: `${r.events.id}-${r.role}`,
            past: isPast(r.events),
            node: <HelpingCard row={r} showType={mixedHelping} />,
          }))}
        />
      )}

      {!org && <HostYourOwn invited={mayHost} afterPilot={pilotOver()} live={await pricingPageLive()} />}
    </div>
  );
}

/** A role's section: upcoming cards up top, past ones folded away underneath. */
function Section({
  icon,
  title,
  description,
  action,
  notice,
  items,
  empty,
  nothingUpcoming,
}: {
  icon: IconName;
  title: string;
  description: string;
  action?: ReactNode;
  /** A note under the heading, e.g. when a free pilot ends. */
  notice?: ReactNode;
  /** `wide`: the card takes the full width (a festival with a row per group). */
  items: { key: string; past: boolean; node: ReactNode; wide?: boolean }[];
  empty?: ReactNode;
  /** Shown when everything is in the past. */
  nothingUpcoming?: ReactNode;
}) {
  const upcoming = items.filter((i) => !i.past);
  const past = items.filter((i) => i.past);
  const grid = (list: typeof items) => (
    <ul className="grid gap-4 sm:grid-cols-2">
      {list.map((i) => (
        <li key={i.key} className={i.wide ? "sm:col-span-2" : undefined}>
          {i.node}
        </li>
      ))}
    </ul>
  );
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">
            <span className="flex items-center gap-2">
              <IconTile name={icon} size="sm" />
              {title}
            </span>
          </h2>
          <p className="mt-1 text-sm text-muted">{description}</p>
        </div>
        {action}
      </div>
      {notice && <div className="mt-4">{notice}</div>}
      <div className="mt-4">
        {upcoming.length > 0
          ? grid(upcoming)
          : items.length === 0 && empty
            ? empty
            : (nothingUpcoming ?? <p className="text-sm text-muted">Nothing coming up.</p>)}
      </div>
      {past.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-medium text-muted hover:text-foreground">
            Past ({past.length})
          </summary>
          <div className="mt-4">{grid(past)}</div>
        </details>
      )}
    </section>
  );
}

/**
 * Every dashboard card has the same shape: the name (which opens it) with a
 * small badge for where things stand or your role, the date and place, then
 * what's next at the bottom.
 */
function EventCard({
  title,
  href,
  badge,
  event: e,
  showType,
  highlight,
  children,
}: {
  title: string;
  /** The whole card opens this, when set. */
  href?: string;
  badge?: ReactNode;
  event: EventSummary;
  showType?: boolean;
  highlight?: boolean;
  children?: ReactNode;
}) {
  return (
    <Card className={`relative h-full transition ${href ? "hover:border-brand" : ""} ${highlight ? "border-brand ring-1 ring-brand" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold">
          {href ? (
            <Link href={href} className="after:absolute after:inset-0 after:rounded-lg">
              {title}
            </Link>
          ) : (
            title
          )}
        </h3>
        {badge}
      </div>
      {showType && (
        <p className="mt-2">
          <Badge tone="info">{eventTypeLabel(e.event_type)}</Badge>
        </p>
      )}
      <p className="mt-2 text-sm text-muted">
        {e.timesUnset ? "Day and hours not set yet" : formatDateRange(e.starts_on, e.ends_on)}
        {where(e) ? ` · ${where(e)}` : ""}
      </p>
      {children && <div className="mt-3">{children}</div>}
    </Card>
  );
}

const where = (e: EventSummary) => e.venue_name ?? e.venue_address;

function HostedCard({
  event: e,
  showType,
  signups,
  draft,
  spot,
  ask,
  duplicable = false,
  copiedFrom = null,
  newDates = 0,
}: {
  /** A copy's "[new date]" markers left: publishing waits for them. */
  newDates?: number;
  /** A draft made by duplicating: "Fall Park Cleanup (Nov 7, 2026)", until it's published. */
  copiedFrom?: string | null;
  event: EventSummary;
  showType: boolean;
  signups: number;
  /** Published or past, on an account this person can create events on: Duplicate event (2026-11-20). */
  duplicable?: boolean;
  /** Drafts: the setup checklist, for the next step and how far along it is. */
  draft?: DraftStatus;
  /** The last day this conference holds the one free spot (after a plan ends). */
  spot?: string | null;
  /** Who to ask for a plan, for drafts the plan holds back. */
  ask?: { host: AccountHost; orgName: string } | null;
}) {
  const href = `/dashboard/events/${e.id}`;
  const today = isToday(e) && e.status === "published";
  const day = DAY_SCREEN[e.event_type ?? "band_contest"];
  const past = isPast(e);
  // Volunteer sign-up switched on and waiting for its day (a draft's opens that day once published).
  const opensOn = e.volunteer_signup_open ? signupOpensLaterOn(e) : null;
  return (
    <EventCard
      title={e.name}
      href={href}
      event={e}
      showType={showType}
      highlight={today}
      badge={
        <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
          <Badge tone={e.status === "published" ? "live" : "neutral"}>
            {e.status === "published" ? "Published" : e.status === "archived" ? "Archived" : "Draft"}
          </Badge>
          {/* Waiting for its opening day: the same short badge as the event's own pages. */}
          {e.status === "published" && !past && opensOn && <Badge tone="neutral">Sign-up opens {signupDayShort(opensOn)}</Badge>}
        </span>
      }
    >
      {past || e.status === "archived" ? (
        duplicable ? <DuplicateButton event={e} /> : null
      ) : today && day ? (
        // Above the card's own link, so it can be tapped on its own.
        <Link
          href={`${href}/${day.path}`}
          className="relative z-10 inline-flex min-h-11 items-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover"
        >
          Today · {day.label} →
        </Link>
      ) : e.status === "published" ? (
        // The Duplicate button sits in the same place on every card: its own row, under what the card says.
        <div className="space-y-2">
          <div className="space-y-1 text-sm">
            {/* Waiting for its opening day with nobody on yet: when it opens, not "No volunteers signed up yet". */}
            {opensOn && signups === 0 ? (
              <p className="font-medium">Volunteer sign-up opens {signupDay(opensOn)}</p>
            ) : (
              <>
                <p className="font-medium">{signupLine(e.event_type, signups)}</p>
                {opensOn && <p className="text-muted">Volunteer sign-up opens {signupDay(opensOn)}</p>}
              </>
            )}
            {spot && <p className="text-muted">Uses your one free conference spot through {formatDate(spot, { weekday: undefined, year: undefined })}</p>}
          </div>
          {duplicable && <DuplicateButton event={e} />}
        </div>
      ) : draft ? (
        <div className="space-y-1">
          {/* A copy reads differently from the event it came from, until it's published. */}
          {copiedFrom && <p className="text-sm text-muted">Copied from {copiedFrom}</p>}
          {newDates > 0 ? (
            <NextStep href={href} icon="needs">
              Next: Add the new date ({newDates} {newDates === 1 ? "place" : "places"})
            </NextStep>
          ) : (
            <DraftNext draft={draft} href={href} ask={ask ?? null} />
          )}
          {opensOn && <p className="text-sm text-muted">Volunteer sign-up opens {signupDay(opensOn)}, once you publish</p>}
        </div>
      ) : (
        <div className="space-y-1">
          {copiedFrom && <p className="text-sm text-muted">Copied from {copiedFrom}</p>}
          <NextStep href={href}>Next: Finish setup and publish</NextStep>
        </div>
      )}
    </EventCard>
  );
}

/**
 * A draft card's next step: one look on every card (the same place and spacing), a brand-blue link above the card's
 * own link, with color only on its leading mark (◆ needs doing, ✓ ready).
 */
function NextStep({ href, icon, children }: { href: string; icon?: "needs" | "ready"; children: ReactNode }) {
  return (
    <Link href={href} className="relative z-10 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand underline underline-offset-4">
      {icon && (
        <span aria-hidden className={`inline-block ${icon === "needs" ? "text-warning" : "text-success"}`}>
          {icon === "needs" ? "◆" : "✓"}
        </span>
      )}
      <span>{children}</span>
    </Link>
  );
}

/** "Duplicate event" on a card: above the card's own link, so it can be pressed on its own, named with the event. */
function DuplicateButton({ event: e }: { event: EventSummary }) {
  return (
    <Link
      href={duplicateHref(e.id, "events")}
      className="relative z-10 inline-flex min-h-11 items-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand"
    >
      Duplicate event<span className="sr-only"> {e.name}</span>
    </Link>
  );
}

/** A draft's next step, how far along it is, and anything the plan holds back (with who to ask). */
function DraftNext({ draft: d, href, ask }: { draft: DraftStatus; href: string; ask: { host: AccountHost; orgName: string } | null }) {
  const c = d.checklist;
  // The steps still needing work, not counting Publish itself: the same count as the step bar on the event's pages.
  const left = c ? c.remaining.length : 0;
  return (
    <div className="space-y-1 text-sm">
      {!c ? (
        <NextStep href={href}>Next: Finish setup and publish</NextStep>
      ) : c.remaining.length ? (
        <>
          {/* The next step is a link of its own, above the card's link (light check, 2026-11-08). */}
          {c.next ? <NextStep href={c.next.href}>Next: {c.next.label}</NextStep> : null}
          <p className="text-muted">
            {left} {d.planBlock ? "setup " : ""}
            {left === 1 ? "step" : "steps"} left{d.planBlock ? "" : " before you publish"}
          </p>
        </>
      ) : d.planBlock ? (
        <p className="flex items-center gap-1.5 font-medium">
          <span aria-hidden>✓</span> Setup done
        </p>
      ) : (
        <NextStep href={`${href}#publish`} icon="ready">
          Ready to publish: Review and publish
        </NextStep>
      )}
      {d.pass && <p className="text-muted">{d.pass}</p>}
      {d.planBlock && (
        <>
          <p className="flex items-start gap-1.5 font-medium text-warning">
            <LockIcon />
            <span>
              {heldBackLine(d)}
              {d.daysAway >= 0 && d.daysAway <= 30 && ` · the event is in ${d.daysAway} ${d.daysAway === 1 ? "day" : "days"}`}
            </span>
          </p>
          {ask && !d.planBlock.other && <PlanAsk host={ask.host} orgName={ask.orgName} kind={d.kindLocked ?? undefined} />}
        </>
      )}
    </div>
  );
}

/** Why the plan holds a draft back, in a few words (the event page has the full reason). */
function heldBackLine(d: DraftStatus) {
  const block = d.planBlock!;
  if (block.other) return `You can publish this after ${block.other.name} ends`;
  if (d.kindLocked) return `Publishing needs a plan with ${d.kindLocked}`;
  if (block.reason.includes("weekly hours")) return "Weekly hours need a plan";
  return "Publishing needs a plan";
}

/** Where a band stands at a contest, in one line. */
function bandStatus(b: DirectorBand): { text: string; tone: "brand" | "accent" | "neutral" } {
  const e = b.events;
  const at = (iso: string) =>
    `${e.starts_on !== e.ends_on ? `${formatDate(utcToZonedDate(iso, e.timezone), { year: undefined })}, ` : ""}${formatTime(iso, e.timezone)} ${zoneAbbreviation(iso, e.timezone)}`;
  if (isPast(e)) return { text: "Completed", tone: "neutral" };
  if (hasRooms(e.event_type)) {
    // Always with the date (rows are sorted by it), as plain words rather than a badge.
    const first = firstRoom(b);
    return first
      ? { text: `First room ${formatDate(utcToZonedDate(first, e.timezone), { year: undefined })}, ${formatTime(first, e.timezone)} ${zoneAbbreviation(first, e.timezone)}`, tone: "neutral" }
      : { text: "Times not posted yet", tone: "neutral" };
  }
  const finals = e.finalists_revealed ? b.finals_slots[0] : undefined;
  if (finals) return { text: finals.perform_at ? `Finalist · performs ${at(finals.perform_at)}` : "Finalist", tone: "accent" };
  const slot = Array.isArray(b.performance_slots) ? b.performance_slots[0] : b.performance_slots;
  const perform = e.performance_order_published ? slot?.perform_at : null;
  if (perform) return { text: `Performs ${at(perform)}`, tone: "brand" };
  return { text: registrationIsOpen(e) ? "Registered · times not posted yet" : "Registration closed · times not posted yet", tone: "neutral" };
}

/** A festival group's first room time, once the schedule is posted. */
function firstRoom(b: DirectorBand) {
  return b.events.performance_order_published ? (b.room_slots ?? []).map((s) => s.starts_at).sort()[0] : undefined;
}

/** A band's (or group's) steps today, from the host team's taps. Null when there's nothing to track. */
type FestivalStatus = { festival: true; text: string; tone: Tone; line: string };
type LiveStatus = DayStatus | FestivalStatus;

async function liveStatus(b: DirectorBand, now: Date): Promise<LiveStatus | null> {
  const supabase = await createClient();
  const e = b.events;
  const time = (iso: string) => formatTime(iso, e.timezone);
  if (hasRooms(e.event_type)) {
    // Festivals: the same words as the team's Event day, from the team's marks (never "late"; "Now" only from a mark).
    const [{ data: slots }, { data: rooms }, { data: marks }] = await Promise.all([
      supabase.from("room_slots").select("room_id, band_id, starts_at, ends_at").eq("band_id", b.id),
      supabase.from("rooms").select("id, name").eq("event_id", e.id),
      supabase.from("group_checkins").select("band_id, room_id, kind, created_at").eq("band_id", b.id),
    ]);
    if (!(slots ?? []).length) return null;
    const names = new Map((rooms ?? []).map((r) => [r.id, r.name]));
    const st = groupState({
      bandId: b.id,
      slots: slots ?? [],
      marks: (marks ?? []) as Mark[],
      now,
      live: true,
      roomName: (id) => names.get(id) ?? "A room",
      time,
    });
    return { festival: true, text: st.status.text, tone: st.status.tone, line: st.line.replace(/ by .*?( ·|$)/, "$1") };
  }
  const [{ data: day }, { data: prelims }, { data: finals }, { data: rows }] = await Promise.all([
    supabase
      .from("bands")
      .select("id, bus_count, box_truck_count, truck_trailer_count, semi_truck_count, buses_at, equipment_at, equipment_spot, away_at, left_at, scratched_at")
      .eq("id", b.id)
      .maybeSingle(),
    supabase.from("performance_slots").select("warm_up_at, warm_up_minutes, perform_at, warm_up_location").eq("band_id", b.id).maybeSingle(),
    e.finalists_revealed
      ? supabase.from("finals_slots").select("warm_up_at, warm_up_minutes, perform_at, warm_up_location").eq("band_id", b.id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.rpc("my_band_progress", { p_band_id: b.id }),
  ]);
  if (!day || day.scratched_at || !prelims || !(rows ?? []).length) return null;
  const { steps } = bandSteps({
    band: day as BandDay,
    rows: rows as ProgressRow[],
    prelims,
    finals,
    readyMinutes: e.ready_minutes_before,
    finalsReadyMinutes: e.finals_ready_minutes_before,
    time,
  });
  return dayStatus(steps, now, time);
}

type DirectorBand = MyBand & { events: NonNullable<MyBand["events"]> };

/** One contest, with a row per band you brought (each opens that band's page). */
function BandCard({ bands: list, live }: { bands: DirectorBand[]; live: Map<string, LiveStatus> }) {
  const e = list[0].events;
  const one = list.length === 1;
  const rooms = hasRooms(e.event_type);
  // Festivals: groups in the order they start (groups without times last).
  const bands = rooms ? [...list].sort((a, b) => (firstRoom(a) ?? "~").localeCompare(firstRoom(b) ?? "~")) : list;
  return (
    <EventCard title={e.name} href={one ? `/dashboard/bands/${bands[0].id}` : undefined} event={e}>
      <ul className={one ? "" : "divide-y divide-border rounded-md border border-border"}>
        {bands.map((b) => {
          const status = bandStatus(b);
          const now = live.get(b.id);
          const waiting = hasRooms(e.event_type) && status.text === "Times not posted yet";
          const row = (
            <>
              <span className="block text-sm">
                <span className="font-medium">{b.band_name}</span> <span className="text-muted">· {b.school_name}</span>
              </span>
              <span className="mt-2 block">
                {now && "festival" in now ? (
                  <>
                    <Badge tone={now.tone}>
                      {now.tone === "warning" && <span aria-hidden>◆&nbsp;</span>}
                      {now.text}
                    </Badge>
                    <span className="mt-1 block text-sm">{now.line}</span>
                  </>
                ) : now ? (
                  <DayStatusPill status={now} doneText={hasRooms(e.event_type) ? "Finished every room" : "Performed"} />
                ) : rooms ? (
                  <span className="block text-sm tabular-nums">{status.text}</span>
                ) : (
                  <Badge tone={status.tone}>{status.text}</Badge>
                )}
              </span>
              {waiting && <span className="mt-1 block text-sm">Your times come by email once the organizer posts the schedule</span>}
            </>
          );
          return (
            <li key={b.id}>
              {one ? (
                row
              ) : (
                <Link href={`/dashboard/bands/${b.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-background">
                  <span className="min-w-0 flex-1">{row}</span>
                  {/* A row that opens its group's page. */}
                  <svg aria-hidden viewBox="0 0 20 20" className="size-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M7.5 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </EventCard>
  );
}

const ROLE_LABEL = { volunteer_director: "Volunteer Lead", section_lead: "Coordinator", co_host: "Co-host" } as const;

/** A co-host of one event keeps access 10 days after it ends: the last day, once the event is over. */
function accessEnds(ends: string) {
  const d = new Date(`${ends}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 10);
  return d.toISOString().slice(0, 10);
}

function HelpingCard({ row: r, showType }: { row: StaffEvent & { events: EventSummary }; showType: boolean }) {
  return (
    <EventCard
      title={r.events.name}
      href={`/dashboard/events/${r.events.id}`}
      event={r.events}
      showType={showType}
      highlight={isToday(r.events)}
      badge={<Badge tone="info">{ROLE_LABEL[r.role]}</Badge>}
    >
      {isToday(r.events) && <p className="text-sm font-semibold text-brand">Happening today</p>}
      {r.role === "co_host" && (
        <p className="text-sm">
          {isPast(r.events) ? "Event over · " : ""}Co-host until {formatDate(accessEnds(r.events.ends_on))}
        </p>
      )}
    </EventCard>
  );
}

/** For directors and team members who don't host yet: a way to start (or ask to). */
function HostYourOwn({ invited, afterPilot, live }: { invited: boolean; afterPilot: boolean; live: boolean }) {
  const button = "inline-flex min-h-11 items-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover";
  return (
    <section aria-labelledby="host-your-own" className="rounded-lg border border-brand/25 bg-brand-soft p-5 sm:p-6">
      <h2 id="host-your-own" className="text-lg font-semibold">
        <LineIcon name="stadium" inline /> Run your own event
      </h2>
      <p className="mt-1 leading-7 text-muted">
        Set up and run your contest, festival, or school event in one place.
        {!invited && (afterPilot ? " Our team sets up each organizer account." : " Organizer accounts are by invitation while we're in the pilot.")}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        {invited ? (
          <Link href="/dashboard/setup" className={button}>
            Set up your account
          </Link>
        ) : (
          // "Get started" opens the pricing request form once it's live after the pilot (owner decision, follow-up 2).
          <Link href={startHref({ live, afterPilot }, "/#join")} className={button}>
            {pilotCta(afterPilot)}
          </Link>
        )}
      </div>
    </section>
  );
}

/** Hosts: a free pilot or trial ending soon, or a free period or plan that has ended (and what that means). */
function PlanNotice({
  org,
  campaign,
  freeOffer = null,
  ended,
  spot,
  accountHost,
  urgent,
}: {
  org: Organization;
  /** The sign-up offer the account came from: its own calm words, never amber or red (2026-12-04 review). */
  campaign: string | null;
  /** Free's name and kinds ("parent-teacher conferences, one at a time"), for an account whose offer ended. */
  freeOffer?: { name: string; kinds: string | null } | null;
  ended: string | null;
  spot: string | null;
  accountHost: AccountHost | null;
  /** A draft the plan holds back starts within 30 days: keep the notice open. */
  urgent: boolean;
}) {
  if (org.suspended_at) {
    return (
      <p className="rounded-lg border border-danger/40 bg-warning-soft px-4 py-3 text-sm leading-6">
        <strong>This account is suspended.</strong> Its events are offline and can&apos;t be published. Email{" "}
        <a href={`mailto:${brand.supportEmail}`} className="font-medium text-brand underline">
          {brand.supportEmail}
        </a>{" "}
        if you think this is a mistake.
      </p>
    );
  }
  const free = freeStatus(org);
  if (campaign && org.subscription_status === "comped" && free) {
    return (
      <div className="space-y-2 rounded-lg bg-brand-soft px-4 py-3 text-sm leading-6">
        {/* Full month dates (UI U14), and what Free includes from Free's data (UX F10). */}
        {free.ended ? (
          <p>
            <strong>
              Your {campaign} free period ended {dayWords(org.free_until!)}.
            </strong>{" "}
            You&apos;re on the {freeOffer?.name ?? "Free"} package now{freeOffer?.kinds ? `: ${freeOffer.kinds}` : ""}. Your published events stay live.
            {spot ? ` ${spot}` : ""}
          </p>
        ) : (
          <p>
            Free through <strong>{dayWords(org.free_until!)}</strong>, from the {campaign} offer.
            {free.soon && " After that, you move to the Free package unless you choose a package. Your published events stay live."}
          </p>
        )}
        {(free.ended || free.soon) && accountHost && <PlanAsk host={accountHost} orgName={org.name} />}
      </div>
    );
  }
  if (ended) {
    const limit = "Without a plan, you can have one parent-teacher conference published at a time.";
    const body = (
      <>
        <p>
          Your published events stay up and keep working: sign-ups, reminders, and check-in. You can still set up any kind of event.{" "}
          {limit}
          {spot && ` ${spot}`}
        </p>
        {accountHost && <PlanAsk host={accountHost} orgName={org.name} variant="button" />}
      </>
    );
    // Two weeks on, it folds to one line (it opens again when a held-back draft is coming up).
    const folded = free && free.left < -14 && !urgent;
    return (
      <div role="note" className="flex gap-3 rounded-lg border border-warning/50 bg-warning-soft px-4 py-3 text-sm leading-6">
        <LockIcon className="mt-0.5 size-5 text-warning" />
        {folded ? (
          <details className="min-w-0 flex-1">
            <summary className="min-h-6 cursor-pointer">
              <strong>{ended}.</strong> {limit}
            </summary>
            <div className="mt-2 space-y-2">{body}</div>
          </details>
        ) : (
          <div className="space-y-2">
            <p>
              <strong>{ended}.</strong>
            </p>
            {body}
          </div>
        )}
      </div>
    );
  }
  if (!free || free.ended) return null;
  return (
    <div className={`space-y-2 rounded-lg px-4 py-3 text-sm leading-6 ${free.soon ? "border border-warning/40 bg-warning-soft" : "bg-brand-soft"}`}>
      <p>
        {org.subscription_status === "trialing" ? "Free trial" : "Free pilot"} through <strong>{free.day}</strong>.
        {free.soon && " After that, you can have one parent-teacher conference published at a time."}
      </p>
      {free.soon && accountHost && <PlanAsk host={accountHost} orgName={org.name} />}
    </div>
  );
}


