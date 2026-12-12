"use client";

// The volunteer event-day page for a job's Coordinator (spec docs/design-specs/2026-12-11-volunteer-event-day.md,
// "What to build", owner decisions EV1-EV28). Who hasn't come first, on the shift that's on now; the tapped button
// turns into Undo for 10 seconds while its row holds still, and every count moves at the tap; the next shift becomes
// the Now card 30 minutes before it starts. Phones: Contact (Call, Text) and a No-show button on the row, and the
// bottom bar picks the job. Tablet and computer: ⋯ (Show number, Mark as no-show) and the job switch on top.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { JobBar, JobSwitch, type JobTab } from "@/components/job-bar";
import { SetupDrawer } from "@/components/setup-drawer";
import { Button } from "@/components/ui";
import { InfoLine } from "@/app/dashboard/team/team-parts";
import { LineIcon } from "@/components/line-icon";
import { PHONE_SEEN_MORE } from "@/lib/group-signup";
import { formatDate, formatTime, utcToZonedDate } from "@/lib/time";
import {
  SAVE_LIMIT_MS,
  UNDO_GUARD_MS,
  UNDO_MS,
  canMarkHere,
  canMarkNoShow,
  clock,
  dayPlan,
  earlierHeading,
  jobNote,
  lateText,
  openSpots,
  openingDay,
  overnight,
  shiftCounts,
  timeRange,
  undoWords,
  alreadyLine,
  phonesOpenLabel,
  shiftDay,
  type DayStatus,
} from "@/lib/volunteer-day";
import { limitAfter, whenNoRefresh } from "@/lib/refresh-gate";
import { setVolunteerStatus } from "./volunteer-actions";

export type DayPerson = {
  assignmentId: string;
  name: string;
  minor: boolean;
  guardianConfirmed: boolean;
  /** For an under-18: the adult whose number it is (never the teen's own, B2). */
  adult: string | null;
  tel: string | null;
  display: string | null;
  email: string | null;
  status: DayStatus;
  /** When the status last changed (sent back with a change, so a change made since is refused). */
  statusAt: string | null;
  /** A Coordinator, before this shift's phone numbers open (M1): no number or email yet, and the page says when. */
  locked?: boolean;
};

export type DayShift = { id: string; title: string; startsAt: string; endsAt: string; capacity: number; people: DayPerson[] };

export type DayJob = { id: string; name: string; location: string | null; instructions: string | null };

// ---- Clock, connection, and width ----------------------------------------------------------------------------

/** The page's clock, ticking every 15 seconds ("20 min late" stays live); the server's time while hydrating. */
function useNow(serverNow: number) {
  return useSyncExternalStore(
    (fn) => {
      const id = setInterval(fn, 15_000);
      return () => clearInterval(id);
    },
    () => Math.floor(Date.now() / 15_000) * 15_000,
    () => serverNow,
  );
}

let offlineSince: number | null = null;
const connection = (fn: () => void) => {
  const on = () => {
    offlineSince = navigator.onLine ? null : (offlineSince ?? Date.now());
    fn();
  };
  window.addEventListener("online", on);
  window.addEventListener("offline", on);
  return () => {
    window.removeEventListener("online", on);
    window.removeEventListener("offline", on);
  };
};
/** Online, or the time the connection dropped. */
function useConnection(): { online: boolean; since: number | null } {
  const online = useSyncExternalStore(connection, () => navigator.onLine, () => true);
  const since = useSyncExternalStore(connection, () => (navigator.onLine ? null : offlineSince), () => null);
  return { online, since };
}

const WIDE = "(min-width: 768px)";
const isWide = () => typeof window !== "undefined" && window.matchMedia(WIDE).matches;

// ---- Taps, Undo, and failures (EV11, EV12, EV26) ----------------------------------------------------------------

type Act = { done: string; fail: string; tone: "here" | "noshow" | "plain" };
const HERE: Act = { done: "Marked as here", fail: "Not marked as here", tone: "here" };
const NO_SHOW: Act = { done: "Marked as no-show", fail: "Not marked as no-show", tone: "noshow" };
const TO_WAITING: Act = { done: "Changed to not here yet", fail: "Not changed to not here yet", tone: "plain" };
const TO_HERE: Act = { done: "Changed to here", fail: "Not changed to here", tone: "here" };

type Mark = { status: DayStatus; at: string | null; base: string | null };
type Recent = { from: DayStatus; to: DayStatus; at: string | null; act: Act; t0: number };
/** A line on a person's row after a tap: a failure (red, with Try again when it can be retried), or `calm` when
 * someone else had already made the same change (B2: secondary text, no warning). */
type Failed = { act: Act; message: string; retry: (() => void) | null; calm?: boolean };

const tick = () => (typeof performance !== "undefined" ? performance.now() : 0);
/** A copy without one key. */
function omit<T>(o: Record<string, T>, key: string): Record<string, T> {
  const next = { ...o };
  delete next[key];
  return next;
}

// ---- The page -----------------------------------------------------------------------------------------------

