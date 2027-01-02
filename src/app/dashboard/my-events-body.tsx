import "server-only";
import Link from "next/link";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui";
import { AutoRefresh } from "@/components/auto-refresh";
import { LockIcon } from "@/components/event-type-picker";
import { PlanAsk } from "@/components/plan-ask";
import { cardPaymentsOn } from "@/lib/billing-run";
import { brand } from "@/lib/brand";
import { registrationIsOpen, opensLater } from "@/lib/bands";
import { canDuplicateKind, duplicateHref } from "@/lib/duplicate-words";
import { freeStatus } from "@/lib/admin";
import type { Organization } from "@/lib/data";
import { eventPhase, type BandDay } from "@/lib/contest-day";
import { bandSteps, dayStatus, type DayStatus, type ProgressRow } from "@/lib/director-day";
import { hasConferences, hasEnsembles, hasParents, hasRooms, usesJobs } from "@/lib/event-types";
import {
  arrange,
  dayOf,
  draftLines,
  draftsFoldedLine,
  foldable,
  isOnToday,
  jobCountLine,
  jobsNote,
  keepInGroups,
  readFolds,
  safeDecode,
  signupLine,
  soonestLine,
  FOLD_COOKIE,
  NOT_NOW_COOKIE,
  type Placeable,
} from "@/lib/my-events";
import { holdingEvent, loadAccountHost, planEnded, typeWords as typeWordsFor, type AccountHost, type AccountPlan } from "@/lib/plan";
import { setupChecklist, type SetupChecklist, type SetupFacts } from "@/lib/setup-checklist";
import { loadSetupFacts } from "@/lib/setup-facts";
import { draftStep, setupStepFacts, stepsKindFor } from "@/lib/setup-step-facts";
import { createAdminClient, type createClient } from "@/lib/supabase/server";
import { formatDate, formatTime, utcToZonedDate } from "@/lib/time";
import { signupOpensLaterOn, signupState, signupWhen } from "@/lib/volunteer-signup";
import { pilotOver, pricingPageLive, selfSignUpOn } from "@/lib/site-pricing";
import { startHref } from "@/components/site-prices";
import { pilotCta } from "@/lib/pilot";
import { freeContents } from "@/lib/campaign-server";
import { dayWords } from "@/lib/campaign";
import { freeKindsWords, kindFullNoun } from "@/lib/pricing";
import { ConnectionStatus, FoldSection, OnlineLink, RunYourOwn, UpdatedLine } from "./my-events-client";
import { Bar, Diamond, DirectorCard, EventRow, FirstEvent, LeftOff, PilotLine, TopGroup, linkRow, outlineButton, underline, type RowView } from "./my-events-ui";
import { words } from "@/lib/kind-words";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type EventSummary = {
  id: string;
  name: string;
  status: string;
  timezone: string;
  starts_on: string;
  ends_on: string;
  window_end: string;
  band_registration_open: boolean;
  band_registration_deadline: string | null;
  band_registration_opens_on: string | null;
  venue_name: string | null;
  venue_address: string;
  event_type: string | null;
  organization_id: string;
  volunteer_signup_open: boolean;
  volunteer_signup_opens_on?: string | null;
  /** A meetings or conferences draft whose day and hours aren't picked yet: its dates are only placeholders. */
  timesUnset?: boolean;
};

export const EVENT_COLUMNS =
  "id, organization_id, name, status, timezone, starts_on, ends_on, window_end, band_registration_open, band_registration_deadline, band_registration_opens_on, venue_name, venue_address, event_type, volunteer_signup_open, volunteer_signup_opens_on, volunteer_signup_opens_at";

export type StaffRole = "volunteer_director" | "section_lead" | "co_host";
export type StaffEvent = { role: StaffRole; events: EventSummary | null };

export type MyBand = {
  id: string;
  band_name: string;
  school_name: string;
  events:
    | (EventSummary & {
        performance_order_published: boolean;
        finalists_revealed: boolean;
        ready_minutes_before: number;
        finals_ready_minutes_before: number;
      })
    | null;
  performance_slots: { perform_at: string | null } | { perform_at: string | null }[] | null;
  finals_slots: { perform_at: string | null }[];
  room_slots?: { starts_at: string }[];
};
type DirectorBand = MyBand & { events: NonNullable<MyBand["events"]> };

/** How many drafts on My events show their step line (each reads that event's setup); the rest say "Open to see where it stands". */
const MAX_DRAFT_STEPS = 6;
/** The most events listed (the API's own row limit): an account past it loses its oldest past events from the list. */
const EVENT_LIST_MAX = 1000;
/** Event day: how often Today's numbers reload while the page is on screen (built check finding 6). */
const DAY_REFRESH_SECONDS = 60;


const ROLE_LABEL: Record<StaffRole, string> = { volunteer_director: "Volunteer Lead", section_lead: "Coordinator", co_host: "Co-host" };

/**
 * Where a host goes on the day, by kind: the first job in the event-day bar (src/lib/event-day-actions.ts), with
 * the same words. Keep the two in step.
 */
const DAY_SCREEN: Record<string, { path: string; label: string }> = {
  band_contest: { path: "contest-day", label: "Check on every band" },
  group_event: { path: "event-day", label: "Mark groups arrived" },
  school_visit: { path: "parents/check-in", label: "Check in parents" },
  conference: { path: "conferences/meetings", label: "Run today's meetings" },
  meeting: { path: "conferences/meetings", label: "Run today's meetings" },
  fair: { path: "booths/check-in", label: "Check in booths and partners" },
  volunteer: { path: "volunteers", label: "Check in volunteers" },
};

const todayIn = (tz: string) => utcToZonedDate(new Date().toISOString(), tz);
const where = (e: EventSummary) => e.venue_name ?? e.venue_address;

/** "Sat, Dec 5" this year, "Sat, Apr 17, 2027" otherwise; past events always with the year. A range keeps each end the same way. */
function whenLine(e: EventSummary, past: boolean) {
  if (e.timesUnset) return "Day and hours not set yet";
  const year = todayIn(e.timezone).slice(0, 4);
  const opts = (d: string): Intl.DateTimeFormatOptions => (!past && d.startsWith(year) ? { year: undefined } : {});
  return e.starts_on === e.ends_on
    ? formatDate(e.starts_on, opts(e.starts_on))
    : `${formatDate(e.starts_on, opts(e.ends_on))} – ${formatDate(e.ends_on, opts(e.ends_on))}`;
}

type Item = Placeable & {
  ev: EventSummary;
  /** Hosted: the person's own account's event (Host, Co-host of every event, or Co-host of this one). */
  hosted: boolean;
  role?: StaffRole;
  /** A director's group at this contest, for Today. */
  bands?: DirectorBand[];
};

