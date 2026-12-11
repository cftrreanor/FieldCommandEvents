"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { NumberInput } from "@/components/number-input";
import { ideasHidden, rememberIdeas } from "@/lib/volunteer-setup";

// Shared pieces of the phone-first setup steps (volunteer setup, round 2): the buttons, the −/+ stepper, picked
// choices that read as picked in light and dark (a solid fill and a ✓), the folded "Need ideas?", a "just happened"
// note with Undo, and the short pinned bar with one Next.

export const FILLED = "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover";
export const OUTLINE =
  "inline-flex min-h-11 items-center justify-center rounded-md border-[1.5px] border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";
export const DANGER_OUTLINE =
  "inline-flex min-h-11 items-center justify-center rounded-md border-[1.5px] border-danger bg-surface px-4 text-sm font-semibold text-danger";
export const DANGER_FILLED = "inline-flex min-h-11 items-center justify-center rounded-md bg-danger px-4 text-sm font-semibold text-danger-foreground";
/** Can't be used yet: solid and muted, still focusable, with the reason beside it (L33). */
export const OFF = "inline-flex min-h-11 cursor-not-allowed items-center justify-center rounded-md border-[1.5px] border-field-border bg-background px-4 text-sm font-semibold text-disabled";
export const LINK = "font-medium text-brand underline underline-offset-4 dark:text-foreground";

/** −/+ around a type-in number box (mobile standards #1). Empty until someone picks (L22). */
export function Stepper({
  label,
  value,
  onChange,
  min = 1,
  max = 500,
  noun,
  hint,
  autoFocus,
  error,
  srLabel = false,
}: {
  label: string;
  value: number | null;
  onChange: (n: number | null) => void;
  min?: number;
  max?: number;
  /** What the buttons change, for their names ("Fewer volunteers per shift"). */
  noun: string;
  hint?: ReactNode;
  autoFocus?: boolean;
  error?: string | null;
  /** The label is for screen readers only (a list row whose name is beside it). */
  srLabel?: boolean;
}) {
  const id = useId();
  const atLow = value === null || value <= min;
  const atHigh = value !== null && value >= max;
  const btn = "inline-flex size-11 shrink-0 items-center justify-center rounded-md border-[1.5px] text-xl leading-none font-semibold";
  const on = "border-field-border bg-surface text-foreground hover:border-brand hover:bg-brand-soft";
  const off = "cursor-not-allowed border-field-border bg-background text-disabled";
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={srLabel ? "sr-only" : "text-sm font-semibold"}>
        {label}
      </label>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Fewer ${noun}`} aria-disabled={atLow || undefined} onClick={() => !atLow && onChange(value! - 1)} className={`${btn} ${atLow ? off : on}`}>
          <span aria-hidden>−</span>
        </button>
        <NumberInput
          id={id}
          value={value === null ? "" : String(value)}
          maxLength={3}
          autoFocus={autoFocus}
          enterKeyHint="done"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          className="w-16! text-center tabular-nums"
        />
        <button type="button" aria-label={`More ${noun}`} aria-disabled={atHigh || undefined} onClick={() => !atHigh && onChange(value === null ? min : value + 1)} className={`${btn} ${atHigh ? off : on}`}>
          <span aria-hidden>+</span>
        </button>
      </div>
      {hint && <span className="text-sm text-muted">{hint}</span>}
      {error && (
        <span id={`${id}-error`} className="text-sm font-semibold text-danger">
          {error}
        </span>
      )}
    </div>
  );
}

/** A row of choices; the picked one is a solid fill with a ✓, in light and dark (finding 16). None picked to start. */
export function Segments({ label, items, value, onChange }: { label: string; items: { value: string; label: string }[]; value: string | null; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{label}</legend>
      <div
        role="group"
        aria-label={label}
        className="mt-1.5 grid gap-1 rounded-lg border border-field-border bg-surface p-1"
        style={{ gridTemplateColumns: `repeat(${Math.min(items.length, 4)}, minmax(0, 1fr))` }}
      >
        {items.map((it) => (
          <button
            key={it.value}
            type="button"
            aria-pressed={it.value === value}
            onClick={() => onChange(it.value)}
            className={`inline-flex min-h-11 items-center justify-center rounded-md px-1 text-center text-sm font-semibold ${it.value === value ? "bg-foreground text-background" : "text-foreground hover:bg-brand-soft"}`}
          >
            {it.value === value && <span aria-hidden>✓&nbsp;</span>}
            {it.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Whole-row radio choices (44 px or taller), one picked or none; the picked one can open more under it. */
export function ChoiceRows<T extends string>({
  name,
  legend,
  items,
  value,
  onChange,
  children,
}: {
  name: string;
  legend: ReactNode;
  items: { value: T; label: ReactNode; sub?: ReactNode }[];
  value: T | null;
  onChange: (v: T) => void;
  children?: (v: T) => ReactNode;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className="mt-2 space-y-2">
        {items.map((o) => (
          <div key={o.value}>
            <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${value === o.value ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-field-border"}`}>
              <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} className="team-radio size-5 shrink-0" />
              <span className="text-sm">
                <span className="block font-semibold">{o.label}</span>
                {o.sub && <span className="block text-muted">{o.sub}</span>}
              </span>
            </label>
            {value === o.value && children?.(o.value)}
          </div>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * "Need ideas?" (owner row 11): starts closed, nothing in it is picked, and "Hide ideas" keeps it hidden on this
 * device (localStorage, read and written in try/catch: a blocked store just shows it closed).
 */
