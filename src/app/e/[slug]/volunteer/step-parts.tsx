"use client";

// The volunteer sign-up sheet's step-through (spec docs/design-specs/2026-12-09-volunteer-signup.md, owner VS4-VS10):
// the pinned bar, the "How would you like to help?" choice, the job list's rows, and the quiet tags. Only how the
// sheet looks; the picks, rules, and saves stay in signup-form.tsx, as before.
import { useEffect, useRef, type ReactNode } from "react";
import { LineIcon } from "@/components/line-icon";
import { formatTime, utcToZonedDate, formatDate } from "@/lib/time";
import type { PublicShift, PublicStation } from "./signup-form";

export const FILLED =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50";
export const OUTLINE =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";
export const LINK = "inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground";
export const QUIET_DANGER = "inline-flex min-h-11 items-center text-sm font-medium text-danger underline underline-offset-4";

/** "4:00 PM – 5:30 PM CST" → "4:00 – 5:30 PM" when both ends share AM/PM (the zone is said once, above the list). */
export const shortWhen = (when: string) => when.replace(/ [A-Z]{3,5}$/, "").replace(/ (AM|PM) – (.*) \1$/, " – $2 $1");

/** "1 shift, 1 item picked", with whose picks these are when more than one person signs up ("You: …", "Sam: …"). */
export function pickedWords(shifts: number, items: number, whose?: string) {
  const s = shifts ? `${shifts} ${shifts === 1 ? "shift" : "shifts"}` : "";
  const i = items ? `${items} ${items === 1 ? "item" : "items"}` : "";
  const what = !shifts && !items ? "Nothing picked yet" : `${[s, i].filter(Boolean).join(", ")} picked`;
  return whose ? `${whose}: ${what.replace(/^Nothing/, "nothing")}` : what;
}

/** Today's age rules for a job, as tags everyone sees before choosing (VS10, L42): "Adults only (18+)", "Ages 12 and up". */
export function ageTags(st: PublicStation) {
  if (st.adults_only || (st.shifts.length > 0 && st.shifts.every((s) => s.adultsOnly))) return ["Adults only (18+)"];
  const ages = [...new Set(st.shifts.map((s) => s.minAge).filter((a): a is number => a != null))].sort((a, b) => a - b);
  return ages.map((a) => `Ages ${a} and up`);
}

/** VS6: less than half full, that is, open spots more than half of all its spots. Never a full job. */
export function needsPeople(st: PublicStation) {
  const total = st.shifts.reduce((n, s) => n + (s.capacity ?? 0), 0);
  const open = st.shifts.reduce((n, s) => n + Math.max(s.spotsLeft, 0), 0);
  return total > 0 && open > 0 && open * 2 > total;
}