type DayFacts = {
  /** Today's shifts' sign-ups, and how many are checked in. */
  here: number;
  signedUp: number;
  /** Shifts under way right now with fewer people than spots. */
  short: number;
  /** When the day's last shift ends (or the event's window). */
  endsAt: string;
  hasShifts: boolean;
};

type Totals = { shiftFilled: number; shiftCap: number; itemsLeft: number; shifts: number; items: number; signups: number | null };

type DraftStatus = {
  checklist: SetupChecklist | null;
  facts: SetupFacts | null;
  planBlock: SetupFacts["planBlock"];
  kindLocked: string | null;
};

/**
 * Everything below the title: Today or Coming up, the plan notice, Where you left off, Drafts, Published, Helping
 * with, Past events, and the quiet pilot line, each section hidden when it has nothing in it (decision 12).
 */
export async function MyEventsBody({
  supabase,
  userId,
  org,
  orgs,
  adminOrgs,
  plan,
  staff,
  bands,
  pastOpen,
  mayHost,
  campaign = null,
}: {
  supabase: Supabase;
  userId: string;
  org: Organization | null;
  orgs: { id: string; name: string }[];
  adminOrgs: Set<string>;
  plan: AccountPlan | null;
  staff: (StaffEvent & { events: EventSummary })[];
  bands: DirectorBand[];
  /** ?past=1: Past was opened, so load it and its numbers. */
  pastOpen: boolean;
  mayHost: boolean;
  /** The sign-up offer the account came from ("TMEA 2027"): its own calm words, never "free pilot" (2026-12-04 review). */
  campaign?: string | null;
}) {
  const now = new Date();
  const loadedAt = now.toISOString();
  const jar = await cookies();
  const folds = readFolds(safeDecode(jar.get(FOLD_COOKIE)?.value));

  // Every event on the person's own accounts (RLS shows only what they may see), newest first: the API returns at
  // most 1,000 rows, so on a very long history it's the oldest past events that are left off the list (their count
  // still shows on Past events).
  const { data: hostedRows, count: hostedCount } = orgs.length
    ? await supabase
        .from("events")
        .select(EVENT_COLUMNS, { count: "exact" })
        .in("organization_id", orgs.map((o) => o.id))
        .order("starts_on", { ascending: false })
        .order("id")
        .limit(EVENT_LIST_MAX)
    : { data: [], count: 0 };
  const hostedEvents = ((hostedRows ?? []) as EventSummary[]).reverse();
  const olderPast = Math.max(0, (hostedCount ?? 0) - hostedEvents.length);
  // A Co-host of one event: their event is a host's row, marked "Co-host" (decision 15), listed once.
  const hostedIds = new Set(hostedEvents.map((e) => e.id));
  const coHostOf = new Set(staff.filter((r) => r.role === "co_host").map((r) => r.events.id));
  for (const r of staff) {
    if (r.role !== "co_host" || hostedIds.has(r.events.id)) continue;
    hostedEvents.push(r.events);
    hostedIds.add(r.events.id);
  }
  // Meetings and conferences drafts with no day or hours picked: say so instead of a placeholder date.
  const bookingDrafts = hostedEvents.filter((e) => e.status === "draft" && hasConferences(e.event_type)).map((e) => e.id);
  if (bookingDrafts.length) {
    const { data: saved } = await supabase.from("conference_settings").select("event_id").in("event_id", bookingDrafts).not("times_saved_at", "is", null);
    const set = new Set((saved ?? []).map((r) => r.event_id as string));
    for (const e of hostedEvents) if (bookingDrafts.includes(e.id) && !set.has(e.id)) e.timesUnset = true;
  }

  const placed = (e: EventSummary, extra: Partial<Item>): Item => ({
    id: e.id,
    startsOn: e.starts_on,
    endsOn: e.ends_on,
    today: todayIn(e.timezone),
    status: e.status,
    datesUnset: e.timesUnset,
    ev: e,
    hosted: false,
    ...extra,
  });
  const hostedItems = hostedEvents.map((e) => placed(e, { hosted: true, role: coHostOf.has(e.id) && !adminOrgs.has(e.organization_id) ? "co_host" : undefined }));
  // Other accounts' events you're on the team for (Volunteer Lead, Coordinator). Helpers see an event only while
  // they still have access, 10 days after it (decision 14, the 2026-11-05 rule): the database hides older ones.
  const helpingItems = staff.filter((r) => r.role !== "co_host" && !hostedIds.has(r.events.id)).map((r) => placed(r.events, { role: r.role }));
  // A Volunteer Lead or Coordinator at one of your own account's events: the host's row already covers it.
  // Directors: one card per contest in Your groups; on contest day it goes in Today instead. Only Today takes them,
  // so a contest never uses up one of Coming up's three places and then disappears from it.
  const byEvent = new Map<string, DirectorBand[]>();
  for (const b of bands) byEvent.set(b.events.id, [...(byEvent.get(b.events.id) ?? []), b]);
  const directorItems = [...byEvent.values()].map((list) => placed(list[0].events, { bands: list })).filter(isOnToday);

  const sections = arrange(hostedItems, [...helpingItems, ...directorItems]);
  const helping = sections.helping as Item[];
  const past = sections.past as Item[];
  const comingUp = sections.comingUp as Item[];
  const drafts = sections.drafts as Item[];
  const canDesk = (i: Item) => i.hosted || i.role === "volunteer_director";
  // Past events' numbers load only when Past is open on arrival; folded, Show loads them (built check finding 1).
  const canFold = foldable(drafts, sections.published, helping, past.length || olderPast ? [1] : []);
  const pastLoaded = pastOpen || folds.past || !canFold;

  // Every lookup below is independent: they go together, in one round.
  const pubIds = [...sections.published, ...comingUp.filter((i) => i.hosted)].map((i) => i.id);
  const pastIds = pastLoaded ? past.filter((i) => i.hosted && (usesJobs(i.ev.event_type) || i.ev.event_type === "fair")).map((i) => i.id) : [];
  const todaySoFar = sections.today as Item[];
  const coordIds = [...todaySoFar, ...comingUp, ...helping, ...(pastLoaded ? past : [])].filter((i) => i.role === "section_lead").map((i) => i.id);
  const otherAccounts = [...new Set(todaySoFar.filter((i) => !i.hosted).map((i) => i.ev.organization_id))];
  const [day, totals, coord, draftStatus, copied, lastSave, others, liveByBand] = await Promise.all([
    dayFacts(supabase, todaySoFar.filter(canDesk).map((i) => i.id)),
    eventCounts(supabase, [...pubIds, ...pastIds]),
    coordinatorJobs(supabase, userId, coordIds, todaySoFar.filter((i) => i.role === "section_lead").map((i) => i.id)),
    loadDrafts(supabase, drafts, plan),
    copiedFromLines(supabase, drafts.map((i) => i.ev.id)),
    // Where you left off: the draft *you* saved last (my_last_draft_save: your own saves only, within 14 days).
    supabase.rpc("my_last_draft_save"),
    accountNames(otherAccounts),
    directorDays(supabase, todaySoFar, now),
  ]);
  // Today's event that's already over goes below the ones under way or still to come.
  for (const i of todaySoFar) {
    const d = day.get(i.id);
    if (d && i.ev.ends_on === i.today && new Date(d.endsAt) <= now) i.overToday = true;
  }
  const today = arrange(todaySoFar.filter((i) => i.hosted), todaySoFar.filter((i) => !i.hosted)).today as Item[];

  const last = ((lastSave.data ?? []) as { event_id: string; area: string; saved_at: string }[])[0];
  const leftOffItem = last ? drafts.find((d) => d.id === last.event_id) : undefined;
  if (leftOffItem && last) {
    const st = draftStatus.get(leftOffItem.id);
    if (st && !st.facts) {
      const facts = await loadSetupFacts(leftOffItem.id);
      draftStatus.set(leftOffItem.id, { ...st, facts, checklist: facts ? setupChecklist(facts) : null });
    }
  }

  // The plan: what ended, who to ask, and the one free conference spot.
  const ownEvents = org ? hostedEvents.filter((e) => e.organization_id === org.id) : [];
  const accountHostOrg = org && adminOrgs.has(org.id) ? org : null;
  const held = [...draftStatus.values()].some((d) => d.planBlock);
  const free = accountHostOrg ? freeStatus(accountHostOrg) : null;
  // A sign-up offer's account: its free period, in its own words (TMEA 2027 built check).
  const offer = accountHostOrg && campaign && accountHostOrg.subscription_status === "comped" ? campaign : null;
  const ended = accountHostOrg ? endedLine(plan, free, accountHostOrg.subscription_status, offer, accountHostOrg.free_until) : null;
  // After an offer's free period: Free's name and what it includes, from Free's data (TMEA UX F10).
  const freeRow = offer && free?.ended ? await freeContents() : null;
  const freeOffer = freeRow ? { name: freeRow.name, kinds: freeKindsWords(freeRow, kindFullNoun) } : null;
  const [accountHost, pay] = accountHostOrg && (ended || free?.soon || held) ? await Promise.all([loadAccountHost(supabase, accountHostOrg.id, userId), cardPaymentsOn()]) : [null, false];
  const spotHolder = plan && planEnded(plan) && plan.one_at_a_time.includes("conference") ? holdingEvent("conference", ownEvents) : undefined;
  // "Updated 1:35 PM" under Today's numbers, in each event's own time zone (the server and the phone agree on it).
  const updatedAt = (tz: string) => formatTime(loadedAt, tz);

  // Name the account on each card for someone who hosts for two accounts.
  const manyAccounts = adminOrgs.size > 1;
  const orgName = new Map(orgs.map((o) => [o.id, o.name]));
  const mixedKinds = new Set(hostedEvents.map((e) => e.event_type)).size > 1;

  const row = (i: Item, place: "top" | "list"): RowView => {
    const e = i.ev;
    const isPast = place === "list" && (past as Item[]).includes(i);
    const isToday = today.includes(i);
    const base: RowView = {
      id: e.id,
      name: e.name,
      href: i.bands?.length === 1 && !i.hosted ? `/dashboard/bands/${i.bands[0].id}` : `/dashboard/events/${e.id}`,
      kind: e.event_type,
      showKind: mixedKinds && i.hosted,
      tile: { date: e.timesUnset ? null : isToday ? today_(e) : e.starts_on, look: isToday ? "today" : isPast ? "past" : "plain" },
      // A draft with no day yet says so once, on its ◆ line (the tile says "No date").
      when: e.timesUnset && !isPast && i.hosted && e.status === "draft" ? "" : whenLine(e, isPast),
      place: where(e),
      role: i.role ? ROLE_LABEL[i.role] : undefined,
      account: manyAccounts && i.hosted ? orgName.get(e.organization_id) : undefined,
      // Today, an event from someone else's account says whose it is.
      forAccount: isToday && !i.hosted ? (others.get(e.organization_id) ?? undefined) : undefined,
      over: isToday && i.overToday,
      status: null,
    };
    if (isToday) return { ...base, ...todayParts(i) };
    if (place === "top") return { ...base, ...comingUpParts(i) };
    if (isPast) return { ...base, ...pastParts(i) };
    if (i.hosted && e.status === "draft") return { ...base, ...draftParts(i) };
    return { ...base, status: publishedStatus(i) };
  };
  const today_ = (e: EventSummary) => todayIn(e.timezone);

  // ---- Today: the role's button straight under the name, then where things stand ----
  const todayParts = (i: Item): Partial<RowView> => {
    const e = i.ev;
    const href = `/dashboard/events/${e.id}`;
    if (i.bands) {
      const b = i.bands[0];
      const s = liveByBand.get(b.id);
      return {
        href: `/dashboard/bands/${b.id}`,
        top: { href: `/dashboard/bands/${b.id}`, label: "See your day", needsConnection: false },
        status: (
          <div className="space-y-1 text-sm">
            <p className="font-medium">{i.bands.map((x) => x.band_name).join(", ")}</p>
            {s ? (
              <>
                <p className="font-semibold">{s.title}</p>
                {s.detail && <p>{s.detail}</p>}
                <p className="text-muted">
                  {s.done} of {s.total} steps done
                </p>
              </>
            ) : (
              <p>{bandStatus(b)}</p>
            )}
          </div>
        ),
      };
    }
    if (i.role === "section_lead") {
      const jobs = coord.get(e.id) ?? [];
      return {
        top: { href, label: "See who's checked in", needsConnection: true },
        status: (
          <div className="space-y-1 text-sm">
            {jobs.length > 0 && <p className="font-medium">You lead: {jobs.map((j) => j.name).join(", ")}</p>}
            {jobs
              .filter((j) => j.today)
              .map((j) => (
                <p key={j.id} className="tabular-nums">
                  {jobCountLine(j.name, j.today!.checkedIn, j.today!.signedUp)}
                </p>
              ))}
            {jobs.some((j) => j.today) && <UpdatedLine at={updatedAt(e.timezone)} />}
          </div>
        ),
      };
    }
    const d = day.get(e.id);
    const screen = i.role === "volunteer_director" ? DAY_SCREEN.volunteer : (DAY_SCREEN[e.event_type ?? "band_contest"] ?? DAY_SCREEN.volunteer);
    if (i.overToday && d)
      return {
        // The kind's own day screen, as the event-day bar has it.
        top: { href: `${href}/${screen.path}`, label: "See who came", needsConnection: false, outline: true },
        status: (
          <p className="text-sm font-medium">
            Ended {formatTime(d.endsAt, e.timezone)}
            {d.hasShifts ? ` · ${d.here} of ${d.signedUp} checked in` : ""}
          </p>
        ),
      };
    const multi = dayOf(i);
    return {
      top: { href: `${href}/${screen.path}`, label: screen.label, needsConnection: true },
      status: (
        <div className="text-sm">
          {multi && <p className="mb-1 font-medium">{multi}</p>}
          {i.role === "volunteer_director" && <p className="mb-1 font-medium">You run volunteer check-in</p>}
          {d?.hasShifts ? (
            <>
              <p className="font-semibold tabular-nums">
                {d.here} of {d.signedUp} checked in{multi ? " today" : ""}
              </p>
              <Bar filled={d.here} cap={d.signedUp} />
              <UpdatedLine at={updatedAt(e.timezone)} />
            </>
          ) : null}
          {d && d.short > 0 && (
            <OnlineLink href={`${href}/volunteers#need-help-now`} className="mt-0.5">
              {d.short} {d.short === 1 ? "shift" : "shifts"} short of people right now
            </OnlineLink>
          )}
        </div>
      ),
    };
  };

  // ---- Coming up: the real next action ----
  const comingUpParts = (i: Item): Partial<RowView> => {
    const e = i.ev;
    const href = `/dashboard/events/${e.id}`;
    if (i.role === "section_lead") {
      const jobs = coord.get(e.id) ?? [];
      return {
        top: { href, label: "See your jobs", needsConnection: false },
        status: <CoordinatorLines jobs={jobs} tz={e.timezone} />,
      };
    }
    const t = totals.get(e.id);
    const open = t ? t.shiftCap - t.shiftFilled : 0;
    return {
      top:
        t && t.shifts > 0 && open > 0
          ? { href: `${href}/volunteering`, label: "See open shifts", needsConnection: false }
          : { href: `${href}#share`, label: "Share sign-up link", needsConnection: false },
      status: publishedStatus(i),
    };
  };

  // ---- Published (and helpers' rows): the state, named the same way for every kind ----
  const publishedStatus = (i: Item): ReactNode => {
    const e = i.ev;
    if (i.role === "section_lead") return <CoordinatorLines jobs={coord.get(e.id) ?? []} tz={e.timezone} />;
    if (i.role === "volunteer_director") return <p className="text-sm font-medium">You run volunteer check-in</p>;
    const t = totals.get(e.id);
    const badge = stateBadge(e);
    const n = t?.signups ?? 0;
    return (
      <div className="space-y-1 text-sm">
        {badge && (
          <p>
            <Badge tone="neutral">{badge.text}</Badge>
          </p>
        )}
        {badge?.line && <p className="text-muted">{badge.line}</p>}
        {t && t.shifts > 0 && (
          <>
            <p className="font-medium tabular-nums">
              {t.shiftFilled} of {t.shiftCap} shift spots filled
            </p>
            <Bar filled={t.shiftFilled} cap={t.shiftCap} />
          </>
        )}
        {!usesJobs(e.event_type) || hasEnsembles(e.event_type) || hasParents(e.event_type) ? <p className={t?.shifts ? "text-muted" : "font-medium"}>{signupLine(e.event_type, n)}</p> : null}
        {t && t.itemsLeft > 0 && <p className="text-muted">{t.itemsLeft} {words(e.event_type).bringMany} still needed</p>}
        {spotHolder?.id === e.id && <p className="text-muted">Uses your one free conference spot through {formatDate(spotHolder.ends_on, { weekday: undefined, year: undefined })}</p>}
      </div>
    );
  };

  // ---- Drafts: one footer style ----
  /** A draft's "Next: …" link (Where you left off uses the same words), or that it's ready to publish. */
  const draftNext = (i: Item): { href: string; label: string; ready: boolean } | null => {
    const href = `/dashboard/events/${i.id}`;
    const d = draftStatus.get(i.id);
    const c = copied.get(i.id);
    if (c?.newDates) return { href, label: `Next: Change the date in ${c.newDates} ${c.newDates === 1 ? "place" : "places"}`, ready: false };
    if (d?.checklist && d.checklist.remaining.length === 0 && !d.planBlock) return { href: `${href}#publish`, label: "Ready: Review and publish", ready: true };
    if (d?.checklist?.next) return { href: d.checklist.next.href, label: `Next: ${d.checklist.next.label}`, ready: false };
    if (!d?.checklist) return { href, label: "Open to see where it stands", ready: false };
    return null;
  };
  const draftParts = (i: Item): Partial<RowView> => {
    const e = i.ev;
    const d = draftStatus.get(e.id);
    const lines = draftLines(d?.facts ? stepFor(d.facts) : null, copied.get(e.id), e.event_type);
    const next = draftNext(i);
    // ◆ once per card, only on the line that blocks publishing.
    const status = (
      <div className="space-y-1 text-sm">
        {lines.from && <p>{lines.from}</p>}
        {lines.oldDate && (
          <p className="flex items-start gap-1.5">
            <Diamond />
            <span>Still has last time&apos;s date</span>
          </p>
        )}
        {lines.step && (
          <p>
            <span className="font-semibold">{lines.step.lead}</span> {lines.step.label}
          </p>
        )}
        {lines.problem && (
          <p className="flex items-start gap-1.5">
            <Diamond />
            <span>{lines.problem}</span>
          </p>
        )}
        {e.volunteer_signup_open && signupOpensLaterOn(e) && <p className="text-muted">Volunteer sign-up opens {signupWhen(e)}, once you publish</p>}
      </div>
    );
    const plan = d?.planBlock ? (
      <p className="relative z-10 flex flex-wrap items-center gap-x-1.5 text-sm">
        <LockIcon className="size-4 text-warning" />
        <span>{d.planBlock.other ? `You can publish this after ${d.planBlock.other.name} ends.` : "To publish, you need a plan."}</span>
        {accountHost && accountHostOrg && !d.planBlock.other && (
          <span className="inline-flex min-h-11 items-center [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center">
            <PlanAsk host={accountHost} orgName={accountHostOrg.name} kind={d.kindLocked ?? undefined} pay={pay} />
          </span>
        )}
      </p>
    ) : null;
    const action = next?.ready ? (
      <div className="py-1.5">
        <Link href={next.href} className={outlineButton}>
          {next.label}
          <span className="sr-only">, {e.name}</span>
        </Link>
      </div>
    ) : (
      <div>
        {next && (
          <Link href={next.href} className={linkRow}>
            <span className={underline}>{next.label}</span>
          </Link>
        )}
        {plan}
      </div>
    );
    return { status, action };
  };

  // ---- Past: a muted tile with the year, a quiet Duplicate ----
  const pastParts = (i: Item): Partial<RowView> => {
    const e = i.ev;
    const t = totals.get(e.id);
    const badge = e.status === "canceled" ? "Canceled" : e.status === "archived" ? "Archived" : e.status === "draft" ? "Draft, date passed" : null;
    const status = (
      <div className="space-y-1 text-sm">
        {badge && (
          <p>
            <Badge tone="neutral">{badge}</Badge>
          </p>
        )}
        {i.role === "section_lead" && e.status !== "canceled" && <CoordinatorLines jobs={coord.get(e.id) ?? []} tz={e.timezone} />}
        {e.status === "canceled" ? null : i.role && i.role !== "co_host" ? (
          <p>Your access ends {formatDate(accessEnds(e.ends_on))}</p>
        ) : i.role === "co_host" ? (
          <p>Your co-host access ends {formatDate(accessEnds(e.ends_on))}</p>
        ) : e.status === "draft" ? (
          <p>Never published</p>
        ) : t && t.shifts > 0 ? (
          <p>
            {t.shiftFilled} of {t.shiftCap} shift spots filled
          </p>
        ) : t && t.signups != null ? (
          <p>{signupLine(e.event_type, t.signups, true)}</p>
        ) : !badge ? (
          <p>Ended</p>
        ) : null}
      </div>
    );
    const canCopy = adminOrgs.has(e.organization_id) && i.hosted;
    const action = !canCopy ? undefined : canDuplicateKind(e.event_type) ? (
      <Link href={duplicateHref(e.id, "events")} className={linkRow}>
        <span className={underline}>{words(e.event_type).copy.Verb}</span>
        <span className="sr-only"> {e.name}</span>
      </Link>
    ) : (
      <p className="py-2.5 text-sm text-muted">{cantDuplicate(e.event_type)}</p>
    );
    return { status, action };
  };

  // The page's one filled button: the first card in Today or Coming up, else Where you left off.
  const topRows = (today.length ? today : comingUp).map((i) => row(i, "top"));
  const draftRows = drafts.map((i) => row(i, "list"));
  const publishedRows = (sections.published as Item[]).map((i) => row(i, "list"));
  const helpingRows = helping.map((i) => row(i, "list"));
  const pastRows = pastLoaded ? past.map((i) => row(i, "list")) : [];
  const pastCount = past.length + olderPast;
  // Your groups: every contest not on today, until 10 days after it.
  const groupsByEvent = [...byEvent.values()].filter((list) => {
    const e = list[0].events;
    return !today.some((t) => t.id === e.id) && keepInGroups({ endsOn: e.ends_on, today: todayIn(e.timezone) });
  });
  const readyCount = drafts.filter((i) => draftNext(i)?.ready).length;
  // Where you left off: the same words as the draft's own card.
  const leftOffNext = leftOffItem ? draftNext(leftOffItem) : null;
  const leftOff =
    leftOffItem && last
      ? {
          name: leftOffItem.ev.name,
          next: leftOffNext?.label ?? null,
          savedOn: formatDate(utcToZonedDate(last.saved_at, leftOffItem.ev.timezone), { year: undefined }),
          href: leftOffNext?.href ?? `/dashboard/events/${leftOffItem.id}`,
        }
      : null;
  const firstPublished = sections.published[0] as Item | undefined;
  const firstHelping = helping[0];
  const notice = accountHostOrg ? (
    <PlanNotice org={accountHostOrg} free={free} ended={ended} accountHost={accountHost} pay={pay} urgent={held} campaign={offer} freeOffer={freeOffer} />
  ) : null;
  const firstAccount = hostedItems.length === 0 && helping.length === 0 && bands.length === 0 && today.length === 0;
  const helperOnly = !org && hostedItems.length === 0;

  return (
    <div className="space-y-8">
      {(today.length > 0 || bands.some((b) => eventPhase(b.events, now) === "day")) && <AutoRefresh seconds={DAY_REFRESH_SECONDS} />}
      {today.some((i) => day.get(i.id)?.hasShifts || coord.get(i.id)?.some((j) => j.today)) && <ConnectionStatus at={updatedAt(today[0].ev.timezone)} />}
      <TopGroup title="Today" rows={today.length ? topRows : []} filledFirst />
      <TopGroup title="Coming up" rows={today.length ? [] : topRows} filledFirst />
      {/* Never above or between Today's or Coming up's cards. */}
      {notice}
      {leftOff && <LeftOff {...leftOff} filled={!topRows.length} />}
      {org && firstAccount && adminOrgs.size > 0 && <FirstEvent />}
      {draftRows.length > 0 && (
        <FoldSection id="drafts" title="Drafts" count={draftRows.length} foldKey="drafts" initialOpen={folds.drafts} canFold={canFold} folded={draftsFoldedLine(readyCount, draftRows.length)}>
          {draftRows.map((r) => (
            <li key={r.id}>
              <EventRow row={r} />
            </li>
          ))}
        </FoldSection>
      )}
      {publishedRows.length > 0 && (
        <FoldSection
          id="published"
          title="Published"
          count={publishedRows.length}
          foldKey="published"
          initialOpen={folds.published}
          canFold={canFold}
          folded={firstPublished ? soonestLine(firstPublished.ev.name, whenLine(firstPublished.ev, false)) : undefined}
        >
          {publishedRows.map((r) => (
            <li key={r.id}>
              <EventRow row={r} />
            </li>
          ))}
        </FoldSection>
      )}
      {helpingRows.length > 0 && (
        <FoldSection
          id="helping"
          title="Helping with"
          count={helpingRows.length}
          foldKey="helping"
          initialOpen={folds.helping}
          canFold={canFold}
          folded={firstHelping ? soonestLine(firstHelping.ev.name, whenLine(firstHelping.ev, false)) : undefined}
        >
          {helpingRows.map((r) => (
            <li key={r.id}>
              <EventRow row={r} />
            </li>
          ))}
        </FoldSection>
      )}
      {groupsByEvent.length > 0 && (
        <FoldSection id="groups" title="Your groups" count={groupsByEvent.reduce((n, list) => n + list.length, 0)} foldKey="helping" initialOpen canFold={false}>
          {groupsByEvent.map((list) => {
            const e = list[0].events;
            const statuses = list.map(bandStatus);
            // Said once per card, the same way on every card.
            const waiting = statuses.includes(TIMES_NOT_POSTED);
            return (
              <li key={e.id}>
                <DirectorCard
                  name={e.name}
                  date={e.starts_on}
                  when={whenLine(e, e.ends_on < todayIn(e.timezone))}
                  place={where(e)}
                  kind={e.event_type}
                  note={waiting ? "Your times come by email once the organizer posts the schedule" : null}
                  groups={list.map((b, n) => ({ id: b.id, name: b.band_name, school: b.school_name, status: statuses[n] }))}
                />
              </li>
            );
          })}
        </FoldSection>
      )}
      {pastCount > 0 && (
        <FoldSection
          id="past"
          title="Past events"
          count={pastCount}
          foldKey="past"
          initialOpen={pastLoaded}
          canFold={canFold}
          loadHref={pastLoaded ? undefined : "/dashboard?past=1#past"}
        >
          {pastRows.map((r) => (
            <li key={r.id}>
              <EventRow row={r} />
            </li>
          ))}
        </FoldSection>
      )}
      {/* The quiet pilot line: only while nothing about the pilot is due (the notice takes its place). */}
      {accountHostOrg && free && !free.soon && !free.ended && !ended && (
        offer ? (
          <PilotLine word="Free" day={dayWords(accountHostOrg.free_until!)} from={`from the ${offer} offer`} />
        ) : (
          <PilotLine word={accountHostOrg.subscription_status === "trialing" ? "Free trial" : "Free pilot"} day={free.day} />
        )
      )}
      {helperOnly && <RunYourOwnBox invited={mayHost} folded={jar.get(NOT_NOW_COOKIE)?.value === "1"} />}
    </div>
  );
}

