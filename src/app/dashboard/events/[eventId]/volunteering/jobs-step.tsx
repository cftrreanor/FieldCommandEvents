"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { phoneKeyboard } from "@/components/enter-moves";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import {
  ChoiceRows,
  Chip,
  DANGER_FILLED,
  DANGER_OUTLINE,
  DoneNote,
  FILLED,
  Ideas,
  LINK,
  OFF,
  OUTLINE,
  Segments,
  SetupBar,
  Stepper,
  useOnline,
  type BarStatus,
} from "@/components/setup-parts";
import { TimeField } from "@/components/time-field";
import { Badge, Field, Input, Textarea } from "@/components/ui";
import { utcToZonedTime } from "@/lib/time";
import { jobHref } from "@/lib/volunteer-links";
import { moreOptionsLine, NEW_DATE } from "@/lib/report-to";
import { WhosSignedUp } from "./whos-signed-up";
import { requestFor, savedEmailLine } from "@/lib/change-email";
import { newRequestId } from "@/lib/request-id";
import { setPending, useLeaveGuard } from "@/components/pending-edits";
import { NameEdit, hasOpenNames, leaveOpenNames, nameNextWords, useOpenNames } from "@/components/name-edit";
import { renameJob } from "@/app/dashboard/volunteer-steps-actions";
import {
  ALL_DAYS,
  IDEAS_KEY,
  JOB_IDEAS,
  MAX_PASTED_JOBS,
  compactRanges,
  dayChoices,
  daysFor,
  emptyAnswers,
  flowHours,
  flowPieces,
  flowProblem,
  flowStarted,
  flowTotals,
  jobLine,
  jobsTotal,
  moved,
  nextNeeding,
  JOB_NAME_MAX,
  notAddedLine,
  pastChoices,
  pastedNames,
  plural,
  rangeWords,
  splitRange,
  toClock,
  toMinutes,
  type FlowAnswers,
  type JobSummary,
  type Piece,
} from "@/lib/volunteer-setup";
import {
  addJobWithShifts,
  addJobs,
  addShifts,
  deleteJob,
  deleteShift,
  reorderJobs,
  saveJobDuties,
  saveShift,
  undoAddedJobs,
  type ShiftNow,
  type ShiftSpec,
} from "@/app/dashboard/volunteer-setup-actions";

// A volunteer event's step 2, Jobs and shifts (round 2, 2026-12-06; spec docs/design-specs/2026-12-06-volunteer-setup.md).
// Under 1024 px a job opens in place of the list (?job=); from 1024 px beside it. Shifts are added and edited in the
// setup drawer; a job is added with the guided flow (four questions, then check and save) or by pasting names.

export type StepShift = {
  id: string;
  version: number;
  day: string;
  start: number;
  end: number;
  people: number;
  signedUp: number;
  description: string;
};
export type StepJob = {
  id: string;
  name: string;
  duties: string;
  items: boolean;
  itemCount: number;
  itemsNeeded: number;
  shifts: StepShift[];
  newDates: number;
  /** More options (spec 2026-12-08): where volunteers report (shown to them once checked), and the age rules. */
  location: string;
  locationChecked: boolean;
  adultsOnly: boolean;
  minAdults: number | null;
  /** On the desk's days: how many are checked in, and whether a started shift is still missing its adult (C8). */
  here?: { count: number; noAdult: boolean } | null;
  /** Published only: the addresses a "what changed" email reaches (job_email_reach, the send's own count). */
  emails?: number;
};
export type StepEvent = {
  id: string;
  name: string;
  /** "Fri, Oct 15 – Sat, Oct 16": under the title. */
  dates: string;
  days: { iso: string; label: string }[];
  /** The event's hours each day, in minutes, or null before they're set in Details. */
  hours: Piece | null;
  published: boolean;
  /** A published event's sign-up badge ("Sign-up open"): the page then leads back to the event and says how it's filling. */
  badge?: { tone: "live" | "neutral"; text: string; line?: string } | null;
  previewHref: string;
  timezone: string;
  /** The check-in desk's days (the day before through the event): Who's signed up comes first, with Check in (P4). */
  deskOpen?: boolean;
};

type Problem = { retry?: () => void; message?: string } | null;

/** A shift edit waiting on this page (offline): its row says "◆ 5 volunteers (was 4) · not saved yet". */
export type PendingShift = {
  people: number;
  start: number;
  end: number;
  day: string;
};

// Versions this page saved itself, by shift: a second edit queued offline saves over the first, not into a conflict.
const savedVersions = new Map<string, number>();

// A half-made job, kept in this browser so an interruption doesn't lose it ("Pick up where you left off").
const DRAFT_KEY = (eventId: string) => `add-job-draft:${eventId}`;

const summary = (j: StepJob): JobSummary => ({
  id: j.id,
  name: j.name,
  items: j.items,
  shifts: j.items ? j.itemCount : j.shifts.length,
  spots: j.items ? j.itemsNeeded : j.shifts.reduce((n, s) => n + s.people, 0),
  filled: j.shifts.reduce((n, s) => n + s.signedUp, 0),
  newDates: j.newDates,
});

