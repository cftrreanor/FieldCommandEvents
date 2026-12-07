"use client";

// Mobile foundation mock-ups: prototypes of the shared parts (throwaway; never imported by production code).
// Built from the real primitives (Button, Field, NumberInput, TimeField, Badge, CopyLink); the real shared parts
// come from the build spec in docs/design-specs/2026-12-06-mobile-foundation.md.

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { NumberInput } from "@/components/number-input";
import { TimeField } from "@/components/time-field";
import { DateField } from "@/components/date-field";
import { Badge, Button, Field, Input, Textarea } from "@/components/ui";

/** No-op wrapper (the real step bar and day bar read the page address, which a mock-up route can't fake). */
export function FakePath({ children }: { path: string; children: ReactNode }) {
  return <>{children}</>;
}

/**
 * A copy of the real step bar's markup (src/components/volunteer-steps.tsx) for step 2 of a draft, because the real
 * one finds the step it's on from the page address. Words and layout as the real one draws them.
 */
export function StepBarCopy({ count, note }: { count: string; note: string }) {
  const steps = [
    { label: "Details", status: "Done", strip: "h-1.5 bg-success", done: true },
    { label: "Jobs and shifts", status: `Now · ${note}`, strip: "h-2 bg-brand", now: true },
    { label: "Publish", status: "Not yet", strip: "h-1.5 border border-field-border bg-surface" },
  ];
  return (
    <nav aria-label="Event setup" className="mb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="text-sm">
          <span className="font-semibold">Step 2 of 3:</span> Jobs and shifts<span className="text-muted"> · {count}</span>
        </p>
        <a href="#" className="ml-auto inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4">
          Event settings
        </a>
      </div>
      <ol aria-hidden className="mt-2 flex gap-1 sm:hidden">
        {steps.map((s) => (
          <li key={s.label} className={`flex-1 rounded-full ${s.strip}`} />
        ))}
      </ol>
      <p className="mt-2 text-sm font-medium text-warning sm:hidden">
        <span aria-hidden>◆ </span>Now · {note}
      </p>
      <ol className="mt-2 hidden gap-x-3 gap-y-1 sm:grid sm:grid-cols-3">
        {steps.map((s) => (
          <li key={s.label} className="min-w-0">
            <span aria-hidden className={`block rounded-full ${s.strip}`} />
            {s.now ? (
              <span className="mt-1 flex min-h-11 items-center text-sm font-semibold">{s.label}</span>
            ) : (
              <a href="#" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
                {s.label}
              </a>
            )}
            <span className={`block text-xs leading-5 ${s.done ? "text-success" : s.now ? "font-medium text-warning" : "text-muted"}`}>
              {s.done && <span aria-hidden>✓ </span>}
              {s.now && <span aria-hidden>◆ </span>}
              {s.status}
            </span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Window, drawer variant: a bottom drawer under 820 px, a side drawer over the page from 820 px.
// ---------------------------------------------------------------------------------------------------------------

export function Window({
  open,
  title,
  onClose,
  children,
  actions,
  dirty = false,
  onDiscard,
  initialAsking = false,
  failed,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
  /** Something typed isn't saved: closing asks in the drawer's own foot instead of closing (nothing typed is lost). */
  dirty?: boolean;
  onDiscard?: () => void;
  /** Mock-up only: open on the "not saved, closing" question. */
  initialAsking?: boolean;
  /** A save that didn't go through: said in the foot, above the buttons. */
  failed?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const [asking, setAsking] = useState(initialAsking);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const tryClose = () => (dirty ? setAsking(true) : onClose());
  const closeRef = useRef(tryClose);
  useEffect(() => {
    closeRef.current = tryClose;
  });
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      heading.current?.focus();
      // The phone's back button closes the drawer, not the page.
      history.pushState({ drawer: id }, "");
    }
    if (!open && d.open) d.close();
    if (!open) return;
    const back = () => closeRef.current();
    addEventListener("popstate", back);
    // The keyboard shrinks the visible screen: the drawer fits what's left, so its fields and Save stay above it.
    const vv = window.visualViewport;
    const fit = () => d.style.setProperty("--vvh", `${vv?.height ?? innerHeight}px`);
    fit();
    vv?.addEventListener("resize", fit);
    return () => {
      removeEventListener("popstate", back);
      vv?.removeEventListener("resize", fit);
    };
  }, [open, id]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        tryClose();
      }}
      onClick={(e) => e.target === e.currentTarget && tryClose()}
      style={drag ? { transform: `translateY(${drag}px)` } : undefined}
      className="mock-drawer team-window mx-0 mt-auto mb-0 max-h-[calc(var(--vvh,100dvh)-0.75rem)] w-full max-w-none flex-col rounded-t-[24px] border border-border p-0 text-left text-foreground shadow-elevated open:flex min-[820px]:my-0 min-[820px]:mr-0 min-[820px]:ml-auto min-[820px]:h-[var(--vvh,100dvh)] min-[820px]:max-h-none min-[820px]:w-[28rem] min-[820px]:rounded-none min-[820px]:rounded-l-[24px]"
    >
      <div
        className="touch-none select-none px-5 pt-2 min-[820px]:pt-4"
        onPointerDown={(e) => {
          start.current = e.clientY;
        }}
        onPointerMove={(e) => start.current !== null && setDrag(Math.max(0, e.clientY - start.current))}
        onPointerUp={() => {
          if (drag > 80) tryClose();
          setDrag(0);
          start.current = null;
        }}
      >
        <div aria-hidden className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-field-border min-[820px]:hidden" />
        <div className="flex items-start justify-between gap-3">
          <h2 id={id} ref={heading} tabIndex={-1} className="py-2 text-lg leading-7 font-semibold outline-none [overflow-wrap:anywhere]">
            {title}
          </h2>
          <button type="button" onClick={tryClose} className="-mr-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md px-3 text-sm font-semibold text-brand hover:bg-brand-soft">
            Close
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-5">{children}</div>
      {(actions || asking) && (
        <div className="border-t border-border px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {asking ? (
            <div role="alert" className="space-y-2">
              <p className="text-sm font-semibold">Your changes to this shift aren&apos;t saved</p>
              <div className="flex flex-wrap gap-2 [&>*]:flex-1">
                <Button type="button" variant="secondary" onClick={() => setAsking(false)}>
                  Keep editing
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => {
                    setAsking(false);
                    onDiscard?.();
                    onClose();
                  }}
                >
                  Discard changes
                </Button>
              </div>
            </div>
          ) : (
            <>
              {failed && (
                <p role="alert" className="mb-2 text-sm font-semibold text-danger">
                  {failed}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 [&>button]:flex-1 min-[820px]:[&>button]:flex-none min-[820px]:justify-end">{actions}</div>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// −/+ stepper around NumberInput
// ---------------------------------------------------------------------------------------------------------------

export function Stepper({
  label,
  name,
  initial,
  min = 1,
  max = 999,
  floor,
  noun,
  hint,
  autoFocus,
}: {
  label: string;
  name: string;
  initial: number | "";
  min?: number;
  max?: number;
  /** People already signed up: it can't go lower than this (the database refuses it too). */
  floor?: number;
  /** What the number counts, for the buttons' names: "volunteers needed". */
  noun: string;
  hint?: string;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState<number | "">(initial);
  const [left, setLeft] = useState(false);
  const id = useId();
  const low = Math.max(min, floor ?? 0);
  const n = value === "" ? null : value;
  const atLow = n !== null && n <= low;
  const atHigh = n !== null && n >= max;
  const reason = atLow && floor && floor >= min ? `${floor} already signed up, so it can't go lower than ${floor}` : null;
  const empty = left && value === "";
  const btn = "inline-flex size-11 shrink-0 items-center justify-center rounded-md border-[1.5px] text-xl font-semibold leading-none";
  const on = "border-field-border bg-surface text-foreground hover:border-brand hover:bg-brand-soft";
  const off = "cursor-not-allowed border-field-border bg-background text-disabled";
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold" data-field-label>
        {label}
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Fewer ${noun}`}
          aria-disabled={atLow || n === null || undefined}
          aria-describedby={reason ? `${id}-why` : undefined}
          onClick={() => !atLow && n !== null && setValue(n - 1)}
          className={`${btn} ${atLow || n === null ? off : on}`}
        >
          <span aria-hidden>−</span>
        </button>
        <NumberInput
          id={id}
          name={name}
          value={value === "" ? "" : String(value)}
          maxLength={3}
          required
          autoFocus={autoFocus}
          aria-invalid={empty || undefined}
          aria-describedby={`${id}-hint ${empty ? `${id}-err` : ""}`}
          onChange={(e) => setValue(e.target.value === "" ? "" : Number(e.target.value))}
          onBlur={() => setLeft(true)}
          className="w-16! text-center tabular-nums"
        />
        <button
          type="button"
          aria-label={`More ${noun}`}
          aria-disabled={atHigh || undefined}
          onClick={() => !atHigh && setValue((n ?? low - 1) + 1)}
          className={`${btn} ${atHigh ? off : on}`}
        >
          <span aria-hidden>+</span>
        </button>
      </div>
      {empty && (
        <span id={`${id}-err`} className="text-sm font-semibold text-danger">
          Fill this in
        </span>
      )}
      {reason ? (
        <span id={`${id}-why`} className="text-sm text-muted">
          {reason}
        </span>
      ) : (
        hint && (
          <span id={`${id}-hint`} className="text-sm text-muted">
            {hint}
          </span>
        )
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Overview list with "Needs work"
// ---------------------------------------------------------------------------------------------------------------

export type OverviewRow = { id: string; name: string; line: string; needs: boolean; full: boolean; warn?: boolean; note?: string | null; href: string; current?: boolean };

export function OverviewList({
  rows,
  total,
  progress,
  initialFilter = "all",
  compact = false,
  label = "jobs",
}: {
  rows: OverviewRow[];
  total: ReactNode;
  progress?: number;
  initialFilter?: "all" | "needs";
  /** The column beside the open job (1024 px and up). */
  compact?: boolean;
  label?: string;
}) {
  const [filter, setFilter] = useState(initialFilter);
  const needs = rows.filter((r) => r.needs);
  const shown = filter === "needs" ? needs : rows;
  const seg = (active: boolean) =>
    `inline-flex min-h-11 flex-1 items-center justify-center rounded-md px-3 text-sm font-semibold ${active ? "bg-brand text-brand-foreground" : "text-foreground hover:bg-brand-soft"}`;
  return (
    <section aria-label={`All ${label}`} className={compact ? "" : "mt-4"}>
      <div className="text-sm">
        <p className="font-semibold tabular-nums">{total}</p>
        {progress !== undefined && (
          <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-background ring-1 ring-border">
            <div className="h-full bg-brand" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
      </div>
      <div role="group" aria-label="Show" className="mt-3 flex gap-1 rounded-lg border border-field-border bg-surface p-1">
        <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")} className={seg(filter === "all")}>
          All {label} · {rows.length}
        </button>
        <button type="button" aria-pressed={filter === "needs"} onClick={() => setFilter("needs")} className={seg(filter === "needs")}>
          Needs work · {needs.length}
        </button>
      </div>
      {shown.length === 0 ? (
        <p className="mt-3 rounded-lg border border-border bg-surface px-4 py-4 text-sm">
          <span aria-hidden className="text-success">✓ </span>Nothing needs work. Every job is full.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {shown.map((r) => (
            <li key={r.id}>
              <Link
                href={r.href}
                scroll={false}
                aria-current={r.current ? "page" : undefined}
                className={`flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-brand-soft ${r.current ? "bg-brand-soft shadow-[inset_4px_0_0_var(--color-brand)]" : ""}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold [overflow-wrap:anywhere]">{r.name}</span>
                  <span className={`block text-sm tabular-nums ${r.warn ? "font-medium text-warning" : r.full ? "text-success" : r.needs ? "font-medium text-foreground" : "text-muted"}`}>
                    {r.full && <span aria-hidden>✓ </span>}
                    {r.warn && <span aria-hidden>◆ </span>}
                    {r.line}
                  </span>
                  {r.note && <span className="block text-sm text-muted">{r.note}</span>}
                </span>
                <span aria-hidden className="text-xl text-muted">
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The short pinned bar
// ---------------------------------------------------------------------------------------------------------------

export type BarStatus = "idle" | "saving" | "saved" | "failed" | "unadded" | "todo";

export function ShortBar({
  status,
  next,
  todo,
  savedNote,
}: {
  status: BarStatus;
  next: { label: string; short?: string; href: string; ready: boolean };
  todo?: string;
  /** Step 1's first save: "Draft saved", with who sees it on wider screens. */
  savedNote?: string;
}) {
  return (
    <div
      data-setup-bar
      className="sticky bottom-0 z-10 -mx-4 mt-6 flex min-h-16 items-center gap-3 border-t-2 border-border bg-surface px-4 py-2.5 shadow-[0_-6px_16px_rgb(0_0_0/0.10)] sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-b-lg"
    >
      <p role="status" className="min-w-0 flex-1 text-sm leading-5">
        {status === "saved" ? (
          <span className="font-medium">
            <span aria-hidden className="text-success">
              ✓{" "}
            </span>
            {savedNote ? (
              <>
                Draft saved<span className="max-sm:hidden">{savedNote.replace("Draft saved", "")}</span>
              </>
            ) : (
              "Saved"
            )}
          </span>
        ) : status === "saving" ? (
          <span className="text-muted">Saving…</span>
        ) : status === "failed" ? (
          <span className="flex items-center gap-2 font-semibold text-danger">
            <span>
              <span aria-hidden>▲ </span>Not saved
            </span>
            <button type="button" className="inline-flex min-h-11 items-center rounded-md border-[1.5px] border-danger px-3">
              Retry
            </button>
          </span>
        ) : status === "unadded" ? (
          <span className="font-medium text-warning">
            <span aria-hidden>◆ </span>1 shift not added
          </span>
        ) : status === "todo" ? (
          <span className="font-medium text-warning">
            <span aria-hidden>◆ </span>Not saved yet<span className="max-sm:hidden"> · {todo}</span>
          </span>
        ) : (
          <span className="text-muted">Saves as you go</span>
        )}
      </p>
      <Link
        href={next.href}
        className={`inline-flex min-h-11 shrink-0 items-center rounded-md px-4 text-sm font-semibold ${next.ready ? "bg-brand text-brand-foreground hover:bg-brand-hover" : "border-[1.5px] border-field-border bg-surface"}`}
      >
        <span className="max-sm:hidden">{next.label}&nbsp;→</span>
        <span className="sm:hidden">{next.short ?? next.label}&nbsp;→</span>
      </Link>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The open job: its shifts, each edited in the drawer
// ---------------------------------------------------------------------------------------------------------------

export type ShiftRow = { id: string; time: string; title: string; filled: number; cap: number; start: string; end: string; adults?: boolean };

export function JobShifts({
  job,
  shifts,
  initialOpen = null,
  status,
  published,
  coordinator,
  signedUp,
  backHref,
  focusField,
  drawerState,
}: {
  job: string;
  shifts: ShiftRow[];
  initialOpen?: string | null;
  status: { line: string; warn: boolean };
  published: boolean;
  coordinator: string | null;
  signedUp: number;
  backHref?: string;
  focusField?: "capacity" | "title";
  /** Mock-up states: typed changes then a close attempt, or a save that didn't go through. */
  drawerState?: "unsaved" | "failed";
}) {
  const [open, setOpen] = useState<string | null>(initialOpen);
  const [dirty, setDirty] = useState(Boolean(drawerState));
  // What the person typed in those states (kept, never lost).
  const typed = drawerState ? { title: "Evening parking crew", cap: 8 } : null;
  const shift = shifts.find((s) => s.id === open);
  return (
    <div>
      {backHref && (
        <Link href={backHref} scroll={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 lg:hidden">
          ← All jobs
        </Link>
      )}
      <div className="rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className="text-xl font-semibold">{job}</h2>
          <p className={`text-sm tabular-nums ${status.warn ? "font-medium text-warning" : "font-medium"}`}>
            {status.warn && <span aria-hidden>◆ </span>}
            {status.line}
          </p>
        </div>
        <p className="mt-1 text-sm text-muted">{coordinator ? `Coordinator: ${coordinator}` : "No Coordinator yet"} · Adults only (18+)</p>
        <h3 className="mt-5 text-sm font-semibold">Shifts</h3>
        <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
          {shifts.map((s) => {
            const editing = s.id === open;
            return (
              <li key={s.id} className={`flex items-center gap-3 px-3 py-2 ${editing ? "relative z-[1] bg-brand-soft ring-2 ring-brand" : ""}`}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold tabular-nums">{s.time}</p>
                  <p className="text-sm text-muted">
                    {s.title} · <span className="tabular-nums">{s.filled} of {s.cap} filled</span>
                  </p>
                  {editing && <p className="text-sm font-semibold text-brand min-[820px]:block hidden">Editing</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(s.id)}
                  aria-label={`Edit shift ${s.time}`}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand"
                >
                  Edit
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4">
          + Add shifts
        </button>
        <details className="mt-3 rounded-lg border border-border">
          <summary className="flex min-h-11 cursor-pointer list-none items-center px-3 text-sm font-semibold">More options: Coordinators, instructions, and age rules</summary>
        </details>
        <div className="mt-6 border-t border-border pt-4">
          {signedUp > 0 ? (
            <>
              <button type="button" aria-disabled="true" aria-describedby="job-locked" className="inline-flex min-h-11 cursor-not-allowed items-center text-sm font-semibold text-disabled">
                Delete job…
              </button>
              <p id="job-locked" className="text-sm text-muted">
                {signedUp} people have signed up for this job, so it can&apos;t be deleted
              </p>
            </>
          ) : (
            <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold text-danger underline-offset-4 hover:underline">
              Delete job…
            </button>
          )}
        </div>
      </div>
      <Window
        open={Boolean(shift)}
        title={shift ? `Edit shift: ${shift.time}` : "Edit shift"}
        onClose={() => {
          setOpen(null);
          setDirty(false);
        }}
        dirty={dirty}
        initialAsking={drawerState === "unsaved"}
        failed={
          drawerState === "failed" ? (
            <>
              <span aria-hidden>▲ </span>Not saved. Check your connection, then select Retry. Your changes are kept here.
            </>
          ) : undefined
        }
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => setOpen(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => setOpen(null)}>
              {drawerState === "failed" ? "Retry" : "Save shift"}
            </Button>
          </>
        }
      >
        {shift && (
          <form className="grid gap-4" onInput={() => setDirty(true)}>
            <Field label="Title">
              <Input name="title" defaultValue={typed?.title ?? shift.title} autoFocus={focusField === "title"} enterKeyHint="next" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start time">
                <TimeField name="start" defaultValue={shift.start} />
              </Field>
              <Field label="End time">
                <TimeField name="end" defaultValue={shift.end} after={shift.start} />
              </Field>
            </div>
            <Stepper
              label="Volunteers needed"
              name="capacity"
              noun="volunteers needed"
              initial={typed?.cap ?? shift.cap}
              floor={shift.filled}
              autoFocus={focusField === "capacity"}
              hint={published ? "People already signed up get an email if the time changes" : undefined}
            />
            <Field label="Duties" hint="Optional">
              <Textarea name="duties" rows={2} defaultValue="Wave cars into the north lot; keep the fire lane clear." />
            </Field>
          </form>
        )}
      </Window>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The compact published card, and its "Share and more" drawer
// ---------------------------------------------------------------------------------------------------------------

const CARD: Record<"open" | "later" | "closed", { badge: string; tone: "live" | "neutral"; line: string }> = {
  open: { badge: "Sign-up open", tone: "live", line: "Changes reach volunteers right away" },
  later: { badge: "Sign-up opens Mon, Jan 4", tone: "neutral", line: "Volunteers can see the shifts, not sign up yet" },
  closed: { badge: "Sign-up closed", tone: "neutral", line: "Everyone signed up keeps their spot" },
};

export function PublishedCard({ url, initialOpen = false, state = "open" }: { url: string; initialOpen?: boolean; state?: "open" | "later" | "closed" }) {
  const [open, setOpen] = useState(initialOpen);
  const c = CARD[state];
  return (
    <div className="mt-4 rounded-lg border border-border bg-surface px-4 py-3 shadow-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <Badge tone={c.tone}>{c.badge}</Badge>
          <span>{c.line}</span>
        </p>
        <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
          <CopyButton />
          <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand">
            Share and more
          </button>
        </div>
      </div>
      <Window open={open} title="Share and more" onClose={() => setOpen(false)}>
        <div className="space-y-5 text-sm">
          <div>
            <p className="font-semibold">Sign-up link</p>
            <p className="mt-1 break-all text-muted">{url}</p>
            <div className="mt-2 flex gap-2 [&>*]:flex-1">
              <CopyButton />
              <a href="#" className="inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-4 font-semibold hover:border-brand">
                Preview page
              </a>
            </div>
          </div>
          <div>
            <p className="font-semibold">QR code</p>
            <div className="mt-2 flex items-center gap-4">
              <FakeQr />
              <a href="#" className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4">
                Download QR code
              </a>
            </div>
          </div>
          <div>
            <p className="font-semibold">On the day</p>
            <ul className="mt-1 divide-y divide-border rounded-lg border border-border">
              <li>
                <a href="#" className="flex min-h-12 items-center justify-between px-3 font-medium">
                  Volunteer check-in <span aria-hidden>›</span>
                </a>
              </li>
              <li>
                <a href="#" className="flex min-h-12 items-center justify-between px-3 font-medium">
                  Print volunteer badges <span aria-hidden>›</span>
                </a>
              </li>
            </ul>
          </div>
          {state === "open" ? (
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="font-semibold">Stop new sign-ups</p>
              <p className="mt-1 text-muted">Everyone already signed up keeps their spot. You can open it again.</p>
              <button type="button" className="mt-2 inline-flex min-h-11 items-center rounded-md border border-danger px-4 font-semibold text-danger hover:bg-danger/5">
                Close volunteer sign-up…
              </button>
            </div>
          ) : state === "later" ? (
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="font-semibold">Sign-up opens Mon, Jan 4</p>
              <p className="mt-1 text-muted">It opens by itself that day, in the event&apos;s time zone. Until then the sign-up page shows the shifts and when to come back.</p>
              <div className="mt-2 grid gap-3">
                <Field label="Sign-up opens">
                  <DateField name="opens" defaultValue="2027-01-04" />
                </Field>
                <button type="button" className="inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-4 font-semibold hover:border-brand">
                  Open sign-up now
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="font-semibold">Sign-up is closed</p>
              <p className="mt-1 text-muted">Nobody new can sign up. Everyone already signed up keeps their spot.</p>
              <button type="button" className="mt-2 inline-flex min-h-11 items-center rounded-md bg-brand px-4 font-semibold text-brand-foreground hover:bg-brand-hover">
                Open volunteer sign-up
              </button>
            </div>
          )}
        </div>
      </Window>
    </div>
  );
}

function CopyButton() {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => setDone(true)} className="inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand">
      {done ? "✓ Copied" : "Copy link"}
    </button>
  );
}

/** A stand-in QR picture (the real card uses the event's code). */
function FakeQr() {
  const cells = Array.from({ length: 121 }, (_, i) => ((i * 37) % 7 < 3 || i % 11 === 0 || Math.floor(i / 11) === 0 ? 1 : 0));
  return (
    <div role="img" aria-label="QR code for the sign-up link" className="grid size-24 grid-cols-[repeat(11,1fr)] rounded-md border border-border bg-white p-1.5">
      {cells.map((c, i) => (
        <span key={i} className={c ? "bg-black" : ""} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Step 1, saving from the start
// ---------------------------------------------------------------------------------------------------------------

export function StepOneForm({ saved }: { saved: boolean }) {
  return (
    <form className="grid gap-4">
      <Field label="Event name">
        <Input name="name" required defaultValue={saved ? "Fall Festival 2027" : ""} enterKeyHint="next" autoComplete="off" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date">
          <DateField name="date" required defaultValue={saved ? "2027-10-16" : ""} />
        </Field>
        <Field label="Time zone">
          <Input name="tz" defaultValue="Central time (Melissa, TX)" />
        </Field>
      </div>
      <Field label="Place" hint="Where volunteers report. You can add a map later">
        <Input name="place" required placeholder="School or address" />
      </Field>
    </form>
  );
}