/** "You lead: Parking lot, Concessions", then the shift times and how full their jobs are (before the day). */
function CoordinatorLines({ jobs, tz }: { jobs: CoordJob[]; tz: string }) {
  if (!jobs.length) return null;
  const shifts = jobs.flatMap((j) => j.shifts);
  const filled = shifts.reduce((n, s) => n + s.registered_count, 0);
  const cap = shifts.reduce((n, s) => n + s.max_capacity, 0);
  const first = shifts.map((s) => s.starts_at).sort()[0];
  const lastEnd = shifts.map((s) => s.ends_at).sort().at(-1);
  return (
    <div className="space-y-1 text-sm">
      <p className="font-medium">You lead: {jobs.map((j) => j.name).join(", ")}</p>
      {first && lastEnd && (
        <p>
          Shifts {formatTime(first, tz)} – {formatTime(lastEnd, tz)}
        </p>
      )}
      {cap > 0 && (
        <p>
          {filled} of {cap} spots filled on your {jobs.length === 1 ? "job" : "jobs"}
        </p>
      )}
    </div>
  );
}

/** The step a draft is on, in the step bar's words; volunteer events say how many jobs still need shifts. */
function stepFor(f: SetupFacts) {
  const kind = stepsKindFor(f);
  if (!kind) return null;
  const s = draftStep(kind, setupStepFacts(kind, f));
  if (kind === "volunteer" && !s.ready && s.label === "Jobs and shifts") return { ...s, note: jobsNote(f.stations, (f.emptyJobs ?? []).length) };
  return s;
}

