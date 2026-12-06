import "server-only";
import Link from "next/link";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui";
import { AutoRefresh } from "@/components/auto-refresh";
import { LockIcon } from "@/components/event-type-picker";
import { PlanAsk } from "@/components/plan-ask";
import { brand } from "@/lib/brand";
import { registrationIsOpen, opensLater } from "@/lib/bands";
import { canDuplicateKind, duplicateHref } from "@/lib/duplicate-words";
import { freeStatus } from "@/lib/admin";
import type { Organization } from "@/lib/data";
import { conferenceBookedCount } from "@/lib/conference-access";
import { eventPhase, type BandDay } from "@/lib/contest-day";
import { bandSteps, dayStatus, type DayStatus, type ProgressRow } from "@/lib/director-day";
import { groupWords, hasConferences, hasEnsembles, hasRooms, usesJobs } from "@/lib/event-types";
import {
  arrange,
  dayOf,
  draftsFoldedLine,
  foldable,
  jobCountLine,
  jobsNote,
  readFolds,
  soonestLine,
  FOLD_COOKIE,
  LEFT_OFF_DAYS,
  NOT_NOW_COOKIE,
  type Placeable,
} from "@/lib/my-events";
import { holdingEvent, loadAccountHost, planEnded, typeWords as typeWordsFor, type AccountHost, type AccountPlan } from "@/lib/plan";
import { setupChecklist, type SetupChecklist, type SetupFacts } from "@/lib/setup-checklist";
import { loadSetupFacts } from "@/lib/setup-facts";
import { draftStep, setupStepFacts, stepsKindFor } from "@/lib/setup-step-facts";
import { createAdminClient, type createClient } from "@/lib/supabase/server";
import { formatDate, formatTime, utcToZonedDate } from "@/lib/time";
import { signupDay, signupOpensLaterOn, signupState } from "@/lib/volunteer-signup";
import { volunteerTotals } from "@/lib/volunteer-totals";
import { pilotOver, pricingPageLive } from "@/lib/site-pricing";
import { startHref } from "@/components/site-prices";
import { pilotCta } from "@/lib/pilot";
import { FoldSection, OfflineLine, RunYourOwn } from "./my-events-client";
import { Bar, Diamond, DirectorCard, EventRow, FirstEvent, LeftOff, PilotLine, TopGroup, linkRow, outlineButton, type RowView } from "./my-events-ui";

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
  "id, organization_id, name, status, timezone, starts_on, ends_on, window_end, band_registration_open, band_registration_deadline, band_registration_opens_on, venue_name, venue_address, event_type, volunteer_signup_open, volunteer_signup_opens_on";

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
/** Accounts with this many events load Past only when it's opened (spec 4a). */
const BIG_ACCOUNT = 50;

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

