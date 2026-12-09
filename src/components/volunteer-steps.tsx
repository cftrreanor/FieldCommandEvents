"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { markCopyStep } from "@/app/dashboard/duplicate-actions";
import { useStepStatus } from "@/components/step-status";
import { usePendingCounts } from "@/components/pending-edits";
import { listAnd } from "@/lib/duplicate-words";
import { useNeedsNow } from "@/components/needs-store";
import { SETUP_STEPS as STEPS, volunteerSkips, type SetupStepFacts, type StepsKind } from "@/lib/setup-steps";
import { MainSetupSteps } from "@/components/setup-steps-main";

type StepsProps = {
  eventId: string;
  kind: StepsKind;
  facts: SetupStepFacts;
  /** The new-event form, before the event exists: step 1 is "Now", the rest "Not yet", and none are links yet. */
  preview?: boolean;
  /**
   * Parent-teacher conferences use this step bar too (spec 2026-12-08-conference-setup.md, section 3), with the step's
   * own status beside its name ("Step 2 of 4: Meeting times · Saving…"): one save status for both bars (K2).
   */
  conference?: boolean;
};

/** Volunteer events get the redesigned step bar; every other kind keeps main's (owner decision 46). */
export function SetupSteps(props: StepsProps) {
  return props.kind === "volunteer" || props.conference ? <VolunteerSetupSteps {...props} /> : <MainSetupSteps {...props} />;
}

/**
 * An event before it's published: its steps along the top (Details, its middle step, a band contest's
 * optional Volunteers, the optional Sponsors on accounts with the add-on, and the event page to publish; up to 6), each a link, with the one you're on marked
 * "Now". Status is said in words at every width, not by color alone. Optional steps never block.
 */