/** A badge naming the state, one style (neutral) for every kind, with its line where one helps. */
function stateBadge(e: EventSummary): { text: string; line?: string } | null {
  if (e.status !== "published") return null;
  if (hasEnsembles(e.event_type)) {
    if (opensLater(e)) return { text: `Registration opens ${formatDate(e.band_registration_opens_on!, { year: undefined })}` };
    if (registrationIsOpen(e))
      return { text: "Registration open", line: e.band_registration_deadline ? `Registration closes ${formatDate(e.band_registration_deadline, { year: undefined })}` : undefined };
    return { text: "Registration closed" };
  }
  if (e.event_type === "volunteer" || e.event_type === "fair") {
    const s = signupState(e);
    if (s === "open") return { text: "Sign-up open" };
    if (s === "later") return { text: `Sign-up opens ${signupWhen(e)}`, line: "Volunteers can see the shifts but can't sign up yet" };
    return { text: "Sign-up closed", line: "Everyone signed up keeps their spot" };
  }
  if (hasConferences(e.event_type)) return { text: "Booking open" };
  return null;
}

/** "Meetings can't be duplicated. Start a new one from New event" in place of Duplicate. */
function cantDuplicate(type: string | null) {
  const what = hasConferences(type) ? (type === "conference" ? "Conferences" : "Meetings") : "Visitor events";
  return `${what} can't be duplicated. Start a new one from New event`;
}