export function JobsStep({
  event,
  jobs: serverJobs,
  pastJobs,
  next,
  coordinators,
}: {
  event: StepEvent;
  jobs: StepJob[];
  pastJobs: string[];
  /** Null once published: a live event's jobs page has no Next. */
  next: { href: string; label: string } | null;
  /** Each job's Coordinators, by job id ("Priya Patel"). */
  coordinators?: Record<string, string>;
}) {
  const router = useRouter();
  const query = useSearchParams();
  const online = useOnline();
  const multiDay = event.days.length > 1;
  const dayLabel = (iso: string) => event.days.find((d) => d.iso === iso)?.label ?? iso;

  // The order on screen: the server's, or a move not back from the server yet.
  const [order, setOrder] = useState<string[] | null>(null);
  const jobs = useMemo(() => {
    if (!order) return serverJobs;
    const byId = new Map(serverJobs.map((j) => [j.id, j]));
    const listed = order.map((id) => byId.get(id)).filter((j): j is StepJob => Boolean(j));
    return [...listed, ...serverJobs.filter((j) => !order.includes(j.id))];
  }, [serverJobs, order]);
  const rows = jobs.map(summary);

  // Which job is open (?job=), kept in the address so Back returns to the list.
  const [openId, setOpenId] = useState<string | null>(query.get("job"));
  const openIdRef = useRef(openId);
  useEffect(() => {
    openIdRef.current = openId;
  }, [openId]);
  useEffect(() => {
    const onPop = () => {
      const to = new URLSearchParams(location.search).get("job");
      // The phone's Back with a job's name open: back on the job's page first, then the name is saved (or asked
      // about on a published event), then Back goes on (spec 2026-12-08, 1a).
      if (hasOpenNames()) {
        const here = new URL(location.href);
        const was = openIdRef.current;
        if (was) here.searchParams.set("job", was);
        window.history.pushState(null, "", here.pathname + here.search);
        void leaveOpenNames().then((ok) => ok && window.history.back());
        return;
      }
      setOpenId(to);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  /** Another job, or back to the list: an open name is saved first (or asked about), or the page stays. */
  const openJob = async (id: string | null) => {
    if (!(await leaveOpenNames())) return;
    setOpenId(id);
    const url = new URL(location.href);
    if (id) url.searchParams.set("job", id);
    else url.searchParams.delete("job");
    window.history.pushState(null, "", url.pathname + url.search);
    window.scrollTo({ top: 0 });
  };
  // From 1024 px a job always shows beside the list: the open one, the first that needs work, or the first.
  const shown = jobs.find((j) => j.id === openId) ?? jobs.find((j) => jobLine(summary(j), event.published).needs) ?? jobs[0];

  const [filter, setFilter] = useState<"all" | "needs">("all");
  const [ordering, setOrdering] = useState(false);
  const [movedNote, setMovedNote] = useState<{
    words: string;
    before: string[];
  } | null>(null);
  const [done, setDone] = useState<{
    words: string;
    undo?: () => Promise<void>;
  } | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [flowOpen, setFlowOpen] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [pasteProblem, setPasteProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const [pendingShifts, setPendingShifts] = useState<Record<string, PendingShift>>({});
  // One request id per pasted list: a retry or a second tap adds it once.
  const pasteRequest = useRef<string | null>(null);
  // Saves made while offline, sent in order once back online (the page says so in the pinned bar).
  const queue = useRef<(() => Promise<boolean>)[]>([]);
  const [queued, setQueued] = useState(0);
  const names = pastedNames(pasted);
  useLeaveGuard("Your jobs");
  useEffect(() => {
    setPending("jobs-step", queued > 0 || names.length > 0 ? { kind: names.length ? "unadded" : "saving" } : null);
    return () => setPending("jobs-step", null);
  }, [queued, names.length]);

  /** Runs a save: offline it waits on this page; a failure keeps what was typed and offers Try again. */
  const run = async (save: () => Promise<{ ok: boolean; error?: string } | { ok: false; conflict: ShiftNow }>): Promise<boolean> => {
    const attempt = async () => {
      setBusy(true);
      let r: Awaited<ReturnType<typeof save>>;
      try {
        r = await save();
      } catch {
        r = { ok: false, error: "Couldn't save. Your changes are still here." };
      }
      setBusy(false);
      if (r.ok) {
        setProblem(null);
        router.refresh();
        return true;
      }
      if ("error" in r && r.error)
        setProblem({
          message: r.error.startsWith("Couldn't save") ? undefined : r.error,
          retry: r.error.startsWith("Couldn't save") ? () => void attempt() : undefined,
        });
      return false;
    };
    if (!navigator.onLine) {
      queue.current.push(attempt);
      setQueued(queue.current.length);
      return true;
    }
    return attempt();
  };
  useEffect(() => {
    if (!online || !queue.current.length) return;
    const waiting = queue.current;
    queue.current = [];
    setQueued(0);
    void (async () => {
      for (const a of waiting) await a();
      setPendingShifts({});
    })();
  }, [online]);

  const addPasted = async (thenGo?: string) => {
    if (!names.length) return setPasteProblem("Add a job name, one per line");
    if (names.length > MAX_PASTED_JOBS) return setPasteProblem(`Add up to ${MAX_PASTED_JOBS} jobs at a time. This list has ${names.length}`);
    setPasteProblem(null);
    setBusy(true);
    pasteRequest.current ??= newRequestId();
    let r: Awaited<ReturnType<typeof addJobs>>;
    try {
      r = await addJobs(event.id, names, pasteRequest.current);
    } catch {
      r = { ok: false, error: "Couldn't save. Your changes are still here." };
    }
    setBusy(false);
    if (!r.ok) {
      setProblem({
        message: r.error.startsWith("Couldn't save") ? undefined : r.error,
        retry: () => void addPasted(thenGo),
      });
      return;
    }
    const ids = r.jobs.map((j) => j.id);
    pasteRequest.current = null;
    setPasted("");
    setPasting(false);
    setPending("jobs-step", null);
    if (thenGo) {
      // Next added them: the next step says so, with Undo.
      router.push(`${thenGo}${thenGo.includes("?") ? "&" : "?"}added=${ids.join(",")}`);
      return;
    }
    setDone({
      words: `Added ${plural(ids.length, "job")}`,
      undo: async () => {
        await undoAddedJobs(event.id, ids);
        router.refresh();
      },
    });
    router.refresh();
  };

  const openNames = useOpenNames();
  const status: BarStatus =
    !online || queued
      ? { kind: "offline" }
      : problem
        ? {
            kind: "failed",
            retry: problem.retry,
            message: problem.message ? `Couldn't save. ${problem.message}` : undefined,
          }
        : busy || openNames?.hint === "saving"
          ? { kind: "saving" }
          : names.length
            ? {
                kind: "unadded",
                line: openNames ? `${notAddedLine(names.length)} · ${openNames.what} not saved` : notAddedLine(names.length),
                // Next saves the open name first, then adds them (B3); a name that can't be saved holds Next.
                next: openNames ? (openNames.hint === "open" ? "Next saves the name and adds them" : nameNextWords(openNames.hint, !next)) : "Next adds them",
              }
            : openNames
              ? {
                  kind: "unadded",
                  line: openNames.count > 1 ? `${openNames.count} changes not saved` : `${openNames.what} not saved`,
                  next: nameNextWords(openNames.hint, !next),
                }
              : { kind: "saved" };
  // The open job has no shift: its "+ Add shifts" is the filled button, so Next steps back to an outline.
  const openNeedsShift = Boolean(openId && shown && !shown.items && shown.shifts.length === 0);

  const move = (id: string, to: "top" | "earlier" | "later") => {
    const before = jobs.map((j) => j.id);
    const after = moved(jobs, id, to).map((j) => j.id);
    if (after.join() === before.join()) return;
    setOrder(after);
    const job = jobs.find((j) => j.id === id)!;
    setMovedNote({
      words: `Moved ${job.name} to ${after.indexOf(id) + 1} of ${after.length}`,
      before,
    });
    void run(() => reorderJobs(event.id, after));
  };

  const needs = rows.filter((r) => jobLine(r, event.published).needs);
  const listed = filter === "needs" && !ordering ? jobs.filter((j) => needs.some((n) => n.id === j.id)) : jobs;
  const seg = (active: boolean) =>
    `inline-flex min-h-11 flex-1 items-center justify-center rounded-md px-2 text-sm font-semibold ${active ? "bg-foreground text-background" : "text-foreground hover:bg-brand-soft"}`;
  const arrow = (off: boolean) =>
    `inline-flex size-11 shrink-0 items-center justify-center rounded-md border-[1.5px] text-base font-semibold ${off ? "cursor-not-allowed border-field-border bg-background text-disabled" : "border-field-border bg-surface hover:border-brand"}`;

  const pasteBox = (
    <div className="rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6">
      <label htmlFor="paste-jobs" className="text-lg font-semibold">
        Paste job names
      </label>
      <p className="text-sm text-muted">One per line. You add each job&apos;s shifts next</p>
      <Textarea
        id="paste-jobs"
        rows={8}
        value={pasted}
        onChange={(e) => setPasted(e.target.value)}
        className="mt-2"
        aria-invalid={pasteProblem ? true : undefined}
        aria-describedby={pasteProblem ? "paste-problem" : undefined}
      />
      {pasteProblem && (
        <p id="paste-problem" className="mt-1 text-sm font-semibold text-danger">
          {pasteProblem}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" onClick={() => void addPasted()} disabled={busy} className={`${FILLED} disabled:opacity-70`}>
          {names.length ? `Add ${plural(names.length, "job")}` : "Add jobs"}
        </button>
        <button
          type="button"
          onClick={() => {
            setPasting(false);
            setFlowOpen(true);
          }}
          className={`${LINK} inline-flex min-h-11 items-center text-sm`}
        >
          Add one at a time instead
        </button>
      </div>
    </div>
  );

  const list = (
    <section aria-label="All jobs">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm font-semibold tabular-nums">{jobsTotal(rows, event.published)}</p>
        {jobs.length > 1 && (
          <button
            type="button"
            aria-pressed={ordering}
            onClick={() => {
              setOrdering(!ordering);
              setMovedNote(null);
            }}
            className="-mt-2.5 -mr-2 inline-flex min-h-11 shrink-0 items-center rounded-md px-2 text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground"
          >
            {ordering ? "Done" : "Change order"}
          </button>
        )}
      </div>
      {!ordering && (
        <div role="group" aria-label="Show" className="mt-2 flex gap-1 rounded-lg border border-field-border bg-surface p-1">
          <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")} className={seg(filter === "all")}>
            {filter === "all" && <span aria-hidden>✓&nbsp;</span>}All jobs · {rows.length}
          </button>
          <button type="button" aria-pressed={filter === "needs"} onClick={() => setFilter("needs")} className={seg(filter === "needs")}>
            {filter === "needs" && <span aria-hidden>✓&nbsp;</span>}Needs work · {needs.length}
          </button>
        </div>
      )}
      {ordering && movedNote && (
        <div role="status" className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-brand/40 bg-brand-soft px-4 py-1.5 text-sm">
          <span>{movedNote.words}</span>
          <button
            type="button"
            onClick={() => {
              const before = movedNote.before;
              setOrder(before);
              setMovedNote(null);
              void run(() => reorderJobs(event.id, before));
            }}
            className="-mr-2 inline-flex min-h-11 items-center px-2 font-semibold text-brand underline underline-offset-4 dark:text-foreground"
          >
            Undo
          </button>
        </div>
      )}
      {listed.length === 0 ? (
        <p className="mt-3 rounded-lg border border-border bg-surface px-4 py-4 text-sm">
          <span aria-hidden className="text-success">
            ✓{" "}
          </span>
          Nothing needs work. Every job has a shift.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {listed.map((j, i) => {
            const r = jobLine(summary(j), event.published);
            // Event day: who's here, and a shift still waiting for its adult (C8).
            if (event.deskOpen && j.here && !j.items) {
              r.line = `${j.here.count} of ${summary(j).filled} here${j.here.noAdult ? " · No adult here yet" : ""}`;
              r.warn = j.here.noAdult;
            }
            return (
              <li key={j.id}>
                {ordering ? (
                  <div className="flex min-h-14 items-center gap-1.5 py-1.5 pr-2 pl-4">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold [overflow-wrap:anywhere]">{j.name}</span>
                      <span className="block text-sm text-muted">
                        {i + 1} of {jobs.length}
                      </span>
                    </span>
                    {/* Three fixed columns (top, earlier, later); one that can't move keeps its place, muted (L20). */}
                    <button
                      type="button"
                      aria-label={`Move ${j.name} to the top`}
                      aria-disabled={i === 0 || undefined}
                      onClick={() => i > 0 && move(j.id, "top")}
                      className={`${arrow(i === 0)} w-auto! px-2 text-sm`}
                    >
                      Top
                    </button>
                    {(["earlier", "later"] as const).map((dir) => {
                      const off = (dir === "earlier" && i === 0) || (dir === "later" && i === jobs.length - 1);
                      return (
                        <button
                          key={dir}
                          type="button"
                          aria-label={`Move ${j.name} ${dir}`}
                          aria-disabled={off || undefined}
                          onClick={() => !off && move(j.id, dir)}
                          className={arrow(off)}
                        >
                          <span aria-hidden>{dir === "earlier" ? "↑" : "↓"}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <a
                    href={j.items ? jobHref({ id: event.id, event_type: "volunteer" }, j, "job") : `?job=${j.id}`}
                    onClick={(e) => {
                      // Items to bring have their own step (the list's card there).
                      if (j.items) return;
                      e.preventDefault();
                      void openJob(j.id);
                    }}
                    aria-current={shown?.id === j.id ? "page" : undefined}
                    className={`flex min-h-11 items-center gap-3 px-4 py-2 hover:bg-brand-soft ${shown?.id === j.id ? "lg:bg-brand-soft lg:shadow-[inset_4px_0_0_var(--color-brand)]" : ""}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold [overflow-wrap:anywhere]">{j.name}</span>
                      <span className={`block text-sm tabular-nums ${r.warn ? "font-medium text-warning" : "text-muted"}`}>
                        {r.warn && <span aria-hidden>◆ </span>}
                        {r.line}
                      </span>
                    </span>
                    <span aria-hidden className="text-xl text-muted">
                      ›
                    </span>
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!ordering && (
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
          <button type="button" onClick={() => setFlowOpen(true)} className={OUTLINE}>
            + Add a job
          </button>
          <button type="button" onClick={() => setPasting(true)} className={`${LINK} inline-flex min-h-11 items-center text-sm`}>
            Paste job names
          </button>
        </div>
      )}
      {!ordering && (
        <a
          href={event.previewHref}
          target="_blank"
          className="mt-2 flex min-h-11 items-center justify-between rounded-lg border border-border px-3 text-sm font-semibold"
        >
          Preview the sign-up page{" "}
          <span aria-hidden className="text-xl font-normal text-muted">
            ›
          </span>
        </a>
      )}
      {/* Import volunteers (12d, N4): once a job has a shift for them to go onto (L10). */}
      {!ordering && jobs.some((j) => j.shifts.length > 0) && (
        <Link
          href={jobHref({ id: event.id, event_type: "volunteer" }, null, "import")}
          className="mt-2 flex min-h-11 items-center justify-between rounded-lg border border-border px-3 text-sm font-semibold"
        >
          Import volunteers from a spreadsheet{" "}
          <span aria-hidden className="text-xl font-normal text-muted">
            ›
          </span>
        </Link>
      )}
    </section>
  );

  return (
    <div className="flex min-h-[calc(100dvh-12rem)] flex-col" data-sp1>
      {event.badge && (
        <Link href={`/dashboard/events/${event.id}`} className={`${LINK} inline-flex min-h-11 items-center self-start text-sm [overflow-wrap:anywhere]`}>
          <span aria-hidden>←&nbsp;</span>
          {event.name}
        </Link>
      )}
      <h1 className="text-3xl font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl">Jobs and shifts</h1>
      {event.badge ? (
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted tabular-nums">
          <Badge tone={event.badge.tone}>{event.badge.text}</Badge>
          {event.badge.line ?? `${rows.reduce((n, r) => n + r.filled, 0)} of ${rows.reduce((n, r) => n + (r.items ? 0 : r.spots), 0)} spots filled`}
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted">
          {jobs.length ? `${event.name} · ${event.dates}` : "The jobs volunteers sign up for, like Parking or Setup crew"}
        </p>
      )}
      {done && (
        <DoneNote
          className="mt-3"
          undoing={undoing}
          onUndo={
            done.undo &&
            (async () => {
              setUndoing(true);
              await done.undo!();
              setUndoing(false);
              setDone(null);
            })
          }
        >
          {done.words}
        </DoneNote>
      )}
      <div className="mt-2 mb-4 flex-1 sm:mt-3">
        {jobs.length === 0 ? (
          pasting ? (
            pasteBox
          ) : (
            <div className="rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6">
              <h2 className="text-lg font-semibold">No jobs yet</h2>
              <p className="text-sm text-muted">A few quick questions set up a job and its shifts</p>
              <button type="button" onClick={() => setFlowOpen(true)} className={`${FILLED} mt-3 max-sm:w-full`}>
                + Add a job
              </button>
              <button type="button" onClick={() => setPasting(true)} className={`${LINK} mt-1 flex min-h-11 items-center text-sm`}>
                Have a list already? Paste job names
              </button>
            </div>
          )
        ) : (
          <div className="lg:grid lg:grid-cols-[22.5rem_1fr] lg:items-start lg:gap-6">
            <div className={openId ? "hidden lg:block" : ""}>
              {pasting ? <div className="mb-4">{pasteBox}</div> : null}
              {list}
            </div>
            <div className={openId ? "" : "hidden lg:block"}>
              {shown && !shown.items && (
                <JobPanel
                  key={shown.id}
                  event={event}
                  job={shown}
                  jobs={jobs}
                  back="← All jobs"
                  onBack={async () => {
                    // Back to the full list, always (owner row 19), once an open name is saved (spec 2026-12-08, 1a).
                    if (!(await leaveOpenNames())) return;
                    setFilter("all");
                    void openJob(null);
                  }}
                  onOpen={openJob}
                  run={run}
                  dayLabel={dayLabel}
                  multiDay={multiDay}
                  pending={pendingShifts}
                  onPending={(id, p) => setPendingShifts((o) => ({ ...o, [id]: p }))}
                  coordinator={coordinators?.[shown.id]}
                  onDeleted={(name) => {
                    setDone({ words: `Deleted ${name}` });
                    void openJob(null);
                  }}
                />
              )}
              {shown?.items && (
                <div className="rounded-lg border border-border bg-surface p-4 text-sm shadow-card sm:p-6">
                  <h2 className="text-xl font-semibold">{shown.name}</h2>
                  <p className="mt-1 text-muted">Volunteers bring items for this job.</p>
                  <Link href={jobHref({ id: event.id, event_type: "volunteer" }, shown, "job")} className={`${OUTLINE} mt-3`}>
                    Open its items to bring
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <SetupBar
        status={status}
        next={next ?? undefined}
        quiet={openNeedsShift || jobs.length === 0 || names.length > 0 || Boolean(openNames)}
        onNext={
          names.length && next
            ? async () => {
                // An open job name is saved (or asked about) before the pasted names are added and the page moves on (B3).
                if (!(await leaveOpenNames())) return;
                await addPasted(next.href);
              }
            : undefined
        }
        nextBusy={busy && names.length > 0}
      />
      <AddJobFlow
        open={flowOpen}
        onClose={() => setFlowOpen(false)}
        event={event}
        pastJobs={pastJobs}
        have={jobs.map((j) => j.name)}
        onSaved={(words, again) => {
          setDone({ words });
          if (!again) setFlowOpen(false);
        }}
        run={run}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// A job, open: its shifts (each edited in the drawer), "+ Add shifts", more options, the next job that needs work,
// and Delete job at its foot.
// ---------------------------------------------------------------------------------------------------------------

type Run = (save: () => Promise<{ ok: boolean; error?: string } | { ok: false; conflict: ShiftNow }>) => Promise<boolean>;

function JobPanel({
  event,
  job,
  jobs,
  back,
  onBack,
  onOpen,
  run,
  dayLabel,
  multiDay,
  pending,
  onPending,
  coordinator,
  onDeleted,
}: {
  event: StepEvent;
  job: StepJob;
  jobs: StepJob[];
  back: string;
  onBack: () => void;
  onOpen: (id: string) => void;
  run: Run;
  dayLabel: (iso: string) => string;
  multiDay: boolean;
  pending: Record<string, PendingShift>;
  onPending: (id: string, p: PendingShift) => void;
  /** Who coordinates this job ("Priya Patel"), or undefined for nobody yet. */
  coordinator?: string;
  onDeleted: (name: string) => void;
}) {
  const [drawer, setDrawer] = useState<"add" | "edit" | "delete" | "text" | null>(null);
  const [textSaved, setTextSaved] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const router = useRouter();
  const saveName = useCallback(
    async (name: string) => {
      const r = await renameJob(event.id, job.id, name);
      if (r.ok) router.refresh();
      return r;
    },
    [event.id, job.id, router],
  );
  const status = jobLine(summary(job), event.published);
  const empty = job.shifts.length === 0;
  const nextJob = nextNeeding(jobs.map(summary), job.id, event.published);
  const editing = job.shifts.find((s) => s.id === editId) ?? null;
  const shiftWords = (s: StepShift) => `${multiDay ? `${dayLabel(s.day)} · ` : ""}${rangeWords(s.start, s.end)}`;
  const signedUp = job.shifts.reduce((n, s) => n + s.signedUp, 0);
  const options = moreOptionsLine(job);
  // A link to a part of this job (spec 2026-12-08, section 13): "[new date]" in What they do opens its drawer, and
  // "+ Add shifts" its own; an old link to the place goes to More options.
  useEffect(() => {
    const hash = window.location.hash;
    // Read once, on arrival (the hash can't be read on the server).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (hash === "#new-date-instructions") setDrawer("text");
    else if (hash === "#add-shifts") setDrawer("add");
    else if (hash === "#new-date-location") router.replace(jobHref({ id: event.id, event_type: "volunteer" }, job, "new-date-location"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 lg:hidden dark:text-foreground"
      >
        {back}
      </button>
      {/* Event day: who's signed up first, the job's setup under it (P4). */}
      {event.published && event.deskOpen && <WhosSignedUp eventId={event.id} jobId={job.id} jobName={job.name} first />}
      <div className="rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6">
        {/* Edit beside the job's name, in place (spec 2026-12-08, section 3); the shift count stays on the right. */}
        <div className={renaming ? "-mx-2 rounded-md bg-brand-soft px-2 pt-1 pb-2 sm:-mx-3 sm:px-3" : undefined}>
          <NameEdit
            id={`job-${job.id}`}
            name={job.name}
            label="Job name"
            noun="job"
            editLabel={`Edit job name: ${job.name}`}
            maxLength={JOB_NAME_MAX}
            others={jobs.filter((j) => j.id !== job.id && !j.items).map((j) => j.name)}
            sameWords={["Already a job here", "Use a different name"]}
            live={event.published}
            editing={renaming}
            onEditing={setRenaming}
            save={saveName}
            ownPending
            view={(edit, renamed, shown) => (
              <>
                <div className="flex flex-wrap items-start justify-between gap-x-3">
                  {/* Edit right after the name; under it when both don't fit on one line (owner VB1, B16). */}
                  <div className="flex min-w-0 flex-wrap items-start">
                    <h2 className="mr-2 max-w-full min-w-0 py-1.5 text-xl leading-8 font-semibold [overflow-wrap:anywhere]">{shown}</h2>
                    <span className="-ml-2 flex">{edit}</span>
                  </div>
                  <p className={`py-3 text-sm leading-5 tabular-nums ${status.warn ? "font-medium text-warning" : "text-muted"}`}>
                    {status.warn && <span aria-hidden>◆ </span>}
                    {status.line}
                  </p>
                </div>
                {renamed}
              </>
            )}
          />
        </div>
        <div className="mt-1 flex items-start justify-between gap-x-3 text-sm">
          <div className="min-w-0 py-3">
            {/* Two lines, then "…" (B5); the drawer has it all. */}
            <p className="line-clamp-2 whitespace-pre-line text-muted [overflow-wrap:anywhere]">What they do: {job.duties || "not added yet"}</p>
            {/* After a save that offered the email: what was actually queued (built check, Content 1). */}
            <p role="status" className={textSaved ? "mt-1 font-medium" : "sr-only"}>
              {textSaved && (
                <>
                  <span aria-hidden className="text-success">
                    ✓{" "}
                  </span>
                  {textSaved}
                </>
              )}
            </p>
            {job.duties.includes(NEW_DATE) && (
              <p data-new-date="instructions" className="mt-1 flex gap-1.5 font-medium text-warning">
                <span aria-hidden>◆</span>
                <span>
                  Type the new date over <span className="whitespace-nowrap">&ldquo;{NEW_DATE}&rdquo;</span>
                </span>
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label={job.duties ? `Change what ${job.name} volunteers do` : `Add what ${job.name} volunteers do`}
            onClick={() => setDrawer("text")}
            className={`${LINK} inline-flex min-h-11 shrink-0 items-center`}
          >
            {job.duties ? "Change" : "Add"}
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
          <p className="min-w-0 text-muted [overflow-wrap:anywhere]">Coordinator: {coordinator ?? "none yet"}</p>
          <Link
            href={`/dashboard/events/${event.id}/coordinators?job=${job.id}`}
            aria-label={coordinator ? `Change the Coordinator for ${job.name}` : `Add a Coordinator for ${job.name}`}
            className={`${LINK} inline-flex min-h-11 items-center`}
          >
            {coordinator ? "Change" : "Add"}
          </Link>
        </div>
        {/* 16 px under the row above: its 44 px link already has 12 px of air under its words (spacing standard). */}
        <h3 className="mt-1 text-sm font-semibold">Shifts</h3>
        {empty ? (
          <p className="mt-1 text-sm text-muted">No shifts yet. Volunteers can&apos;t see this job until it has one.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
            {job.shifts.map((s) => {
              const on = drawer === "edit" && editId === s.id;
              const waiting = pending[s.id];
              return (
                <li key={s.id} className={`flex items-center gap-3 px-3 py-2 ${on ? "relative z-[1] bg-brand-soft ring-2 ring-brand" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold tabular-nums">{shiftWords(s)}</p>
                    {waiting ? (
                      // Changed here while offline: what it will be, what it was, and that it isn't saved yet.
                      <p className="text-sm font-medium text-warning tabular-nums">
                        <span aria-hidden>◆ </span>
                        {waiting.people !== s.people
                          ? `${plural(waiting.people, "volunteer")} (was ${s.people})`
                          : waiting.start !== s.start || waiting.end !== s.end || waiting.day !== s.day
                            ? `${multiDay ? `${dayLabel(waiting.day)} · ` : ""}${rangeWords(waiting.start, waiting.end)}`
                            : plural(s.people, "volunteer")}{" "}
                        · not saved yet
                      </p>
                    ) : (
                      <p className="text-sm text-muted tabular-nums">
                        {event.published ? `${s.signedUp} of ${s.people} signed up${s.signedUp >= s.people ? " · Full" : ""}` : plural(s.people, "volunteer")}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditId(s.id);
                      setDrawer("edit");
                    }}
                    aria-label={`Edit shift ${shiftWords(s)}`}
                    className={`${OUTLINE} shrink-0`}
                  >
                    Edit
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {/* The filled button whenever the job has no shift, however it was opened. */}
        <button type="button" onClick={() => setDrawer("add")} className={`${empty ? FILLED : OUTLINE} mt-3`}>
          + Add shifts
        </button>
        {/* What's set, or what needs doing (B7, section 3): the place wraps, never cut mid-word. */}
        <Link
          href={jobHref({ id: event.id, event_type: "volunteer" }, job, "more")}
          className="mt-3 flex min-h-12 items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm hover:bg-brand-soft sm:mt-4"
        >
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <span className="font-semibold text-brand underline underline-offset-4 dark:text-foreground">More options</span>
            {options.warn ? (
              <span className="font-medium text-warning">
                {" "}
                · <span aria-hidden>◆ </span>
                {options.text}
              </span>
            ) : (
              <span className={options.text === "where volunteers report and age rules" ? "text-muted" : "text-foreground"}> · {options.text}</span>
            )}
          </span>
          <span aria-hidden className="text-xl text-muted">
            ›
          </span>
        </Link>
        {nextJob && (
          <button type="button" onClick={() => onOpen(nextJob.id)} className={`${OUTLINE} mt-3 w-full justify-between! gap-2 text-left`}>
            <span>Next job that needs work: {nextJob.name}</span> <span aria-hidden>→</span>
          </button>
        )}
        {/* 16 + rule + 16 to the words, and 16 under them to the card's edge: the link's own air counts (spacing standard). */}
        <div className="mt-4 -mb-3 border-t border-border pt-1">
          <button
            type="button"
            onClick={() => setDrawer("delete")}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-danger underline-offset-4 hover:underline"
          >
            Delete job…
          </button>
        </div>
      </div>

      {event.published && !event.deskOpen && <WhosSignedUp eventId={event.id} jobId={job.id} jobName={job.name} first={false} />}
      <AddShiftsDrawer open={drawer === "add"} onClose={() => setDrawer(null)} event={event} job={job} jobs={jobs} run={run} dayLabel={dayLabel} />
      <EditShiftDrawer
        key={editing ? `${editing.id}-${editing.version}` : "none"}
        open={drawer === "edit" && Boolean(editing)}
        onClose={() => setDrawer(null)}
        event={event}
        shift={editing}
        dayLabel={dayLabel}
        multiDay={multiDay}
        run={run}
        onPending={onPending}
      />
      <JobTextDrawer open={drawer === "text"} onClose={() => setDrawer(null)} event={event} job={job} run={run} onSaved={setTextSaved} />
      {/* Delete job: the confirm sits in its own drawer, never a window on top of another. */}
      <SetupDrawer
        open={drawer === "delete"}
        title={`Delete ${job.name}?`}
        onClose={() => setDrawer(null)}
        foot={
          signedUp > 0 ? (
            <DrawerFoot>
              <button type="button" data-autofocus onClick={() => setDrawer(null)} className={OUTLINE}>
                Keep the job
              </button>
            </DrawerFoot>
          ) : (
            <DrawerFoot>
              <button type="button" data-autofocus onClick={() => setDrawer(null)} className={OUTLINE}>
                Keep the job
              </button>
              <button
                type="button"
                onClick={async () => {
                  const name = job.name;
                  if (await run(() => deleteJob(event.id, job.id))) {
                    setDrawer(null);
                    onDeleted(name);
                  }
                }}
                className={DANGER_FILLED}
              >
                Delete job
              </button>
            </DrawerFoot>
          )
        }
      >
        {signedUp > 0 ? (
          <p className="text-sm">
            <span className="font-semibold">Can&apos;t delete: {plural(signedUp, "person", "people")} signed up</span>
            <span className="block text-muted">Change its shifts or volunteers instead</span>
          </p>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {job.shifts.length > 0 && (
              <li>
                Its {plural(job.shifts.length, "shift")} {job.shifts.length === 1 ? "goes" : "go"} too
              </li>
            )}
            <li>Nobody has signed up, so nobody is affected</li>
            <li>This can&apos;t be undone</li>
          </ul>
        )}
      </SetupDrawer>
    </div>
  );
}

/**
 * What a job's volunteers do, changed in a drawer (B5, MO1): several lines, up to 2,000 characters. Published with
 * people signed up, it offers to email them about the change (P1). Closing with a change asks first, in the foot.
 */
function JobTextDrawer({
  open,
  onClose,
  event,
  job,
  run,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  event: StepEvent;
  job: StepJob;
  run: Run;
  /** After a save that offered the email: what was actually queued, shown under the row (built check, Content 1). */
  onSaved: (line: string | null) => void;
}) {
  const [duties, setDuties] = useState(job.duties);
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [notify, setNotify] = useState(true);
  // One request id per exact save (E2): a retry of the same text emails once; different text gets its own.
  const request = useRef<{ key: string; id: string } | null>(null);
  // Only a published event offers the email, counted the way the send counts (built check).
  const people = job.emails ?? 0;
  const changed = duties.trim() !== job.duties.trim();
  const shut = () => {
    setDuties(job.duties);
    setProblem(null);
    setAsking(false);
    setNotify(true);
    request.current = null;
    onClose();
  };
  const close = () => (changed ? setAsking(true) : shut());
  // One save at a time, from the button (quick check E5); a second tap or a retry emails once (E2).
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const saveText = async () => {
    if (busy.current) return;
    const text = duties.trim();
    if (text.length > 2000) return setProblem(`${text.length.toLocaleString("en-US")} characters. Keep it to 2,000 or fewer`);
    setProblem(null);
    if (!changed) return shut();
    busy.current = true;
    setSaving(true);
    const offered = people > 0;
    const asked = offered && notify;
    const key = JSON.stringify([text, asked]);
    request.current = requestFor(request.current, key, newRequestId);
    const req = request.current.id;
    let emailed = 0;
    try {
      const ok = await run(async () => {
        const r = await saveJobDuties(event.id, job.id, text, asked, req);
        if (r.ok) emailed = r.emailed;
        return r;
      });
      if (ok) {
        onSaved(savedEmailLine({ offered, asked, emailed }));
        shut();
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  return (
    <SetupDrawer
      open={open}
      title="What they do"
      sub={job.name}
      onClose={close}
      guard={false}
      asking={
        asking ? (
          <div className="space-y-3">
            <p className="text-sm">
              <span className="font-semibold">Discard your changes to What they do?</span> They aren&apos;t saved
            </p>
            <div className="flex gap-3 [&>*]:flex-1">
              <button type="button" onClick={shut} className={OUTLINE}>
                Discard
              </button>
              <button type="button" onClick={() => setAsking(false)} className={FILLED}>
                Keep editing
              </button>
            </div>
          </div>
        ) : undefined
      }
      foot={
        <DrawerFoot>
          <button type="button" onClick={close} className={OUTLINE}>
            Cancel
          </button>
          <button type="button" onClick={() => void saveText()} aria-disabled={saving || undefined} className={FILLED}>
            {saving ? "Saving…" : "Save"}
          </button>
        </DrawerFoot>
      }
    >
      <div className="grid gap-1.5">
        <label htmlFor={`duties-${job.id}`} className="text-sm font-semibold">
          What they do (optional)
        </label>
        <Textarea
          id={`duties-${job.id}`}
          rows={4}
          value={duties}
          onChange={(e) => {
            setDuties(e.target.value);
            setAsking(false);
            if (problem && e.target.value.trim().length <= 2000) setProblem(null);
          }}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `duties-problem-${job.id} duties-hint-${job.id}` : `duties-hint-${job.id}`}
        />
        {problem && (
          <p id={`duties-problem-${job.id}`} className="flex items-start gap-1.5 text-sm font-semibold text-danger">
            <span aria-hidden>▲</span>
            <span>{problem}</span>
          </p>
        )}
        <p id={`duties-hint-${job.id}`} className="text-sm text-muted">
          What to do, wear, and bring. On the sign-up page and in their email
        </p>
        {people > 0 && changed && (
          <div className="grid gap-1">
            <label className="flex min-h-11 items-start gap-3 py-1 text-sm">
              <input
                type="checkbox"
                checked={notify}
                onChange={(e) => setNotify(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
                aria-describedby={`duties-email-${job.id}`}
              />
              <span className="font-medium">
                Email the {people} {people === 1 ? "volunteer" : "volunteers"} about this change
              </span>
            </label>
            <p id={`duties-email-${job.id}`} className="pl-8 text-sm text-muted">
              Unchecked, they see it on My sign-ups but aren&apos;t told
            </p>
          </div>
        )}
      </div>
    </SetupDrawer>
  );
}

const LENGTHS = [
  { value: "60", label: "1 hour" },
  { value: "90", label: "1½ hours" },
  { value: "120", label: "2 hours" },
  { value: "other", label: "Other" },
];

/** Add shifts: several at once with a preview (or one with its own times), to this job and any others that need them. */
function AddShiftsDrawer({
  open,
  onClose,
  event,
  job,
  jobs,
  run,
  dayLabel,
}: {
  open: boolean;
  onClose: () => void;
  event: StepEvent;
  job: StepJob;
  jobs: StepJob[];
  run: Run;
  dayLabel: (iso: string) => string;
}) {
  const multiDay = event.days.length > 1;
  const blank = () => ({
    day: multiDay ? null : (event.days[0]?.iso ?? null),
    from: event.hours ? toClock(event.hours.start) : "",
    to: event.hours ? toClock(event.hours.end) : "",
    length: null as string | null,
    other: null as number | null,
    people: 2 as number | null,
    single: false,
    also: [] as string[],
    more: false,
  });
  const [a, setA] = useState(blank);
  const [problem, setProblem] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // One request id per set of shifts: a retry or a second tap adds them once. A change makes it a new set.
  const request = useRef<string | null>(null);
  const set = (x: Partial<ReturnType<typeof blank>>) => {
    setA((v) => ({ ...v, ...x }));
    setProblem(null);
  };
  // A changed answer is a different set of shifts: a new request id.
  useEffect(() => {
    request.current = null;
  }, [a]);
  const close = () => {
    setA(blank());
    setProblem(null);
    request.current = null;
    onClose();
  };
  const s = toMinutes(a.from);
  const e = toMinutes(a.to);
  const length = a.single ? null : a.length === "other" ? (a.other ? a.other : NaN) : a.length ? Number(a.length) : NaN;
  const pieces = s !== null && e !== null && !Number.isNaN(length) ? splitRange(s, e <= s ? e + 1440 : e, length) : [];
  const days = daysFor(
    a.day,
    event.days.map((d) => d.iso),
  );
  const others = jobs.filter((j) => j.id !== job.id && !j.items && j.shifts.length === 0);
  const jobCount = 1 + a.also.length;
  const count = pieces.length * days.length * jobCount;
  const why = () => {
    if (multiDay && !a.day) return "Pick a day";
    if (s === null || e === null) return "Add a start time and an end time";
    if (!a.single && !a.length) return "Pick how long each shift lasts";
    if (!a.single && a.length === "other" && !a.other) return "Add how many minutes each shift lasts";
    if (!a.people || a.people < 1) return "Add how many volunteers each shift needs";
    if (a.people > 500) return "500 volunteers per shift at most";
    if (count > 200) return "That's more than 200 shifts. Pick longer shifts or fewer jobs";
    return null;
  };
  const add = async () => {
    const w = why();
    if (w) return setProblem(w);
    if (adding) return;
    const specs: ShiftSpec[] = days.flatMap((day) =>
      pieces.map((p) => ({
        day,
        start: p.start,
        end: p.end,
        people: a.people!,
      })),
    );
    request.current ??= newRequestId();
    const id = request.current;
    setAdding(true);
    const ok = await run(() => addShifts(event.id, [job.id, ...a.also], specs, id));
    setAdding(false);
    if (ok) close();
  };
  return (
    <SetupDrawer
      open={open}
      title={`Add shifts to ${job.name}`}
      onClose={close}
      onEnter={add}
      foot={
        <DrawerFoot
          note={
            problem && (
              <p role="alert" className="text-sm font-semibold text-danger">
                {problem}
              </p>
            )
          }
        >
          <button type="button" onClick={close} className={OUTLINE}>
            Cancel
          </button>
          <button type="button" onClick={() => void add()} aria-disabled={adding || undefined} className={FILLED}>
            {adding ? "Adding…" : count ? `Add ${plural(count, "shift")}${jobCount > 1 ? ` to ${jobCount} jobs` : ""}` : "Add shifts"}
          </button>
        </DrawerFoot>
      }
    >
      <div className="grid gap-4">
        {multiDay && <Segments label="Day" items={dayChoices(event.days)} value={a.day} onChange={(day) => set({ day })} />}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start time">
            <TimeField value={a.from} onChange={(x) => set({ from: x.target.value })} />
          </Field>
          <Field label="End time">
            <TimeField value={a.to} after={a.from || undefined} onChange={(x) => set({ to: x.target.value })} />
          </Field>
        </div>
        {!a.single && (
          <>
            <Segments label="Each shift lasts" items={LENGTHS} value={a.length} onChange={(length) => set({ length })} />
            {a.length === "other" && (
              <Stepper label="Minutes each" noun="minutes each" value={a.other} min={15} max={720} onChange={(other) => set({ other })} />
            )}
          </>
        )}
        <Stepper label="Volunteers per shift" noun="volunteers per shift" value={a.people} onChange={(people) => set({ people })} />
        {pieces.length > 0 && (
          <div>
            <p className="text-sm font-semibold tabular-nums">
              {plural(count, "shift")} · {count * (a.people ?? 0)} spots
              {jobCount > 1 ? ` across ${jobCount} jobs` : ""}
            </p>
            <ul className="mt-1.5 divide-y divide-border rounded-lg border border-border text-sm tabular-nums">
              {days.flatMap((day) =>
                pieces.map((p) => (
                  <li key={`${day}-${p.start}`} className="flex min-h-11 items-center justify-between gap-3 px-3">
                    <span>
                      {multiDay ? `${dayLabel(day)} · ` : ""}
                      {rangeWords(p.start, p.end)}
                    </span>
                    <span className="text-muted">{plural(a.people ?? 0, "volunteer")}</span>
                  </li>
                )),
              )}
            </ul>
          </div>
        )}
        {others.length > 0 && (
          <div>
            <button
              type="button"
              aria-expanded={a.more}
              onClick={() => set({ more: !a.more })}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground"
            >
              <span aria-hidden className={`inline-block text-muted transition-transform ${a.more ? "rotate-90" : ""}`}>
                ▸
              </span>
              Use these shifts for other jobs too
            </button>
            {a.more && (
              <fieldset className="mt-1">
                <legend className="sr-only">Also add these shifts to</legend>
                <div className="space-y-2">
                  {others.map((j) => (
                    <label key={j.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-field-border px-3 text-sm">
                      <input
                        type="checkbox"
                        checked={a.also.includes(j.id)}
                        onChange={(x) =>
                          set({
                            also: x.target.checked ? [...a.also, j.id] : a.also.filter((id) => id !== j.id),
                          })
                        }
                        className="size-5 shrink-0 accent-[var(--color-brand)]"
                      />
                      <span>
                        <span className="font-semibold">{j.name}</span> <span className="text-muted">· needs a shift</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </div>
        )}
        <button type="button" onClick={() => set({ single: !a.single })} className={`${LINK} inline-flex min-h-11 items-center justify-self-start text-sm`}>
          {a.single ? "Split it into several shifts instead" : "Add one shift with its own times instead"}
        </button>
      </div>
    </SetupDrawer>
  );
}

/**
 * Edit one shift: its day, times, volunteers, and duties, saved with Save shift. Someone else saved first: nothing
 * is lost, and the foot asks whose change to keep. On a live event, the people signed up get an updated invite.
 */
function EditShiftDrawer({
  open,
  onClose,
  event,
  shift,
  dayLabel,
  multiDay,
  run,
  onPending,
}: {
  open: boolean;
  onClose: () => void;
  event: StepEvent;
  shift: StepShift | null;
  dayLabel: (iso: string) => string;
  multiDay: boolean;
  run: Run;
  onPending: (id: string, p: PendingShift) => void;
}) {
  const start = () => ({
    day: shift?.day ?? null,
    from: shift ? toClock(shift.start) : "",
    to: shift ? toClock(shift.end) : "",
    people: shift?.people ?? null,
    duties: shift?.description ?? "",
  });
  const [v, setV] = useState(start);
  const [version, setVersion] = useState(shift?.version ?? 1);
  const [ask, setAsk] = useState<"close" | "delete" | null>(null);
  const [conflict, setConflict] = useState<ShiftNow | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  // One save at a time: a second tap while saving does nothing (the button says "Saving…").
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const router = useRouter();
  if (!shift) return null;
  const first = start();
  const changed = JSON.stringify(v) !== JSON.stringify(first);
  const s = toMinutes(v.from);
  const e = toMinutes(v.to);
  const timeChanged = v.day !== shift.day || v.from !== first.from || v.to !== first.to;
  const min = Math.max(1, shift.signedUp);
  const set = (x: Partial<typeof v>) => {
    setV((o) => ({ ...o, ...x }));
    setProblem(null);
    setFailed(false);
  };
  const discard = () => {
    setV(first);
    setAsk(null);
    setConflict(null);
    onClose();
  };
  const tryClose = () => (changed ? setAsk("close") : discard());
  const save = async (fromVersion = version) => {
    if (busy.current) return;
    // Nothing changed: Save shift just closes.
    if (!changed && !conflict) return discard();
    if (s === null || e === null) return setProblem("Add a start time and an end time");
    if (!v.people || v.people < min)
      return setProblem(shift.signedUp ? `At least ${shift.signedUp}, because that many have signed up` : "Add how many volunteers this shift needs");
    if (v.people > 500) return setProblem("500 volunteers per shift at most");
    const res: { outcome: "ok" | "conflict" | "failed" } = {
      outcome: "failed",
    };
    const input = {
      day: v.day ?? shift.day,
      start: s,
      end: e <= s ? e + 1440 : e,
      people: v.people!,
    };
    if (!navigator.onLine) onPending(shift.id, input);
    busy.current = true;
    setSaving(true);
    const ok = await run(async () => {
      // A version this page saved itself since (an earlier edit queued offline) is the one to save over.
      const from = Math.max(fromVersion, savedVersions.get(shift.id) ?? 0);
      const r = await saveShift(event.id, {
        id: shift.id,
        version: from,
        ...input,
        description: v.duties,
      });
      if (r.ok) {
        res.outcome = "ok";
        savedVersions.set(shift.id, r.version);
      } else if ("conflict" in r) {
        res.outcome = "conflict";
        setConflict(r.conflict);
        setVersion(r.conflict.version);
        return { ok: false };
      }
      return r;
    });
    busy.current = false;
    setSaving(false);
    const outcome = res.outcome;
    if (ok && outcome !== "conflict") {
      setAsk(null);
      setConflict(null);
      onClose();
    } else if (outcome === "failed") setFailed(true);
  };
  // What the other person changed, in words ("It now needs 3 volunteers").
  const theirs = conflict && {
    first: conflict.by.split(" ")[0] || conflict.by,
    words: (() => {
      const st = toMinutes(utcToZonedTime(conflict.startsAt, event.timezone).slice(0, 5));
      const en = toMinutes(utcToZonedTime(conflict.endsAt, event.timezone).slice(0, 5));
      if (st !== null && en !== null && (st !== shift.start || en % 1440 !== shift.end % 1440)) return `It now runs ${rangeWords(st, en)}`;
      if (conflict.people !== shift.people) return `It now needs ${plural(conflict.people, "volunteer")}`;
      return "Their change is saved";
    })(),
  };
  const title = `Edit shift: ${multiDay ? `${dayLabel(shift.day)}, ` : ""}${rangeWords(shift.start, shift.end)}`;
  const foot = conflict ? (
    <DrawerFoot
      note={
        <div role="alert" className="text-sm">
          <p className="font-semibold">
            <span aria-hidden className="text-warning">
              ◆{" "}
            </span>
            {conflict.by} changed this shift first
          </p>
          <p>{theirs?.words}. Your edits are still here.</p>
        </div>
      }
    >
      <button
        type="button"
        onClick={() => {
          setConflict(null);
          onClose();
          router.refresh();
        }}
        className={OUTLINE}
      >
        Use {theirs?.first}&apos;s change
      </button>
      <button type="button" onClick={() => void save(conflict.version)} className={OUTLINE}>
        Save my change
      </button>
    </DrawerFoot>
  ) : failed ? (
    <DrawerFoot
      note={
        <p role="alert" className="text-sm font-semibold text-danger">
          <span aria-hidden>▲ </span>Couldn&apos;t save. Your changes are still here.
        </p>
      }
    >
      <button type="button" onClick={tryClose} className={OUTLINE}>
        Cancel
      </button>
      <button type="button" onClick={() => void save()} className={FILLED}>
        Try again
      </button>
    </DrawerFoot>
  ) : (
    <DrawerFoot
      note={
        problem ? (
          <p role="alert" className="text-sm font-semibold text-danger">
            {problem}
          </p>
        ) : event.published && timeChanged && shift.signedUp > 0 ? (
          <p className="text-sm font-semibold">
            {plural(shift.signedUp, "volunteer")} {shift.signedUp === 1 ? "gets" : "get"} an updated invite when you save
          </p>
        ) : undefined
      }
      after={
        shift.signedUp > 0 ? (
          <p className="flex min-h-11 items-center text-sm">
            <span>
              <span className="font-semibold">Can&apos;t delete: {plural(shift.signedUp, "person", "people")} signed up</span>
              <span className="block text-muted">Change its time or volunteers instead</span>
            </span>
          </p>
        ) : (
          <button type="button" onClick={() => setAsk("delete")} className="inline-flex min-h-11 items-center text-sm font-semibold text-danger">
            Delete this shift…
          </button>
        )
      }
    >
      <button type="button" onClick={tryClose} className={OUTLINE}>
        Cancel
      </button>
      <button type="button" onClick={() => void save()} aria-disabled={saving || undefined} className={FILLED}>
        {saving ? "Saving…" : "Save shift"}
      </button>
    </DrawerFoot>
  );
  const asking =
    ask === "close" ? (
      <div role="alert" className="space-y-2">
        <p className="text-sm font-semibold">
          <span aria-hidden className="text-warning">
            ◆{" "}
          </span>
          Save your changes to this shift?
        </p>
        <button type="button" onClick={() => void save()} className={`${FILLED} w-full`}>
          Save shift
        </button>
        <div className="flex gap-2 [&>*]:flex-1">
          <button type="button" onClick={() => setAsk(null)} className={OUTLINE}>
            Keep editing
          </button>
          <button type="button" onClick={discard} className={DANGER_OUTLINE}>
            Discard changes
          </button>
        </div>
      </div>
    ) : ask === "delete" ? (
      <div role="alert" className="space-y-2">
        <p className="text-sm font-semibold">Delete this shift? Nobody has signed up, so nobody is affected</p>
        <div className="flex gap-2 [&>*]:flex-1">
          <button type="button" onClick={() => setAsk(null)} className={OUTLINE}>
            Keep the shift
          </button>
          <button
            type="button"
            onClick={async () => {
              if (await run(() => deleteShift(event.id, shift.id))) discard();
            }}
            className={DANGER_FILLED}
          >
            Delete shift
          </button>
        </div>
      </div>
    ) : undefined;
  return (
    <SetupDrawer open={open} title={title} onClose={() => (ask ? setAsk(null) : tryClose())} foot={foot} asking={asking} guard={false}>
      <div className="grid gap-4">
        {multiDay && <Segments label="Day" items={event.days.map((d) => ({ value: d.iso, label: d.label }))} value={v.day} onChange={(day) => set({ day })} />}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start time">
            <TimeField value={v.from} onChange={(x) => set({ from: x.target.value })} />
          </Field>
          <Field label="End time">
            <TimeField value={v.to} after={v.from || undefined} onChange={(x) => set({ to: x.target.value })} />
          </Field>
        </div>
        <Stepper
          label="Volunteers per shift"
          noun="volunteers per shift"
          min={min}
          value={v.people}
          onChange={(people) => set({ people })}
          hint={shift.signedUp ? `At least ${shift.signedUp}, because that many have signed up` : undefined}
        />
        <Field label="Duties (optional)">
          <Textarea rows={2} value={v.duties} onChange={(x) => set({ duties: x.target.value })} />
        </Field>
      </div>
    </SetupDrawer>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Add a job: the guided flow (owner row 10). One question per screen inside the drawer, "1 of 4", Back, one filled
// Next, and a "Not sure?" start on each. Nothing saves until Save job; closing mid-way asks in the drawer's foot.
// ---------------------------------------------------------------------------------------------------------------

type FlowStep = 1 | 2 | 3 | 4 | 5;

function AddJobFlow({
  open,
  onClose,
  event,
  pastJobs,
  have,
  onSaved,
  run,
}: {
  open: boolean;
  onClose: () => void;
  event: StepEvent;
  /** The account's past job names, most recent first. */
  pastJobs: string[];
  /** This event's jobs (left out of the chips). */
  have: string[];
  onSaved: (words: string, again: boolean) => void;
  run: Run;
}) {
  const [step, setStep] = useState<FlowStep>(1);
  const [a, setA] = useState<FlowAnswers>(emptyAnswers);
  const [allPast, setAllPast] = useState(false);
  // A half-made job from an earlier visit in this browser, offered back on the first screen.
  const [kept, setKept] = useState<{ a: FlowAnswers; step: FlowStep } | null>(null);
  // One request id per job: a retry or a second tap saves it once.
  const request = useRef<string | null>(null);
  useEffect(() => {
    if (!open) return;
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY(event.id));
      const parsed = raw ? (JSON.parse(raw) as { a: FlowAnswers; step: FlowStep }) : null;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (parsed?.a && flowStarted(parsed.a)) setKept(parsed);
    } catch {
      // No storage here: nothing to offer back.
    }
  }, [open, event.id]);
  // Kept as it's answered, so closing the tab or a phone call doesn't lose it.
  useEffect(() => {
    try {
      if (flowStarted(a)) window.localStorage.setItem(DRAFT_KEY(event.id), JSON.stringify({ a, step }));
    } catch {
      // Not kept: storage is blocked.
    }
  }, [a, step, event.id]);
  const forget = () => {
    try {
      window.localStorage.removeItem(DRAFT_KEY(event.id));
    } catch {
      // Nothing to forget.
    }
    setKept(null);
  };
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const nameBox = useRef<HTMLInputElement>(null);
  // Each screen's question: pinned while its boxes scroll, and focused on a new screen, so the keyboard goes down
  // when the next screen starts with choices (keyboard spec, rules 4d and 4e).
  const question = useRef<HTMLElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    if (open) question.current?.focus();
  }, [step, open]);
  const multiDay = event.days.length > 1;
  const isoDays = event.days.map((d) => d.iso);
  const set = (x: Partial<FlowAnswers>) => {
    setA((v) => ({ ...v, ...x }));
    setProblem(null);
    setKept(null);
  };
  // A changed answer is a different job: a new request id.
  useEffect(() => {
    request.current = null;
  }, [a]);
  const reset = () => {
    forget();
    request.current = null;
    setAllPast(false);
    setStep(1);
    setA(emptyAnswers());
    setProblem(null);
    setAsking(false);
    setChecking(false);
  };
  const close = () => {
    if (flowStarted(a) && !asking) return setAsking(true);
    reset();
    onClose();
  };
  const days = daysFor(multiDay ? a.day : (isoDays[0] ?? null), isoDays);
  const pieces = flowPieces(a, event.hours);
  const totals = flowTotals(a, event.hours, days.length);
  const hours = flowHours(a, event.hours);
  const hoursWords = event.hours ? rangeWords(event.hours.start, event.hours.end) : null;
  const dayWords = !multiDay
    ? (event.days[0]?.label ?? "")
    : a.day === ALL_DAYS
      ? dayChoices(event.days).at(-1)!.label
      : (event.days.find((d) => d.iso === a.day)?.label ?? "");
  const whenWords = `${dayWords}${hours ? ` · ${rangeWords(hours.start, hours.end)}` : ""}`;
  const go = (to: FlowStep) => {
    setStep(to);
    setProblem(null);
  };
  const nextStep = () => {
    const p = flowProblem(step as 1 | 2 | 3 | 4, a, {
      multiDay,
      event: event.hours,
    });
    if (p) return setProblem(p);
    go(checking ? 5 : ((step + 1) as FlowStep));
  };
  const save = async (again: boolean) => {
    const specs: ShiftSpec[] = days.flatMap((day) =>
      pieces.map((p) => ({
        day,
        start: p.start,
        end: p.end,
        people: a.people!,
      })),
    );
    const name = a.name.trim();
    const words = `Saved ${name} · ${plural(totals.shifts, "shift")}, ${totals.spots} spots`;
    if (saving) return;
    setSaving(true);
    request.current ??= newRequestId();
    const id = request.current;
    const ok = await run(() => addJobWithShifts(event.id, name, a.duties, specs, id));
    setSaving(false);
    if (!ok) return;
    reset();
    onSaved(words, again);
    if (again) setTimeout(() => nameBox.current?.focus(), 0);
  };
  const notSure = (t: string, pick: () => void) => (
    <button type="button" onClick={pick} className="inline-flex min-h-11 items-center justify-self-start text-left text-sm text-muted">
      <span>
        Not sure? <span className="font-semibold text-brand underline underline-offset-4 dark:text-foreground">We&apos;ll start you with {t}</span>
      </span>
    </button>
  );
  const chip = (j: string) => <Chip key={j} label={j} picked={a.name.trim() === j} onPick={() => set({ name: j })} />;
  // Past names: six at a time, filtered as the name is typed, without jobs this event already has.
  const past = pastChoices(pastJobs, have, a.name, allPast);
  const problemLine = problem && (
    <p role="alert" className="text-sm font-semibold text-danger">
      {problem}
    </p>
  );
  const foot =
    step === 5 ? (
      <div className="space-y-2">
        {problemLine}
        <button type="button" onClick={() => void save(false)} disabled={saving} className={`${FILLED} w-full disabled:opacity-70`}>
          {saving ? "Saving…" : "Save job"}
        </button>
        <div className="flex gap-2 [&>*:first-child]:flex-none [&>*:last-child]:flex-1">
          <button type="button" onClick={() => go(4)} className={OUTLINE}>
            Back
          </button>
          <button type="button" onClick={() => void save(true)} disabled={saving} className={OUTLINE}>
            Save and add another job
          </button>
        </div>
      </div>
    ) : (
      <div className="space-y-2">
        {problemLine}
        <div className="flex gap-3 [&>*]:flex-1">
          {step === 1 ? (
            <button type="button" aria-disabled className={OFF}>
              Back
            </button>
          ) : (
            <button type="button" onClick={() => go(checking ? 5 : ((step - 1) as FlowStep))} className={OUTLINE}>
              Back
            </button>
          )}
          <button type="button" onClick={nextStep} className={FILLED}>
            {checking ? "Done" : <>Next&nbsp;→</>}
          </button>
        </div>
      </div>
    );
  const ask = (
    <div role="alert" className="space-y-2">
      <p className="text-sm font-semibold">
        <span aria-hidden className="text-warning">
          ◆{" "}
        </span>
        {a.name.trim() || "This job"} isn&apos;t saved yet
      </p>
      <p className="text-sm text-muted">It saves on the last screen, with its shifts</p>
      <button type="button" onClick={() => setAsking(false)} className={`${FILLED} w-full`}>
        Keep going
      </button>
      <button
        type="button"
        onClick={() => {
          reset();
          onClose();
        }}
        className={`${DANGER_OUTLINE} w-full`}
      >
        Discard this job
      </button>
    </div>
  );
  const custom = (
    <div className="mt-2 grid gap-2">
      {a.custom.map((c, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          <Field label={`Shift ${i + 1} starts`}>
            <TimeField
              value={c.from}
              onChange={(x) =>
                set({
                  custom: a.custom.map((y, k) => (k === i ? { ...y, from: x.target.value } : y)),
                })
              }
            />
          </Field>
          <Field label="Ends">
            <TimeField
              value={c.to}
              after={c.from || undefined}
              onChange={(x) =>
                set({
                  custom: a.custom.map((y, k) => (k === i ? { ...y, to: x.target.value } : y)),
                })
              }
            />
          </Field>
          {a.custom.length > 1 ? (
            <button
              type="button"
              aria-label={`Remove shift ${i + 1}`}
              onClick={() => set({ custom: a.custom.filter((_, k) => k !== i) })}
              className="inline-flex size-11 items-center justify-center rounded-md text-muted hover:text-danger"
            >
              <span aria-hidden>✕</span>
            </button>
          ) : (
            <span className="size-11" />
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() => set({ custom: [...a.custom, { from: "", to: "" }] })}
        className={`${LINK} inline-flex min-h-11 items-center justify-self-start text-sm`}
      >
        + Add another shift
      </button>
    </div>
  );
  const fromTo = (
    <div className="mt-2 grid grid-cols-2 gap-3">
      <Field label="Start time">
        <TimeField value={a.from} onChange={(x) => set({ from: x.target.value })} />
      </Field>
      <Field label="End time">
        <TimeField value={a.to} after={a.from || undefined} onChange={(x) => set({ to: x.target.value })} />
      </Field>
    </div>
  );
  const preview = (piecesHere: Piece[]) =>
    piecesHere.length > 0 && (
      <p className="mt-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums">
        <span className="font-semibold">{plural(piecesHere.length, "shift")}:</span> {compactRanges(piecesHere)}
      </p>
    );
  const splitFor = (len: number | null) => (hours ? splitRange(hours.start, hours.end, len) : []);
  const rowsToCheck: [string, ReactNode, FlowStep][] = [
    // A typo in the name is fixed here too: Change opens 1 of 4 with the name box (spec 2026-12-08 B4).
    ["Job name", a.name.trim(), 1],
    ["What they do", a.duties.trim() || "Not added yet", 1],
    ["When", whenWords, 2],
    ["Shifts", compactRanges(pieces), 3],
    ["Volunteers per shift", String(a.people ?? ""), 4],
  ];
  return (
    <SetupDrawer
      open={open}
      title="Add a job"
      sub={step < 5 ? `${step} of 4` : "Check and save"}
      onClose={asking ? () => setAsking(false) : close}
      onEnter={step < 5 && !asking ? nextStep : undefined}
      foot={foot}
      asking={asking ? ask : undefined}
      guard={false}
    >
      {step === 1 && (
        <div className="grid gap-3">
          <label ref={(el) => void (question.current = el)} data-question tabIndex={-1} htmlFor="flow-name" className="text-xl font-semibold">
            What&apos;s the job?
          </label>
          {/* Next on the keyboard goes to "What will they do?", on both phones (owner, 2026-12-07); its key goes on. On a
              laptop, Enter goes to 2 of 4 as it always has (quick check C1). */}
          <Input
            id="flow-name"
            ref={nameBox}
            value={a.name}
            maxLength={120}
            onChange={(x) => set({ name: x.target.value })}
            onKeyDown={(x) => x.key === "Enter" && !phoneKeyboard() && (x.preventDefault(), nextStep())}
            aria-required
            enterKeyHint="next"
            autoComplete="off"
          />
          {kept && !flowStarted(a) && (
            <div className="rounded-lg border border-brand/40 bg-brand-soft px-3 py-2 text-sm">
              <p className="font-semibold [overflow-wrap:anywhere]">{kept.a.name.trim() || "A job"} isn&apos;t saved yet</p>
              <div className="flex flex-wrap gap-x-4">
                <button
                  type="button"
                  onClick={() => {
                    setA(kept.a);
                    setStep(kept.step);
                    setKept(null);
                  }}
                  className={`${LINK} inline-flex min-h-11 items-center`}
                >
                  Pick up where you left off
                </button>
                <button type="button" onClick={forget} className="inline-flex min-h-11 items-center font-semibold text-muted underline underline-offset-4">
                  Start over
                </button>
              </div>
            </div>
          )}
          {past.total > 0 && (
            <div>
              <p className="text-sm font-semibold">From your past events</p>
              {/* One line each: a long name is cut short, not wrapped. */}
              <div className="mt-1.5 flex flex-wrap gap-2 [&>button]:max-w-full [&>button]:overflow-hidden [&>button]:text-ellipsis [&>button]:whitespace-nowrap">
                {past.shown.map(chip)}
              </div>
              {!allPast && past.total > past.shown.length && (
                <button type="button" onClick={() => setAllPast(true)} className={`${LINK} mt-1 inline-flex min-h-11 items-center text-sm`}>
                  Show all {past.total}
                </button>
              )}
            </div>
          )}
          <Ideas storageKey={IDEAS_KEY.jobs} lead="Some groups use:" items={JOB_IDEAS} chip={chip} />
          <Field label="What will they do? (optional)">
            <Input value={a.duties} onChange={(x) => set({ duties: x.target.value })} enterKeyHint="go" autoComplete="off" />
          </Field>
        </div>
      )}
      {step === 2 && (
        <div className="grid gap-4">
          <h3 ref={(el) => void (question.current = el)} data-question tabIndex={-1} className="text-xl font-semibold">
            When do you need help?
          </h3>
          {multiDay && <Segments label="Day" items={dayChoices(event.days)} value={a.day} onChange={(day) => set({ day })} />}
          <ChoiceRows
            name="when"
            legend="Hours"
            value={a.when}
            onChange={(when) => set({ when })}
            items={[
              ...(hoursWords
                ? [
                    {
                      value: "whole" as const,
                      label: `The whole event (${hoursWords})`,
                    },
                  ]
                : []),
              {
                value: "part" as const,
                label: "Just part of it",
                sub: "Pick a start and end time",
              },
              {
                value: "around" as const,
                label: "Before or after",
                sub: "Setup or cleanup times",
              },
            ]}
          >
            {(w) => (w === "whole" ? null : fromTo)}
          </ChoiceRows>
          {hoursWords &&
            notSure("the whole event", () =>
              set({
                when: "whole",
                day: multiDay ? (a.day ?? ALL_DAYS) : a.day,
              }),
            )}
        </div>
      )}
      {step === 3 && (
        <div className="grid gap-4">
          <h3 ref={(el) => void (question.current = el)} data-question tabIndex={-1} className="text-xl font-semibold">
            How should we split it into shifts?
          </h3>
          <ChoiceRows
            name="split"
            legend={whenWords}
            value={a.split}
            onChange={(split) => set({ split })}
            items={[
              {
                value: "one" as const,
                label: "One shift",
                sub: hours ? rangeWords(hours.start, hours.end) : undefined,
              },
              { value: "60" as const, label: "1 hour each" },
              { value: "120" as const, label: "2 hours each" },
              {
                value: "custom" as const,
                label: "Custom",
                sub: "Set each shift's times",
              },
            ]}
          >
            {(sp) => (sp === "custom" ? custom : sp === "one" ? null : preview(splitFor(Number(sp))))}
          </ChoiceRows>
          {notSure("1-hour shifts", () => set({ split: "60" }))}
        </div>
      )}
      {step === 4 && (
        <div className="grid gap-4">
          <h3 ref={(el) => void (question.current = el)} data-question tabIndex={-1} className="text-xl font-semibold">
            How many volunteers per shift?
          </h3>
          <Stepper
            label="Volunteers per shift"
            noun="volunteers per shift"
            value={a.people}
            onChange={(people) => set({ people })}
            hint={
              <>
                Not sure?{" "}
                <button type="button" onClick={() => set({ people: 2 })} className="font-semibold text-brand underline underline-offset-4 dark:text-foreground">
                  Start with 2
                </button>
                . You can change it anytime.
              </>
            }
          />
          {a.people ? (
            <p className="text-sm font-semibold tabular-nums">
              {plural(totals.shifts, "shift")} · {totals.spots} spots in all
            </p>
          ) : null}
        </div>
      )}
      {step === 5 && (
        <div className="grid gap-4">
          <p ref={(el) => void (question.current = el)} tabIndex={-1} className="text-xl font-semibold outline-none [overflow-wrap:anywhere]">
            {a.name.trim()} · {plural(totals.shifts, "shift")} · {totals.spots} spots
          </p>
          <dl className="divide-y divide-border rounded-lg border border-border text-sm">
            {rowsToCheck.map(([k, val, to]) => (
              <div key={k} className="flex min-h-12 items-center gap-3 px-3 py-1.5">
                <div className="min-w-0 flex-1">
                  <dt className="text-muted">{k}</dt>
                  <dd className="font-semibold tabular-nums [overflow-wrap:anywhere]">{val}</dd>
                </div>
                <button
                  type="button"
                  aria-label={`Change ${k.toLowerCase()}`}
                  onClick={() => {
                    setChecking(true);
                    go(to);
                  }}
                  className={`${LINK} inline-flex min-h-11 items-center`}
                >
                  Change
                </button>
              </div>
            ))}
          </dl>
          <p className="text-sm text-muted">Where volunteers report and age rules are in the job&apos;s More options, now or later</p>
        </div>
      )}
    </SetupDrawer>
  );
}