type Totals = { shiftFilled: number; shiftCap: number; itemsLeft: number; shifts: number; items: number };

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
}: {
  supabase: Supabase;
  userId: string;
  org: Organization | null;
  orgs: { id: string; name: string }[];
  adminOrgs: Set<string>;
  plan: AccountPlan | null;
  staff: (StaffEvent & { events: EventSummary })[];
  bands: DirectorBand[];
  /** ?past=1 on a big account: load Past. */
  pastOpen: boolean;
  mayHost: boolean;
}) {
  const now = new Date();
  const loadedAt = now.toISOString();
  const jar = await cookies();
  const folds = readFolds(jar.get(FOLD_COOKIE)?.value ? decodeURIComponent(jar.get(FOLD_COOKIE)!.value) : undefined);

  // Every event on the person's own accounts (RLS shows only what they may see).
  const hostedEvents = orgs.length
    ? (((
        await supabase
          .from("events")
          .select(EVENT_COLUMNS)
          .in("organization_id", orgs.map((o) => o.id))
          .order("starts_on", { ascending: true })
      ).data ?? []) as EventSummary[])
    : [];
  // A Co-host of one event: their event is a host's row, marked "Co-host" (decision 15), listed once.
  const hostedIds = new Set(hostedEvents.map((e) => e.id));
  const coHostOf = new Set(staff.filter((r) => r.role === "co_host").map((r) => r.events.id));
  for (const r of staff) {
    if (r.role !== "co_host" || hostedIds.has(r.events.id)) continue;
    hostedEvents.push(r.events);
    hostedIds.add(r.events.id);
  }
  // Meetings and conferences drafts with no day or hours picked: say so instead of a placeholder date.
  const bookingDrafts = hostedEvents.filter((e) => e.status !== "published" && hasConferences(e.event_type)).map((e) => e.id);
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
  // Directors: one card per contest; on contest day it goes in Today too.
  const byEvent = new Map<string, DirectorBand[]>();
  for (const b of bands) byEvent.set(b.events.id, [...(byEvent.get(b.events.id) ?? []), b]);
  const directorItems = [...byEvent.values()].map((list) => placed(list[0].events, { bands: list }));

  // Today's shifts for the events you check in on: whether today's event is already over, and its numbers.
  const firstPass = arrange(hostedItems, [...helpingItems, ...directorItems.filter((d) => d.status === "published")]);
  const canDesk = (i: Item) => i.hosted || i.role === "volunteer_director";
  const dayIds = firstPass.today.filter((i) => canDesk(i as Item)).map((i) => i.id);
  const day = await dayFacts(supabase, dayIds, (id) => (firstPass.today.find((i) => i.id === id) as Item).ev, now);
  for (const i of [...hostedItems, ...helpingItems]) {
    const d = day.get(i.id);
    if (d && i.ev.ends_on === i.today && new Date(d.endsAt) <= now) i.overToday = true;
  }
  const big = hostedItems.length >= BIG_ACCOUNT;
  const sections = arrange(hostedItems, [...helpingItems, ...directorItems.filter((d) => d.status === "published")]);
  // Directors' contests sit in "Your groups", not Helping with; on contest day they're in Today as well.
  const helping = sections.helping.filter((i) => !(i as Item).bands) as Item[];
  const past = (sections.past as Item[]).filter((i) => !i.bands);
  const today = sections.today as Item[];
  const comingUp = (sections.comingUp as Item[]).filter((i) => !i.bands);
  const showPast = !big || pastOpen;

  // Counts for the rows on screen.
  const pubIds = [...sections.published, ...comingUp.filter((i) => i.hosted)].map((i) => i.id);
  const pastIds = showPast ? past.filter((i) => i.hosted && (usesJobs(i.ev.event_type) || i.ev.event_type === "fair")).map((i) => i.id) : [];
  const [totals, signups] = await Promise.all([
    jobTotals(supabase, [...pubIds, ...pastIds]),
    signupCounts(supabase, hostedEvents.filter((e) => pubIds.includes(e.id) || (showPast && pastIds.includes(e.id)))),
  ]);
  // Coordinators: the jobs they lead (names they already see), with today's counts from my_job_checkins().
  const coordIds = [...today, ...comingUp, ...helping, ...past].filter((i) => i.role === "section_lead").map((i) => i.id);
  const coord = await coordinatorJobs(supabase, userId, coordIds, today.filter((i) => i.role === "section_lead").map((i) => i.id));

  // Drafts: each one's step, from the same checklist as its pages (the soonest few read their whole setup).
  const drafts = sections.drafts as Item[];
  const draftStatus = await loadDrafts(supabase, drafts, plan);
  const copied = await copiedFromLines(supabase, drafts.map((i) => i.ev.id));

  // Where you left off: the draft *you* saved last (my_last_draft_save: your own saves only, within 14 days).
  const { data: lastSave } = await supabase.rpc("my_last_draft_save");
  const last = ((lastSave ?? []) as { event_id: string; area: string; saved_at: string }[])[0];
  const leftOffItem = last ? drafts.find((d) => d.id === last.event_id) : undefined;
  let leftOff: { name: string; step: string; savedOn: string; href: string } | null = null;
  if (leftOffItem && last && now.getTime() - Date.parse(last.saved_at) < LEFT_OFF_DAYS * 86_400_000) {
    let st = draftStatus.get(leftOffItem.id);
    if (st && !st.facts) {
      const facts = await loadSetupFacts(leftOffItem.id);
      st = { ...st, facts, checklist: facts ? setupChecklist(facts) : null };
      draftStatus.set(leftOffItem.id, st);
    }
    const step = st?.facts ? stepFor(st.facts) : null;
    leftOff = {
      name: leftOffItem.ev.name,
      step: step?.label ?? "Details",
      savedOn: formatDate(utcToZonedDate(last.saved_at, leftOffItem.ev.timezone), { year: undefined }),
      href: st?.checklist?.next?.href ?? `/dashboard/events/${leftOffItem.id}`,
    };
  }

  // The plan: what ended, who to ask, and the one free conference spot.
  const ownEvents = org ? hostedEvents.filter((e) => e.organization_id === org.id) : [];
  const accountHostOrg = org && adminOrgs.has(org.id) ? org : null;
  const held = [...draftStatus.values()].some((d) => d.planBlock);
  const free = accountHostOrg ? freeStatus(accountHostOrg) : null;
  const ended = accountHostOrg ? endedLine(plan, free, accountHostOrg.subscription_status) : null;
  const accountHost = accountHostOrg && (ended || free?.soon || held) ? await loadAccountHost(supabase, accountHostOrg.id, userId) : null;
  const spotHolder = plan && planEnded(plan) && plan.one_at_a_time.includes("conference") ? holdingEvent("conference", ownEvents) : undefined;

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
      when: whenLine(e, isPast),
      place: where(e),
      role: i.role ? ROLE_LABEL[i.role] : undefined,
      account: manyAccounts && i.hosted ? orgName.get(e.organization_id) : undefined,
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
            <OfflineLine loadedAt={loadedAt} />
          </div>
        ),
      };
    }
    const d = day.get(e.id);
    const screen = i.role === "volunteer_director" ? DAY_SCREEN.volunteer : (DAY_SCREEN[e.event_type ?? "band_contest"] ?? DAY_SCREEN.volunteer);
    if (i.overToday && d)
      return {
        top: { href: `${href}/volunteers`, label: "See who came", needsConnection: false, outline: true },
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
            </>
          ) : null}
          <OfflineLine loadedAt={loadedAt} />
          {d && d.short > 0 && (
            <Link href={`${href}/volunteers#need-help-now`} className={`${linkRow} mt-0.5`}>
              <Diamond />
              <span>
                {d.short} {d.short === 1 ? "shift" : "shifts"} short of people right now
              </span>
            </Link>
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
    const n = signups.get(e.id) ?? 0;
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
        {!usesJobs(e.event_type) || hasEnsembles(e.event_type) ? <p className={t?.shifts ? "text-muted" : "font-medium"}>{signupLine(e.event_type, n)}</p> : null}
        {t && t.itemsLeft > 0 && <p className="text-muted">{t.itemsLeft} things to bring still needed</p>}
        {spotHolder?.id === e.id && <p className="text-muted">Uses your one free conference spot through {formatDate(spotHolder.ends_on, { weekday: undefined, year: undefined })}</p>}
      </div>
    );
  };

  // ---- Drafts: one footer style ----
  const draftParts = (i: Item): Partial<RowView> => {
    const e = i.ev;
    const href = `/dashboard/events/${e.id}`;
    const d = draftStatus.get(e.id);
    const c = copied.get(e.id);
    const step = d?.facts ? stepFor(d.facts) : null;
    const ready = !!(d?.checklist && d.checklist.remaining.length === 0);
    const nextLink = c?.newDates
      ? { href, label: `Next: Change the date in ${c.newDates} ${c.newDates === 1 ? "place" : "places"}` }
      : d?.checklist?.next
        ? { href: d.checklist.next.href, label: `Next: ${d.checklist.next.label}` }
        : !d?.checklist
          ? { href, label: "Open to see where it stands" }
          : null;
    // ◆ once per card, only on the line that blocks publishing.
    const status = (
      <div className="space-y-1 text-sm">
        {c && <p>Duplicated from {c.from}</p>}
        {c?.newDates ? (
          <p className="flex items-start gap-1.5">
            <Diamond />
            <span>Still has last time&apos;s date</span>
          </p>
        ) : null}
        {step && (
          <p>
            <span className="font-semibold">
              Step {step.n} of {step.of}:
            </span>{" "}
            {step.label}
          </p>
        )}
        {step?.note && (
          <p className="flex items-start gap-1.5">
            {!c?.newDates && <Diamond />}
            <span>{step.note}</span>
          </p>
        )}
        {e.volunteer_signup_open && signupOpensLaterOn(e) && <p className="text-muted">Volunteer sign-up opens {signupDay(signupOpensLaterOn(e)!)}, once you publish</p>}
      </div>
    );
    const plan = d?.planBlock ? (
      <p className="relative z-10 flex flex-wrap items-center gap-x-1.5 text-sm">
        <LockIcon className="size-4 text-warning" />
        <span>{d.planBlock.other ? `You can publish this after ${d.planBlock.other.name} ends.` : "To publish, you need a plan."}</span>
        {accountHost && accountHostOrg && !d.planBlock.other && (
          <span className="inline-flex min-h-11 items-center [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center">
            <PlanAsk host={accountHost} orgName={accountHostOrg.name} kind={d.kindLocked ?? undefined} />
          </span>
        )}
      </p>
    ) : null;
    const action =
      ready && !d?.planBlock && !c?.newDates ? (
        <div className="py-1.5">
          <Link href={`${href}#publish`} className={outlineButton}>
            Ready: Review and publish<span className="sr-only">, {e.name}</span>
          </Link>
        </div>
      ) : (
        <div>
          {nextLink && (
            <Link href={nextLink.href} className={linkRow}>
              {nextLink.label}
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
    const badge = e.status === "archived" ? "Archived" : e.status === "draft" ? "Draft, date passed" : null;
    const status = (
      <div className="space-y-1 text-sm">
        {badge && (
          <p>
            <Badge tone="neutral">{badge}</Badge>
          </p>
        )}
        {i.role === "section_lead" && <CoordinatorLines jobs={coord.get(e.id) ?? []} tz={e.timezone} />}
        {i.role && i.role !== "co_host" ? (
          <p>Your access ends {formatDate(accessEnds(e.ends_on))}</p>
        ) : i.role === "co_host" ? (
          <p>Your co-host access ends {formatDate(accessEnds(e.ends_on))}</p>
        ) : e.status === "draft" ? (
          <p>Never published</p>
        ) : t && t.shifts > 0 ? (
          <p>
            {t.shiftFilled} of {t.shiftCap} shift spots filled
          </p>
        ) : signups.has(e.id) ? (
          <p>{signupLine(e.event_type, signups.get(e.id) ?? 0)}</p>
        ) : !badge ? (
          <p>Ended</p>
        ) : null}
      </div>
    );
    const canCopy = adminOrgs.has(e.organization_id) && i.hosted;
    const action = !canCopy ? undefined : canDuplicateKind(e.event_type) ? (
      <Link href={duplicateHref(e.id, "events")} className={linkRow}>
        Duplicate<span className="sr-only"> {e.name}</span>
      </Link>
    ) : (
      <p className="py-2.5 text-sm text-muted">{cantDuplicate(e.event_type)}</p>
    );
    return { status, action };
  };

  // Directors on contest day: the director's day, as on their band's page.
  const liveByBand = new Map<string, DayStatus>();
  await Promise.all(
    today
      .filter((i) => i.bands)
      .flatMap((i) => i.bands!)
      .filter((b) => b.events.performance_order_published && eventPhase(b.events, now) === "day" && !hasRooms(b.events.event_type))
      .map(async (b) => {
        const s = await liveStatus(supabase, b, now);
        if (s) liveByBand.set(b.id, s);
      }),
  );

  // The page's one filled button: the first card in Today or Coming up, else Where you left off.
  const topRows = (today.length ? today : comingUp).map((i) => row(i, "top"));
  const draftRows = drafts.map((i) => row(i, "list"));
  const publishedRows = (sections.published as Item[]).map((i) => row(i, "list"));
  const helpingRows = helping.map((i) => row(i, "list"));
  const pastRows = showPast ? past.map((i) => row(i, "list")) : [];
  const groupsByEvent = [...byEvent.values()].filter((list) => !today.some((t) => t.id === list[0].events.id));
  const canFold = foldable(draftRows, publishedRows, helpingRows, past);
  const readyCount = drafts.filter((i) => {
    const d = draftStatus.get(i.id);
    return d?.checklist && d.checklist.remaining.length === 0 && !d.planBlock && !copied.get(i.id)?.newDates;
  }).length;
  const firstPublished = sections.published[0] as Item | undefined;
  const firstHelping = helping[0];
  const notice = accountHostOrg ? (
    <PlanNotice org={accountHostOrg} free={free} ended={ended} accountHost={accountHost} urgent={held} />
  ) : null;
  const firstAccount = hostedItems.length === 0 && helping.length === 0 && bands.length === 0 && today.length === 0;
  const helperOnly = !org && hostedItems.length === 0;

  return (
    <div className="space-y-8">
      {(today.length > 0 || bands.some((b) => eventPhase(b.events, now) === "day")) && <AutoRefresh seconds={30} />}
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
            const rooms = hasRooms(e.event_type);
            const waiting = rooms && list.every((b) => !firstRoom(b));
            return (
              <li key={e.id}>
                <DirectorCard
                  name={e.name}
                  date={e.starts_on}
                  when={whenLine(e, e.ends_on < todayIn(e.timezone))}
                  place={where(e)}
                  kind={e.event_type}
                  note={waiting ? "Your times come by email once the organizer posts the schedule" : null}
                  groups={list.map((b) => ({ id: b.id, name: b.band_name, school: b.school_name, status: bandStatus(b) }))}
                />
              </li>
            );
          })}
        </FoldSection>
      )}
      {past.length > 0 && (
        <FoldSection
          id="past"
          title="Past events"
          count={past.length}
          foldKey="past"
          initialOpen={big ? pastOpen : folds.past || !canFold}
          canFold={canFold}
          loadHref={big && !pastOpen ? "/dashboard?past=1#past" : undefined}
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
        <PilotLine word={accountHostOrg.subscription_status === "trialing" ? "Free trial" : "Free pilot"} day={free.day} />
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
    if (s === "later") return { text: `Sign-up opens ${signupDay(e.volunteer_signup_opens_on!)}`, line: "Volunteers can see the shifts but can't sign up yet" };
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

/** Who has signed up so far, per event, for kinds that don't run on shifts (and a fair's booths). */
async function signupCounts(supabase: Supabase, events: EventSummary[]) {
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
      Promise.all(ids(hasConferences).map(async (id) => Array.from({ length: await conferenceBookedCount(supabase, id) }, () => ({ event_id: id })))).then((r) => r.flat()),
      tally("fair_booths", ids((t) => t === "fair")),
    ])
  ).flat();
  const counts = new Map<string, number>();
  for (const e of events) if (!usesJobs(e.event_type) || hasEnsembles(e.event_type)) counts.set(e.id, 0);
  for (const r of rows) counts.set(r.event_id, (counts.get(r.event_id) ?? 0) + 1);
  return counts;
}