/** The day access ends for someone on the team: 10 days after the event. */
function accessEnds(ends: string) {
  const d = new Date(`${ends}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 10);
  return d.toISOString().slice(0, 10);
}

/**
 * The numbers on hosts' cards, counted in the database (my_event_counts) for every event at once: shift spots and
 * items to bring the way every page counts them, and the kind's own sign-ups. Never rows fetched and counted here
 * (the API stops at 1,000 rows without saying so).
 */
async function eventCounts(supabase: Supabase, ids: string[]): Promise<Map<string, Totals>> {
  const out = new Map<string, Totals>();
  if (!ids.length) return out;
  const { data, error } = await supabase.rpc("my_event_counts", { p_events: ids });
  if (error) throw error;
  for (const r of (data ?? []) as {
    event_id: string;
    shift_filled: number;
    shift_cap: number;
    shifts: number;
    items: number;
    items_left: number;
    signups: number | null;
  }[]) {
    out.set(r.event_id, { shiftFilled: r.shift_filled, shiftCap: r.shift_cap, shifts: r.shifts, items: r.items, itemsLeft: r.items_left, signups: r.signups });
  }
  return out;
}

/** Today's check-in numbers for events the person checks in on (hosts, Co-hosts, Volunteer Leads): my_events_today. */
async function dayFacts(supabase: Supabase, ids: string[]): Promise<Map<string, DayFacts>> {
  const out = new Map<string, DayFacts>();
  if (!ids.length) return out;
  const { data, error } = await supabase.rpc("my_events_today", { p_events: ids });
  if (error) throw error;
  for (const r of (data ?? []) as { event_id: string; checked_in: number; signed_up: number; short: number; ends_at: string; has_shifts: boolean }[]) {
    out.set(r.event_id, { here: r.checked_in, signedUp: r.signed_up, short: r.short, endsAt: r.ends_at, hasShifts: r.has_shifts });
  }
  return out;
}

/** The accounts behind other people's events on Today, by id (their public pages show these names anyway). */
async function accountNames(orgIds: string[]): Promise<Map<string, string>> {
  if (!orgIds.length) return new Map();
  const { data } = await createAdminClient().from("organizations").select("id, name").in("id", orgIds);
  return new Map(((data ?? []) as { id: string; name: string }[]).map((o) => [o.id, o.name]));
}

/** Directors on contest day: each group's day, as on their band's page. */
async function directorDays(supabase: Supabase, today: Item[], now: Date): Promise<Map<string, DayStatus>> {
  const out = new Map<string, DayStatus>();
  await Promise.all(
    today
      .filter((i) => i.bands)
      .flatMap((i) => i.bands!)
      .filter((b) => b.events.performance_order_published && eventPhase(b.events, now) === "day" && !hasRooms(b.events.event_type))
      .map(async (b) => {
        const s = await liveStatus(supabase, b, now);
        if (s) out.set(b.id, s);
      }),
  );
  return out;
}

type CoordJob = {
  id: string;
  name: string;
  shifts: { starts_at: string; ends_at: string; registered_count: number; max_capacity: number }[];
  /** Today's shift: numbers only (my_job_checkins). */
  today?: { checkedIn: number; signedUp: number };
};

/** The jobs a Coordinator leads at each event (they already see these names), and today's counts. */
async function coordinatorJobs(supabase: Supabase, userId: string, ids: string[], todayIds: string[]): Promise<Map<string, CoordJob[]>> {
  const out = new Map<string, CoordJob[]>();
  if (!ids.length) return out;
  const { data } = await supabase
    .from("station_leads")
    .select("event_id, stations(id, name, sort_order, shifts(starts_at, ends_at, registered_count, max_capacity))")
    .eq("user_id", userId)
    .in("event_id", ids);
  for (const r of (data ?? []) as unknown as { event_id: string; stations: { id: string; name: string; sort_order: number; shifts: CoordJob["shifts"] } | null }[]) {
    if (!r.stations) continue;
    out.set(r.event_id, [...(out.get(r.event_id) ?? []), { id: r.stations.id, name: r.stations.name, shifts: r.stations.shifts ?? [] }]);
  }
  await Promise.all(
    todayIds.map(async (id) => {
      const { data: counts } = await supabase.rpc("my_job_checkins", { p_event: id });
      for (const c of (counts ?? []) as { station_id: string; checked_in: number; signed_up: number }[]) {
        const job = out.get(id)?.find((j) => j.id === c.station_id);
        if (job) job.today = { checkedIn: c.checked_in, signedUp: c.signed_up };
      }
    }),
  );
  return out;
}

/**
 * Each draft's setup (the soonest few), the plan check, and the kind's plan words. The plan check for the drafts past
 * the first few goes in one trip (my_drafts_publish_blocks), not one per draft.
 */
async function loadDrafts(supabase: Supabase, drafts: Item[], plan: AccountPlan | null): Promise<Map<string, DraftStatus>> {
  const full = drafts.filter((i, n) => n < MAX_DRAFT_STEPS && i.hosted);
  const rest = drafts.filter((i) => !full.includes(i)).map((i) => i.id);
  const [facts, blocks] = await Promise.all([
    Promise.all(full.map((i) => loadSetupFacts(i.id))),
    rest.length ? supabase.rpc("my_drafts_publish_blocks", { p_events: rest }) : Promise.resolve({ data: [] }),
  ]);
  const factsBy = new Map(full.map((i, n) => [i.id, facts[n]]));
  const blockBy = new Map(((blocks.data ?? []) as { event_id: string; reason: string }[]).map((r) => [r.event_id, r.reason]));
  return new Map(
    drafts.map((i) => {
      const f = factsBy.get(i.id) ?? null;
      const reason = blockBy.get(i.id);
      const type = i.ev.event_type ?? "band_contest";
      return [
        i.id,
        {
          facts: f,
          checklist: f ? setupChecklist(f) : null,
          planBlock: f ? (f.planBlock ?? null) : reason ? { reason, other: null } : null,
          kindLocked: plan && !plan.own_event_types.includes(type) ? typeWordsFor(type) : null,
        },
      ] as const;
    }),
  );
}

/** Drafts made by duplicating: "Fall Cleanup Day (Nov 7, 2026)", and how many "[new date]" places are left. */
async function copiedFromLines(supabase: Supabase, draftIds: string[]): Promise<Map<string, { from: string; newDates: number }>> {
  const out = new Map<string, { from: string; newDates: number }>();
  if (!draftIds.length) return out;
  const { data: copyRows } = await supabase.from("event_copies").select("event_id, source_event_id").in("event_id", draftIds).is("first_published_at", null);
  const rows = (copyRows ?? []) as { event_id: string; source_event_id: string | null }[];
  const sourceIds = [...new Set(rows.map((c) => c.source_event_id).filter(Boolean))] as string[];
  const { data: sources } = sourceIds.length ? await supabase.from("events").select("id, name, starts_on").in("id", sourceIds) : { data: [] };
  await Promise.all(
    rows.map(async (c) => {
      const src = ((sources ?? []) as { id: string; name: string; starts_on: string }[]).find((s) => s.id === c.source_event_id);
      if (!src) return;
      const { data } = await supabase.rpc("copy_new_date_spots", { p_event: c.event_id });
      const newDates = ((data ?? []) as { count: number }[]).reduce((n, x) => n + x.count, 0);
      out.set(c.event_id, { from: `${src.name} (${formatDate(src.starts_on, { weekday: undefined })})`, newDates });
    }),
  );
  return out;
}

/** What ended, in one sentence ("Your free pilot ended Jan 1, 2027"), or null. */
function endedLine(plan: AccountPlan | null, free: ReturnType<typeof freeStatus>, status: string, campaign: string | null = null, freeUntil: string | null = null) {
  if (!free?.ended && !(plan && planEnded(plan))) return null;
  // A sign-up offer's account: "Your TMEA 2027 free period ended December 24, 2026" (full month, UI U14).
  if (free?.ended && campaign && freeUntil) return `Your ${campaign} free period ended ${dayWords(freeUntil)}`;
  if (free?.ended) return `Your free ${status === "trialing" ? "trial" : "pilot"} ended ${free.day}`;
  return plan ? `Your ${plan.package_name} plan has ended` : null;
}

/**
 * A free pilot or plan ending (within 30 days) or ended (spec 1.6, decision 16). It comes after Today and Coming up,
 * never above or between their cards. "Needs a plan" is said once here; held-back drafts link to the same ask.
 */
function PlanNotice({
  org,
  free,
  ended,
  accountHost,
  pay,
  urgent,
  campaign = null,
  freeOffer = null,
}: {
  org: Organization;
  free: ReturnType<typeof freeStatus>;
  ended: string | null;
  accountHost: AccountHost | null;
  /** Card payment is on, so the Account Host can choose a package here. */
  pay: boolean;
  urgent: boolean;
  /** The sign-up offer the account came from, while on its free period: calm words, never amber or red (2026-12-04 review). */
  campaign?: string | null;
  /** Free's name and kinds ("parent-teacher conferences, one at a time"), for an account whose offer ended. */
  freeOffer?: { name: string; kinds: string | null } | null;
}) {
  if (org.suspended_at) {
    return (
      <p role="note" className="rounded-lg border border-danger/40 bg-warning-soft px-4 py-3 text-sm leading-6">
        <strong>This account is suspended.</strong> Its events are offline and can&apos;t be published. Email{" "}
        <a href={`mailto:${brand.supportEmail}`} className="font-medium text-brand underline">
          {brand.supportEmail}
        </a>{" "}
        if you think this is a mistake.
      </p>
    );
  }
  // Every link in it is a 44 px target, the email address too.
  const ask = accountHost ? (
    <span className="block [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center">
      <PlanAsk host={accountHost} orgName={org.name} pay={pay} variant="button" />
    </span>
  ) : null;
  // A sign-up offer's free period ending or ended: its own calm words, never amber or red (TMEA 2027, 2026-12-04
  // review). Full month dates (UI U14), and what Free includes from Free's data (UX F10). Before then, the quiet line.
  if (campaign && free && (free.soon || free.ended)) {
    return (
      <div role="note" className="space-y-2 rounded-lg bg-brand-soft px-4 py-3 text-sm leading-6">
        {free.ended ? (
          <p>
            <strong>
              Your {campaign} free period ended {dayWords(org.free_until!)}.
            </strong>{" "}
            You&apos;re on the {freeOffer?.name ?? "Free"} package now{freeOffer?.kinds ? `: ${freeOffer.kinds}` : ""}. Your published events stay live.
          </p>
        ) : (
          <p>
            Free through <strong>{dayWords(org.free_until!)}</strong>, from the {campaign} offer. After that, you move to the Free package unless you
            choose a package. Your published events stay live.
          </p>
        )}
        {ask}
      </div>
    );
  }
  if (ended) {
    const body = (
      <>
        <p>Your published events keep working: sign-ups, reminders, and check-in. You can still set up and finish drafts.</p>
        {ask}
      </>
    );
    // Two weeks on, it folds to one line (it opens again when a held-back draft is waiting).
    const folded = free && free.left < -14 && !urgent;
    return (
      <div role="note" className="flex gap-3 rounded-lg border border-warning/50 bg-warning-soft px-4 py-3 text-sm leading-6">
        <LockIcon className="mt-0.5 size-5 text-warning" />
        {folded ? (
          <details className="min-w-0 flex-1">
            <summary className="flex min-h-11 cursor-pointer items-center">
              <strong>{ended}.</strong>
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
  if (!free || !free.soon) return null;
  return (
    <div role="note" className="space-y-2 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm leading-6">
      <p>
        {org.subscription_status === "trialing" ? "Free trial" : "Free pilot"} through <strong>{free.day}</strong>. Your published events keep working after
        that. Publishing new ones will need a plan.
      </p>
      {ask}
    </div>
  );
}

/** For helpers and directors who don't host: a way to start (or ask to). */
async function RunYourOwnBox({ invited, folded }: { invited: boolean; folded: boolean }) {
  const afterPilot = pilotOver();
  const [live, signUp] = await Promise.all([pricingPageLive(), selfSignUpOn()]);
  const creates = signUp && !afterPilot;
  const text = `Set up and run your contest, festival, or school event in one place.${
    invited || creates ? "" : afterPilot ? " Our team sets up each organizer account." : " Organizer accounts are by invitation while we're in the pilot."
  }`;
  const ask = invited
    ? { href: "/dashboard/setup", label: "Set up your account" }
    : { href: startHref({ live, afterPilot, signUp }, "/#join"), label: creates ? "Create an account" : afterPilot ? pilotCta(afterPilot) : "Ask for an invitation" };
  return <RunYourOwn initiallyFolded={folded} text={text} ask={ask} />;
}

/** A director's group with no times yet: the same words on every row (built check). */
const TIMES_NOT_POSTED = "Times not posted yet";

/** Where a band stands at a contest, in one line. */
function bandStatus(b: DirectorBand): string {
  const e = b.events;
  const at = (iso: string) => `${e.starts_on !== e.ends_on ? `${formatDate(utcToZonedDate(iso, e.timezone), { year: undefined })}, ` : ""}${formatTime(iso, e.timezone)}`;
  if (e.ends_on < todayIn(e.timezone)) return "Completed";
  if (hasRooms(e.event_type)) {
    const first = firstRoom(b);
    return first ? `First room ${formatDate(utcToZonedDate(first, e.timezone), { year: undefined })}, ${formatTime(first, e.timezone)}` : TIMES_NOT_POSTED;
  }
  const finals = e.finalists_revealed ? b.finals_slots[0] : undefined;
  if (finals) return finals.perform_at ? `Finalist · performs ${at(finals.perform_at)}` : "Finalist";
  const slot = Array.isArray(b.performance_slots) ? b.performance_slots[0] : b.performance_slots;
  const perform = e.performance_order_published ? slot?.perform_at : null;
  if (perform) return `Performs ${at(perform)}`;
  return TIMES_NOT_POSTED;
}

function firstRoom(b: DirectorBand) {
  return b.events.performance_order_published ? (b.room_slots ?? []).map((s) => s.starts_at).sort()[0] : undefined;
}

/** A band's steps today, from the host team's taps (as on the band's own page). */
async function liveStatus(supabase: Supabase, b: DirectorBand, now: Date): Promise<DayStatus | null> {
  const e = b.events;
  const time = (iso: string) => formatTime(iso, e.timezone);
  const [{ data: dayRow }, { data: prelims }, { data: finals }, { data: rows }] = await Promise.all([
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
  if (!dayRow || dayRow.scratched_at || !prelims || !(rows ?? []).length) return null;
  const { steps } = bandSteps({
    band: dayRow as BandDay,
    rows: rows as ProgressRow[],
    prelims,
    finals,
    readyMinutes: e.ready_minutes_before,
    finalsReadyMinutes: e.finals_ready_minutes_before,
    time,
  });
  return dayStatus(steps, now, time);
}

/** The Co-host of one event's account name (they can't read the account; every public page shows it anyway). */
export async function accountName(orgId: string) {
  const { data } = await createAdminClient().from("organizations").select("name").eq("id", orgId).maybeSingle();
  return (data?.name as string | undefined) ?? null;
}