export function Ideas({ storageKey, lead, items, chip }: { storageKey: string; lead: string; items: string[]; chip: (s: string) => ReactNode }) {
  const id = useId();
  const [state, setState] = useState<"closed" | "open" | "hidden">("closed");
  useEffect(() => {
    const store = (() => {
      try {
        return window.localStorage;
      } catch {
        return null;
      }
    })();
    // Read once on the client (the server can't know), so the first paint matches the server's.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ideasHidden(store, storageKey)) setState("hidden");
  }, [storageKey]);
  const remember = (hidden: boolean) => {
    try {
      rememberIdeas(window.localStorage, storageKey, hidden);
    } catch {
      // No storage here: it just isn't remembered.
    }
  };
  const quiet = "inline-flex min-h-11 items-center justify-self-start text-left text-sm font-semibold text-muted underline underline-offset-4 hover:text-foreground";
  if (state === "hidden")
    return (
      <button
        type="button"
        onClick={() => {
          remember(false);
          setState("open");
        }}
        className={quiet}
      >
        Show ideas
      </button>
    );
  return (
    <div>
      <button type="button" aria-expanded={state === "open"} aria-controls={id} onClick={() => setState(state === "open" ? "closed" : "open")} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-foreground">
        <span aria-hidden className={`inline-block text-muted transition-transform ${state === "open" ? "rotate-90" : ""}`}>
          ▸
        </span>
        Need ideas?
      </button>
      {state === "open" && (
        <div id={id} className="rounded-md border border-border bg-background p-3">
          <p className="text-sm text-muted">{lead}</p>
          <div className="mt-1.5 flex flex-wrap gap-2">{items.map(chip)}</div>
          <button
            type="button"
            onClick={() => {
              remember(true);
              setState("hidden");
            }}
            className={`${quiet} mt-1`}
          >
            Hide ideas
          </button>
        </div>
      )}
    </div>
  );
}

/** A chip that fills a box: 44 px, a solid fill and ✓ once it's the one in the box. */
export function Chip({ label, picked, onPick }: { label: string; picked: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onPick}
      className={`inline-flex min-h-11 items-center rounded-md border-[1.5px] px-3 text-sm font-semibold ${picked ? "border-foreground bg-foreground text-background" : "border-field-border bg-surface hover:border-brand"}`}
    >
      {picked && <span aria-hidden>✓&nbsp;</span>}
      {label}
    </button>
  );
}

