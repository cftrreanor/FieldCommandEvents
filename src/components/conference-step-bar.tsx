"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useStepStatus } from "@/components/step-status";
import { usePendingCounts } from "@/components/pending-edits";
import { meetingStepStates, SETUP_STEPS, type MeetingStepState, type SetupStepFacts } from "@/lib/setup-steps";

/**
 * The step bar for parent-teacher conferences, Meetings, and visitor check-in events (spec 2026-12-10-setup-shared-fixes.md, section 3):
 * plain "Not yet" until a step is reached, navy "Now" for the step you're on, a shape for each state on the phone strip,
 * and a header that names the step only. The step's own status is the pinned bar's; the lists read it (step-status).
 */
export function ConferenceStepBar({
  eventId,
  facts,
  preview = false,
  detailsLabel,
  kind = "meeting",
}: {
  eventId: string;
  facts: SetupStepFacts;
  /** The new-event form, before the event exists: step 1 is "Now", the rest "Not yet", and none are links yet. */
  preview?: boolean;
  kind?: "meeting" | "visitor";
  /** Step 1 is named as its page title ("Event details", "Conference details"). */
  detailsLabel?: string;
}) {
  const pathname = usePathname();
  const pending = usePendingCounts();
  const barSays = useStepStatus();
  const unsaved = pending.failed + pending.incomplete + pending.unadded > 0;
  const base = `/dashboard/events/${eventId}`;
  const steps = SETUP_STEPS[kind].filter((s) => !facts.skip?.includes(s.key)).map((s) => (s.key === "details" && detailsLabel ? { ...s, label: detailsLabel } : s));
  // Event settings (Details with ?section=) is a settings page, not the Details step.
  const query = useSearchParams();
  const settings = query.has("section") || query.has("step");
  const here = preview ? 0 : settings ? -1 : steps.findIndex((s) => pathname === `${base}${s.path}`);
  const [all, setAll] = useState(false);
  if (here < 0) return null;
  const last = steps.length - 1;
  const states = meetingStepStates(steps, here, facts, preview);
  type Step = (typeof steps)[number];
  const state = (i: number): MeetingStepState => states[i].state;
  // The step you're on: the pinned bar's own words (one source, so the two never disagree; C3).
  const ownWords = () => {
    if (preview) return null;
    if (barSays) return barSays;
    if (unsaved) return pending.line ?? "Not saved";
    if (pending.saving > 0) return "Saving…";
    const { done, note } = states[here];
    if (!done && !steps[here].optional && here < last && note) return note;
    return done && here < last ? "Done" : null;
  };
  const words = (s: Step, i: number) => {
    const st = state(i);
    if (st === "now") {
      const w = ownWords();
      return w ? `Now · ${w}` : "Now";
    }
    if (st === "done") return "Done";
    if (st === "needs") return states[i].note ?? "Needs work";
    if (st === "optional") return states[i].note ?? "Optional";
    return "Not yet";
  };
  const tone = (i: number) =>
    ({
      now: "font-semibold text-brand dark:text-foreground",
      done: "text-success",
      needs: "font-medium text-warning",
      optional: "text-muted",
      "not-yet": "text-muted",
    })[state(i)];
  const mark = (i: number) => (state(i) === "done" ? "✓ " : state(i) === "needs" ? "◆ " : "");
  // A shape for each state, not color alone (3.3): taller navy for now, ✓ cap for done, striped with a ◆ cap for needs
  // work, an outline for not yet, dashed for optional.
  const strip = (i: number) =>
    ({
      now: "h-3 bg-brand dark:bg-foreground",
      done: "h-1.5 bg-success",
      needs: "h-1.5 bg-warning bg-[repeating-linear-gradient(135deg,transparent_0_4px,rgba(255,255,255,.55)_4px_7px)]",
      optional: "h-1.5 border-[1.5px] border-dashed border-muted bg-surface",
      "not-yet": "h-1.5 border-[1.5px] border-field-border bg-surface",
    })[state(i)];
  const cap = (i: number) =>
    state(i) === "done" ? (
      <span aria-hidden className="absolute left-0 top-1/2 flex size-4 -translate-y-1/2 items-center justify-center rounded-full bg-success text-[10px] font-bold text-white ring-2 ring-background">
        ✓
      </span>
    ) : state(i) === "needs" ? (
      <span aria-hidden className="absolute left-0 top-1/2 flex size-4 -translate-y-1/2 items-center justify-center rounded-full bg-background text-[13px] leading-none text-warning">
        ◆
      </span>
    ) : null;
  const doneCount = states.filter((s) => s.done).length;
  // Other reached steps that still need something, each a link; on Publish its card lists them (3.4).
  const phoneLine = here === last ? [] : steps.filter((_, i) => state(i) === "needs");
  const href = (s: Step) => `${base}${s.path}`;
  // Team, emails, and the description are in Event settings: in reach from every step, Publish included (3.2).
  const settingsLink = (className: string) =>
    preview ? null : (
      <Link href={`${base}/edit?section=details`} className={`${className} min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4 dark:text-foreground`}>
        Event settings
      </Link>
    );
  return (
    <nav aria-label="Event setup" className="pb-px lg:mb-5 lg:pb-0 print:hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        {/* The header names the step and its place, nothing more (3.2). */}
        <p className="text-sm">
          <span className="font-semibold">
            Step {here + 1} of {steps.length}:
          </span>{" "}
          {steps[here].label}
          <span className="sr-only">
            . {doneCount} of {steps.length} done.
          </span>
        </p>
        {settingsLink("ml-auto hidden lg:inline-flex")}
      </div>
      {/* Under 1024 px: the strip's parts are the links (each 44 px tall), named with their status for screen readers. */}
      <div className="lg:hidden">
        {/* "See all steps" and "Event settings" share one row, right under the step's name (owner, 2026-12-14). */}
        <div className="flex items-center justify-between gap-3">
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand dark:text-foreground">
            <span aria-hidden className={`inline-block transition-transform ${all ? "rotate-90" : ""}`}>
              ›
            </span>
            {all ? "Hide steps" : "See all steps"}
          </button>
          {settingsLink("inline-flex")}
        </div>
        <ol className="flex gap-1">
          {steps.map((s, i) => (
            <li key={s.key} className="flex-1">
              {preview || i === here ? (
                <span aria-current={i === here ? "step" : undefined} className="flex min-h-11 items-center">
                  <span className="sr-only">{`${s.label}: ${words(s, i)}`}</span>
                  <span aria-hidden className={`block w-full rounded-sm ${strip(i)}`} />
                </span>
              ) : (
                <Link href={href(s)} aria-label={`${s.label}: ${words(s, i)}`} className="relative flex min-h-11 items-center">
                  {cap(i)}
                  <span aria-hidden className={`block w-full rounded-sm ${strip(i)}`} />
                </Link>
              )}
            </li>
          ))}
        </ol>
        {phoneLine.length > 0 && (
          <p className="mt-1 text-sm font-medium text-warning">
            <span aria-hidden>◆ </span>Needs work:{" "}
            {phoneLine.map((s, n) => {
              const note = states[steps.indexOf(s)].note;
              return (
                <span key={s.key}>
                  {n > 0 && ", "}
                  <Link href={href(s)} className="py-3 underline underline-offset-4">
                    {s.label}
                  </Link>
                  {note && <span> · {note}</span>}
                </span>
              );
            })}
          </p>
        )}
        {all && (
          <ol className="divide-y divide-border rounded-lg border border-border bg-surface">
            {steps.map((s, i) => {
              const now = i === here;
              const inner = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className={`block ${now ? "font-semibold" : "font-medium"}`}>
                      {i + 1}. {s.label}
                    </span>
                    <span className={`block text-sm ${tone(i)}`}>
                      <span aria-hidden>{mark(i)}</span>
                      {words(s, i)}
                    </span>
                  </span>
                  {!now && !preview && (
                    <span aria-hidden className="text-xl text-muted">
                      ›
                    </span>
                  )}
                </>
              );
              return (
                <li key={s.key}>
                  {now || preview ? (
                    <span
                      aria-current={now ? "step" : undefined}
                      className={`flex min-h-14 items-center gap-3 px-4 py-2 text-sm ${now ? "bg-brand-soft shadow-[inset_4px_0_0_var(--color-brand)]" : ""}`}
                    >
                      {inner}
                    </span>
                  ) : (
                    <Link href={href(s)} className="flex min-h-14 items-center gap-3 px-4 py-2 text-sm hover:bg-brand-soft">
                      {inner}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
      <ol className={`mt-2 hidden gap-x-3 gap-y-1 lg:grid ${steps.length === 5 ? "lg:grid-cols-5" : steps.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {steps.map((s, i) => {
          const now = i === here;
          return (
            <li key={s.key} className="min-w-0">
              {/* Every strip sits in the same 12 px band, so the labels share one baseline (polish, 31-1440). */}
              <span aria-hidden className="flex h-3 items-center">
                <span className={`block w-full rounded-full ${strip(i)}`} />
              </span>
              {now || preview ? (
                <span aria-current={now ? "step" : undefined} className={`mt-1 flex min-h-11 items-center text-sm ${now ? "font-semibold" : "font-medium text-muted"}`}>
                  {s.label}
                </span>
              ) : (
                <Link href={href(s)} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 [text-wrap:balance] hover:text-brand">
                  {s.label}
                </Link>
              )}
              <span className={`block text-sm leading-5 [text-wrap:balance] ${tone(i)}`}>
                <span aria-hidden>{mark(i)}</span>
                {words(s, i)}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