export function VolunteerDay({
  eventId,
  title,
  back,
  tz,
  phase,
  coordinatorOnly,
  job,
  jobs,
  shifts,
  days,
  serverNow,
  top,
  duty,
}: {
  eventId: string;
  /** "Event day", or "Contest day" for a band contest. */
  title: string;
  back: { href: string; label: string };
  tz: string;
  phase: "day" | "after";
  /** Not a host, co-host, or Volunteer Lead: after the event, their numbers are hidden (the line says so). */
  coordinatorOnly: boolean;
  job: DayJob;
  /** Every job this person leads, with the status the server read; this job's status is worked out live here. */
  jobs: JobTab[];
  shifts: DayShift[];
  /** The event's dates (a day picker when there are two or more). */
  days: string[];
  serverNow: number;
  /** Notices under the header (messages to the team, Broadcast message). */
  top?: ReactNode;
  /** A band contest check-in job's Bands / Volunteers switch, as built. */
  duty?: ReactNode;
}) {
  const now = useNow(serverNow);
  const { online, since } = useConnection();
  const live = phase === "day";

  // Marks made here, until the next refresh brings the same from the server (L1: one value per person).
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [recent, setRecent] = useState<Record<string, Recent>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [failed, setFailed] = useState<Record<string, Failed>>({});
  const [said, setSaid] = useState("");
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  useEffect(() => {
    const t = timers.current;
    return () => Object.values(t).forEach(clearTimeout);
  }, []);

  const statusOf = useCallback(
    (p: DayPerson): { status: DayStatus; at: string | null } => {
      const m = marks[p.assignmentId];
      return m && m.base === p.statusAt ? m : { status: p.status, at: p.statusAt };
    },
    [marks],
  );

  // Try again runs the same tap again (through a ref: the callback below can't name itself).
  const again = useRef<(p: DayPerson, to: DayStatus, act: Act, undo?: Recent) => Promise<void>>(async () => {});
  const run = useCallback(
    async (p: DayPerson, to: DayStatus, act: Act, undo?: Recent) => {
      const key = p.assignmentId;
      const cur = statusOf(p);
      const expect = undo ? undo.to : cur.status;
      const expectAt = undo ? undo.at : cur.at;
      setSaving(key);
      setFailed((x) => omit(x, key));
      let late = false;
      // The 8 seconds count from when the tap is sent: after a background refresh that's still loading (M3).
      const cancelLimit = limitAfter(whenNoRefresh(), SAVE_LIMIT_MS, () => {
        late = true;
        setSaving((s) => (s === key ? null : s));
        setFailed((f) => ({ ...f, [key]: { act, message: `${act.fail}. Check your signal`, retry: () => void again.current(p, to, act, undo) } }));
        setSaid(`${act.fail}: ${p.name}. Check your signal, then try again.`);
      });
      const r = await setVolunteerStatus(eventId, key, to, expect, expectAt).catch(() => null);
      cancelLimit();
      if (late) {
        // It saved after all: show it, without an Undo nobody is looking at.
        if (r?.ok) {
          setMarks((m) => ({ ...m, [key]: { status: r.status, at: r.at, base: p.statusAt } }));
          setFailed((x) => omit(x, key));
        }
        return;
      }
      setSaving(null);
      if (!r) {
        setFailed((f) => ({ ...f, [key]: { act, message: `${act.fail}. Check your signal`, retry: () => void again.current(p, to, act, undo) } }));
        setSaid(`${act.fail}: ${p.name}. Check your signal, then try again.`);
        return;
      }
      if (!r.ok) {
        setRecent((x) => omit(x, key));
        if (r.changed) {
          // Someone else changed it since (state 38): what didn't happen, then who. The line stays on their row
          // through the refresh, wherever they move, until the next tap on the row or 10 seconds.
          const lead = act.fail.startsWith("Not changed") ? "Not changed" : act.fail;
          const message = `${lead}. ${r.changedBy ?? "Someone else"} changed it a moment ago`;
          setFailed((f) => ({ ...f, [key]: { act, message, retry: null } }));
          setSaid(`${p.name}: ${message}`);
          clearTimeout(timers.current[`${key}:changed`]);
          timers.current[`${key}:changed`] = setTimeout(() => setFailed((x) => (x[key]?.message === message ? omit(x, key) : x)), UNDO_MS);
          return;
        }
        setFailed((f) => ({ ...f, [key]: { act, message: r.error, retry: null } }));
        setSaid(`${act.fail}: ${p.name}. ${r.error}`);
        return;
      }
      setMarks((m) => ({ ...m, [key]: { status: r.status, at: r.at, base: p.statusAt } }));
      clearTimeout(timers.current[key]);
      if (r.by) {
        // Someone else had already made this same change (B2): say who, calmly, with no Undo (it isn't this person's
        // to undo). The line stays for 10 seconds or until the next tap on the row.
        setRecent((x) => omit(x, key));
        const message = alreadyLine(r.by, first(p.name) || p.name, r.status);
        setFailed((f) => ({ ...f, [key]: { act, message, retry: null, calm: true } }));
        setSaid(message);
        clearTimeout(timers.current[`${key}:changed`]);
        timers.current[`${key}:changed`] = setTimeout(() => setFailed((x) => (x[key]?.message === message ? omit(x, key) : x)), UNDO_MS);
        return;
      }
      if (undo) {
        setRecent((x) => omit(x, key));
        setSaid(`Undone. ${p.name} is back where they were.`);
        return;
      }
      setRecent((x) => ({ ...x, [key]: { from: cur.status, to: r.status, at: r.at, act, t0: tick() } }));
      setSaid(`${p.name}: ${act.done.toLowerCase()}. Undo is there for 10 seconds.`);
      timers.current[key] = setTimeout(() => setRecent((x) => omit(x, key)), UNDO_MS);
    },
    [eventId, statusOf],
  );
  useEffect(() => {
    again.current = run;
  }, [run]);

  const takeBack = useCallback(
    (p: DayPerson) => {
      const e = recent[p.assignmentId];
      if (!e || saving || tick() - e.t0 < UNDO_GUARD_MS) return;
      void run(p, e.from, { done: "Undone", fail: "Not undone", tone: "plain" }, e);
    },
    [recent, run, saving],
  );

  const kit: Kit = { now, online, live, statusOf, recent, saving, failed, run, takeBack, tz };

  // The day on screen: a multi-day event opens on the day the shift on now started (EV25), and keeps that pick.
  const multiDay = days.length > 1;
  // It follows today (and a shift running past midnight) until the person picks a day by hand (M4).
  const [picked, setPicked] = useState<string | null>(null);
  const liveDay = multiDay ? openingDay(days, shifts, now, tz) : days[0];
  const day = picked ?? liveDay;
  // A shift dated outside the event's days shows under the nearest one (M5).
  const todays = multiDay ? shifts.filter((s) => shiftDay(s.startsAt, days, tz) === day) : shifts;
  const showLive = live && day === liveDay;
  const plan = dayPlan(todays, now);
  const nowCards = showLive ? (plan.current.length > 0 ? plan.current : plan.soon ? [plan.soon] : []) : [];
  const today = utcToZonedDate(new Date(now).toISOString(), tz);

  // This job's status, from the same counts as the cards, so the bar and the switch change at the tap (EV26).
  const onNow = shifts.filter((s) => Date.parse(s.startsAt) <= now && now < Date.parse(s.endsAt));
  const notHere = onNow.reduce((n, s) => n + s.people.filter((p) => statusOf(p).status === "waiting").length, 0);
  const nextStart = shifts.map((s) => s.startsAt).filter((s) => Date.parse(s) > now).sort()[0] ?? null;
  const everyone = shifts.flatMap((s) => s.people);
  const mine = jobNote(
    { phase, onNow: onNow.length > 0, notHere, nextStartsAt: nextStart, came: everyone.filter((p) => statusOf(p).status === "here").length, signedUp: everyone.length },
    tz,
    now,
  );
  const tabs = jobs.map((j) => (j.id === job.id ? { ...j, ...mine } : j));

  const place = job.location;
  return (
    <div data-lead-day>
      <p role="status" aria-live="polite" className="sr-only">
        {said}
      </p>
      {live && !online && <OfflineLine since={since} tz={tz} />}
      <Link href={back.href} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground [overflow-wrap:anywhere]">
        ← Back to {back.label}
      </Link>
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">{title}</h1>
        {multiDay && (
          // Owner (EV25): the day picker sits beside the page title, so it doesn't add a row.
          <div role="group" aria-label="Day" className="-my-1 flex shrink-0 gap-1.5 sm:gap-2">
            {days.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={day === d}
                onClick={() => setPicked(d)}
                className={`min-h-11 rounded-md px-2 text-[13px] leading-tight font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-3 sm:text-sm ${
                  day === d ? "bg-brand text-brand-foreground" : "border border-field-border bg-surface text-foreground"
                }`}
              >
                {formatDate(d, { year: undefined })}
                {d === today && <span className="block sm:ml-1 sm:inline">(today)</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      {live && online && <p className="mt-1 text-sm text-muted">Each tap saves right away</p>}
      <p className="mt-1 text-sm text-muted">
        <span className="md:hidden">
          <span className="font-semibold text-foreground">{job.name}</span>
          {place && <> · {place}</>}
          {live && online && " · "}
        </span>
        {live && <AutoRefresh seconds={10} status variant="line" paused={saving !== null} adaptive />}
      </p>
      {top}
      {/* The Bands / Volunteers switch: under the header on a phone; inside the job's panel on wide (option A, EV24). */}
      {duty && <div className="md:hidden">{duty}</div>}
      <JobSwitch jobs={tabs} current={job.id} className="mt-5" />

      <section aria-labelledby="job-name" className="md:mt-4 md:rounded-xl md:border md:border-border md:bg-surface md:px-4 md:pb-4">
        <h2 id="job-name" className="pt-3 text-lg leading-tight font-semibold max-md:sr-only">
          {job.name} {place && <span className="font-normal text-muted">· {place}</span>}
        </h2>
        {duty && <div className="max-md:hidden">{duty}</div>}

        {phase === "after" && coordinatorOnly && (
          <p className="mt-3 rounded-lg bg-brand-soft px-3 py-2 text-sm dark:bg-[#1b3a57]">The event is over. Phone numbers are hidden&nbsp;now.</p>
        )}

        {nowCards.map((s) => (
          <NowShift key={s.id} shift={s} soon={s === plan.soon} kit={kit} tz={tz} />
        ))}
        {showLive && nowCards.length === 0 && (
          <section aria-labelledby="now-heading" className="mt-4 sm:mt-5">
            <h3 id="now-heading" className="text-base font-semibold">
              Now
            </h3>
            <div className="mt-2 rounded-lg border-2 border-border bg-background px-3 py-3">
              {plan.next ? (
                <>
                  <p className="font-semibold">No shift right now</p>
                  <p className="text-sm">
                    Next: {plan.next.title} at {clock(plan.next.startsAt, tz)} · <span className="tabular-nums">{plan.next.people.length}</span> signed up
                  </p>
                </>
              ) : (
                <p className="font-semibold">Done for today</p>
              )}
            </div>
          </section>
        )}

        {job.instructions && (
          <details className="group mt-3 rounded-lg border border-border px-3 sm:mt-4">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium">
              <span aria-hidden className="text-xs text-muted transition-transform group-open:rotate-90">
                ▶
              </span>
              Instructions
            </summary>
            <p className="pb-3 text-sm whitespace-pre-line text-muted">{job.instructions}</p>
          </details>
        )}

        {(() => {
          if (showLive) {
            return (
              <>
                {plan.later.length > 0 && (
                  <>
                    <h3 className="mt-5 text-base font-semibold">Later today</h3>
                    <div className="mt-2 space-y-3">
                      {plan.later.map((s) => (
                        <LaterShift key={s.id} shift={s} tz={tz} />
                      ))}
                    </div>
                  </>
                )}
                {plan.earlier.length > 0 && <EarlierList heading={earlierHeading(day, now, tz)} shifts={plan.earlier} tz={tz} kit={kit} />}
              </>
            );
          }
          if (todays.length === 0) return <p className="mt-5 text-sm text-muted">No shifts on this day.</p>;
          const heading = phase === "after" ? (multiDay ? formatDate(day, { year: undefined }) : "Every shift") : formatDate(day, { year: undefined });
          // A day still to come shows its shifts and people; a day that's over, or the whole event after it, folds.
          return live && day > liveDay ? (
            <>
              <h3 className="mt-5 text-base font-semibold">{heading}</h3>
              <div className="mt-2 space-y-3">
                {todays.map((s) => (
                  <LaterShift key={s.id} shift={s} tz={tz} />
                ))}
              </div>
            </>
          ) : (
            <EarlierList heading={heading} shifts={todays} tz={tz} kit={kit} />
          );
        })()}
      </section>
      <JobBar title={title} jobs={tabs} current={job.id} />
    </div>
  );
}

type Kit = {
  now: number;
  online: boolean;
  live: boolean;
  statusOf: (p: DayPerson) => { status: DayStatus; at: string | null };
  recent: Record<string, Recent>;
  saving: string | null;
  failed: Record<string, Failed>;
  run: (p: DayPerson, to: DayStatus, act: Act, undo?: Recent) => Promise<void>;
  takeBack: (p: DayPerson) => void;
  tz: string;
};

/**
 * Offline (EV12, EV23, EV27): one line pinned to the top of the screen wherever the person has scrolled; it goes away
 * by itself. Scroll padding keeps a focused row out from under it.
 */
function OfflineLine({ since, tz }: { since: number | null; tz: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () => root.style.setProperty("scroll-padding-top", `${el.offsetHeight + 12}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("scroll-padding-top");
    };
  }, []);
  const at = since ? ` since ${formatTime(new Date(since).toISOString(), tz)}` : "";
  return (
    <div ref={ref} data-offline-line className="sticky top-0 z-20 -mx-4 mb-2 bg-background px-4 pt-2 pb-2 sm:-mx-6 sm:px-6">
      <p role="status" className="rounded-lg border-2 border-danger bg-surface px-3 py-2 text-sm font-semibold text-danger shadow-sm">
        Offline{at}. You can&apos;t mark people here.<span className="md:hidden"> You can still call and text.</span>
      </p>
    </div>
  );
}

type Group = "waiting" | "here" | "no_show";

/** The shift on now (or starting within 30 minutes): Not here yet first, then Here (A to Z), then No-show. */
function NowShift({ shift: s, soon, kit, tz }: { shift: DayShift; soon: boolean; kit: Kit; tz: string }) {
  const byName = [...s.people].sort((a, b) => a.name.localeCompare(b.name));
  // A row stays in the group it was tapped in while its Undo shows (EV11); the counts don't wait (EV26).
  const shown = (p: DayPerson): Group => kit.recent[p.assignmentId]?.from ?? kit.statusOf(p).status;
  const c = shiftCounts(byName.map((p) => kit.statusOf(p).status));
  const rows = (g: Group) => byName.filter((p) => shown(p) === g);
  const missing = rows("waiting");
  const here = rows("here");
  const gone = rows("no_show");
  const gaps = Math.max(0, s.capacity - s.people.length);
  const started = canMarkNoShow(s, kit.now);
  const late = overnight(s, tz);
  return (
    <section aria-labelledby={`now-${s.id}`} className="mt-4 sm:mt-5">
      <h3 id={`now-${s.id}`} className="text-base font-semibold">
        {soon ? `Starting soon · ${clock(s.startsAt, tz)}` : "Now"}
      </h3>
      <div className="mt-2 rounded-lg border-2 border-brand">
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-t-[18px] bg-brand-soft px-3 py-2.5 dark:bg-[#1b3a57]">
          <h4 className="font-semibold">
            <span className="whitespace-nowrap">{timeRange(s.startsAt, s.endsAt, tz, { nextDay: false })}</span> · {s.title}
          </h4>
          <p className="text-sm font-semibold whitespace-nowrap">
            {late && <span className="font-normal">Ends {clock(s.endsAt, tz)} · </span>}
            <span className="tabular-nums">
              {c.here} of {c.total}
            </span>{" "}
            here
            {gaps > 0 && <span className="font-normal"> · {openSpots(gaps)}</span>}
          </p>
        </header>

        {missing.length > 0 ? (
          <>
            <h4 className="px-3 pt-3 text-sm font-semibold">
              <span aria-hidden className="text-warning">
                ◆{" "}
              </span>
              Not here yet · <span className="tabular-nums">{c.waiting}</span>
            </h4>
            <ul className="divide-y divide-border">
              {missing.map((p) => (
                <PersonRow key={p.assignmentId} p={p} shift={s} kit={kit} group="waiting" started={started} />
              ))}
            </ul>
          </>
        ) : (
          c.waiting === 0 && (
            <p className="px-3 pt-3 font-semibold text-success">
              ✓ Everyone&apos;s here{gaps > 0 && <span className="whitespace-nowrap"> · {openSpots(gaps)}</span>}
            </p>
          )
        )}

        {here.length > 0 && (
          <>
            <h4 className="px-3 pt-4 text-sm font-semibold">
              Here · <span className="tabular-nums">{c.here}</span>
            </h4>
            <ul className="divide-y divide-border">
              {here.map((p) => (
                <PersonRow key={p.assignmentId} p={p} shift={s} kit={kit} group="here" started={started} />
              ))}
            </ul>
          </>
        )}
        {gone.length > 0 && (
          <>
            <h4 className="mt-2 border-t border-border px-3 pt-3 text-sm font-semibold">
              No-show · <span className="tabular-nums">{c.noShow}</span>
            </h4>
            <ul className="divide-y divide-border">
              {gone.map((p) => (
                <PersonRow key={p.assignmentId} p={p} shift={s} kit={kit} group="no_show" started={started} />
              ))}
            </ul>
          </>
        )}
        <div className="border-t border-border px-3 py-1 text-sm text-muted">
          <InfoLine name="About phone numbers" line={<span>Who sees phone numbers</span>}>
            <p>{PHONE_SEEN_MORE}</p>
          </InfoLine>
        </div>
      </div>
    </section>
  );
}

const first = (name?: string | null) => (name ?? "").trim().split(/\s+/)[0] ?? "";

/** "Under 18", then "✓ Guardian confirmed" or "Guardian not confirmed" with a warning mark: flat chips beside the name (EV26). */
function Tags({ p }: { p: DayPerson }) {
  if (!p.minor) return null;
  const chip = "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold";
  return (
    <>
      <span className={`${chip} bg-background ring-1 ring-border`}>Under 18</span>
      {p.guardianConfirmed ? (
        <span className={`${chip} bg-success-soft text-success`}>✓ Guardian confirmed</span>
      ) : (
        <span className={`${chip} items-center bg-warning-soft text-warning`}>
          <LineIcon name="warning" inline />
          Guardian not confirmed
        </span>
      )}
    </>
  );
}

/** `muted`: a no-show's name, in the supporting color (white in dark mode, EV27), so that group reads apart (D4). */
function Name({ p, check = false, muted = false }: { p: DayPerson; check?: boolean; muted?: boolean }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
      {check && (
        <span aria-hidden className="font-semibold text-success">
          ✓
        </span>
      )}
      <span className={muted ? "text-muted" : undefined}>{p.name}</span>
      <Tags p={p} />
    </p>
  );
}

type Action = { label: string; onClick: () => void; danger?: boolean };

/**
 * One row for every group. Not here yet: Mark as here (then Undo for 10 seconds), Contact and, once the shift has
 * started, No-show (phones), or ⋯ (wide). Here and No-show: the name, and ⋯ to contact or change it.
 */
function PersonRow({ p, shift, kit, group, started }: { p: DayPerson; shift: DayShift; kit: Kit; group: Group; started: boolean }) {
  const [shown, setShown] = useState(false);
  const key = p.assignmentId;
  const r = kit.recent[key];
  const failed = kit.failed[key];
  const saving = kit.saving === key;
  // A refusal without Try again (someone else changed it) is only a line: the row keeps its group's layout.
  const acting = group === "waiting" || !!r || !!failed?.retry;
  const unsure = p.minor && !p.guardianConfirmed;
  const busy = !kit.online || (kit.saving !== null && !saving);

  const status = r ? (
    <p className={`text-sm font-semibold ${r.act.tone === "here" ? "text-success" : r.act.tone === "noshow" ? "text-danger" : "text-muted"}`}>
      {r.act.tone === "here" && "✓ "}
      {r.act.done}
    </p>
  ) : failed?.calm ? (
    <p className="text-sm text-muted">{failed.message}</p>
  ) : failed ? (
    <p className="text-sm font-semibold text-danger">
      <LineIcon name="warning" inline />
      {failed.message}
    </p>
  ) : group === "waiting" && started ? (
    <p className="text-sm text-muted">{lateText((kit.now - Date.parse(shift.startsAt)) / 60_000)}</p>
  ) : null;

  const actions: Action[] =
    group === "here"
      ? [{ label: "Change to not here yet", onClick: () => void kit.run(p, "waiting", TO_WAITING) }]
      : group === "no_show"
        ? [{ label: "Change to here", onClick: () => void kit.run(p, "here", TO_HERE) }]
        : started
          ? [{ label: "Mark as no-show", danger: true, onClick: () => void kit.run(p, "no_show", NO_SHOW) }]
          : [];
  // On a phone, Mark as no-show is the row's own button (EV27), never in the Contact drawer.
  const usable = kit.online && kit.live && !r && !saving ? actions : [];
  const phoneActions = group === "waiting" ? [] : usable;

  const main = "flex-1 sm:min-w-40 sm:flex-none";
  if (!acting) {
    return (
      <li className="flex items-center justify-between gap-3 px-3 py-2">
        <div className="min-w-0">
          <Name p={p} check={group === "here"} muted={group === "no_show"} />
          {status}
          {shown && <ShownNumber p={p} onHide={() => setShown(false)} />}
        </div>
        <ContactMenu p={p} opens={phonesOpenLabel(shift.startsAt, kit.tz)} onShow={() => setShown(true)} wideActions={usable} phoneActions={phoneActions} />
      </li>
    );
  }
  const markable = canMarkHere(shift, kit.now);
  return (
    <li className="grid gap-2 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
      <div className="min-w-0">
        <Name p={p} />
        {unsure && <p className="text-sm font-medium">Check with the Host before {first(p.name)} starts</p>}
        {status}
        {shown && <ShownNumber p={p} onHide={() => setShown(false)} />}
      </div>
      <div className="flex items-center gap-2">
        {r ? (
          <UndoButton className={main} onClick={() => kit.takeBack(p)} label={`${r.act.done}, ${p.name}`} at={r.t0} saving={saving} />
        ) : failed?.retry ? (
          <Button type="button" className={main} onClick={failed.retry} disabled={!kit.online}>
            Try again
          </Button>
        ) : (
          group === "waiting" &&
          markable && (
            <Button
              type="button"
              className={`${main} aria-disabled:cursor-not-allowed aria-disabled:opacity-50`}
              aria-label={saving ? `Saving: ${p.name}` : `Mark ${p.name} as here`}
              aria-disabled={busy || undefined}
              aria-busy={saving || undefined}
              onClick={() => !busy && !saving && void kit.run(p, "here", HERE)}
            >
              {saving ? "Saving…" : "Mark as here"}
            </Button>
          )
        )}
        <ContactMenu p={p} labelled opens={phonesOpenLabel(shift.startsAt, kit.tz)} onShow={() => setShown(true)} wideActions={usable} phoneActions={phoneActions} />
        {started && !r && !failed && !saving && group === "waiting" && (
          <button
            type="button"
            aria-disabled={busy || undefined}
            aria-label={`No-show: ${p.name}`}
            onClick={() => !busy && void kit.run(p, "no_show", NO_SHOW)}
            className="inline-flex min-h-11 shrink-0 items-center px-1.5 text-sm font-semibold text-danger underline underline-offset-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 md:hidden"
          >
            No-show
          </button>
        )}
      </div>
    </li>
  );
}

/**
 * The Undo that takes the tapped button's place, the same size: a plain "↶ Undo" for 10 seconds, no countdown and no
 * bar (EV35). Taps in its first second are ignored (EV26).
 */
function UndoButton({ onClick, className = "", label, at, saving }: { onClick: () => void; className?: string; label: string; at: number; saving: boolean }) {
  const [guarded, setGuarded] = useState(() => tick() - at < UNDO_GUARD_MS);
  useEffect(() => {
    const id = setTimeout(() => setGuarded(false), Math.max(0, UNDO_GUARD_MS - (tick() - at)));
    return () => clearTimeout(id);
  }, [at]);
  const words = undoWords(label);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={saving ? `Saving: ${label}` : words.label}
      aria-disabled={guarded || saving || undefined}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md border-2 border-brand bg-surface px-4 text-sm font-semibold text-brand hover:bg-brand-soft dark:border-foreground dark:text-foreground ${className}`}
    >
      {saving ? (
        "Saving…"
      ) : (
        <>
          <span aria-hidden>↶</span> {words.text}
        </>
      )}
    </button>
  );
}

/** Tablet and computer: "Show number" puts one number under the name, with Hide (EV3). */
function ShownNumber({ p, onHide }: { p: DayPerson; onHide: () => void }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted select-text max-md:hidden">
      <span>
        {p.minor && `${p.adult ?? "Parent or guardian"}${p.adult ? ", parent or guardian" : ""} · `}
        <span className="font-medium whitespace-nowrap text-foreground tabular-nums">{p.display ?? "No number on file"}</span>
      </span>
      <button type="button" onClick={onHide} className="-my-2 inline-flex min-h-11 items-center px-1 font-medium text-brand underline underline-offset-2 dark:text-foreground">
        Hide<span className="sr-only"> {p.minor ? `${p.adult ?? "the parent"}'s` : `${p.name}'s`} number</span>
      </button>
    </p>
  );
}

/**
 * Phone: "Contact" (rows to act on) or ⋯, opening the bottom drawer: Call on the left, Text on the right and filled,
 * no number on screen; then any change (EV3, EV26, EV27). Tablet and computer: ⋯ opens a one-row menu inside its own
 * row: Show number, then any change. Under 18: the adult's number, named ("Call Daniel"); with the guardian not
 * confirmed, Call comes first and filled (EV26).
 */
function ContactMenu({
  p,
  onShow,
  wideActions,
  phoneActions,
  labelled = false,
  opens,
}: {
  p: DayPerson;
  /** When this shift's numbers open, for a locked row ("Sat, Apr 24"). */
  opens?: string;
  onShow: () => void;
  wideActions: Action[];
  phoneActions: Action[];
  labelled?: boolean;
}) {
  const [open, setOpen] = useState<null | "drawer" | "menu">(null);
  const ref = useRef<HTMLDivElement>(null);
  const who = p.minor ? first(p.adult) || "parent" : first(p.name);
  const base = "flex min-h-12 w-full items-center justify-center gap-3 rounded-md px-3 text-[15px] font-semibold no-underline";
  const item = `${base} border border-field-border bg-surface text-foreground hover:border-brand`;
  const filled = `${base} bg-brand text-brand-foreground hover:bg-brand-hover`;
  const close = () => setOpen(null);
  useEffect(() => {
    if (open !== "menu") return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const down = (e: PointerEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(null);
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", down);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", down);
    };
  }, [open]);

  const callFirst = p.minor && !p.guardianConfirmed;
  // An under-18's email is only ever an adult's (B1): "Email Daniel", or "Email parent" without a name.
  const emailTo = p.minor ? first(p.adult) || "parent" : first(p.name);
  const nothing = p.locked && opens ? `Phone numbers show from ${opens}` : p.email ? "No number on file" : "No number or email on file";
  const pair = p.tel ? (
    <div className="grid grid-cols-2 gap-2">
      <a href={`tel:${p.tel}`} className={callFirst ? filled : item}>
        Call {who}
      </a>
      <a href={`sms:${p.tel}`} className={callFirst ? item : filled}>
        Text {who}
      </a>
    </div>
  ) : (
    <div className="space-y-2">
      <p className="text-sm text-muted">{nothing}</p>
      {p.email && (
        <a href={`mailto:${p.email}`} className={item}>
          Email {emailTo}
        </a>
      )}
    </div>
  );
  const run = (a: Action) => {
    close();
    a.onClick();
  };
  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        data-contact={p.name}
        aria-label={`Contact ${p.name}`}
        aria-haspopup="dialog"
        aria-expanded={open !== null}
        onClick={() => setOpen((o) => (o ? null : isWide() ? "menu" : "drawer"))}
        className={
          labelled
            ? "inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-3 text-sm font-semibold hover:border-brand md:w-11 md:px-0 md:text-xl md:leading-none md:font-bold"
            : "inline-flex size-11 items-center justify-center rounded-md text-xl leading-none font-bold text-muted hover:bg-background hover:text-foreground"
        }
      >
        {labelled ? (
          <>
            <span aria-hidden className="md:hidden">
              Contact
            </span>
            <span aria-hidden className="max-md:hidden">
              ⋯
            </span>
          </>
        ) : (
          <span aria-hidden>⋯</span>
        )}
      </button>
      {open === "menu" && (
        // One row, inside the row it belongs to (EV26 polish): it never half-covers the next row.
        <div
          data-popover
          role="group"
          aria-label={p.name}
          className="absolute top-1/2 right-full z-30 mr-2 flex -translate-y-1/2 items-center gap-2 rounded-lg border border-border bg-surface p-1.5 whitespace-nowrap shadow-lg"
        >
          {p.tel ? (
            <button
              type="button"
              onClick={() => {
                close();
                onShow();
              }}
              className="inline-flex min-h-11 items-center rounded-md border border-field-border px-3 text-sm font-semibold hover:border-brand"
            >
              {p.minor ? `Show ${who}'s number` : "Show number"}
            </button>
          ) : (
            <>
              <span className="px-1 text-sm text-muted">{nothing}</span>
              {p.email && (
                <a href={`mailto:${p.email}`} className="inline-flex min-h-11 items-center rounded-md border border-field-border px-3 text-sm font-semibold text-foreground no-underline">
                  Email {emailTo}
                </a>
              )}
            </>
          )}
          {wideActions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => run(a)}
              className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${a.danger ? "text-danger hover:bg-danger/5" : "border border-field-border hover:border-brand"}`}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
      <SetupDrawer open={open === "drawer"} title={p.name} sub={p.minor && p.adult ? `${p.adult}, parent or guardian` : undefined} onClose={close}>
        <div className="space-y-3">
          {pair}
          {phoneActions.length > 0 && <hr className="border-border" />}
          {phoneActions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => run(a)}
              className={`flex min-h-12 w-full items-center justify-center rounded-md px-3 text-[15px] font-semibold ${a.danger ? "text-danger hover:bg-danger/5" : "border border-field-border hover:border-brand"}`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </SetupDrawer>
    </div>
  );
}

/** Later today: the shift and its people; the start time is in the heading only (EV26). */
function LaterShift({ shift: s, tz }: { shift: DayShift; tz: string }) {
  const people = [...s.people].sort((a, b) => a.name.localeCompare(b.name));
  const gaps = Math.max(0, s.capacity - s.people.length);
  const body = people.length > 0;
  return (
    <section aria-label={`${s.title}, ${timeRange(s.startsAt, s.endsAt, tz)}`} className="rounded-lg border border-border">
      <header className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 ${body ? "border-b border-border" : ""}`}>
        <h4 className="text-sm font-semibold">
          <span className="whitespace-nowrap">{timeRange(s.startsAt, s.endsAt, tz)}</span> · {s.title}
        </h4>
        <p className="text-sm whitespace-nowrap text-muted tabular-nums">
          {body ? `${s.people.length} of ${s.capacity} spots filled` : `No one signed up yet · ${openSpots(gaps)}`}
        </p>
      </header>
      {body && (
        <ul className="divide-y divide-border">
          {people.map((p) => (
            <LaterRow key={p.assignmentId} p={p} opens={phonesOpenLabel(s.startsAt, tz)} />
          ))}
        </ul>
      )}
      {gaps > 0 && body && <p className="border-t border-border px-3 py-2 text-sm text-muted">{openSpots(gaps)}</p>}
    </section>
  );
}

function LaterRow({ p, opens }: { p: DayPerson; opens: string }) {
  const [shown, setShown] = useState(false);
  return (
    <li className="flex items-center justify-between gap-3 px-3 py-2">
      <div className="min-w-0">
        <Name p={p} />
        {shown && <ShownNumber p={p} onHide={() => setShown(false)} />}
      </div>
      <ContactMenu p={p} opens={opens} onShow={() => setShown(true)} wideActions={[]} phoneActions={[]} />
    </li>
  );
}

/** Earlier shifts folded to one line each ("7:00–9:00 PM · 8 of 8 came"); open to see who came. */
function EarlierList({ heading, shifts, tz, kit }: { heading: string; shifts: DayShift[]; tz: string; kit: Kit }) {
  return (
    <>
      <h3 className="mt-5 text-base font-semibold">{heading}</h3>
      <ul className="mt-2 divide-y divide-border overflow-hidden rounded-lg border border-border">
        {shifts.map((s) => {
          const people = [...s.people].sort((a, b) => a.name.localeCompare(b.name));
          const came = people.filter((p) => kit.statusOf(p).status === "here").length;
          return (
            <li key={s.id}>
              <details className="group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                  <span aria-hidden className="text-xs text-muted transition-transform group-open:rotate-90">
                    ▶
                  </span>
                  <span className="min-w-0">
                    <span className="font-medium whitespace-nowrap">{timeRange(s.startsAt, s.endsAt, tz)}</span>{" "}
                    <span className="whitespace-nowrap text-muted tabular-nums">· {people.length === 0 ? "No one signed up" : `${came} of ${people.length} came`}</span>
                  </span>
                </summary>
                <ul className="divide-y divide-border border-t border-border bg-background">
                  <li className="px-3 py-2 text-sm text-muted">{s.title}</li>
                  {people.map((p) => {
                    const st = kit.statusOf(p).status;
                    return (
                      <li key={p.assignmentId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                        <span>{p.name}</span>
                        {st === "here" ? (
                          <span className="font-semibold text-success">✓ Came</span>
                        ) : st === "no_show" ? (
                          <span className="font-semibold text-danger">No-show</span>
                        ) : (
                          <span className="text-muted">Didn&apos;t check in</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </details>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** The first load failed (37): say so plainly, with Try again. */
export function DayLoadFailed({ title, back }: { title: string; back: { href: string; label: string } }) {
  return (
    <div>
      <Link href={back.href} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground [overflow-wrap:anywhere]">
        ← Back to {back.label}
      </Link>
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">{title}</h1>
      <div role="alert" className="mt-4 rounded-lg border-2 border-border bg-surface px-4 py-4">
        <p className="font-semibold">Couldn&apos;t load the day</p>
        <p className="mt-1 text-sm text-muted">Check your signal, then try again.</p>
        <Button type="button" className="mt-3 w-full sm:w-auto" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </div>
    </div>
  );
}