/** Something that just happened ("✓ Saved Ticket table · 3 shifts, 6 spots"), with Undo when it can be undone. */
export function DoneNote({
  children,
  onUndo,
  undoing = false,
  onDismiss,
  className = "",
}: {
  children: ReactNode;
  onUndo?: () => void;
  undoing?: boolean;
  /** A note that stays until it's dismissed (a change that emailed people). */
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <div role="status" className={`flex items-center justify-between gap-3 rounded-lg border border-success/40 bg-success/10 px-4 py-1.5 text-sm ${className}`}>
      <span className="py-1.5">
        <span aria-hidden className="text-success">
          ✓{" "}
        </span>
        {children}
      </span>
      {onUndo && (
        <button type="button" onClick={onUndo} disabled={undoing} className="-mr-2 inline-flex min-h-11 shrink-0 items-center px-2 font-semibold text-brand underline underline-offset-4 disabled:opacity-60 dark:text-foreground">
          {undoing ? "Undoing…" : "Undo"}
        </button>
      )}
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="-mr-2 inline-flex min-h-11 shrink-0 items-center px-2 font-semibold text-brand underline underline-offset-4 dark:text-foreground">
          Dismiss
        </button>
      )}
    </div>
  );
}

/** What the pinned bar says on the left. */
export type BarStatus =
  | { kind: "idle" }
  | { kind: "saving" }
  /** `line`: what else happened ("Saved · Emailing 6 volunteers about the change"), said in place of "Saved". */
  | { kind: "saved"; line?: string }
  | { kind: "draft-saved" }
  | { kind: "todo"; line: string }
  | { kind: "unadded"; line: string; next: string }
  | { kind: "offline" }
  | { kind: "failed"; retry?: () => void; message?: string }
  /** Publish: ready ("Ready to publish", "You can publish now"). */
  | { kind: "ready"; line: string }
  /** Publish can't go yet: "◆ Not ready to publish yet" (warn) or "Can't publish yet", with a second line. */
  | { kind: "held"; head: string; sub: string; warn?: boolean };

/**
 * The short pinned bar of every setup step: whether it's saved on the left, one "Next: … →" on the right. Next is
 * filled, except while the page's own job has the filled button (`quiet`: text waiting to be added, a job with no
 * shifts). Offline puts its words above a full-width Next on phones. It sits at the foot of the screen on short pages.
 */