function VolunteerSetupSteps({ eventId, kind, facts, preview = false, conference = false }: StepsProps) {
  const pathname = usePathname();
  // Something on this page isn't saved: the step it's on doesn't say ready.
  const pending = usePendingCounts();
  const barSays = useStepStatus();
  const unsaved = pending.failed + pending.incomplete + pending.unadded > 0;
  const base = `/dashboard/events/${eventId}`;
  // A volunteer event's steps follow its checks on Details, as Details has them right now (owner rows 22, 25).
  const needsNow = useNeedsNow(kind === "volunteer" ? eventId : "-");
  const needs = kind === "volunteer" ? (needsNow ?? facts.needs ?? null) : null;
  const skip = needs ? volunteerSkips(needs) : facts.skip;
  const unanswered = Boolean(needs && !needs.shifts && !needs.items);
  // Sponsors is a step only on accounts with the add-on (it never blocks).
  const steps = STEPS[kind].filter((s) => !skip?.includes(s.key) && (s.key !== "sponsors" || facts.sponsorsOn));
  // Event settings (Details with ?section=) is a settings page, not the Details step: it has its own list.
  const query = useSearchParams();
  // The same rule as the page: any section asked for, by ?section= or an old ?step= link.
  const settings = query.has("section") || query.has("step");
  // A volunteer job's More options and Import volunteers are pages inside Jobs and shifts (spec 2026-12-08, section 3, 12d).
  const inside = (path: string) => pathname === `${base}${path}` || (path === "/volunteering" && /\/volunteering\/(more|import)$/.test(pathname));
  const here = preview ? 0 : settings ? -1 : steps.findIndex((s) => inside(s.path));
  // A duplicated draft's copied steps: "Copied: check it" until opened; opening one checks it off ("Done").
  const [openedNow, setOpenedNow] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const hereKey = here >= 0 ? steps[here].key : null;
  const hereCopied = hereKey && !preview ? facts.copied?.[hereKey] : undefined;
  useEffect(() => {
    // Opening a copied step marks it opened (once); the bar says so straight away.
    if (hereKey && hereCopied === "copied") {
      markCopyStep(eventId, hereKey)
        .then((r) => r.ok && setOpenedNow((o) => (o.includes(hereKey) ? o : [...o, hereKey])))
        .catch(() => {});
    }
  }, [eventId, hereKey, hereCopied]);
  if (here < 0) return null;
  // Nothing checked yet on Details: only Details is known, so no count and no strip (spec R1, panel Sev 1).
  if (unanswered && here === 0) {
    return (
      <nav aria-label="Event setup" className="mb-5 print:hidden">
        <p className="text-sm">
          <span className="font-semibold">Step 1:</span> {steps[0].label}
        </p>
        <p className="text-sm text-muted">Your other steps show once you check what you need help with</p>
      </nav>
    );
  }
  const copiedState = (key: string) => {
    const c = preview ? undefined : facts.copied?.[key];
    return c === "copied" && openedNow.includes(key) ? "opened" : c;
  };
  const last = steps.length - 1;
  // A copied step that still holds "[new date]": "Add the new date" until every one is filled in (publishing waits).
  const newDates = (key: string) => (preview ? 0 : (facts.newDates?.[key] ?? 0));
  const done = steps.map((s, i) =>
    preview
      ? false
      : copiedState(s.key) === "copied" || newDates(s.key) > 0
        ? false
        : i === 0
          ? (facts.done?.[s.key] ?? true)
          : i === last
            ? false
            : (facts.done?.[s.key] ?? (s.key === "volunteers" ? Boolean(facts.volunteersDone) : facts.middleDone)),
  );
  // Still "Copied: check it" (not opened yet): the same rule as the Ready card and the publish window.
  // (Optional steps that hold "[new date]" need work too: publishing waits for them.)
  const copiedSteps = steps.filter((s) => copiedState(s.key) === "copied" && newDates(s.key) === 0);
  // The strip under each step: copied steps have their own look (outlined in the brand color, tinted).
  const strip = (s: (typeof steps)[number], i: number) =>
    i === here
      ? "h-2 bg-brand dark:bg-foreground"
      : done[i]
        ? "h-1.5 bg-success"
        : needsWork.includes(s)
          ? "h-1.5 bg-warning"
          : copiedState(s.key) === "copied"
            ? "h-1.5 border-[1.5px] border-brand bg-brand-soft"
            : s.optional
              ? "h-1.5 border-[1.5px] border-dashed border-muted bg-surface"
              : "h-1.5 border border-field-border bg-surface";
  // What a required step still needs ("Add your hours"), from its own note or the middle step's.
  const ownNote = (key: string, i: number) => (facts.notes && key in facts.notes ? (facts.notes[key] ?? null) : i === 1 ? facts.middleNote : null);
  // A copied contest's or festival's blank deadline comes first, as on its page (the dates sit above the text).
  const deadlineFirst = (key: string, i: number) => newDates(key) > 0 && /deadline/i.test(ownNote(key, i) ?? "");
  const stepNote = (key: string, i: number) =>
    deadlineFirst(key, i) ? `${ownNote(key, i)}, then the new date` : newDates(key) > 0 ? "Add the new date" : ownNote(key, i);
  const doneCount = done.filter(Boolean).length;
  // Required steps that still need something, named: shown in words on phones too, not only on wider screens.
  // Items to bring says what it needs once the organizer has reached it (not while they're still on an earlier step).
  const reached = (key: string, i: number) => key !== "things" || here >= i;
  const needsWork = steps.filter(
    (s, i) => !preview && ((!s.optional && i < last && reached(s.key, i)) || newDates(s.key) > 0) && !done[i] && Boolean(stepNote(s.key, i)),
  );
  const stepList = (className: string) => (
          <ol className={className}>
            {steps.map((s, i) => {
              const now = i === here;
              // A required middle step that still needs something: amber, saying what. An optional one stays neutral.
              // The step you're on with something not saved is marked the same way (◆, amber) on every step (built check B16).
              const needs = needsWork.includes(s) || (now && unsaved && !preview);
              const copied = copiedState(s.key);
              // One wording for the copied state everywhere: "Copied: check it" (after "Optional · " too).
              const copiedNote = copied === "copied" ? "Copied: check it" : null;
              const optionalNote = s.optional && !done[i] ? (copiedNote ? `Optional · ${copiedNote}` : ((s.key === "volunteers" ? facts.volunteersNote : facts.notes?.[s.key]) ?? "Optional")) : null;
              // The step you're on says "Now", "Now · Done" once it has everything it needs, or "Now · Not saved".
              const note =
                done[i] && !now
                  ? "Done"
                  : now && unsaved
                    ? `Now · ${pending.line ?? "Not saved"}`
                    : needs
                      ? // "Now" first under the step you're on, then what it needs.
                        now
                        ? `Now · ${stepNote(s.key, i) ?? ""}`
                        : stepNote(s.key, i)
                      : now
                        ? copied === "copied"
                          ? `Now · ${s.optional ? "Optional · " : ""}Copied: check it`
                          : done[i] && i < last
                            ? "Now · Done"
                            : optionalNote
                              ? `Now · ${optionalNote}`
                              : "Now"
                        : (optionalNote ?? copiedNote ?? "Not yet");
              // Publish, when sign-up is set to open on a later day: that day, beside "Not yet" (lesson L19). The step
              // you're on keeps its usual words ("Now"): the page itself says the day.
              const shown = i === last && facts.publishNote && note === "Not yet" ? `${note} · ${facts.publishNote}` : note;
              return (
                <li key={s.key} className="min-w-0">
                  <span aria-hidden className={`block rounded-full ${strip(s, i)}`} />
                  {now || preview ? (
                    <span aria-current={now ? "step" : undefined} className={`mt-1 flex min-h-11 items-center text-sm ${now ? "font-semibold" : "font-medium text-muted"}`}>
                      {s.label}
                    </span>
                  ) : (
                    <Link href={(!deadlineFirst(s.key, i) && facts.newDateHrefs?.[s.key]) || `${base}${s.path}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 [text-wrap:balance] hover:text-brand">
                      {s.label}
                    </Link>
                  )}
                  <span className={`block text-sm leading-5 [text-wrap:balance] ${done[i] && !now ? "text-success" : needs ? "font-medium text-warning" : copied === "copied" ? "font-medium text-foreground" : "text-muted"}`}>
                    {done[i] && !now && <span aria-hidden>✓ </span>}
                    {needs && <span aria-hidden>◆ </span>}
                    {shown}
                  </span>
                </li>
              );
            })}
          </ol>
  );
  // Each step's words for the phone's strip and list: what the step you're on needs, or its own status.
  const words = (s: (typeof steps)[number], i: number) => {
    if (preview) return i === here ? "Now" : "Not yet";
    if (i === here) {
      if (unsaved) return `Now · ${pending.line ?? "Not saved"}`;
      if (needsWork.includes(s)) return `Now · ${stepNote(s.key, i) ?? ""}`;
      return done[i] && i < last ? "Now · Done" : "Now";
    }
    if (done[i]) return "Done";
    if (needsWork.includes(s)) return stepNote(s.key, i) ?? "Needs work";
    if (copiedState(s.key) === "copied") return s.optional ? "Optional · Copied: check it" : "Copied: check it";
    if (s.optional) return (s.key === "volunteers" ? facts.volunteersNote : facts.notes?.[s.key]) ?? "Optional";
    return i === last && facts.publishNote ? `Not yet · ${facts.publishNote}` : "Not yet";
  };
  const mark = (s: (typeof steps)[number], i: number) =>
    !preview && done[i] && i !== here ? "✓ " : needsWork.includes(s) || (!preview && i === here && unsaved) ? "◆ " : "";
  const tone = (s: (typeof steps)[number], i: number) =>
    !preview && done[i] && i !== here ? "text-success" : needsWork.includes(s) || (!preview && i === here && unsaved) ? "font-medium text-warning" : copiedState(s.key) === "copied" ? "font-medium" : "text-muted";
  const hrefFor = (s: (typeof steps)[number], i: number) => (!deadlineFirst(s.key, i) && facts.newDateHrefs?.[s.key]) || `${base}${s.path}`;
  const settingsLink = (className: string) =>
    !preview && here < last ? (
      <Link href={`${base}/edit?section=details`} className={`${className} min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4 dark:text-foreground`}>
        Event settings
      </Link>
    ) : null;
  // A conference's step bar says where the step you're on stands, beside its name: the same words as its pinned bar.
  const headerStatus = () => {
    if (preview) return <span className="text-muted"> · Now</span>;
    const s = steps[here];
    const saving = !unsaved && pending.saving > 0;
    // The page's pinned bar has a warning ("Not saved", "Check the room"): the header says the same.
    const warn = !saving && (needsWork.includes(s) || unsaved || Boolean(barSays));
    const said = saving ? "Saving…" : (barSays ?? words(s, here).replace(/^Now · /, ""));
    return (
      <span className={warn ? "font-medium text-warning" : "text-muted"}>
        {" "}
        · {warn && <span aria-hidden>◆ </span>}
        {said}
      </span>
    );
  };
  // Other steps that need work, named (this step's own needs are on the page itself).
  const otherNeeds = needsWork.filter((s) => s !== steps[here]);
  return (
    <nav aria-label="Event setup" className="mb-5 print:hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="text-sm">
          <span className="font-semibold">
            Step {here + 1} of {steps.length}:
          </span>{" "}
          {steps[here].label}
          {steps[here].optional && !conference && <span className="text-muted"> (optional)</span>}
          {here === 1 && facts.count && <span className="text-muted"> · {facts.count}</span>}
          {conference && headerStatus()}
          <span className="sr-only">
            . {doneCount} of {steps.length} done.
          </span>
        </p>
        {/* Team, emails, and maps are in Event settings: in reach from every step (the Publish step has its own button). */}
        {settingsLink("ml-auto hidden lg:inline-flex")}
      </div>
      {/* Under 1024 px: the strip's parts are the links (each 44 px tall), named with their status for screen readers. */}
      <div className="lg:hidden">
        <ol className="flex gap-1">
          {steps.map((s, i) => (
            <li key={s.key} className="flex-1">
              {preview || i === here ? (
                <span aria-current={i === here ? "step" : undefined} className="flex min-h-11 items-center">
                  <span className="sr-only">{`${s.label}: ${words(s, i)}`}</span>
                  <span aria-hidden className={`block w-full rounded-sm ${strip(s, i)}`} />
                </span>
              ) : (
                <Link href={hrefFor(s, i)} aria-label={`${s.label}: ${words(s, i)}`} className="flex min-h-11 items-center">
                  <span aria-hidden className={`block w-full rounded-sm ${strip(s, i)}`} />
                </Link>
              )}
            </li>
          ))}
        </ol>
        {otherNeeds.length > 0 && (
          <p className="mt-1 text-sm font-medium text-warning">
            <span aria-hidden>◆ </span>Needs work: {otherNeeds.map((s) => s.label).join(", ")}
          </p>
        )}
        {copiedSteps.length > 0 && <p className="mt-1 text-sm font-medium">Copied: check {listAnd(copiedSteps.map((s) => s.label))}</p>}
        {(() => {
          const opened = steps.filter((s, i) => i !== here && copiedState(s.key) === "opened" && done[i]);
          return opened.length > 0 ? <p className="mt-1 text-sm text-muted">Opened: {opened.map((s) => s.label).join(", ")}</p> : null;
        })()}
        {/* "See all steps" and "Event settings" share one row, so the step's first box stays high. */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll(!all)}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand dark:text-foreground"
          >
            <span aria-hidden className={`inline-block transition-transform ${all ? "rotate-90" : ""}`}>
              ›
            </span>
            {all ? "Hide steps" : "See all steps"}
          </button>
          {settingsLink("inline-flex")}
        </div>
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
                    <span className={`block text-sm ${tone(s, i)}`}>
                      <span aria-hidden>{mark(s, i)}</span>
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
                    <Link href={hrefFor(s, i)} className="flex min-h-14 items-center gap-3 px-4 py-2 text-sm hover:bg-brand-soft">
                      {inner}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {stepList(`mt-2 hidden gap-x-3 gap-y-1 lg:grid ${steps.length >= 6 ? "lg:grid-cols-6" : steps.length === 5 ? "lg:grid-cols-5" : steps.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`)}
    </nav>
  );
}
