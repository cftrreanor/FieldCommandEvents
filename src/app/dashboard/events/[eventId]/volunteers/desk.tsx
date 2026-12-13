"use client";

import { startTransition, useEffect, useMemo, useOptimistic, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { EndedLine } from "@/components/ended-shift";
import { ActionForm } from "@/components/action-form";
import { LineIcon } from "@/components/line-icon";
import { SubmitButton } from "@/components/submit-button";
import { Button, Input } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { confirmDialog } from "@/components/confirm-dialog";
import { VolunteerTags } from "@/components/volunteer-tags";
import { BinIcon } from "../forms";
import { MAX_OTHERS } from "@/lib/group-signup";

// The shared buttons: blue for the one main action, an outline for the rest, a plain link for small
// moves, and red text with a bin for taking something off a list. 44px tall, 14px words.
const BASE = "inline-flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
const OUTLINE = `${BASE} rounded-md border-[1.5px] border-field-border bg-surface px-4 text-foreground hover:border-brand`;
const LINK = `${BASE} text-brand underline underline-offset-4 hover:text-brand-hover`;
const ROW_DELETE = `${BASE} px-1.5 text-danger underline-offset-4 hover:underline`;
const NOW_PILL = "rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-brand-foreground";
const ENDED_PILL = "rounded-full border border-border bg-surface px-2 py-0.5 text-xs font-semibold text-muted";

export type DeskVolunteer = {
  assignmentId: string;
  name: string;
  /** The number to dial: an adult's own, or for an under-18 the adult's who signed them up (never their own, B1). */
  phone: string | null;
  phoneDisplay: string | null;
  /** Whose number it is, for an under-18 ("Grace Lin, parent or guardian"); null for an adult's own. */
  phoneWhose?: string | null;
  email: string | null;
  walkUp: boolean;
  /** Under 18. */
  minor: boolean;
  /** Who signed them up, if someone else did. */
  signedUpBy: string | null;
  /** A minor whose parent or guardian confirmed at sign-up. */
  guardianConfirmed?: boolean;
  checkedIn: boolean;
  /** Signed up on a sign-up kiosk (spec 2026-12-13, 18). */
  kiosk?: boolean;
};

export type DeskShift = {
  id: string;
  title: string;
  time: string;
  /** When it starts, in the event's time zone ("2:00 PM"; "Sat, Oct 17 · 2:00 PM" for a multi-day event). */
  starts: string;
  capacity: number;
  /** Has started (event day): anyone who hasn't checked in is "not here yet". */
  started: boolean;
  now: boolean;
  over: boolean;
  volunteers: DeskVolunteer[];
};

export type DeskStation = {
  id: string;
  name: string;
  /** "Parking", "Check-in point"… for stations on the bands' path. */
  kind: string | null;
  /** No one under 18 on this sign-up's shifts. */
  adultsOnly: boolean;
  shifts: DeskShift[];
};

type AddWalkUp = (shiftId: string, overCapacity: boolean, prev: ActionState, formData: FormData) => Promise<ActionState>;

// The open job lives in the address (#job-<id>), so the phone's Back returns to all jobs and a refresh keeps it
// (light check D3, L24). pushState fires no event of its own, so picking a job sends this one.
const HASH_EVENT = "desk-hash";
function subscribeHash(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener("hashchange", onChange);
  window.addEventListener(HASH_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener(HASH_EVENT, onChange);
  };
}
const readHash = () => window.location.hash;
/** The breadcrumb's "← All jobs" asks the desk to go back (the desk knows which entry it pushed). */
const ALL_JOBS_EVENT = "desk-all-jobs";
const noHash = () => "";
const jobHash = (id: string) => `#job-${encodeURIComponent(id)}`;

/** Who in a shift that has started hasn't checked in: the same rule as Overview's "Not here yet". */
const lateIn = (sh: DeskShift) => (sh.started && !sh.over ? sh.volunteers.filter((v) => !v.checkedIn) : []);
/** A shift happening now with open spots: the same rule as "Need help now". */
const needsHelp = (sh: DeskShift) => sh.now && sh.volunteers.length < sh.capacity;
/** A job needs work while someone on it is late or a shift happening now has room (the "Needs work" filter). */
const needsWork = (st: DeskStation) => st.shifts.some((sh) => lateIn(sh).length > 0 || needsHelp(sh));

/** More jobs than this, and the list gets a "Needs work" filter (L12). */
const FILTER_FROM = 6;

/**
 * The volunteer desk: Overview (who's not here yet, every job, where help is needed now) and one job's shifts at a
 * time. Check people in, add walk-ups, and release no-shows' spots.
 */
export function Desk({
  stations,
  eventDay,
  open,
  opensOn,
  toggle,
  addWalkUp,
  release,
  tight = false,
}: {
  stations: DeskStation[];
  eventDay: boolean;
  /** Check-in and walk-ups are on (the day before through the event). Otherwise the lists are read-only. */
  open: boolean;
  /** When they turn on, for the note shown before then. */
  opensOn: string;
  toggle: (assignmentId: string, checkedIn: boolean) => Promise<ActionState>;
  addWalkUp: AddWalkUp;
  release: (assignmentId: string) => Promise<ActionState>;
  /** A volunteer event: the spacing standard (2026-12-09, SP1). Other kinds keep their spacing for now. */
  tight?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [needsOnly, setNeedsOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [optimistic, setOptimistic] = useOptimistic(stations, (state, change: { id: string; checkedIn: boolean }) =>
    state.map((st) => ({
      ...st,
      shifts: st.shifts.map((sh) => ({
        ...sh,
        volunteers: sh.volunteers.map((v) => (v.assignmentId === change.id ? { ...v, checkedIn: change.checkedIn } : v)),
      })),
    })),
  );
  const deskRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const findRef = useRef<HTMLInputElement>(null);
  /** The job entry this desk pushed, so "← All jobs" can step back over it instead of adding another. */
  const pushed = useRef<string | null>(null);

  const everyone = optimistic.flatMap((st) => st.shifts.flatMap((sh) => sh.volunteers));
  const here = everyone.filter((v) => v.checkedIn).length;

  function onToggle(v: DeskVolunteer) {
    setError(null);
    startTransition(async () => {
      setOptimistic({ id: v.assignmentId, checkedIn: !v.checkedIn });
      try {
        const result = await toggle(v.assignmentId, !v.checkedIn);
        if (result.error) setError(result.error);
      } catch {
        setError("That didn't go through. Check your signal and tap again.");
      }
    });
  }

  // Searching looks across every job.
  const q = query.trim().toLowerCase();
  const matches = useMemo(
    () =>
      q
        ? optimistic.flatMap((st) =>
            st.shifts.flatMap((sh) =>
              sh.volunteers
                .filter((v) => [v.name, v.phone ?? "", v.phoneDisplay ?? "", v.email ?? ""].some((x) => x.toLowerCase().includes(q)))
                .map((v) => ({ v, st, sh })),
            ),
          )
        : [],
    [optimistic, q],
  );

  // "Find someone by name or phone" on Who's signed up links here with #find (owner BC7): the search box takes focus.
  useEffect(() => {
    if (window.location.hash !== "#find") return;
    // The pinned bar at the top with the box in it, and what needs someone just under it (mock-up 07, L40).
    const desk = deskRef.current;
    if (desk) window.scrollTo({ top: desk.getBoundingClientRect().top + window.scrollY });
    findRef.current?.focus({ preventScroll: true });
  }, []);

  // The pinned bar never covers the focused item (D6, L21): focus and jumps stop below it, however tall it wraps.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const root = document.documentElement;
    const fit = () => {
      root.style.scrollPaddingTop = `${Math.ceil(bar.getBoundingClientRect().height) + 8}px`;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(bar);
    return () => {
      watch.disconnect();
      root.style.scrollPaddingTop = "";
    };
  }, []);

  const hash = useSyncExternalStore(subscribeHash, readHash, noHash);
  // One job: no list to pick from, so its shifts show straight away (owner CD3).
  const only = optimistic.length === 1 ? optimistic[0] : undefined;
  const openId = hash.startsWith("#job-") ? decodeURIComponent(hash.slice(5)) : null;
  const current = only ?? optimistic.find((s) => s.id === openId);
  const rowProps = { onToggle, release, eventDay, open };
  const notHereCount = optimistic.reduce((n, st) => n + st.shifts.reduce((m, sh) => m + lateIn(sh).length, 0), 0);

  /** Open a job (or go back to all jobs with null), through the address so Back works (D3). */
  function pick(id: string | null) {
    setQuery("");
    if (id === (current?.id ?? null)) return;
    if (id) {
      // Job to job (1440) replaces the entry, so Back still goes to all jobs, not through every job looked at.
      if (pushed.current) window.history.replaceState(null, "", jobHash(id));
      else window.history.pushState(null, "", jobHash(id));
      pushed.current = id;
      window.dispatchEvent(new Event(HASH_EVENT));
    } else if (pushed.current && window.location.hash === jobHash(pushed.current)) {
      // Step back over the entry this desk added, as the phone's Back would.
      window.history.back();
    } else {
      // Arrived on a job's address (a refresh, a shared link): drop the job from it.
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      window.dispatchEvent(new Event(HASH_EVENT));
    }
  }
  const pickRef = useRef(pick);
  useEffect(() => {
    pickRef.current = pick;
  });
  useEffect(() => {
    const all = () => pickRef.current(null);
    window.addEventListener(ALL_JOBS_EVENT, all);
    return () => window.removeEventListener(ALL_JOBS_EVENT, all);
  }, []);
  // The phone's Back (or Forward) leaves the entry this desk pushed.
  useEffect(() => {
    if (pushed.current && hash !== jobHash(pushed.current)) pushed.current = null;
  }, [hash]);

  // Opening a job puts the pinned bar at the top and focus on its heading; going back to all jobs puts focus on that
  // job's row (D6, B3). Runs for the phone's Back too.
  const shown = only ? null : (current?.id ?? null);
  // Undefined until mounted: a page that loads on a job's address (a refresh) keeps focus where the browser put it.
  const lastShown = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const live = only ? null : (optimistic.find((st) => jobHash(st.id) === window.location.hash)?.id ?? null);
    // A render from before the address was read (hydration) changes nothing.
    if (live !== shown) return;
    if (lastShown.current === undefined) {
      lastShown.current = shown;
      return;
    }
    const from = lastShown.current;
    lastShown.current = shown;
    if (from === shown) return;
    if (shown) {
      const desk = deskRef.current;
      // Phones and tablets: the page's top, with "← All jobs" in view (CD4). 1440: the desk's top if scrolled past it.
      if (window.matchMedia("(max-width: 1023px)").matches) window.scrollTo({ top: 0 });
      else if (desk) {
        const top = desk.getBoundingClientRect().top + window.scrollY;
        if (window.scrollY > top) window.scrollTo({ top });
      }
      headingRef.current?.focus({ preventScroll: true });
    } else if (from && !document.activeElement?.closest("nav")) {
      // (At 1440 someone who tapped "All jobs" keeps focus there.)
      const row = Array.from(document.querySelectorAll<HTMLElement>(`[data-job-row="${CSS.escape(from)}"]`)).find((el) => el.offsetParent);
      row?.focus();
    }
    // Only a change of view moves focus, not a refresh of the rows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  const status = q ? (
    matches.length === 0 ? (
      <p className="mt-5">No one matches “{query.trim()}”</p>
    ) : (
      <p className="mt-5 mb-2 text-sm text-muted">
        {matches.length} {matches.length === 1 ? "person matches" : "people match"}, across every job
      </p>
    )
  ) : null;

  const list = { stations: optimistic, needsOnly, setNeedsOnly, onPick: pick };

  return (
    <div ref={deskRef}>
      <div ref={barRef} className="sticky top-0 z-10 -mx-4 border-b border-border bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
            <p className="text-sm font-medium">
              <span className="text-2xl font-semibold tabular-nums">{here}</span>
              <span className="text-muted"> / {everyone.length} checked in</span>
            </p>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <label htmlFor="find" className="sr-only">
              Find a volunteer by name, phone, or email
            </label>
            <Input
              ref={findRef}
              id="find"
              type="search"
              placeholder="Find someone by name or phone"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={`[&::-webkit-search-cancel-button]:hidden ${query ? "pr-12" : ""}`}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  findRef.current?.focus();
                }}
                className="absolute inset-y-0 right-0 inline-flex size-11 items-center justify-center text-muted hover:text-foreground"
              >
                <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>
        </div>
        {error && (
          <p className="mt-2 text-sm text-danger" role="alert">
            {error}
          </p>
        )}
      </div>
      {!open && (
        <p className="mt-4 rounded-md border border-border bg-surface px-3 py-2 text-sm">
          Check-in and walk-ups turn on the day before the event, {opensOn}, so no one gets checked in early.
        </p>
      )}

      {/* Always on the page, so the count and the no-match line are read out as they change (D6). */}
      <div role="status">{status}</div>

      {q ? (
        <section aria-label="Search results">
          {matches.length === 0 ? (
            // Not a dead end (D5): clear the search, or add a walk-up where help is needed now.
            <div className="space-y-6">
              <button
                type="button"
                className={`${OUTLINE} mt-3`}
                onClick={() => {
                  setQuery("");
                  findRef.current?.focus();
                }}
              >
                Clear search
              </button>
              {eventDay && <NeedHelpNow stations={optimistic} onPick={pick} />}
            </div>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
              {matches.map(({ v, st, sh }) => (
                <VolunteerRow key={v.assignmentId} v={v} shift={sh} where={{ job: st.name, state: true }} {...rowProps} />
              ))}
            </ul>
          )}
        </section>
      ) : only ? (
        <JobView station={only} headingRef={headingRef} addWalkUp={addWalkUp} tight={tight} {...rowProps} />
      ) : (
        <div className={`${tight ? "mt-3 sm:mt-4" : "mt-5"} lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6`}>
          {/* 1440: the list stays on the left with the view beside it, like Jobs and shifts. */}
          <nav aria-label="All jobs" className="hidden lg:sticky lg:top-24 lg:block">
            <JobList
              {...list}
              active={current?.id ?? "all"}
              allRow={{ line: eventDay ? `Who's not here yet · ${notHereCount}` : "Who's not here yet" }}
            />
          </nav>
          <div className="min-w-0">
            {current ? (
              <JobView station={current} headingRef={headingRef} addWalkUp={addWalkUp} tight={tight} {...rowProps} />
            ) : (
              <Overview list={list} notHereCount={notHereCount} {...rowProps} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const CRUMB = "mb-3 inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 [overflow-wrap:anywhere] dark:text-foreground";

/**
 * The page's breadcrumb (owner CD4): "← <event name>" on Overview, and "← All jobs" in its place while a job is open
 * on phones and tablets. At 1440 the list's "All jobs" row does that, so the link stays the event's.
 */
export function DeskBreadcrumb({ eventHref, eventName, jobIds, tight = false }: { eventHref: string; eventName: string; jobIds: string[]; tight?: boolean }) {
  const hash = useSyncExternalStore(subscribeHash, readHash, noHash);
  const open = jobIds.length > 1 && jobIds.some((id) => jobHash(id) === hash);
  // tight (a volunteer event, spacing standard): the 44 px link's own air is its gap to the title, so no margin.
  const crumb = tight ? CRUMB.replace("mb-3 ", "") : CRUMB;
  const event = (
    <Link href={eventHref} className={`${crumb} ${open ? "max-lg:hidden" : ""}`}>
      ← {eventName}
    </Link>
  );
  return (
    <div>
      {open && (
        <button type="button" aria-label="Back to all jobs" onClick={() => window.dispatchEvent(new Event(ALL_JOBS_EVENT))} className={`${crumb} lg:hidden`}>
          ← All jobs
        </button>
      )}
      {event}
    </div>
  );
}

/** "5 of 7 here · 1 open spot": here of signed up, and open spots on shifts not over. */
function jobCounts(st: DeskStation): string[] {
  const people = st.shifts.flatMap((sh) => sh.volunteers);
  if (!people.length) return ["No one signed up yet"];
  const arrived = people.filter((v) => v.checkedIn).length;
  const gaps = st.shifts.filter((sh) => !sh.over).reduce((n, sh) => n + Math.max(0, sh.capacity - sh.volunteers.length), 0);
  return [`${arrived} of ${people.length} here`, ...(gaps ? [`${gaps} open ${gaps === 1 ? "spot" : "spots"}`] : [])];
}

/**
 * What to act on first (D1, owner CD5): "1 not here yet" while someone on a started shift hasn't checked in,
 * "Starts 3:00 PM" before any shift has, "Everyone checked in so far · next shift 2:00 PM" while a later shift is still to
 * come, "Everyone has checked in" once every shift has begun and everyone is in, and "Shifts are over, 4 of 5 checked
 * in" when they're all over and someone never came. `own` drops the "4 of 5 here" count it would repeat. Null for a job
 * with no one signed up, or when none of these is true (CB14).
 */
function jobLead(st: DeskStation): { late: boolean; words: string; own?: boolean } | null {
  const people = st.shifts.flatMap((sh) => sh.volunteers);
  if (!people.length) return null;
  const late = st.shifts.reduce((n, sh) => n + lateIn(sh).length, 0);
  if (late) return { late: true, words: `${late} not here yet` };
  const next = st.shifts.find((sh) => !sh.started);
  if (next && !st.shifts.some((sh) => sh.started)) return { late: false, words: `Starts ${next.starts}` };
  const startedIn = st.shifts.filter((sh) => sh.started).every((sh) => sh.volunteers.every((v) => v.checkedIn));
  if (next) return { late: false, words: startedIn ? `Everyone checked in so far · next shift ${next.starts}` : `Next shift ${next.starts}` };
  const arrived = people.filter((v) => v.checkedIn).length;
  if (arrived === people.length) return { late: false, words: "Everyone has checked in", own: true };
  if (st.shifts.every((sh) => sh.over)) return { late: false, words: `Shifts are over, ${arrived} of ${people.length} checked in`, own: true };
  return null;
}

/** A job's status line, the same on its row and under its heading (L1). */
function JobLine({ station }: { station: DeskStation }) {
  const lead = jobLead(station);
  // A lead that already says who checked in drops the "4 of 5 here" it would repeat (CD5).
  const counts = lead?.own ? jobCounts(station).slice(1) : jobCounts(station);
  return (
    <span className="block text-sm text-muted tabular-nums">
      {lead && (
        <>
          <span className={lead.late ? "font-semibold text-warning" : "font-medium text-foreground"}>
            {lead.words.split(" · ").map((part, i) => (
              <span key={part}>
                {i > 0 && " · "}
                <span className="whitespace-nowrap">
                  {lead.late && i === 0 && <LineIcon name="warning" inline />}
                  {part}
                </span>
              </span>
            ))}
          </span>
          {counts.length > 0 && " · "}
        </>
      )}
      {/* Each fact wraps whole ("1 open spot", never "1 / open spot"). */}
      {counts.map((part, i) => (
        <span key={part}>
          {i > 0 && " · "}
          <span className="whitespace-nowrap">{part}</span>
        </span>
      ))}
    </span>
  );
}

const Chevron = () => (
  <svg aria-hidden viewBox="0 0 20 20" className="size-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M8 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

type ListProps = {
  stations: DeskStation[];
  needsOnly: boolean;
  setNeedsOnly: (on: boolean) => void;
  onPick: (id: string | null) => void;
};

/** Every job with what to act on: the phone's Overview, and the left column at 1440 (with "All jobs" first). */
function JobList({
  stations,
  needsOnly,
  setNeedsOnly,
  onPick,
  active,
  allRow,
}: ListProps & {
  active?: string;
  /** 1440 only: "All jobs" is the first row. */
  allRow?: { line: string };
}) {
  const filtering = stations.length >= FILTER_FROM;
  const needing = stations.filter(needsWork);
  const on = filtering && needsOnly;
  // The open job stays in the list while it's filtered out, so the 1440 list always shows where you are.
  const shown = on ? stations.filter((st) => needsWork(st) || st.id === active) : stations;
  const rowClass = (chosen: boolean) =>
    `relative flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left ${
      chosen ? "bg-brand-soft before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-brand" : "hover:bg-background"
    }`;
  return (
    <div className="space-y-2">
      {filtering && (
        <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
          {[
            { label: `All · ${stations.length}`, value: false },
            { label: `Needs work · ${needing.length}`, value: true },
          ].map((f) => (
            <button
              key={f.label}
              type="button"
              aria-pressed={needsOnly === f.value}
              onClick={() => setNeedsOnly(f.value)}
              className={`${BASE} rounded-full border-[1.5px] px-4 ${
                needsOnly === f.value ? "border-brand bg-brand-soft text-foreground" : "border-field-border bg-surface text-foreground hover:border-brand"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
        {allRow && (
          <li>
            <button type="button" onClick={() => onPick(null)} aria-current={active === "all" ? "true" : undefined} className={rowClass(active === "all")}>
              <span className="min-w-0">
                <span className="block font-semibold">All jobs</span>
                <span className="block text-sm text-muted tabular-nums">{allRow.line}</span>
              </span>
              <Chevron />
            </button>
          </li>
        )}
        {shown.map((st) => (
          <li key={st.id}>
            <button
              type="button"
              data-job-row={st.id}
              onClick={() => onPick(st.id)}
              aria-current={active === st.id ? "true" : undefined}
              className={rowClass(active === st.id)}
            >
              <span className="min-w-0">
                <span className="block font-semibold [overflow-wrap:anywhere]">
                  {st.name}
                  <span className="sr-only">,</span>
                </span>
                <JobLine station={st} />
              </span>
              <Chevron />
            </button>
          </li>
        ))}
        {on && shown.length === 0 && (
          <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <span className="text-sm text-muted">No job needs work right now</span>
            <button type="button" className={LINK} onClick={() => setNeedsOnly(false)}>
              Show all jobs
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}

function JobView({
  station,
  headingRef,
  addWalkUp,
  tight = false,
  ...rowProps
}: { station: DeskStation; headingRef: React.RefObject<HTMLHeadingElement | null>; addWalkUp: AddWalkUp; tight?: boolean } & RowProps) {
  return (
    <div className={tight ? "mt-3 space-y-3 sm:mt-4 sm:space-y-4 lg:mt-0" : "mt-4 space-y-4 lg:mt-0"}>
      <div>
        <h2 ref={headingRef} tabIndex={-1} className={`text-xl font-semibold [overflow-wrap:anywhere]${tight ? " leading-tight" : ""}`}>
          {station.name}
        </h2>
        <JobLine station={station} />
      </div>
      {station.shifts.length === 0 && <p className="text-sm text-muted">No shifts in this sign-up.</p>}
      {station.shifts.map((sh) => (
        <ShiftCard key={sh.id} shift={sh} adultsOnly={station.adultsOnly} addWalkUp={addWalkUp} {...rowProps} />
      ))}
    </div>
  );
}

type RowProps = {
  onToggle: (v: DeskVolunteer) => void;
  release: (assignmentId: string) => Promise<ActionState>;
  eventDay: boolean;
  open: boolean;
};

function Overview({ list, notHereCount, ...rowProps }: { list: ListProps; notHereCount: number } & RowProps) {
  const { eventDay } = rowProps;
  const notHere = list.stations.flatMap((st) => st.shifts.flatMap((sh) => lateIn(sh).map((v) => ({ v, st, sh }))));
  // Phones: the jobs list (the tabs' and tiles' job). At 1440 it's the left column instead.
  const jobs = (
    <section aria-labelledby="jobs-h" className="lg:hidden">
      <h2 id="jobs-h" className="mb-2 text-sm font-semibold">
        Jobs · {list.stations.length}
      </h2>
      <JobList {...list} />
    </section>
  );
  return (
    <div className="space-y-6">
      {!eventDay ? (
        <>
          {jobs}
          <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm">
            On the day of the event, this shows who&apos;s not here yet for shifts that have started, and where walk-ups are needed.
          </p>
        </>
      ) : (
        <>
          {/* On event day the first Check in comes first, above the jobs (D2). */}
          <section>
            <h2 className="text-sm font-semibold">Not here yet ({notHereCount})</h2>
            <p className="text-sm text-muted">Their shift has started. Give them a call if you need them.</p>
            {notHere.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Everyone on the current shifts is here.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border bg-surface">
                {notHere.map(({ v, st, sh }) => (
                  <VolunteerRow key={v.assignmentId} v={v} shift={sh} where={{ job: st.name, state: false }} {...rowProps} />
                ))}
              </ul>
            )}
          </section>
          {jobs}
          <NeedHelpNow stations={list.stations} onPick={list.onPick} />
        </>
      )}
    </div>
  );
}

/** Shifts happening now with open spots; a row opens its job (B7). On Overview, and under a search with no match (D5). */
function NeedHelpNow({ stations, onPick }: { stations: DeskStation[]; onPick: (id: string) => void }) {
  const openNow = stations.flatMap((st) => st.shifts.filter(needsHelp).map((sh) => ({ st, sh, gaps: sh.capacity - sh.volunteers.length })));
  return (
    <section>
      <h2 id="need-help-now" className="scroll-mt-24 text-sm font-semibold">Need help now</h2>
      <p className="text-sm text-muted">Shifts happening now with open spots: send walk-ups here.</p>
      {openNow.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Every current shift is full.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {openNow.map(({ st, sh, gaps }) => (
            <li key={sh.id}>
              <button
                type="button"
                onClick={() => onPick(st.id)}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2 text-left hover:bg-background"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{st.name}</span>
                  <span className="block text-xs text-muted">{sh.time}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold">
                  {gaps} open · Add walk-up →
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ShiftCard({
  shift,
  adultsOnly,
  addWalkUp,
  ...rowProps
}: { shift: DeskShift; adultsOnly: boolean; addWalkUp: AddWalkUp } & RowProps) {
  const [adding, setAdding] = useState(false);
  // An ended shift folds to one line (owner BC7); tap to open its rows. Search still finds its people.
  const [opened, setOpened] = useState(false);
  const here = shift.volunteers.filter((v) => v.checkedIn).length;
  const gaps = shift.capacity - shift.volunteers.length;
  const full = gaps <= 0;
  if (shift.over && !opened)
    return (
      <EndedLine time={shift.time} checkedIn={here} total={shift.volunteers.length} label={`${shift.title}, ${shift.time}`} onOpen={() => setOpened(true)} />
    );
  return (
    <section
      aria-label={`${shift.title}, ${shift.time}`}
      // An ended shift stays full strength (late arrivals still check in); its "Ended" label says it's past.
      className={`overflow-hidden rounded-lg border bg-surface ${shift.now ? "border-brand ring-1 ring-brand" : "border-border"}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 bg-background px-3 py-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <span className="truncate">{shift.time}</span>
            {shift.now && <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-brand-foreground">Now</span>}
            {shift.over && <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-xs font-semibold text-muted">Ended</span>}
          </p>
          <p className="truncate text-xs text-muted">{shift.title}</p>
        </div>
        {shift.over && (
          <button type="button" aria-expanded onClick={() => setOpened(false)} className={`${LINK} min-h-11 text-sm`}>
            Hide
          </button>
        )}
        <p className="text-sm tabular-nums text-muted">
          {here} of {shift.volunteers.length} here · {shift.volunteers.length}/{shift.capacity} filled
        </p>
      </header>
      <ul className="divide-y divide-border">
        {shift.volunteers.map((v) => (
          <VolunteerRow key={v.assignmentId} v={v} shift={shift} {...rowProps} />
        ))}
        <li className="px-3 py-2">
          {adding ? (
            <WalkUpForm addWalkUp={addWalkUp} shiftId={shift.id} gaps={gaps} adultsOnly={adultsOnly} onDone={() => setAdding(false)} />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-muted">{full ? "Full" : `${gaps} open ${gaps === 1 ? "spot" : "spots"}`}</span>
              {!shift.over && rowProps.open && (
                <button type="button" className={OUTLINE} onClick={() => setAdding(true)}>
                  + Add walk-up
                </button>
              )}
            </div>
          )}
        </li>
      </ul>
    </section>
  );
}

function WalkUpForm({
  addWalkUp,
  shiftId,
  gaps,
  adultsOnly,
  onDone,
}: {
  addWalkUp: AddWalkUp;
  shiftId: string;
  gaps: number;
  adultsOnly: boolean;
  onDone: () => void;
}) {
  const [others, setOthers] = useState<{ name: string; minor: boolean }[]>([]);
  const [minor, setMinor] = useState(false);
  // Same as the signup page: say so as soon as someone under 18 is checked.
  const blocked = adultsOnly && (minor || others.some((o) => o.minor));
  // Everyone in the group needs a spot; past that, the desk confirms adding anyway.
  const full = gaps < 1 + others.length;
  const setOther = (i: number, change: Partial<{ name: string; minor: boolean }>) =>
    setOthers((prev) => prev.map((o, j) => (j === i ? { ...o, ...change } : o)));
  return (
    <ActionForm
      action={addWalkUp.bind(null, shiftId, full)}
      onSuccess={onDone}
      confirmMessage={full ? `This shift doesn't have room for ${others.length ? "everyone" : "them"}. Add anyway?` : undefined}
      className="space-y-2"
    >
      <p className="text-sm font-medium">
        Add a walk-up
        {adultsOnly && <span className="ml-2 text-xs font-normal text-muted">Adults only (18+)</span>}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Input name="fullName" placeholder="Their name" required maxLength={200} autoComplete="off" aria-label="Their name" />
        <Input name="phone" type="tel" placeholder="Phone (optional)" maxLength={30} autoComplete="off" aria-label="Their phone (optional)" />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="minor"
          checked={minor}
          onChange={(e) => setMinor(e.target.checked)}
          className="h-5 w-5 accent-[var(--brand)]"
        />
        Under 18 or a student
      </label>
      <input type="hidden" name="companions" value={JSON.stringify(others)} />
      {others.map((o, i) => (
        <div key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Input
            value={o.name}
            onChange={(e) => setOther(i, { name: e.target.value })}
            placeholder="Their name"
            aria-label={`Person ${i + 2} name`}
            required
            maxLength={200}
            autoComplete="off"
            className="min-w-0 basis-full sm:basis-auto sm:flex-1"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={o.minor}
              onChange={(e) => setOther(i, { minor: e.target.checked })}
              className="h-5 w-5 accent-[var(--brand)]"
            />
            Under 18
          </label>
          <button type="button" className={ROW_DELETE} onClick={() => setOthers((prev) => prev.filter((_, j) => j !== i))}>
            <BinIcon />
            Remove {o.name.trim() || "this person"}
          </button>
        </div>
      ))}
      {others.length < MAX_OTHERS && (
        <button
          type="button"
          className={LINK}
          onClick={() => setOthers((prev) => [...prev, { name: "", minor: false }])}
        >
          + Add someone else
        </button>
      )}
      {blocked && (
        <p role="alert" className="text-sm text-danger">
          This station is adults only (18+), so someone under 18 can&apos;t be added here. Try another sign-up.
        </p>
      )}
      <div className="flex gap-2">
        <SubmitButton pendingText="Adding…" disabled={blocked}>
          {others.length ? `Add ${others.length + 1} & check in` : "Add & check in"}
        </SubmitButton>
        <button type="button" className={OUTLINE} onClick={onDone}>
          Cancel
        </button>
      </div>
    </ActionForm>
  );
}

/** Where a shift stands, in the shift cards' words: "Now", "Ended", or "Starts 11:00 AM" (event day only). */
function ShiftState({ shift, eventDay }: { shift: DeskShift; eventDay: boolean }) {
  if (shift.now) return <span className={`${NOW_PILL} ml-1.5 whitespace-nowrap`}>Now</span>;
  if (shift.over) return <span className={`${ENDED_PILL} ml-1.5 whitespace-nowrap`}>Ended</span>;
  if (eventDay && !shift.started) return <span className="whitespace-nowrap"> · Starts {shift.starts}</span>;
  return null;
}

function VolunteerRow({
  v,
  shift,
  where,
  onToggle,
  release,
  eventDay,
  open,
}: {
  v: DeskVolunteer;
  shift: DeskShift;
  /** Lists across jobs name the job; search results also say where the shift stands, with their buttons in one place. */
  where?: { job: string; state: boolean };
} & RowProps) {
  const [releasing, setReleasing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const notHereYet = eventDay && shift.started && !v.checkedIn;
  // Search results (D4): the buttons sit under the person on a phone and at the right edge on wider screens, the
  // main one (Check in, or ✓ Here with Undo) always in the same spot.
  const steady = Boolean(where?.state);
  const main = !open ? (
    v.checkedIn && <span className="text-sm font-semibold text-success">✓ Here</span>
  ) : v.checkedIn ? (
    // Here: a status, not a button, with a small Undo beside it.
    <span className={`flex items-center gap-3 ${steady ? "min-w-28" : ""}`}>
      <span className="text-sm font-semibold text-success">✓ Here</span>
      <button type="button" className={LINK} onClick={() => onToggle(v)} aria-label={`Undo check-in for ${v.name}`}>
        Undo
      </button>
    </span>
  ) : (
    <Button type="button" onClick={() => onToggle(v)} className="min-w-28" aria-label={`Check in ${v.name}`}>
      Check in
    </Button>
  );
  const releaseButton = notHereYet && (
    <button
      type="button"
      className={ROW_DELETE}
      disabled={releasing}
      onClick={async () => {
        const ok = await confirmDialog({
          title: `Release ${v.name}'s spot?`,
          message: "They'll be taken off this shift so someone else can fill it.",
          confirmLabel: "Release spot",
          danger: true,
        });
        if (!ok) return;
        setReleasing(true);
        setError(null);
        release(v.assignmentId)
          .then((r) => r.error && setError(r.error))
          .catch(() => setError("That didn't go through. Try again."))
          .finally(() => setReleasing(false));
      }}
    >
      {!releasing && <BinIcon />}
      {releasing ? "Releasing…" : "Release spot"}
    </button>
  );
  return (
    <li
      className={
        steady
          ? "grid gap-2 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3"
          : "flex flex-wrap items-center justify-between gap-3 px-3 py-2.5"
      }
    >
      <div className="min-w-0">
        <p className="truncate font-medium">
          {v.name}
          <VolunteerTags minor={v.minor} guardianConfirmed={v.guardianConfirmed} />
          {v.walkUp && <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold">Walk-up</span>}
          {v.kiosk && <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold ring-1 ring-border">Kiosk</span>}
        </p>
        {v.signedUpBy && <p className="truncate text-xs text-muted">Booked by {v.signedUpBy}</p>}
        {where &&
          (where.state ? (
            // The job and the time wrap rather than cut off (D4).
            <p className="text-sm text-muted [overflow-wrap:anywhere]">
              {where.job} · <span className="whitespace-nowrap">{shift.time}</span>
              <ShiftState shift={shift} eventDay={eventDay} />
            </p>
          ) : (
            <p className="truncate text-sm text-muted">
              {where.job} · {shift.time}
            </p>
          ))}
        <p className="text-sm text-muted [overflow-wrap:anywhere]">
          {v.phone && (
            <>
              {v.phoneWhose && `${v.phoneWhose}: `}
              <a href={`tel:${v.phone}`} className="font-medium whitespace-nowrap text-brand hover:underline">
                {v.phoneDisplay}
              </a>
            </>
          )}
        </p>
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
      {steady ? (
        // Main first on a phone (left edge), last on wider screens (right edge): the same spot on every row.
        <div className="flex flex-wrap items-center gap-2 sm:flex-row-reverse">
          {main}
          {releaseButton}
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-2">
          {releaseButton}
          {main}
        </div>
      )}
    </li>
  );
}