export function SetupBar({
  status,
  next,
  quiet = false,
  onNext,
  nextBusy = false,
  action,
  stack,
  link,
}: {
  status: BarStatus;
  next?: { href: string; label: string };
  quiet?: boolean;
  /** Next does something first (adds typed jobs), then goes on. */
  onNext?: () => void;
  nextBusy?: boolean;
  /** In place of Next. */
  action?: ReactNode;
  /**
   * Conferences and Meetings (spec 2026-12-10, 4.1, R10, R15): under 640 px the words get their own full-width line
   * ("head · second line") with the buttons below. "lines": only when the status has a second line; "always": two
   * buttons. Other kinds leave it off and look as before.
   */
  stack?: "lines" | "always";
  /** A 44 px link under the words, outside the status (R17 "Go to the first one"). */
  link?: { label: string; onClick: () => void };
}) {
  // Two-line statuses keep their parts, so a stacked bar can join them on one line on phones.
  let lines: { head: ReactNode; sub: ReactNode } | null = null;
  const two = (a: ReactNode, b: ReactNode) => {
    lines = { head: a, sub: b };
    return (
      <>
        <span className="block font-medium">{a}</span>
        {/* While typing, the bar is one line: the second line steps aside (keyboard spec, rule 4f). */}
        <span className="kb-hide block text-muted">{b}</span>
      </>
    );
  };
  const amber = (t: ReactNode) => (
    <span className="text-warning">
      <span aria-hidden>◆ </span>
      {t}
    </span>
  );
  const words =
    status.kind === "saving" ? (
      <span className="text-muted">Saving…</span>
    ) : status.kind === "saved" ? (
      <span className="font-medium">
        <span aria-hidden className="text-success">
          ✓{" "}
        </span>
        {status.line ?? "Saved"}
      </span>
    ) : status.kind === "draft-saved" ? (
      two(
        <>
          <span aria-hidden className="text-success">
            ✓{" "}
          </span>
          Draft saved
        </>,
        "Only your team sees it",
      )
    ) : status.kind === "todo" ? (
      two(amber("Not saved yet"), status.line)
    ) : status.kind === "unadded" ? (
      two(amber(status.line), status.next)
    ) : status.kind === "offline" ? (
      two(amber("Offline"), "Your changes are on this page only. Keep it open and they save when you're back online")
    ) : status.kind === "ready" ? (
      <span className="font-medium">{status.line}</span>
    ) : status.kind === "held" ? (
      two(status.warn ? amber(status.head) : status.head, status.sub)
    ) : status.kind === "failed" ? (
      <span className="flex flex-wrap items-center gap-x-2 font-semibold text-danger">
        <span>
          <span aria-hidden>▲ </span>
          {status.message ?? "Couldn't save. Your changes are still here."}
        </span>
        {status.retry && (
          <button type="button" onClick={status.retry} className="inline-flex min-h-11 items-center rounded-md border-[1.5px] border-danger px-3">
            Try again
          </button>
        )}
      </span>
    ) : null;
  const wide = status.kind === "offline";
  const nextClass = `${quiet ? OUTLINE : FILLED} shrink-0 ${wide ? "max-sm:w-full" : ""}`;
  const nextWords = next && (
    <>
      Next: {next.label}&nbsp;<span aria-hidden>→</span>
    </>
  );
  const parts = lines as { head: ReactNode; sub: ReactNode } | null;
  const stacked = stack === "always" || (stack === "lines" && Boolean(parts?.sub));
  const linkEl = link && (
    <button type="button" onClick={link.onClick} className="inline-flex min-h-11 items-center text-left text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground">
      {link.label}
    </button>
  );
  return (
    <div data-step-bar className="sticky bottom-[var(--pin-bottom,0px)] z-10 -mx-4 mt-auto border-t border-field-border bg-surface px-4 py-2.5 sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-lg lg:border print:hidden">
      <div className={stacked ? "flex flex-col gap-2 sm:min-h-11 sm:flex-row sm:items-center sm:gap-3" : `flex min-h-11 gap-3 ${wide ? "flex-col sm:flex-row sm:items-center" : "items-center"}`}>
        {stacked || link ? (
          <div className="min-w-0 flex-1 text-sm leading-5">
            {/* role="status" on the words only (4.1). */}
            <div role="status">
              {stacked && parts ? (
                <>
                  {/* Phones: one line of words, "head · second line"; the second part steps aside for the keyboard. */}
                  <span className="sm:hidden">
                    <span className="font-medium">{parts.head}</span>
                    {parts.sub && <span className="kb-hide text-muted"> · {parts.sub}</span>}
                  </span>
                  <span className="hidden font-medium sm:block">{parts.head}</span>
                  {parts.sub && <span className="kb-hide hidden text-muted sm:block">{parts.sub}</span>}
                </>
              ) : (
                words
              )}
            </div>
            {linkEl}
          </div>
        ) : (
          <div role="status" className="min-w-0 flex-1 text-sm leading-5">
            {words}
          </div>
        )}
        {action && stacked ? (
          // Phones: the action takes the full row, a form-wrapped button too (ActionButton puts it in a <form>).
          <div className="flex [&>*]:flex-1 sm:[&>*]:flex-none [&_form]:w-full [&_form_button]:w-full sm:[&_form]:w-auto sm:[&_form_button]:w-auto">{action}</div>
        ) : action ??
          (next &&
            (onNext ? (
              <button type="button" onClick={onNext} disabled={nextBusy} className={`${nextClass} disabled:opacity-70`}>
                {nextBusy ? "Adding…" : nextWords}
              </button>
            ) : (
              <Link href={next.href} className={nextClass}>
                {nextWords}
              </Link>
            )))}
      </div>
    </div>
  );
}

/** Whether the browser says it's online, kept up to date (true on the server and before it's known). */
export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