/** Shift spots and things to bring per event, counted the way every page counts them (volunteerTotals). */
async function jobTotals(supabase: Supabase, ids: string[]): Promise<Map<string, Totals>> {
  const out = new Map<string, Totals>();
  if (!ids.length) return out;
  const [{ data: st }, { data: sh }, { data: it }] = await Promise.all([
    supabase.from("stations").select("id, event_id, showing").in("event_id", ids),
    supabase.from("shifts").select("station_id, event_id, registered_count, max_capacity").in("event_id", ids),
    supabase.from("station_items").select("station_id, event_id, claimed_count, needed").in("event_id", ids),
  ]);
  for (const id of ids) {
    const stations = ((st ?? []) as { id: string; event_id: string; showing?: boolean }[]).filter((s) => s.event_id === id);
    const shifts = ((sh ?? []) as { station_id: string; event_id: string; registered_count: number; max_capacity: number }[]).filter((s) => s.event_id === id);
    const items = ((it ?? []) as { station_id: string; event_id: string; claimed_count: number; needed: number }[]).filter((s) => s.event_id === id);
    const t = volunteerTotals(stations, shifts, items);
    out.set(id, {
      shiftFilled: t.liveShifts.reduce((n, s) => n + s.registered_count, 0),
      shiftCap: t.liveShifts.reduce((n, s) => n + s.max_capacity, 0),
      itemsLeft: t.liveItems.reduce((n, i) => n + Math.max(0, i.needed - i.claimed_count), 0),
      shifts: t.liveShifts.length,
      items: t.liveItems.length,
    });
  }
  return out;
}