/** A job's hours, first start to last end: "4:00–8:00 PM" (with the day when its shifts run over more than one). */
export function jobHours(shifts: PublicShift[], tz: string) {
  if (!shifts.length) return "";
  const start = shifts.reduce((a, s) => (s.startsAt < a ? s.startsAt : a), shifts[0].startsAt);
  const end = shifts.reduce((a, s) => (s.endsAt > a ? s.endsAt : a), shifts[0].endsAt);
  const a = formatTime(start, tz);
  const b = formatTime(end, tz);
  const dayA = utcToZonedDate(start, tz);
  const dayB = utcToZonedDate(end, tz);
  if (dayA !== dayB && new Date(end).getTime() - new Date(start).getTime() > 12 * 3600_000)
    return `${formatDate(dayA, { year: undefined })} ${a} – ${formatDate(dayB, { year: undefined })} ${b}`;
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`;
}

/** A quiet tag (VS6 and the age rules): a plain outline in the text color, not amber or red, since it isn't a warning. */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-field-border px-2 py-0.5 text-xs font-semibold text-foreground">{children}</span>
  );
}

/** "‹ All jobs": a step's way back, 44 px tall. */
export function BackLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <p>
      <button type="button" onClick={onClick} className={LINK}>
        <span aria-hidden className="mr-1">
          ‹
        </span>
        {children}
      </button>
    </p>
  );
}

/**
 * The pinned bar at the bottom of the sign-up sheet's steps: what's picked, in words, and the step's one filled button
 * (L13). A job's page adds "Save and pick more" (an outline). With the keyboard up it keeps its buttons and drops the
 * status line (L40); the page leaves room under it (L21, globals.css [data-sheet-bar]).
 */
export function StepBar({
  status,
  shortStatus,
  tone,
  main,
  more,
  link,
  stack = false,
}: {
  status?: ReactNode;
  /** With the keyboard up, a short status beside the button ("2 picked") in place of the full one. */
  shortStatus?: ReactNode;
  tone?: "danger";
  /** The step's one filled button (or a submit button, when the step is a form). */
  main: ReactNode;
  /** "Save and pick more" on a job's page. */
  more?: ReactNode;
  /** A quiet second way on under the row (today's "Review and confirm" link for "Me and others"). */
  link?: ReactNode;
  /** The review: today's full-width Confirm, with its hint under it. */
  stack?: boolean;
}) {
  const statusLine = (extra: string) =>
    status ? (
      <p role="status" className={`${extra} text-sm font-semibold ${tone === "danger" ? "text-danger" : ""}`}>
        <span className={shortStatus ? "kb-hide" : undefined}>{status}</span>
        {shortStatus && <span className="kb-only">{shortStatus}</span>}
      </p>
    ) : null;
  // The page leaves the bar's own height under everything (spacing standard 2026-12-09), measured as it changes: a status
  // line, the keyboard, or a wrapped button makes it taller.
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () => root.style.setProperty("--sheet-bar", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    const watch = new ResizeObserver(set);
    watch.observe(el);
    return () => {
      watch.disconnect();
      root.style.removeProperty("--sheet-bar");
    };
  }, []);
  return (
    <div
      ref={bar}
      data-sheet-bar
      className="fixed inset-x-0 bottom-[var(--pin-bottom,0px)] z-20 border-t-2 border-border bg-surface shadow-[0_-6px_16px_rgb(0_0_0/0.10)]"
    >
      <div className="mx-auto max-w-2xl px-4 py-3">
        {stack ? (
          <div className="space-y-1">
            {main}
            {status && (
              <p role="status" className={`text-center text-sm ${tone === "danger" ? "font-semibold text-danger" : "text-muted"}`}>
                {status}
              </p>
            )}
          </div>
        ) : more ? (
          <>
            {statusLine("kb-hide mb-2")}
            <div className="grid grid-cols-2 gap-2">
              {more}
              {main}
            </div>
          </>
        ) : (
          <>
            <div className="kb-one-line flex items-center gap-3">
              {statusLine("min-w-0 flex-1")}
              {!status && <span className="flex-1" />}
              {main}
            </div>
            {link && <div className="kb-hide -mb-2 text-right">{link}</div>}
          </>
        )}
      </div>
    </div>
  );
}

/** One of the two big choices on "How would you like to help?" (VS5, VS8, VS9). */
export function HelpChoice({
  title,
  line,
  picks,
  moreLabel,
  icon,
  onOpen,
}: {
  title: string;
  /** "32 open spots", "Bake sale · 6 items still needed", "Every shift is full", "All covered". */
  line: string;
  /** "Picked so far:" lines, one per pick (VS9). */
  picks: string[];
  moreLabel: string;
  icon: "timer" | "bag";
  onOpen: () => void;
}) {
  if (picks.length === 0)
    return (
      <li>
        <button
          type="button"
          onClick={onOpen}
          aria-label={`${title}, ${line}`}
          className="flex min-h-20 w-full items-center gap-4 rounded-lg border-2 border-field-border bg-surface px-4 py-4 text-left hover:border-brand"
        >
          <LineIcon name={icon} className="size-7 shrink-0 text-brand dark:text-foreground" />
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold">{title}</span>
            <span className="block text-sm text-muted">{line}</span>
          </span>
          <span aria-hidden className="text-xl text-muted">
            ›
          </span>
        </button>
      </li>
    );
  return (
    <li className="rounded-lg border-2 border-brand bg-surface px-4 pt-4 pb-1">
      <div className="flex items-start gap-4">
        <LineIcon name={icon} className="size-7 shrink-0 text-brand dark:text-foreground" />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold">{title}</p>
          <p className="mt-1 text-sm font-semibold">Picked so far:</p>
          <ul className="text-sm tabular-nums">
            {picks.slice(0, 3).map((x, n) => (
              <li key={`${n}-${x}`}>{x}</li>
            ))}
            {picks.length > 3 && <li className="text-muted">and {picks.length - 3} more</li>}
          </ul>
          <button type="button" onClick={onOpen} className={LINK}>
            {moreLabel}
            <span aria-hidden className="ml-1">
              ›
            </span>
          </button>
        </div>
      </div>
    </li>
  );
}

/**
 * One job (or list of things to bring) on the job list: name, hours or drop-off, open spots, and the quiet tags. The
 * whole row is the tap target (64 px or more). A job ruled out for this person by age stays focusable, can't be opened,
 * and says why beside it (L33).
 */
export function JobRow({
  name,
  where,
  count,
  full,
  needs,
  tags,
  ruledOut,
  mine,
  onOpen,
}: {
  name: string;
  where: string;
  count: string;
  full: boolean;
  needs: boolean;
  tags: string[];
  /** "Not for Sam: ages 12 and up". */
  ruledOut?: string | null;
  /** "✓ 1 shift picked". */
  mine?: string | null;
  onOpen: () => void;
}) {
  const label = [name, where, count, needs ? "Needs people" : "", ...tags, ruledOut ?? "", mine ? mine.replace(/^✓ /, "") : ""].filter(Boolean).join(", ");
  return (
    <li>
      <button
        type="button"
        aria-label={label}
        aria-disabled={ruledOut ? true : undefined}
        onClick={ruledOut ? undefined : onOpen}
        className={`flex min-h-11 w-full items-center gap-3 rounded-lg border px-4 py-2 text-left ${
          ruledOut
            ? "cursor-not-allowed border-border bg-background aria-disabled:opacity-60"
            : `bg-surface hover:border-brand ${mine ? "border-2 border-brand" : "border-field-border"}`
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold">{name}</span>
            {needs && <Tag>Needs people</Tag>}
            {tags.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </span>
          <span className={`block text-sm tabular-nums ${full || ruledOut ? "text-muted" : ""}`}>
            {where ? `${where} · ` : ""}
            <span className={full ? "" : "font-medium"}>{count}</span>
          </span>
          {ruledOut && <span className="block text-sm font-semibold">{ruledOut}</span>}
          {mine && <span className="mt-0.5 block text-sm font-semibold text-brand dark:text-foreground">{mine}</span>}
        </span>
        {!ruledOut && (
          <span aria-hidden className="text-xl text-muted">
            ›
          </span>
        )}
      </button>
    </li>
  );
}

/** Jobs with no open spots fold to the bottom of the list (VS5), still readable and openable (L7). */
export function FullJobs({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group mt-1">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-1 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <svg aria-hidden viewBox="0 0 20 20" className="size-4 shrink-0 group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M8 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {label}
      </summary>
      <ul className="mt-1 space-y-2">{children}</ul>
    </details>
  );
}

/** "Just you · room for 6 more": the group's count, once someone's being added. */
export function GroupLine({ text }: { text: string }) {
  return (
    <p className="rounded-md bg-brand-soft px-3 py-2 text-sm font-semibold" aria-live="polite">
      {text}
    </p>
  );
}