/** Today's check-in numbers for events the person checks in on (hosts, Co-hosts, Volunteer Leads). */
async function dayFacts(supabase: Supabase, ids: string[], event: (id: string) => EventSummary, now: Date): Promise<Map<string, DayFacts>> {
  const out = new Map<string, DayFacts>();
  if (!ids.length) return out;
  const [{ data: st }, { data: sh }, { data: as }] = await Promise.all([
    supabase.from("stations").select("id, event_id, showing").in("event_id", ids),
    supabase.from("shifts").select("id, station_id, event_id, starts_at, ends_at, max_capacity").in("event_id", ids),
    supabase.from("volunteer_assignments").select("shift_id, checked_in_at, shifts!inner(event_id)").in("shifts.event_id", ids),
  ]);
  const showing = new Set(((st ?? []) as { id: string; showing?: boolean }[]).filter((s) => s.showing !== false).map((s) => s.id));
  const assignments = (as ?? []) as { shift_id: string; checked_in_at: string | null }[];
  for (const id of ids) {
    const e = event(id);
    const today = todayIn(e.timezone);
    const shifts = ((sh ?? []) as { id: string; station_id: string; event_id: string; starts_at: string; ends_at: string; max_capacity: number }[]).filter(
      (s) => s.event_id === id && showing.has(s.station_id) && utcToZonedDate(s.starts_at, e.timezone) === today,
    );
    const on = new Set(shifts.map((s) => s.id));
    const mine = assignments.filter((a) => on.has(a.shift_id));
    const short = shifts.filter((s) => new Date(s.starts_at) <= now && now < new Date(s.ends_at) && mine.filter((a) => a.shift_id === s.id).length < s.max_capacity).length;
    out.set(id, {
      here: mine.filter((a) => a.checked_in_at).length,
      signedUp: mine.length,
      short,
      endsAt: shifts.length ? shifts.map((s) => s.ends_at).sort().at(-1)! : e.window_end,
      hasShifts: shifts.length > 0,
    });
  }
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

/** Each draft's setup (the soonest few), the plan check, and the kind's plan words. */
async function loadDrafts(supabase: Supabase, drafts: Item[], plan: AccountPlan | null): Promise<Map<string, DraftStatus>> {
  return new Map(
    await Promise.all(
      drafts.map(async (i, n) => {
        const facts = n < MAX_DRAFT_STEPS && i.hosted ? await loadSetupFacts(i.id) : null;
        const planBlock = facts ? (facts.planBlock ?? null) : await publishBlockOnly(supabase, i.id);
        const type = i.ev.event_type ?? "band_contest";
        return [
          i.id,
          {
            facts,
            checklist: facts ? setupChecklist(facts) : null,
            planBlock,
            kindLocked: plan && !plan.own_event_types.includes(type) ? typeWordsFor(type) : null,
          },
        ] as const;
      }),
    ),
  );
}

/** Why the plan won't let a draft publish (no setup read): for drafts past the first few. */
async function publishBlockOnly(supabase: Supabase, eventId: string): Promise<SetupFacts["planBlock"]> {
  const { data, error } = await supabase.rpc("org_can_publish", { p_event: eventId });
  return !error && typeof data === "string" ? { reason: data, other: null } : null;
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
function endedLine(plan: AccountPlan | null, free: ReturnType<typeof freeStatus>, status: string) {
  if (!free?.ended && !(plan && planEnded(plan))) return null;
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
  urgent,
}: {
  org: Organization;
  free: ReturnType<typeof freeStatus>;
  ended: string | null;
  accountHost: AccountHost | null;
  urgent: boolean;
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
      <PlanAsk host={accountHost} orgName={org.name} variant="button" />
    </span>
  ) : null;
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
  const live = await pricingPageLive();
  const text = `Set up and run your contest, festival, or school event in one place.${
    invited ? "" : afterPilot ? " Our team sets up each organizer account." : " Organizer accounts are by invitation while we're in the pilot."
  }`;
  const ask = invited
    ? { href: "/dashboard/setup", label: "Set up your account" }
    : { href: startHref({ live, afterPilot }, "/#join"), label: afterPilot ? pilotCta(afterPilot) : "Ask for an invitation" };
  return <RunYourOwn initiallyFolded={folded} text={text} ask={ask} />;
}

/** Where a band stands at a contest, in one line. */
function bandStatus(b: DirectorBand): string {
  const e = b.events;
  const at = (iso: string) => `${e.starts_on !== e.ends_on ? `${formatDate(utcToZonedDate(iso, e.timezone), { year: undefined })}, ` : ""}${formatTime(iso, e.timezone)}`;
  if (e.ends_on < todayIn(e.timezone)) return "Completed";
  if (hasRooms(e.event_type)) {
    const first = firstRoom(b);
    return first ? `First room ${formatDate(utcToZonedDate(first, e.timezone), { year: undefined })}, ${formatTime(first, e.timezone)}` : "Times not posted yet";
  }
  const finals = e.finalists_revealed ? b.finals_slots[0] : undefined;
  if (finals) return finals.perform_at ? `Finalist · performs ${at(finals.perform_at)}` : "Finalist";
  const slot = Array.isArray(b.performance_slots) ? b.performance_slots[0] : b.performance_slots;
  const perform = e.performance_order_published ? slot?.perform_at : null;
  if (perform) return `Performs ${at(perform)}`;
  if (opensLater(e)) return "Registered · times not posted yet";
  return registrationIsOpen(e) ? "Registered · times not posted yet" : "Registration closed · times not posted yet";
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
