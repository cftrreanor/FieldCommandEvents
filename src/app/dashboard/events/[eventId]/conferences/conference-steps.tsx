"use client";

// Parent-teacher conference and meetings setup, phone first (specs docs/design-specs/2026-12-08-conference-setup.md
// and 2026-12-10-meetings-setup.md; owner decisions CS1–CS4 and M1–M3). Interface only: every form here sends the
// actions the same fields the old tabbed setup did (saveMeetingTimes with `part`, saveMeetingPlace with `partial` on a
// draft, saveDaysOff, saveMeetingContact, updateEvent and createEvent), so the saves, rules, emails, and the choices
// when booked times no longer fit are unchanged. Words that differ by kind come from setupWords (`kind`): "people"
// book meetings, "families" book conferences.
//
// Laid out with the volunteer steps' shared parts (docs/event-setup-pattern.md): the pinned SetupBar, the SetupDrawer,
// Segments, Info (ⓘ), DateField, TimeField, and NumberInput.

import Link from "next/link";
import { createContext, useContext, useEffect, useId, useRef, useState, useTransition, type ComponentProps, type ReactNode, type RefObject } from "react";
import { ActionForm } from "@/components/action-form";
import { useAutosaveForm, type AutoStatus } from "@/components/autosave";
import { DateField } from "@/components/date-field";
import { LineIcon } from "@/components/line-icon";
import { NumberInput } from "@/components/number-input";
import { setPending } from "@/components/pending-edits";
import { setStepStatus } from "@/components/step-status";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { DANGER_OUTLINE, FILLED, LINK, OFF, OUTLINE, Segments, SetupBar, type BarStatus } from "@/components/setup-parts";
import { SubmitButton } from "@/components/submit-button";
import { TimeField } from "@/components/time-field";
import { Input, Select, Textarea } from "@/components/ui";
import { VenuePicker, type VenueValue } from "@/components/venue-picker";
import type { ActionState } from "@/lib/action-state";
import { brand } from "@/lib/brand";
import {
  AHEAD_DAYS,
  aheadLabel,
  bookingsOutside,
  dateRuns,
  datesBetween,
  GAP_LENGTHS,
  groupWeekly,
  MEETING_LENGTHS,
  meetingStarts,
  meetingSummary,
  modesOf,
  NOTICE_HOURS,
  noticeLabel,
  sortWeekly,
  WEEKDAYS,
  weeklyMeetingCount,
  type BookedTime,
  type ConferenceSettings,
  type Mode,
  type Schedule,
  type VideoJoin,
} from "@/lib/conferences";
import { bookerCount, setupWords, words, type SetupWords } from "@/lib/kind-words";
import { listAnd } from "@/lib/duplicate-words";
import { linkFrom, passcodeFrom } from "@/lib/meeting-link";
import { displayTime, formatDuration } from "@/lib/schedule";
import { formatDate, US_TIMEZONES } from "@/lib/time";
import { Info } from "../volunteer-publish-parts";
import { firstJoin, VideoJoinChoice, type VideoAccounts } from "./video-join";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;
type Next = { href: string; label: string };
/** Which kind's words: conferences (families) or meetings (people). */
export type SetupKind = "conference" | "meeting";

const W = words("conference");
const CARD = "space-y-4 rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6";
const AMBER = "rounded-md border border-warning/40 bg-warning-soft p-3 text-sm";
const ROWLINK = "inline-flex min-h-11 items-center px-1 text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground";
const BADGE = "rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-brand-foreground";
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---------------------------------------------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------------------------------------------

/** A problem with one box, right under it (above the keyboard), tied to it with aria-describedby. */
function FieldProblem({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-1.5 text-sm font-semibold text-danger">
      <span aria-hidden>▲</span>
      <span>{children}</span>
    </p>
  );
}

/**
 * A label, its box, the box's problem right under it, then its hint. An empty required box says "▲ Fill this in" under
 * itself once it's left or Next is pressed (RequiredFields and globals.css), never before (L22).
 */
function Box({
  label,
  hint,
  problem,
  problemId,
  children,
  className = "",
}: {
  label: string;
  hint?: ReactNode;
  problem?: string | null;
  problemId?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div data-box className={`grid content-start gap-1 ${className}`}>
      {/* data-own-problem: this box's own words say what's wrong, so the shared "Check this answer" stays off. */}
      <label className="flex flex-col gap-1" data-own-problem={problem ? "" : undefined}>
        <span data-field-label className="text-sm font-semibold">
          {label}
        </span>
        {children}
      </label>
      {problem && <FieldProblem id={problemId}>{problem}</FieldProblem>}
      {hint && <p className="text-sm text-muted">{hint}</p>}
    </div>
  );
}

const bad = (on: unknown) => (on ? "border-danger! ring-1 ring-danger" : "");

/**
 * A draft step's pinned bar: the one save status (K2) on the left, one "Next: … →" on the right. A save that failed
 * is one line with Try again as the main button; Next is outlined while the step still needs something.
 */
function DraftBar({
  status,
  retry,
  next,
  todo,
  fix,
  onNextTry,
  failedWhat,
  partial = false,
  todoOverSaved = false,
  calm = false,
  fixCount = 0,
}: {
  status: AutoStatus;
  retry: () => void;
  next: Next;
  /** Nothing saved yet: what the step needs ("Add your day and hours"). */
  todo?: string | null;
  /** Boxes marked ▲: what to fix ("Fix the 4 boxes marked ▲"). */
  fix?: string | null;
  /** Next was pressed: false keeps the page, with its problems marked. */
  onNextTry?: () => boolean;
  /** A page with more than one save: the part that failed ("Days off"). */
  failedWhat?: string;
  /** The step saves what passed and leaves the marked boxes (saveMeetingPlace's partial save, spec 2026-12-10 37). */
  partial?: boolean;
  /** The todo still stands once the rest saved (the room copied from last time, not yet checked): never "✓ Saved". */
  todoOverSaved?: boolean;
  /** Nothing typed yet: "Not saved yet · Add your day and hours" without the amber ◆ (R19, L9). */
  calm?: boolean;
  /** A partial save: how many boxes are marked ▲ ("◆ 3 boxes to fix", R17). */
  fixCount?: number;
}) {
  const busy = status.kind === "saving" || status.kind === "waiting";
  // Saved, and nothing left that the step still asks for.
  const savedNow = status.kind === "saved" && !(todoOverSaved && todo);
  const line = failedWhat ? `${failedWhat} not saved` : "Not saved";
  const go = useRef<HTMLAnchorElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  // R17: partly saved says how many boxes to fix, with a link that moves to the next box still marked on each press.
  const partFix = partial && fix && !busy && fixCount > 0 && status.kind !== "failed" ? `${fixCount} ${fixCount === 1 ? "box" : "boxes"} to fix` : null;
  const toNextBox = () => {
    const f = barRef.current?.closest("form");
    const boxes = f ? [...f.querySelectorAll<HTMLElement>("[aria-invalid=true]")] : [];
    if (!boxes.length) return;
    const at = boxes.findIndex((b) => b === document.activeElement);
    const box = boxes[(at + 1) % boxes.length];
    box.focus();
    box.scrollIntoView({ block: "center" });
  };
  // The step bar's header says what this bar warns about, in the same words.
  const failedLine = status.kind === "failed" ? line : null;
  const warnLine =
    failedLine ??
    // A partial save says "Partly saved" only once it's back; while it's on its way, the bar says Saving… (no claim yet).
    (fix && !(partial && busy) ? (partFix ?? (partial ? "Partly saved" : "Not saved")) : status.kind === "incomplete" ? "Not saved" : busy || savedNow ? null : (todo ?? null));
  useEffect(() => {
    setStepStatus(warnLine);
  }, [warnLine]);
  useEffect(() => () => setStepStatus(null), []);
  let bar: ReactNode;
  if (status.kind === "failed" && status.retry) {
    bar = (
      <SetupBar
        status={{ kind: "unadded", line, next: "" }}
        stack="lines"
        action={
          <button type="button" onClick={retry} className={`${FILLED} shrink-0`}>
            Try again
          </button>
        }
      />
    );
  } else {
    const s: BarStatus =
      status.kind === "failed"
        ? { kind: "unadded", line, next: status.error.replace(/\.$/, "") }
        : partFix
          ? { kind: "unadded", line: partFix, next: "Everything else is saved" }
          : fix && !(partial && busy)
          ? { kind: "unadded", line: partial ? "Everything else is saved" : "Not saved", next: fix }
          : busy
            ? { kind: "saving" }
            : status.kind === "incomplete"
              ? { kind: "unadded", line: "Not saved", next: `Fill in ${status.what}` }
              : savedNow
                ? { kind: "saved" }
                : todo
                  ? calm
                    ? { kind: "held", head: "Not saved yet", sub: todo }
                    : { kind: "todo", line: todo }
                  : { kind: "ready", line: "Saves as you go" };
    // Next checks the page first (onNextTry), then follows a hidden link, so leaving still goes through the page's
    // leave check (unsaved or failed edits), as any other link does.
    bar = (
      <SetupBar
        status={s}
        stack="lines"
        link={partFix ? { label: fixCount === 1 ? "Go to the box" : "Go to the first one", onClick: toNextBox } : undefined}
        quiet={Boolean(todo || fix || status.kind === "incomplete" || status.kind === "failed")}
        next={next}
        onNext={onNextTry && next.href ? () => onNextTry() && go.current?.click() : undefined}
      />
    );
  }
  return (
    <>
      <span ref={barRef} hidden />
      {bar}
      {onNextTry && next.href && <Link ref={go} href={next.href} hidden tabIndex={-1} aria-hidden />}
    </>
  );
}

/**
 * A published step's pinned bar (or a draft someone has booked): today's Save, said once something changed, with
 * today's words ("People who booked see no change until you save"). Nothing pinned while nothing changed.
 */
function LiveBar({
  editing,
  justSaved,
  saved = true,
  label = "Save changes",
  problem,
  disabled,
  onCancel,
  unsavedNext = "People who booked see no change until you save",
  savedLine = "All changes saved",
  savedAction,
}: {
  editing: boolean;
  justSaved: boolean;
  saved?: boolean;
  label?: string;
  problem?: string | null;
  disabled?: boolean;
  /** Today's Cancel (SaveCancel): puts the form back as it was saved. */
  onCancel?: () => void;
  /** What saving this step's change does to people who booked (spec 2026-12-10, M2 panel 3); null: no second line (L50). */
  unsavedNext?: string | null;
  savedLine?: string;
  /** After a saved change people weren't told about: the way to them ("See the 4 people", M3). */
  savedAction?: ReactNode;
}) {
  const save = (
    <SubmitButton disabled={disabled} pendingText="Saving…" className="shrink-0">
      {label}
    </SubmitButton>
  );
  const both = editing && Boolean(onCancel);
  // R10: Cancel takes its own width and Save the rest, on one line; under 360 px they stack, Save first.
  const button = both ? (
    <span className="flex gap-2 max-[359px]:flex-col-reverse sm:shrink-0 sm:justify-end">
      <button type="button" onClick={onCancel} className={`${OUTLINE} shrink-0`}>
        Cancel
      </button>
      <SubmitButton disabled={disabled} pendingText="Saving…" className="flex-1 whitespace-nowrap sm:flex-none">
        {label}
      </SubmitButton>
    </span>
  ) : (
    save
  );
  const stack = both ? "always" : "lines";
  if (problem) return <SetupBar status={{ kind: "unadded", line: problem, next: "Not saved yet" }} action={button} stack={stack} />;
  if (editing || !saved) return <SetupBar status={{ kind: "unadded", line: "Not saved yet", next: unsavedNext ?? "" }} action={button} stack={stack} />;
  if (justSaved) return <SetupBar status={{ kind: "saved", line: savedLine }} action={savedAction} stack="lines" />;
  return null;
}

/** A live page with changes not saved: leaving asks first, and the step bar says so (as SaveCancel did). */
function useLiveEdits(editing: boolean) {
  const key = useId();
  useEffect(() => {
    setPending(key, editing ? { kind: "unadded", line: "Not saved" } : null);
    return () => setPending(key, null);
  }, [key, editing]);
}

/** Whole-row radio choices with a value the form sends; a locked one is solid and muted with a lock (L7, L33). */
function ScheduleRows({
  value,
  locked,
  onPick,
  lockNote,
  w,
}: {
  value: Schedule;
  locked: (v: Schedule) => boolean;
  onPick: (v: Schedule) => void;
  lockNote: ReactNode;
  w: SetupWords;
}) {
  const items: { value: Schedule; label: ReactNode; sub: string }[] = [
    { value: "one_day", label: "One day", sub: w.oneDaySub },
    {
      value: "weekly",
      // No "Paid package" badge for meetings: every package with meetings has weekly hours (D5).
      label: w.weeklyBadge ? (
        <>
          Every week <span className={BADGE}>Paid package</span>
        </>
      ) : (
        "Every week"
      ),
      sub: "The same times each week",
    },
  ];
  return (
    <fieldset>
      <legend className="text-sm font-semibold">When can {w.bookers} meet with you?</legend>
      <div className="mt-2 space-y-2">
        {items.map((o) => {
          const off = locked(o.value);
          const on = value === o.value;
          return (
            <label
              key={o.value}
              className={`flex min-h-12 gap-3 rounded-lg border px-3 py-2 ${off ? "cursor-not-allowed border-field-border" : "cursor-pointer"} ${on ? "border-brand bg-brand-soft ring-1 ring-brand" : off ? "" : "border-field-border"}`}
            >
              <input type="radio" name="schedule" value={o.value} checked={on} disabled={off} onChange={() => onPick(o.value)} className="team-radio mt-1 size-5 shrink-0" />
              <span className="text-sm">
                <span className={`flex flex-wrap items-center gap-2 font-semibold ${off ? "text-muted" : ""}`}>
                  {off && <LineIcon name="lock" inline />}
                  {/* Locked because people booked, not because of the package: no "Paid package" badge beside the lock (owner, 2026-12-11). */}
                  {off && o.value === "weekly" ? "Every week" : o.label}
                </span>
                <span className={`block ${off ? "" : "text-muted"}`}>{off ? lockNote : o.sub}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** The times families can book: the chips, announced as they change (K5). */
function Chips({ starts, label = "Meeting times" }: { starts: string[]; label?: string }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-2" aria-label={label}>
      {starts.map((t) => (
        <li key={t} className="rounded-sm border border-border bg-surface px-2 py-1 text-sm tabular-nums">
          {displayTime(t)}
        </li>
      ))}
    </ul>
  );
}

/** "Tue and Thu", "Mon, Wed, and Fri". */
function dayList(days: number[]) {
  const names = days.map((d) => WEEKDAYS[d].slice(0, 3));
  return names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
}

/** A page's own column: the form and its pinned bar fill the screen, so the bar sits at the foot of short pages. */
const COLUMN = "flex flex-1 flex-col";

// ---------------------------------------------------------------------------------------------------------------
// Step 1: Conference details
// ---------------------------------------------------------------------------------------------------------------

/**
 * Conference details (or a meetings event's Event details): the event name, time zone, and for a conference whether
 * families give their child's name, as today's Details sends them (the day and hours carried as they are, set on
 * Meeting times). Meetings never ask a child's name (D2), so the form doesn't send that field. A draft saves as you go
 * (updateEvent); a new one saves with Next (createEvent), as today's "Save and continue" did.
 */
export function ConferenceDetailsForm({
  action,
  organizationId,
  eventType,
  initial,
  autosave,
  next,
  oneAtATime,
  settingsHref,
}: {
  action: Action;
  organizationId: string;
  eventType: string;
  /** Event settings' Event details section, where the description is (S6). None before the event exists. */
  settingsHref?: string;
  initial: { name: string; timezone: string; askChildName: boolean; startsOn?: string; endsOn?: string; startTime?: string; endTime?: string };
  /** A draft that exists: saves itself. A new one saves with Next. */
  autosave: boolean;
  next: Next;
  /** "Your Free package publishes one conference at a time. …", when that's what stops it publishing. */
  oneAtATime?: { line: string; other: string } | null;
}) {
  const meeting = eventType === "meeting";
  const w = setupWords(eventType);
  const auto = useAutosaveForm(autosave, "A change to the details");
  const [name, setName] = useState(initial.name);
  const [placeholderDay] = useState(() => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10));
  const form = useRef<HTMLFormElement>(null);
  const empty = !name.trim();
  return (
    <ActionForm
      action={action}
      resetOnSuccess={false}
      className={`${COLUMN} mt-2 sm:mt-3`}
      onEdit={autosave ? auto.edited : undefined}
      onSuccess={autosave ? auto.saved : undefined}
      onError={autosave ? auto.failed : undefined}
      quiet={autosave}
      enterNext
    >
      <div ref={(el) => void (form.current = el?.closest("form") ?? null)} hidden />
      <input type="hidden" name="organizationId" value={organizationId} />
      {autosave && <input type="hidden" name="autosave" value="1" />}
      <input type="hidden" name="eventType" value={eventType} />
      {/* The day or weekly hours are set on Meeting times only; these carry what's there now (as Details did). */}
      <input type="hidden" name="startsOn" value={initial.startsOn ?? placeholderDay} />
      <input type="hidden" name="endsOn" value={initial.endsOn ?? placeholderDay} />
      <input type="hidden" name="startTime" value={initial.startTime ?? "15:00"} />
      <input type="hidden" name="endTime" value={initial.endTime ?? "19:00"} />
      {!meeting && <input type="hidden" name="askChildNameField" value="1" />}
      <div className="mb-4 flex-1">
        <div className={CARD}>
          <Box label="Event name" hint={`${w.Bookers} see it on your booking page`}>
            <Input name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} enterKeyHint="next" />
          </Box>
          <Box label="Event time zone">
            <Select name="timezone" required defaultValue={initial.timezone}>
              {US_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label.replace(" Time (", " (")}
                </option>
              ))}
            </Select>
          </Box>
          {meeting ? (
            // What the database does for meetings (D2); who sees bookings is one sentence for both kinds (R20).
            <Info name="Who sees people's details" line={<>{w.whoSees}</>}>
              <p>People see only the open times, never who else booked.</p>
              <p>Each person books one upcoming meeting, by their email, and can add up to three others.</p>
              <p>Names, contact details, and notes are deleted 30 days after each meeting.</p>
            </Info>
          ) : (
            <>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" name="askChildName" defaultChecked={initial.askChildName} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]" />
                <span>
                  <span className="block font-semibold">Families give their child&apos;s name</span>
                  <span className="block text-muted">One meeting per child</span>
                </span>
              </label>
              <Info name="Who sees families' details" line={<>{w.whoSees}</>}>
                <p>Families see only the open times, never who else booked.</p>
                <p>Children&apos;s names and parents&apos; notes are deleted 30 days after the conference.</p>
                <p>Unchecked, the booking page doesn&apos;t ask for a child&apos;s name, and each family books one meeting, by the first parent&apos;s email.</p>
              </Info>
            </>
          )}
          {/* S6: the description lives in Event settings; this says where. */}
          {settingsHref && (
            <p className="text-sm">
              Add a description for your booking page in{" "}
              <Link href={settingsHref} className="inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4 dark:text-foreground">
                Event settings
              </Link>
            </p>
          )}
          {oneAtATime && (
            <Info name={`About ${w.oneAtATime}`} className="rounded-md bg-brand-soft p-3 text-sm leading-6" line={<>{oneAtATime.line}</>}>
              <p>You can set this one up now and publish it once {oneAtATime.other} ends.</p>
              <p>
                Need two at once? Write to us at <span className="font-semibold">{brand.supportEmail}</span>
              </p>
            </Info>
          )}
        </div>
      </div>
      {autosave ? (
        <DraftBar status={auto.status} retry={auto.retry} next={next} todo={empty ? "Add the event name" : null} onNextTry={() => form.current?.reportValidity() ?? true} />
      ) : (
        // A new conference: Next saves it (createEvent), then opens Meeting times.
        <SetupBar
          status={{ kind: "todo", line: empty ? "Add the event name" : "Next saves it" }}
          stack="lines"
          action={
            <SubmitButton pendingText="Saving…" className={`shrink-0 ${empty ? "opacity-90" : ""}`} variant={empty ? "secondary" : "primary"}>
              Next: {next.label}&nbsp;<span aria-hidden>→</span>
            </SubmitButton>
          }
        />
      )}
    </ActionForm>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Step 2: Meeting times
// ---------------------------------------------------------------------------------------------------------------

type BreakDraft = { key: number; start: string; minutes: string; label: string };
type GroupDraft = { key: number; days: number[]; start: string; end: string };

type TimesProps = {
  action: Action;
  initial: ConferenceSettings;
  date: string;
  endDate: string;
  start: string;
  end: string;
  /** Every booking, past ones too: what locks one day or weekly (the server's rule). */
  booked: number;
  /** Booked meetings still to come: the number the lock line says (the same count as Where you'll meet). */
  upcoming?: number;
  weeklyIncluded: boolean;
  planName: string | null;
  zone: string;
  /** A draft nobody has booked: saves as you go, sending only its basics (today's setup step). */
  draft?: { next: Next; optionsHref: string };
  /** Live: "Make a weekly copy", and the booked meetings, to name any that new times leave out. */
  copyAction?: () => Promise<void>;
  bookedTimes?: BookedTime[];
  /** Whose words: "people" for meetings, "families" for conferences (the default). */
  kind?: SetupKind;
};

const DAY_LETTERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Meeting times. Its fields, rules, and saves are the old tabbed TimesForm's, laid out phone first:
 * the schedule as rows, Time between meetings as Segments, breaks as rows with Edit and a drawer, and the times
 * families can book in their own card (beside the form on a laptop).
 */
export function ConferenceTimesForm(props: TimesProps) {
  // Cancel starts the form again from what's saved, as today's setVersion did.
  const [version, setVersion] = useState(0);
  return <TimesInner key={version} {...props} onCancel={() => setVersion((v) => v + 1)} />;
}

function TimesInner(props: TimesProps & { onCancel: () => void }) {
  const { onCancel, action, initial, date, endDate, start, end, weeklyIncluded, planName, zone, draft, copyAction, bookedTimes = [], kind = "conference" } = props;
  const w = setupWords(kind);
  // A refused save (someone booked since the page loaded) says how many are booked now, for the lock line (L2).
  const [booked, setBooked] = useState(props.booked);
  const [upcoming, setUpcoming] = useState(props.upcoming ?? props.booked);
  const [leaving, setLeaving] = useState(false);
  const run: Action = async (prev, formData) => {
    const r = await action(prev, formData);
    if (typeof r.bookedNow === "number") {
      setUpcoming(r.bookedNow);
      setBooked((b) => Math.max(b, r.bookedNow ?? 0));
    }
    return r;
  };
  const autosave = Boolean(draft);
  const auto = useAutosaveForm(autosave, "A change to your meeting times");
  const [editing, setEditingNow] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  // Reload pressed: the changes are given up, so leaving doesn't ask, but the Save bar stays (built check, engineer).
  useLiveEdits(!autosave && editing && !leaving);
  const anchor = useRef<HTMLSpanElement>(null);
  const formEl = () => anchor.current?.closest("form") ?? null;
  // Buttons (days, breaks) change things without a form event: count them as a change too.
  const setEditing = (on: boolean) => {
    if (!autosave) {
      setEditingNow(on);
      if (on) setJustSaved(false);
      return;
    }
    if (on)
      setTimeout(() => {
        const f = formEl();
        if (f) auto.edited(f);
      }, 0);
  };
  const fresh = !initial.times_saved_at;
  const [schedule, setSchedule] = useState<Schedule>(initial.schedule);
  const weekly = schedule === "weekly";
  const [meeting, setMeeting] = useState(initial.meeting_minutes);
  const [gap, setGap] = useState(initial.gap_minutes);
  const [breaks, setBreaks] = useState<BreakDraft[]>(() => initial.breaks.map((b, i) => ({ key: i, start: b.start, minutes: String(b.minutes), label: b.label })));
  const [groups, setGroups] = useState<GroupDraft[]>(() => {
    const saved = groupWeekly(initial.weekly_hours).map((g, i) => ({ key: i, ...g }));
    if (saved.length || initial.schedule !== "weekly") return saved;
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    return [{ key: 0, days: Number.isNaN(weekday) ? [] : [weekday], start, end }];
  });
  const [nextKey, setNextKey] = useState(100);
  const newKey = () => {
    setNextKey((k) => k + 1);
    return nextKey;
  };
  const [day, setDay] = useState(fresh ? "" : date);
  const [from, setFrom] = useState(fresh ? "" : start);
  const [to, setTo] = useState(fresh ? "" : end);
  const [firstDay, setFirstDay] = useState(fresh ? "" : date);
  const [lastDay, setLastDay] = useState(!fresh && initial.schedule === "weekly" ? endDate : "");
  const lengths = { meeting_minutes: meeting, gap_minutes: gap, breaks: breaks.map((b) => ({ start: b.start, minutes: Number(b.minutes) || 0, label: b.label })) };
  const starts = meetingStarts(from, to, lengths);
  const weeklyHours = groups.flatMap((g) => (g.start && g.end && g.end > g.start ? g.days.map((d) => ({ day: d, start: g.start, end: g.end })) : []));
  const perWeek = weeklyMeetingCount(weeklyHours, lengths);
  // Booked meetings these times would leave out (today's rule): only the ones this change leaves out.
  const key = (b: BookedTime) => `${b.date} ${b.time} ${b.who}`;
  const alreadyOut = new Set(
    bookingsOutside(bookedTimes, {
      schedule: initial.schedule,
      day: date,
      from: start,
      to: end,
      weekly: initial.weekly_hours,
      firstDay: date,
      lastDay: endDate,
      lengths: initial,
      closed: initial.closed_dates,
      movesWithDay: true,
    }).map(key),
  );
  const outside = editing
    ? bookingsOutside(bookedTimes, { schedule, day, from, to, weekly: weeklyHours, firstDay, lastDay, lengths, closed: initial.closed_dates, movesWithDay: true }).filter((b) => !alreadyOut.has(key(b)))
    : [];
  const openLeft = !weekly && outside.length ? Math.max(0, starts.length - (bookedTimes.length - outside.length)) : null;
  const short = openLeft !== null && openLeft < outside.length;
  // Their own times, named while it's short; "their booked times" past three (the list above names them).
  const keptTimes =
    outside.length > 3
      ? "their booked times"
      : listAnd(outside.map((b) => (weekly ? `${formatDate(b.date, { year: undefined })} at ${displayTime(b.time)}` : displayTime(b.time))));
  const [choice, setChoice] = useState<"email" | "self" | null>(null);
  const picked = choice ?? (short ? "self" : "email");
  const missing = weekly
    ? [!firstDay || !lastDay ? "your first and last day" : null, !groups.some((g) => g.days.length) ? "the days you meet" : null, groups.some((g) => !g.start || !g.end) ? "your hours" : null]
    : [!day ? "your day" : null, !from || !to ? "your hours" : null];
  const missingList = missing.filter((m): m is string => Boolean(m));
  // Nothing typed yet: the step's one phrase (R7), "Add your day and hours".
  const untouched = weekly ? !firstDay && !lastDay : !day && !from && !to;
  const missingNote = !missingList.length
    ? null
    : !weekly && missingList.length === 2
      ? "Add your day and hours"
      : `Add ${missingList.length < 3 ? missingList.join(" and ") : `${missingList.slice(0, -1).join(", ")}, and ${missingList.at(-1)}`}`;
  const changeGroup = (k: number, patch: Partial<GroupDraft>) => setGroups((gs) => gs.map((g) => (g.key === k ? { ...g, ...patch } : g)));

  // The break drawer: add one, or edit one ("Edit" on its row).
  const [drawer, setDrawer] = useState<{ key: number | null; start: string; minutes: string; label: string } | null>(null);
  const [drawerTried, setDrawerTried] = useState(false);
  const drawerKey = useId();
  const drawerTyped = Boolean(drawer && (drawer.key === null ? drawer.start || drawer.label || (drawer.minutes && drawer.minutes !== "30") : true));
  useEffect(() => {
    setPending(drawerKey, drawer && drawer.key === null && drawerTyped ? { kind: "unadded", line: "1 break not added" } : null);
    return () => setPending(drawerKey, null);
  }, [drawerKey, drawer, drawerTyped]);
  const m = Number(drawer?.minutes);
  const drawerProblems = {
    start: drawer && !drawer.start ? "Fill this in" : null,
    minutes: drawer && (!Number.isInteger(m) || m < 5 || m > 240) ? "Pick 5 to 240 minutes" : null,
  };
  const saveBreak = () => {
    if (!drawer) return;
    if (drawerProblems.start || drawerProblems.minutes) return setDrawerTried(true);
    const row = { start: drawer.start, minutes: drawer.minutes, label: drawer.label };
    setBreaks((bs) => (drawer.key === null ? [...bs, { key: newKey(), ...row }] : bs.map((b) => (b.key === drawer.key ? { ...b, ...row } : b))));
    setDrawer(null);
    setDrawerTried(false);
    setEditing(true);
  };

  const onNextTry = () => {
    const f = formEl();
    return f ? f.reportValidity() : true;
  };
  const lockedNote = (
    <>
      {upcoming > 0 ? `${bookerCount(w, upcoming)} ${upcoming === 1 ? "has" : "have"} booked` : `${w.Bookers} have booked`}, so this stays {initial.schedule === "weekly" ? "weekly" : "one day"}
      {copyAction && initial.schedule !== "weekly" && (
        <span className="block">
          <WeeklyCopyButton action={copyAction} />
        </span>
      )}
    </>
  );

  const preview = (
    <div className={CARD} aria-live="polite">
      {weekly ? (
        <>
          <p className="font-semibold tabular-nums">{perWeek ? `${plural(perWeek, "time")} each week` : "No times fit in your weekly hours yet"}</p>
          {firstDay && lastDay && (
            <p className="-mt-3 text-sm text-muted">
              {formatDate(firstDay, { year: undefined })} – {formatDate(lastDay, { year: undefined })}
            </p>
          )}
          {perWeek > 0 ? (
            groupWeekly(sortWeekly(weeklyHours)).map((g) => {
              const times = meetingStarts(g.start, g.end, lengths);
              return (
                <div key={`${g.days.join()}-${g.start}`}>
                  <p className="text-sm font-medium tabular-nums">
                    Each {dayList(g.days)} · {times.length ? meetingSummary(times, meeting) : "No times"}
                  </p>
                  <Chips starts={times} label={`Times each ${dayList(g.days)}`} />
                </div>
              );
            })
          ) : (
            <p className="-mt-3 text-sm text-muted">{weeklyHours.length ? "Try shorter meetings, fewer breaks, or longer hours" : "Choose at least one day you meet"}</p>
          )}
        </>
      ) : day && from && to ? (
        <>
          <p className="font-semibold tabular-nums">{starts.length ? meetingSummary(starts, meeting) : "No times fit yet"}</p>
          <p className="-mt-3 text-sm text-muted">{formatDate(day, { weekday: "long", year: undefined })} · the times {w.bookers} can book</p>
          {starts.length > 0 ? <Chips starts={starts} /> : <p className="text-sm text-muted">Try shorter meetings, fewer breaks, or longer hours</p>}
        </>
      ) : (
        <>
          <p className="font-semibold">No times yet</p>
          <p className="-mt-3 text-sm text-muted">Pick your day and hours to see the times {w.bookers} can book</p>
        </>
      )}
    </div>
  );

  return (
    <>
      <ActionForm
        action={run}
        resetOnSuccess={false}
        className={COLUMN}
        // Today's refusal when someone booked since the page loaded, with a full-size way to reload (M3 2): it says it
        // loses the changes here, so leaving doesn't ask again.
        renderLink={(l) => (
          <button
            type="button"
            disabled={leaving}
            className={`${OUTLINE} text-foreground`}
            onClick={() => {
              setLeaving(true);
              // Once the page no longer counts the changes as unsaved, reload Meeting times. If something else on the
              // page asks first and they stay, the button and the leave check come back.
              requestAnimationFrame(() =>
                setTimeout(() => {
                  window.location.assign(l.href);
                  setTimeout(() => setLeaving(false), 4000);
                }, 50),
              );
            }}
          >
            {l.label}
          </button>
        )}
        onEdit={autosave ? auto.edited : () => setEditing(true)}
        onError={autosave ? auto.failed : undefined}
        quiet={autosave}
        noToast={autosave}
        validate={() => (schedule === "weekly" && groups.some((g) => !g.days.length) ? { error: "Tap at least one day for each set of hours." } : null)}
        onSuccess={() => {
          if (autosave) auto.saved();
          else {
            setEditingNow(false);
            setJustSaved(true);
          }
        }}
      >
        <span ref={anchor} hidden />
        {draft && <input type="hidden" name="part" value="basics" />}
        {draft ? <p className="-mt-1 mb-2 text-sm text-muted sm:mb-3">Your hours become the times {w.bookers} book · {zone}</p> : <div className="sm:mb-1" />}
        <div className="mb-4 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6">
          <div className={CARD}>
            <ScheduleRows
              value={schedule}
              locked={(v) => booked > 0 && v !== initial.schedule}
              lockNote={lockedNote}
              w={w}
              onPick={(v) => {
                setSchedule(v);
                if (v === "weekly") {
                  if (!groups.length) {
                    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
                    setGroups([{ key: newKey(), days: day && !Number.isNaN(weekday) ? [weekday] : [], start: from, end: to }]);
                  }
                  if (!firstDay) setFirstDay(day);
                  if (!lastDay && day) setLastDay(new Date(Date.parse(`${firstDay || day}T12:00:00Z`) + 83 * 86_400_000).toISOString().slice(0, 10));
                }
                setEditing(true);
              }}
            />

            {weekly && !weeklyIncluded && (
              <p className={AMBER}>
                <strong>Your {planName ? `${planName} ` : ""}{W.plan} doesn&apos;t include weekly hours.</strong> You can set them up now. To publish them, write to us at{" "}
                <a href={`mailto:${brand.supportEmail}`} className={LINK}>
                  {brand.supportEmail}
                </a>{" "}
                about an upgrade.
              </p>
            )}

            {weekly ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Box label="First day">
                    <DateField name="weeklyFrom" required value={firstDay} onChange={(e) => setFirstDay(e.target.value)} />
                  </Box>
                  <Box label="Last day" hint="Like the last day of the semester">
                    <DateField name="weeklyTo" required min={firstDay} value={lastDay} onChange={(e) => setLastDay(e.target.value)} />
                  </Box>
                </div>
                <fieldset>
                  <legend className="text-sm font-semibold">Weekly hours</legend>
                  <ul className="mt-2 space-y-3">
                    {groups.map((g, gi) => (
                      <li key={g.key} className="space-y-3 rounded-lg border border-border p-3">
                        <div role="group" aria-label={groups.length > 1 ? `Days for hours ${gi + 1}` : "Days"} className="grid grid-cols-7 gap-1">
                          {DAY_LETTERS.map((label, d) => {
                            const on = g.days.includes(d);
                            return (
                              <button
                                key={label}
                                type="button"
                                aria-pressed={on}
                                aria-label={WEEKDAYS[d]}
                                onClick={() => {
                                  changeGroup(g.key, { days: on ? g.days.filter((x) => x !== d) : [...g.days, d].sort() });
                                  setEditing(true);
                                }}
                                className={`inline-flex min-h-11 items-center justify-center rounded-md border px-0.5 text-sm font-semibold ${on ? "border-brand bg-brand text-brand-foreground" : "border-field-border hover:border-brand"}`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <Box label="From">
                            <TimeField required value={g.start} onChange={(e) => changeGroup(g.key, { start: e.target.value })} />
                          </Box>
                          <Box label="To">
                            <TimeField required after={g.start} requireAfter value={g.end} onChange={(e) => changeGroup(g.key, { end: e.target.value })} />
                          </Box>
                        </div>
                        {groups.length > 1 && (
                          <button
                            type="button"
                            className={ROWLINK}
                            onClick={() => {
                              setGroups((gs) => gs.filter((x) => x.key !== g.key));
                              setEditing(true);
                            }}
                          >
                            Remove these hours
                          </button>
                        )}
                        {g.days.map((d) => (
                          <span key={d} hidden>
                            <input type="hidden" name="weeklyDay" value={d} />
                            <input type="hidden" name="weeklyStart" value={g.start} />
                            <input type="hidden" name="weeklyEnd" value={g.end} />
                          </span>
                        ))}
                      </li>
                    ))}
                  </ul>
                  {groups.length < 7 && (
                    <button
                      type="button"
                      className={`${OUTLINE} mt-2`}
                      onClick={() => {
                        setGroups((gs) => [...gs, { key: newKey(), days: [], start: "15:30", end: "16:30" }]);
                        setEditing(true);
                      }}
                    >
                      + Add different hours
                    </button>
                  )}
                </fieldset>
                {draft ? (
                  <>
                    <input type="hidden" name="minNotice" value={initial.min_notice_hours} />
                    <input type="hidden" name="maxAhead" value={initial.max_days_ahead} />
                  </>
                ) : (
                  // Live, as today's Meeting setup: the booking window saves with the times.
                  <BookingWindow initial={initial} kind={kind} />
                )}
              </>
            ) : (
              <>
                <Box label={w.dayLabel}>
                  <DateField name="conferenceDay" required value={day} onChange={(e) => setDay(e.target.value)} />
                </Box>
                <div className="grid grid-cols-2 gap-3">
                  <Box label="First meeting starts">
                    <TimeField name="startTime" required value={from} onChange={(e) => setFrom(e.target.value)} />
                  </Box>
                  <Box label="Last meeting ends by">
                    <TimeField name="endTime" required after={from} requireAfter value={to} onChange={(e) => setTo(e.target.value)} />
                  </Box>
                </div>
                {upcoming > 0 && day !== date && initial.schedule === "one_day" && (
                  <p className="text-sm text-muted">
                    {upcoming === 1 ? "The booked meeting moves" : `All ${upcoming} booked meetings move`} to this day at the same time, and we email each {w.booker} an updated calendar
                    invite with a link to pick another time or cancel
                  </p>
                )}
              </>
            )}

            <Box label="Meeting length">
              <Select name="meetingMinutes" value={meeting} onChange={(e) => setMeeting(Number(e.target.value))}>
                {MEETING_LENGTHS.map((x) => (
                  <option key={x} value={x}>
                    {formatDuration(x)}
                  </option>
                ))}
              </Select>
            </Box>
            <input type="hidden" name="gapMinutes" value={gap} />
            <Segments
              label="Time between meetings"
              value={String(gap)}
              onChange={(v) => {
                setGap(Number(v));
                setEditing(true);
              }}
              items={GAP_LENGTHS.map((x) => ({ value: String(x), label: x ? `${x} min` : "None" }))}
            />

            <div>
              <p className="text-sm font-semibold">Breaks</p>
              {breaks.length > 0 ? (
                <ul className="mt-1 divide-y divide-border rounded-lg border border-border">
                  {breaks.map((b) => {
                    const mins = Number(b.minutes) || 0;
                    const endsAt = b.start ? displayTime(addMinutes(b.start, mins)) : "";
                    return (
                      <li key={b.key} className="flex items-center justify-between gap-3 px-3 py-1 text-sm">
                        <span>
                          <span className="font-semibold">{b.label || "Break"}</span> · {b.start ? `${displayTime(b.start)} – ${endsAt}` : `${mins} min`}
                        </span>
                        <button
                          type="button"
                          className={ROWLINK}
                          aria-label={`Edit ${b.label || "Break"}`}
                          onClick={() => {
                            setDrawerTried(false);
                            setDrawer({ key: b.key, start: b.start, minutes: b.minutes, label: b.label });
                          }}
                        >
                          Edit
                        </button>
                        <input type="hidden" name="breakStart" value={b.start} />
                        <input type="hidden" name="breakMinutes" value={b.minutes} />
                        <input type="hidden" name="breakLabel" value={b.label} />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-muted">No breaks. No one books during a break</p>
              )}
              {breaks.length < 8 && (
                <button
                  type="button"
                  className={`${OUTLINE} mt-2`}
                  onClick={() => {
                    setDrawerTried(false);
                    setDrawer({ key: null, start: "", minutes: "30", label: "" });
                  }}
                >
                  + Add a break
                </button>
              )}
            </div>
            {draft && weekly && (
              <p className="text-sm text-muted">
                Days off and how far ahead {w.bookers} book are in{" "}
                <a href={draft.optionsHref} className={LINK}>
                  More options
                </a>
              </p>
            )}
          </div>
          <div className="mt-3 space-y-3 sm:mt-4 sm:space-y-4 lg:mt-0">
            {preview}
            {outside.length > 0 && (
              // The old panel and default, each choice saying what it does (spec 2026-12-10, M2 panel 4), announced (K5).
              <div id="times-outside" role="region" aria-labelledby="times-outside-head" aria-live="polite" className={`${AMBER} space-y-2`}>
                <p id="times-outside-head" className="font-semibold">
                  <span aria-hidden className="text-warning">
                    ◆{" "}
                  </span>
                  {outside.length === 1 ? "1 booked meeting doesn't" : `${outside.length} booked meetings don't`} fit these times
                </p>
                <ul className="list-disc pl-5">
                  {outside.map((b) => (
                    <li key={key(b)}>
                      {b.who}, {weekly ? `${formatDate(b.date, { year: undefined })} at ` : ""}
                      {displayTime(b.time)}
                    </li>
                  ))}
                </ul>
                {outside.map((b) => b.id && <input key={b.id} type="hidden" name="shownLeftOut" value={b.id} />)}
                <fieldset>
                  <legend className="font-semibold">What should happen to {outside.length === 1 ? "this meeting" : `these ${outside.length} meetings`}?</legend>
                  {/* Each choice says what it does, as decided 2026-11-08 (spec 2026-12-10, M2 panel 4). */}
                  {(
                    [
                      { value: "email", label: `Email ${outside.length === 1 ? "them" : "each one"} a link to pick a new time`, sub: `They keep ${keptTimes} until they pick` },
                      { value: "self", label: "I'll contact them myself", sub: `They keep ${keptTimes}. Nobody is emailed` },
                    ] as const
                  ).map((o) => (
                    <label key={o.value} className="mt-1 flex min-h-11 items-start gap-3">
                      <input type="radio" name="outsideChoice" value={o.value} checked={picked === o.value} onChange={() => setChoice(o.value)} className="team-radio on-warning mt-1" />
                      <span>
                        <span className="block">{o.label}</span>
                        <span className="block text-muted">{o.sub}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <p>
                  {short
                    ? openLeft === 0
                      ? "No open times are left to move them to, so a link to pick a new time wouldn't help yet. Add hours first, or contact them yourself"
                      : `Only ${openLeft} open ${openLeft === 1 ? "time is" : "times are"} left for ${outside.length} people, so the first to answer would get ${openLeft === 1 ? "it" : "them"}`
                    : "After you save, Your meetings lists them first"}
                </p>
              </div>
            )}
          </div>
        </div>
        {draft ? (
          <DraftBar status={auto.status} retry={auto.retry} next={draft.next} todo={fresh ? missingNote : null} calm={fresh && untouched} onNextTry={onNextTry} />
        ) : (
          <LiveBar
            editing={editing}
            justSaved={justSaved}
            saved={Boolean(initial.times_saved_at)}
            problem={outside.length ? `${outside.length === 1 ? "1 meeting doesn't" : `${outside.length} meetings don't`} fit` : null}
            // R9: the "I'll contact them myself" choice saves the same way, named for what it does.
            label={outside.length ? (picked === "email" ? `Save and email ${bookerCount(w, outside.length)}` : "Save without emailing") : "Save changes"}
            onCancel={onCancel}
          />
        )}
      </ActionForm>
      {/* Outside the form: what's typed here isn't part of the times until "Add break". */}
      <SetupDrawer
        open={Boolean(drawer)}
        title={drawer?.key === null ? "Add a break" : "Edit break"}
        sub="No one books during a break"
        onClose={() => setDrawer(null)}
        onEnter={saveBreak}
        foot={
          <DrawerFoot
            after={
              drawer?.key !== null && drawer ? (
                <button
                  type="button"
                  className={`${DANGER_OUTLINE} w-full`}
                  onClick={() => {
                    setBreaks((bs) => bs.filter((x) => x.key !== drawer.key));
                    setDrawer(null);
                    setEditing(true);
                  }}
                >
                  Remove break
                </button>
              ) : undefined
            }
          >
            <button type="button" className={OUTLINE} onClick={() => setDrawer(null)}>
              Cancel
            </button>
            <button type="button" className={FILLED} onClick={saveBreak}>
              {drawer?.key === null ? "Add break" : "Save break"}
            </button>
          </DrawerFoot>
        }
      >
        {drawer && (
          <div className="space-y-4">
            <Box label="Name (optional)" hint={`${w.breakHint}. ${w.Bookers} see it as a gap in the times`}>
              <Input maxLength={60} value={drawer.label} enterKeyHint="next" onChange={(e) => setDrawer({ ...drawer, label: e.target.value })} />
            </Box>
            <div className="grid grid-cols-2 gap-3">
              <Box label="Starts" problem={drawerTried ? drawerProblems.start : null} problemId={`${drawerKey}-start`}>
                <TimeField
                  value={drawer.start}
                  aria-invalid={drawerTried && Boolean(drawerProblems.start)}
                  aria-describedby={drawerTried && drawerProblems.start ? `${drawerKey}-start` : undefined}
                  onChange={(e) => setDrawer({ ...drawer, start: e.target.value })}
                />
              </Box>
              <Box label="How long (minutes)" problem={drawerTried ? drawerProblems.minutes : null} problemId={`${drawerKey}-minutes`}>
                <NumberInput
                  maxLength={3}
                  value={drawer.minutes}
                  enterKeyHint="done"
                  aria-invalid={drawerTried && Boolean(drawerProblems.minutes)}
                  aria-describedby={drawerTried && drawerProblems.minutes ? `${drawerKey}-minutes` : undefined}
                  className={bad(drawerTried && drawerProblems.minutes)}
                  onChange={(e) => setDrawer({ ...drawer, minutes: e.target.value })}
                />
              </Box>
            </div>
          </div>
        )}
      </SetupDrawer>
    </>
  );
}

/** "17:00" + 30 → "17:30" (a break's end, for its row). */
function addMinutes(hhmm: string, minutes: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const t = (h * 60 + m + minutes) % (24 * 60);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** "Need more times? Make a weekly copy": today's button (a new draft, every week, without the bookings). */
function WeeklyCopyButton({ action }: { action: () => Promise<void> }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(() => action())} className={`${ROWLINK} -mx-1 text-left disabled:no-underline`}>
      {pending ? "Making a copy…" : "Need more times? Make a weekly copy"}
    </button>
  );
}

/** With weekly hours: how much notice people give, and how far ahead they can book (today's choices). */
function BookingWindow({ initial, kind }: { initial: ConferenceSettings; kind: SetupKind }) {
  const w = setupWords(kind);
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">How far ahead {w.bookers} book</p>
      {/* Meetings stack the two boxes on phones, where side by side cut "12 hours ahead" short (D3). */}
      <div className={`grid gap-3 ${kind === "meeting" ? "sm:grid-cols-2" : "grid-cols-2"}`}>
        <Box label="At least">
          <Select name="minNotice" defaultValue={initial.min_notice_hours}>
            {NOTICE_HOURS.map((h) => (
              <option key={h} value={h}>
                {h ? `${noticeLabel(h)} ahead` : noticeLabel(h)}
              </option>
            ))}
          </Select>
        </Box>
        <Box label="Up to">
          <Select name="maxAhead" defaultValue={initial.max_days_ahead}>
            {AHEAD_DAYS.map((d) => (
              <option key={d} value={d}>
                {aheadLabel(d)} ahead
              </option>
            ))}
          </Select>
        </Box>
      </div>
      <p className="text-sm text-muted">{w.Bookers} see these limits when they pick a time</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Step 3: Where you'll meet
// ---------------------------------------------------------------------------------------------------------------

const ways = (w: SetupWords): { value: Mode; label: string; sub: string }[] => [
  { value: "in_person", label: "In person", sub: w.inPersonSub },
  { value: "video", label: "Video", sub: `${w.Bookers} join your Zoom, Meet, or Teams` },
  { value: "phone", label: "Phone call", sub: `You call the number each ${w.booker} gives` },
];

/**
 * How to turn on the waiting room or lobby, opened from the instruction (light check, spec 2026-12-10): four sentences,
 * plus the two Zoom lines today's page had (40 minutes, join before host; built check, engineer 4).
 */
function WaitingRoomSteps() {
  return (
    <>
      <p>Schedule one meeting from your first time to your last, so everyone gets the same link.</p>
      <p>
        <span className="font-semibold">Zoom:</span> turn on the waiting room in the meeting&apos;s settings.
      </p>
      <p>Free Zoom meetings end after 40 minutes, so use a paid or school account for a longer time.</p>
      <p>Turn off &ldquo;join before host&rdquo; so nobody starts the meeting without you.</p>
      <p>
        <span className="font-semibold">Google Meet:</span> set the meeting so people have to ask to join.
      </p>
      <p>
        <span className="font-semibold">Microsoft Teams:</span> set the lobby so people wait until you let them in.
      </p>
    </>
  );
}

/**
 * Where you'll meet. Today's PlaceForm fields and saves (a draft saves what's there with `partial`; live saves all or
 * nothing, and emails nobody), with the explaining text behind ⓘ and each way to meet in its own section. Live, with
 * people booked, a changed place or link says right under its box that they aren't emailed (issue 418), with the way
 * to Your meetings (spec 2026-12-10, M3 1).
 */
export function ConferencePlaceForm(props: Omit<ComponentProps<typeof PlaceInner>, "onCancel">) {
  const [version, setVersion] = useState(0);
  return <PlaceInner key={version} {...props} onCancel={() => setVersion((v) => v + 1)} />;
}

function PlaceInner({
  onCancel,
  action,
  initial,
  hours,
  venue,
  venueSearchEnabled,
  timezone,
  lastRoom,
  lastRoomFrom,
  saved,
  draft,
  booked = 0,
  meetingsHref,
  kind = "conference",
  videoAccounts,
}: {
  action: Action;
  initial: ConferenceSettings;
  /** The waiting room's hours: the first meeting's start to the last one's end (waitingRoomHours). */
  hours: string;
  venue: VenueValue;
  venueSearchEnabled: boolean;
  timezone: string;
  lastRoom?: string | null;
  /** The conference the room came from ("Winter conferences"). */
  lastRoomFrom?: string | null;
  saved: boolean;
  draft?: { next: Next };
  onCancel: () => void;
  /** Live: how many have an upcoming booking, to say they aren't emailed about a change. */
  booked?: number;
  /** Live: Your meetings, for "See the 4 people who booked". */
  meetingsHref?: string;
  kind?: SetupKind;
  /** Zoom and Google for this organizer (spec 2026-12-20 video links); absent when neither is open to them. */
  videoAccounts?: VideoAccounts;
}) {
  const w = setupWords(kind);
  const autosave = Boolean(draft);
  const auto = useAutosaveForm(autosave, "A change to where you'll meet");
  const [editing, setEditing] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  useLiveEdits(!autosave && editing);
  const formRef = useRef<HTMLSpanElement>(null);
  const [modes, setModes] = useState<Mode[]>(modesOf(initial));
  const fromLast = !initial.room && Boolean(lastRoom);
  const [room, setRoom] = useState(initial.room ?? lastRoom ?? "");
  const [roomTouched, setRoomTouched] = useState(false);
  const [link, setLink] = useState(initial.video_link ?? "");
  const [passcode, setPasscode] = useState(initial.video_passcode ?? "");
  const [waiting, setWaiting] = useState(initial.waiting_room_confirmed);
  const [join, setJoin] = useState<VideoJoin>(firstJoin(initial.video_join, initial.video_link, videoAccounts));
  const oneLink = join === "one_link";
  // The pick shown first (decision K4) is saved too, on opening the step: a connected Zoom pre-picked over the saved
  // "one link" only looked chosen, and Publish still asked for a link (owner's test, 2026-12-20).
  useEffect(() => {
    const f = formRef.current?.closest("form");
    if (autosave && f && modesOf(initial).includes("video") && join !== (initial.video_join ?? "one_link")) auto.edited(f);
    // Once, when the step opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A meeting for each booking still needs its account connected (screens 1 and 3).
  const joinReady = oneLink || Boolean(videoAccounts && (videoAccounts.connected[join] !== undefined || videoAccounts.ownerElsewhere));
  const [left, setLeft] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const [venueNow, setVenueNow] = useState<{ name: string; address: string } | null>(null);
  const id = useId();
  const inPerson = modes.includes("in_person");
  const video = modes.includes("video");
  const phone = modes.includes("phone");
  const toggle = (mode: Mode) => setModes((now) => (now.includes(mode) ? now.filter((x) => x !== mode) : [...now, mode]));
  const linkOk = /^https:\/\/\S+$/.test(link.trim());
  // Problems said under each box, once it's been left or Next pressed (L22). The rules are saveMeetingPlace's.
  const problems = {
    room: inPerson && !room.trim() && (tried || left.room) ? "Fill this in" : null,
    link: video && oneLink && link.trim() && !linkOk && (tried || left.link) ? "Paste the whole link. It starts with https://" : video && oneLink && !link.trim() && tried ? "Fill this in" : null,
    passcode: video && oneLink && /\s/.test(passcode) ? "Just the passcode, with no spaces" : null,
    waiting: video && oneLink && !waiting && tried ? "Turn on the waiting room or lobby, then check this box" : null,
  };
  const count = Object.values(problems).filter(Boolean).length;
  const fix =
    count > 1
      ? `Fix the ${count} boxes marked ▲`
      : problems.link
        ? "Fix the meeting link"
        : problems.room
          ? "Add your room"
          : problems.passcode
            ? "Fix the passcode"
            : problems.waiting
              ? "Check the waiting room box"
              : null;
  const leave = (k: string) => () => setLeft((l) => ({ ...l, [k]: true }));
  const describe = (k: keyof typeof problems) => (problems[k] ? `${id}-${k}` : undefined);
  // What the step still needs, before anything's been tried (the step bar says the same, from what's saved).
  // The room offered from last time needs a look only when they meet in person (video only: nothing to check).
  // Until it's been looked at (typed in, or tapped into and left), the copied room isn't saved: the rest saves, the room
  // waits, and the bar keeps saying "Check the room" (spec 2026-12-10, 40; built check, consultant 1).
  const roomUnchecked = fromLast && !roomTouched && inPerson;
  const todo = !modes.length
    ? "Choose how you'll meet"
    : roomUnchecked
      ? "Check the room"
      : video && !joinReady
        ? `Connect ${join === "google" ? "Google" : "Zoom"}`
        : null;
  // Live with people booked: a note right under the box that changed, while it differs from what's saved (M3 1), so it
  // shows above the keyboard. The bar then says it once more after saving, with the way to them.
  const live = !autosave && booked > 0;
  const placeChanged = live && venueNow !== null && (venueNow.name !== (venue.name ?? "") || venueNow.address !== (venue.address ?? ""));
  const roomChanged = live && room !== (initial.room ?? "");
  const linkChanged = live && (link !== (initial.video_link ?? "") || passcode !== (initial.video_passcode ?? ""));
  const who = bookerCount(w, booked);
  // Said in full once, under the first box that changed; under any other, only what it means for that box.
  const firstChanged = placeChanged ? "place" : roomChanged ? "room" : linkChanged ? "link" : null;
  const changedNote = (what: "place" | "room" | "link") =>
    what !== firstChanged ? (
      <span className="block text-foreground">Their calendar invites keep the old {what} too</span>
    ) : (
    <span className="block text-foreground" role="status">
      The {who} who booked aren&apos;t emailed, and their calendar invites keep the old {what}. Reminders not sent yet get the new one.{" "}
      {meetingsHref && (
        <Link href={meetingsHref} className="font-semibold text-brand underline underline-offset-4 dark:text-foreground">
          See the {who} who booked
        </Link>
      )}
    </span>
  );

  return (
    <ActionForm
      action={action}
      resetOnSuccess={false}
      className={COLUMN}
      onEdit={autosave ? auto.edited : () => (setEditing(true), setJustSaved(false))}
      onSuccess={
        autosave
          ? auto.saved
          : () => {
              setEditing(false);
              setJustSaved(true);
            }
      }
      onError={autosave ? auto.failed : undefined}
      quiet={autosave}
      // Live with people booked, the bar says it was saved and who wasn't emailed (spec 2026-12-10, 61): no toast too.
      noToast={autosave || booked > 0}
    >
      <span ref={formRef} hidden />
      {autosave && <input type="hidden" name="partial" value="1" />}
      {autosave ? <p className="-mt-1 mb-2 text-sm text-muted sm:mb-3">In person, on video, by phone, or any mix</p> : <div className="sm:mb-1" />}
      <div className="mb-4 flex-1">
        <div className={CARD}>
          <fieldset>
            <legend className="text-sm font-semibold">How will you meet?</legend>
            <p className="text-sm text-muted">Check all that work. With more than one, each {w.booker} picks</p>
            <div className="mt-2 space-y-2">
              {ways(w).map((way) => (
                <label
                  key={way.value}
                  className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${modes.includes(way.value) ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-field-border"}`}
                >
                  <input type="checkbox" name="modes" value={way.value} checked={modes.includes(way.value)} onChange={() => toggle(way.value)} className="h-5 w-5 shrink-0 accent-[var(--brand)]" />
                  <span className="text-sm">
                    <span className="block font-semibold">{way.label}</span>
                    <span className="block text-muted">{way.sub}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {inPerson && (
            <section className="space-y-4 border-t border-border pt-4">
              <h2 className="!mb-2 text-base font-semibold sm:!mb-3">In person</h2>
              <VenuePicker
                required={!autosave}
                markRequired
                searchEnabled={venueSearchEnabled}
                initial={venue}
                timezone={timezone}
                kind={w.placeKind}
                example={w.placeExample}
                // Live: the place as it now stands, for the note under it.
                onChange={live ? (v) => setVenueNow({ name: v.name ?? "", address: v.address ?? "" }) : undefined}
              />
              {placeChanged && <p className="-mt-2 text-sm">{changedNote("place")}</p>}
              <div className="grid gap-1.5">
                {roomUnchecked && autosave && <input type="hidden" name="room" value="" />}
                <Box
                  label="Room and directions"
                  problem={problems.room}
                  problemId={`${id}-room`}
                  hint={roomChanged ? changedNote("room") : fromLast ? undefined : `In each ${w.booker}'s confirmation and reminder`}
                >
                  <Textarea
                    name={roomUnchecked && autosave ? undefined : "room"}
                    required={!autosave}
                    // A draft saves without it (the partial save), but it's still needed to publish: its asterisk shows.
                    data-mark-required
                    rows={1}
                    maxLength={200}
                    value={room}
                    onChange={(e) => {
                      setRoom(e.target.value);
                      setRoomTouched(true);
                    }}
                    onBlur={(e) => {
                      leave("room")();
                      // Tapped into and left as it was: that's checking it. Now it saves.
                      if (roomUnchecked) {
                        setRoomTouched(true);
                        if (autosave && e.currentTarget.form) auto.edited(e.currentTarget.form);
                      }
                    }}
                    enterKeyHint="next"
                    aria-invalid={Boolean(problems.room) || undefined}
                    aria-describedby={describe("room")}
                    placeholder="For example, Room 214, purple hallway, 3rd door on the left"
                    className={`min-h-11! resize-none [field-sizing:content] ${bad(problems.room)} ${fromLast && !roomTouched ? "border-warning" : ""}`}
                  />
                </Box>
                {fromLast && !roomTouched && (
                  <p className="flex gap-1.5 text-sm font-medium text-warning">
                    <span aria-hidden>◆</span>
                    <span>
                      {lastRoomFrom ? `From ${lastRoomFrom}` : "From your last event"}. In each {w.booker}&apos;s confirmation and reminder
                    </span>
                  </p>
                )}
              </div>
              <Info name="About waiting outside your room" line={<>{w.Bookers} wait outside your room</>}>
                <p>{w.waitOutside} You invite them in when you&apos;re ready.</p>
              </Info>
            </section>
          )}

          {video && (
            <section className="space-y-4 border-t border-border pt-4">
              <h2 className="!mb-2 text-base font-semibold sm:!mb-3">Video</h2>
              {videoAccounts && videoAccounts.providers.length > 0 && (
                <VideoJoinChoice
                  v={videoAccounts}
                  join={join}
                  onJoin={(j) => {
                    setJoin(j);
                    const f = formRef.current?.closest("form");
                    if (autosave && f) auto.edited(f);
                  }}
                  booker={w.booker}
                  bookers={w.bookers}
                  title={kind === "meeting" ? "Meeting" : "Conference"}
                  child={kind !== "meeting"}
                />
              )}
              {!oneLink ? (
                // Kept as they are, so switching back to one link finds them again.
                <>
                  <input type="hidden" name="videoLink" value={link} />
                  <input type="hidden" name="videoPasscode" value={passcode} />
                  {waiting && <input type="hidden" name="waitingRoom" value="on" />}
                </>
              ) : (
              <>
              <Box
                label="Meeting link"
                problem={problems.link}
                problemId={`${id}-link`}
                // Only what's true (M2 panel 27; who else can read it is issue 450). A passcode change counts as the link.
                hint={linkChanged ? changedNote("link") : `Never on your public page. ${w.Bookers} get it when they book`}
              >
                <Input
                  name="videoLink"
                  // A draft says what's wrong with the link itself (once, under the box); the server checks it too.
                  type={autosave ? "text" : "url"}
                  inputMode="url"
                  required={!autosave}
                  data-mark-required
                  maxLength={500}
                  value={link}
                  enterKeyHint="next"
                  onBlur={leave("link")}
                  aria-invalid={Boolean(problems.link) || undefined}
                  aria-describedby={describe("link")}
                  className={bad(problems.link)}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (!/\s/.test(v.trim())) return setLink(v);
                    // A whole pasted invitation becomes just its link and passcode (today's rule).
                    setLink(linkFrom(v));
                    const code = passcodeFrom(v);
                    if (code) setPasscode(code);
                  }}
                />
              </Box>
              <button
                type="button"
                aria-disabled={!linkOk || undefined}
                className={`${linkOk ? OUTLINE : OFF} -mt-2`}
                onClick={() => linkOk && window.open(link.trim(), "_blank", "noopener,noreferrer")}
              >
                Test the link
              </button>
              <Box label="Passcode (optional)" problem={problems.passcode} problemId={`${id}-passcode`} hint="Shown next to the link, if your meeting needs one">
                <Input
                  name="videoPasscode"
                  maxLength={50}
                  value={passcode}
                  enterKeyHint="done"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={Boolean(problems.passcode) || undefined}
                  aria-describedby={describe("passcode")}
                  onChange={(e) => setPasscode(e.target.value.trim())}
                  className={`sm:max-w-xs ${bad(problems.passcode)}`}
                />
              </Box>
              {/* The instruction once, then a box that doesn't repeat it, and one way to the steps (spec 2026-12-10, light
                  check and M3 4). "Waiting room or lobby" fits Zoom, Meet, and Teams. */}
              <p className="text-sm">Use one meeting link for the whole time ({hours}), with its waiting room or lobby on</p>
              <div className="grid gap-1">
                <label className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${problems.waiting ? "border-danger" : "border-field-border"}`}>
                  <input
                    type="checkbox"
                    name="waitingRoom"
                    required={!autosave}
                    checked={waiting}
                    onChange={(e) => setWaiting(e.target.checked)}
                    aria-invalid={Boolean(problems.waiting) || undefined}
                    aria-describedby={describe("waiting")}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
                  />
                  <span>
                    <span className="block font-semibold">The waiting room or lobby is on for this link</span>
                    <span className="block text-muted">So the next {w.booker} waits until you let them in</span>
                  </span>
                </label>
                {problems.waiting && <FieldProblem id={`${id}-waiting`}>{problems.waiting}</FieldProblem>}
                <div className="flex flex-wrap items-center gap-x-4">
                  <Info name="How to turn on the waiting room or lobby" line={<>How to turn it on</>}>
                    <WaitingRoomSteps />
                  </Info>
                  {problems.waiting && (
                    // Does what unchecking Video above does.
                    <button type="button" onClick={() => toggle("video")} className="min-h-11 text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground">
                      Or uncheck Video
                    </button>
                  )}
                </div>
              </div>
              </>
              )}
            </section>
          )}

          {phone && (
            <section className="space-y-2 border-t border-border pt-4 sm:space-y-3">
              <h2 className="text-base font-semibold">Phone call</h2>
              <Info name="About phone calls" line={<>{w.Bookers} give the number to call when they book</>}>
                <p>It&apos;s on your Meetings page and in your calendar invite. We never ask for your number or share it.</p>
                <p>
                  Calling from your own phone? In the US, dial *67 before the number to hide yours. Some {w.bookers} don&apos;t answer hidden numbers, so {w.callFrom} or calling app
                  works best.
                </p>
              </Info>
            </section>
          )}
        </div>
      </div>
      {draft ? (
        <DraftBar
          status={auto.status}
          retry={auto.retry}
          next={draft.next}
          todo={todo}
          calm={!modes.length}
          todoOverSaved={roomUnchecked}
          fix={fix}
          fixCount={count}
          partial
          onNextTry={() => {
            setTried(true);
            const f = formRef.current?.closest("form");
            // Today's rules: the place saves without what's still to come; Next says what that is first.
            const needs = (inPerson && !room.trim()) || (video && oneLink && (!linkOk || !waiting)) || (video && oneLink && /\s/.test(passcode));
            if (needs) f?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
            return !needs || tried;
          }}
        />
      ) : (
        <LiveBar
          editing={editing}
          justSaved={justSaved}
          saved={saved}
          disabled={!modes.length}
          onCancel={onCancel}
          // S10, L50: nobody booked, nobody expects an email, so just "Not saved yet".
          unsavedNext={booked > 0 ? "Nothing changes until you save" : null}
          savedLine={booked > 0 ? `Saved. The ${who} who booked weren't emailed` : undefined}
          savedAction={
            booked > 0 && meetingsHref ? (
              <Link href={meetingsHref} className={`${OUTLINE} shrink-0`}>
                See the {who}
              </Link>
            ) : undefined
          }
        />
      )}
    </ActionForm>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// More options (weekly hours): days off, how far ahead families book, and the contact email
// ---------------------------------------------------------------------------------------------------------------

type DayOff = { key: number; from: string; to: string };

/** "Mon, Feb 15", or "Mar 15 – Mar 19" for a run of days. */
const runWords = (r: { from: string; to: string }) =>
  r.to && r.to !== r.from ? `${formatDate(r.from, { weekday: undefined, year: undefined })} – ${formatDate(r.to, { weekday: undefined, year: undefined })}` : formatDate(r.from, { year: undefined });

/**
 * More options. A draft: three cards that each save themselves (saveDaysOff, saveMeetingTimes with part "extras",
 * saveMeetingContact), under one bar that names the part that failed (E8). Live: days off save with Save, as today's
 * Days off tab did, and the contact email saves itself, as it did there.
 */
export function ConferenceOptions({
  daysOff,
  times,
  contact,
  initial,
  closedDates,
  contactEmail,
  next,
  live,
  weekly = true,
  kind = "conference",
}: {
  /** Days off are for weekly hours only (a published one-day conference has just its contact email here). */
  weekly?: boolean;
  kind?: SetupKind;
  daysOff: Action;
  times: Action;
  contact: Action;
  initial: ConferenceSettings;
  closedDates: string[];
  contactEmail: string | null;
  next: Next;
  live?: boolean;
}) {
  const w = setupWords(kind);
  const offAuto = useAutosaveForm(!live, "A change to your days off");
  const [offVersion, setOffVersion] = useState(0);
  const windowAuto = useAutosaveForm(!live, `A change to how far ahead ${w.bookers} book`);
  const contactAuto = useAutosaveForm(true, "A change to your contact email");
  const parts = [
    { what: "Days off", s: offAuto },
    { what: "How far ahead", s: windowAuto },
    { what: "Contact email", s: contactAuto },
  ];
  const failed = parts.find((p) => p.s.status.kind === "failed");
  const incomplete = parts.find((p) => p.s.status.kind === "incomplete");
  const status: AutoStatus = failed
    ? failed.s.status
    : incomplete
      ? incomplete.s.status
      : parts.some((p) => p.s.status.kind === "saving" || p.s.status.kind === "waiting")
        ? { kind: "saving" }
        : parts.some((p) => p.s.status.kind === "saved")
          ? { kind: "saved" }
          : { kind: "idle" };
  const [email, setEmail] = useState(contactEmail ?? "");
  const [emailLeft, setEmailLeft] = useState(false);
  const emailProblem = email.trim() && !email.includes("@") && emailLeft ? "Check the email address. It needs an @" : null;
  const id = useId();
  return (
    <div className={COLUMN}>
      {!live ? <p className="-mt-1 mb-2 text-sm text-muted sm:mb-3">All optional, now or later</p> : <div className="sm:mb-1" />}
      <div className="mb-4 flex-1 space-y-3 sm:space-y-4">
        {weekly && <DaysOffCard key={offVersion} action={daysOff} closedDates={closedDates} auto={live ? null : offAuto} onCancel={() => setOffVersion((v) => v + 1)} w={w} />}
        {!live && (
          <ActionForm action={times} resetOnSuccess={false} className={CARD} onEdit={windowAuto.edited} onSuccess={windowAuto.saved} onError={windowAuto.failed} quiet noToast>
            <input type="hidden" name="part" value="extras" />
            <BookingWindow initial={initial} kind={kind} />
          </ActionForm>
        )}
        <ActionForm action={contact} resetOnSuccess={false} className={CARD} onEdit={contactAuto.edited} onSuccess={contactAuto.saved} onError={contactAuto.failed} quiet noToast>
          <Box label="Contact email (optional)" problem={emailProblem} problemId={`${id}-email`} hint={`Shown only when every time is booked, so ${w.bookers} can ask about another`}>
            <Input
              name="contactEmail"
              type="email"
              inputMode="email"
              maxLength={200}
              autoComplete="email"
              enterKeyHint="done"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setEmailLeft(true)}
              aria-invalid={Boolean(emailProblem) || undefined}
              aria-describedby={emailProblem ? `${id}-email` : undefined}
              className={bad(emailProblem)}
            />
          </Box>
          {live && <ContactStatus status={contactAuto.status} retry={contactAuto.retry} />}
        </ActionForm>
      </div>
      {!live && (
        <DraftBar
          status={status}
          retry={failed ? failed.s.retry : (incomplete?.s.retry ?? (() => {}))}
          next={next}
          fix={emailProblem ? "Fix the email first" : null}
          failedWhat={failed ? failed.what : undefined}
        />
      )}
    </div>
  );
}

/** Days off as rows with Edit, and a drawer to add or change one (the break drawer's shape). */
function DaysOffCard({
  action,
  closedDates,
  auto,
  onCancel,
  w,
}: {
  action: Action;
  closedDates: string[];
  auto: ReturnType<typeof useAutosaveForm> | null;
  onCancel?: () => void;
  w: SetupWords;
}) {
  const [rows, setRows] = useState<DayOff[]>(() => dateRuns(closedDates).map((r, i) => ({ key: i, ...r })));
  const [nextKey, setNextKey] = useState(100);
  const [drawer, setDrawer] = useState<{ key: number | null; from: string; to: string } | null>(null);
  const [tried, setTried] = useState(false);
  const [editing, setEditing] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  useLiveEdits(!auto && editing);
  const anchor = useRef<HTMLSpanElement>(null);
  const changed = () => {
    if (!auto) {
      setEditing(true);
      setJustSaved(false);
      return;
    }
    setTimeout(() => {
      const f = anchor.current?.closest("form");
      if (f) auto.edited(f);
    }, 0);
  };
  const offDates = [...new Set(rows.flatMap((d) => datesBetween(d.from, d.to || d.from)))];
  const saveRow = () => {
    if (!drawer) return;
    if (!drawer.from) return setTried(true);
    const to = drawer.to && drawer.to >= drawer.from ? drawer.to : drawer.from;
    setRows((rs) => (drawer.key === null ? [...rs, { key: nextKey, from: drawer.from, to }] : rs.map((r) => (r.key === drawer.key ? { ...r, from: drawer.from, to } : r))));
    if (drawer.key === null) setNextKey((k) => k + 1);
    setDrawer(null);
    setTried(false);
    changed();
  };
  const id = useId();
  return (
    <>
      <ActionForm
        action={action}
        resetOnSuccess={false}
        className={CARD}
        onEdit={auto ? auto.edited : () => changed()}
        onSuccess={
          auto
            ? auto.saved
            : () => {
                setEditing(false);
                setJustSaved(true);
              }
        }
        onError={auto ? auto.failed : undefined}
        quiet={Boolean(auto)}
        noToast={Boolean(auto)}
      >
        <span ref={anchor} hidden />
        <h2 className="!mb-2 text-base font-semibold sm:!mb-3">Days off</h2>
        {rows.length > 0 ? (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {rows
              .slice()
              .sort((a, b) => a.from.localeCompare(b.from))
              .map((r) => (
                <li key={r.key} className="flex items-center justify-between gap-3 px-3 py-1 text-sm">
                  <span className="font-semibold">{r.from ? runWords(r) : "No day picked"}</span>
                  <button type="button" className={ROWLINK} aria-label={`Edit ${r.from ? runWords(r) : "day off"}`} onClick={() => setDrawer({ key: r.key, from: r.from, to: r.to === r.from ? "" : r.to })}>
                    Edit
                  </button>
                </li>
              ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No days off yet. {w.Bookers} can book any week you meet</p>
        )}
        {offDates.map((d) => (
          <input key={d} type="hidden" name="closedDate" value={d} />
        ))}
        {offDates.length > 60 && <p className="text-sm font-semibold text-danger">Add up to 60 days off in all</p>}
        <button
          type="button"
          className={OUTLINE}
          onClick={() => {
            setTried(false);
            setDrawer({ key: null, from: "", to: "" });
          }}
        >
          + Add a day off
        </button>
        {!auto && <LiveBar editing={editing} justSaved={justSaved} onCancel={onCancel} />}
      </ActionForm>
      <SetupDrawer
        open={Boolean(drawer)}
        title={drawer?.key === null ? "Add a day off" : "Edit day off"}
        sub="No meetings are booked on it"
        onClose={() => setDrawer(null)}
        onEnter={saveRow}
        foot={
          <DrawerFoot
            after={
              drawer && drawer.key !== null ? (
                <button
                  type="button"
                  className={`${DANGER_OUTLINE} w-full`}
                  onClick={() => {
                    setRows((rs) => rs.filter((r) => r.key !== drawer.key));
                    setDrawer(null);
                    changed();
                  }}
                >
                  Remove day off
                </button>
              ) : undefined
            }
          >
            <button type="button" className={OUTLINE} onClick={() => setDrawer(null)}>
              Cancel
            </button>
            <button type="button" className={FILLED} onClick={saveRow}>
              {drawer?.key === null ? "Add day off" : "Save day off"}
            </button>
          </DrawerFoot>
        }
      >
        {drawer && (
          <div className="space-y-4">
            <Box label="Day off" problem={tried && !drawer.from ? "Fill this in" : null} problemId={`${id}-from`}>
              <DateField value={drawer.from} onChange={(e) => setDrawer({ ...drawer, from: e.target.value })} aria-describedby={tried && !drawer.from ? `${id}-from` : undefined} />
            </Box>
            <Box label="Through (optional)" hint="Leave it blank for a single day">
              <DateField min={drawer.from} value={drawer.to} onChange={(e) => setDrawer({ ...drawer, to: e.target.value })} />
            </Box>
          </div>
        )}
      </SetupDrawer>
    </>
  );
}

/** A card that saves itself inside a page whose bar is elsewhere. */
function ContactStatus({ status, retry }: { status: AutoStatus; retry: () => void }) {
  return (
    <p className="text-sm empty:hidden" role="status">
      {status.kind === "failed" ? (
        <span className="font-semibold text-danger">
          <span aria-hidden>▲ </span>Not saved.{" "}
          {status.retry ? (
            // The retry named once, as "try again" (spec 2026-12-10, light check L4).
            <>
              Check your connection, then{" "}
              {/* 44 px tall to tap, but kept in the sentence's line (built check, 68). */}
              <button type="button" onClick={retry} className="-my-3 inline-block py-3 underline underline-offset-4">
                try again
              </button>
            </>
          ) : (
            status.error
          )}
        </span>
      ) : status.kind === "saving" || status.kind === "waiting" ? (
        <span className="text-muted">Saving…</span>
      ) : status.kind === "saved" ? (
        <span className="font-medium">
          <span aria-hidden className="text-success">
            ✓{" "}
          </span>
          Saved
        </span>
      ) : null}
    </p>
  );
}

/**
 * Publish waits for the contact email (spec 2026-12-10, M2 panel 19; a bug on built conferences too): one shared state
 * that the email box and the pinned bar both read. The box's save says how it ended (useAutosaveForm's onResult), and a
 * Publish pressed while it saves waits for that: publishes once it's saved, or stops at the box if it isn't.
 */
type Gate = {
  auto: ReturnType<typeof useAutosaveForm>;
  /** Publish was pressed while the email was saving. */
  waiting: boolean;
  /** The email didn't save when Publish needed it. */
  stopped: boolean;
  press: () => "go" | "wait" | "stop";
  publishRef: RefObject<HTMLSpanElement | null>;
};
const GateContext = createContext<Gate | null>(null);
/** How long Publish waits for the contact email to save before saying it didn't. */
const PUBLISH_WAIT_MS = 10_000;

const focusContact = () => document.querySelector<HTMLInputElement>('input[name="contactEmail"]')?.focus();

export function PublishGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<"idle" | "waiting" | "stopped">("idle");
  const publishRef = useRef<HTMLSpanElement>(null);
  const phaseRef = useRef(phase);
  // A save that never comes back (a dropped connection) doesn't keep Publish waiting: after this long, the box says it
  // didn't save, with "try again" (built check, engineer 3).
  const giveUp = useRef<ReturnType<typeof setTimeout> | null>(null);
  const goTo = (p: typeof phase) => {
    phaseRef.current = p;
    setPhase(p);
    if (p !== "waiting" && giveUp.current) {
      clearTimeout(giveUp.current);
      giveUp.current = null;
    }
  };
  useEffect(
    () => () => {
      if (giveUp.current) clearTimeout(giveUp.current);
    },
    [],
  );
  const auto = useAutosaveForm(true, "A change to your contact email", (result) => {
    if (result.kind === "saved") {
      const was = phaseRef.current;
      goTo("idle");
      // Saved while Publish waited: publish now, as the button would have.
      if (was === "waiting") requestAnimationFrame(() => publishRef.current?.querySelector<HTMLButtonElement>("button")?.click());
    } else if (phaseRef.current === "waiting") {
      goTo("stopped");
      focusContact();
    }
  });
  const kind = auto.status.kind;
  const failed = kind === "failed" || kind === "incomplete";
  const gate: Gate = {
    auto,
    waiting: phase === "waiting",
    // Fixed (or cleared) since: the bar goes back to Ready.
    stopped: phase === "stopped" && failed,
    publishRef,
    press: () => {
      if (kind === "saving" || kind === "waiting") {
        goTo("waiting");
        if (!giveUp.current) {
          giveUp.current = setTimeout(() => {
            giveUp.current = null;
            // Said as a dropped connection: the box offers "try again", and the bar says it isn't published yet.
            if (phaseRef.current === "waiting") auto.failed("Something went wrong. Please try again.");
          }, PUBLISH_WAIT_MS);
        }
        // Don't sit out the pause before an autosave: send it now.
        if (kind === "waiting") auto.retry();
        return "wait";
      }
      if (failed) {
        goTo("stopped");
        focusContact();
        return "stop";
      }
      return "go";
    },
  };
  return <GateContext value={gate}>{children}</GateContext>;
}

/**
 * The Publish step's pinned bar: while the contact email saves it says Publish is waiting, and if the email didn't save,
 * that it isn't published yet (light check L4, M3 3). It stays the one Publish button, in the muted not-ready style
 * meanwhile (aria-disabled), so focus never leaves it (built check, engineer 2); pressed then, it goes to the box.
 */
export function GatedPublishBar({ status, action }: { status: BarStatus; action: ReactNode }) {
  const gate = useContext(GateContext);
  const held = Boolean(gate && (gate.waiting || gate.stopped));
  const shown: BarStatus = gate?.waiting
    ? { kind: "held", head: "Waiting for your contact email", sub: "Publishes once it saves" }
    : gate?.stopped
      ? { kind: "held", head: "Not published yet", sub: "Contact email didn't save", warn: true }
      : status;
  const publishRef = gate?.publishRef;
  useEffect(() => {
    const button = publishRef?.current?.querySelector("button");
    if (!button) return;
    if (held) button.setAttribute("aria-disabled", "true");
    else button.removeAttribute("aria-disabled");
  }, [held, publishRef]);
  return (
    <SetupBar
      status={shown}
      stack="lines"
      action={
        <span
          ref={publishRef}
          className={
            held
              ? "contents [&_button]:border-[1.5px]! [&_button]:border-field-border! [&_button]:bg-surface! [&_button]:text-foreground! [&_button]:hover:border-brand!"
              : "contents"
          }
          onClickCapture={(e) => {
            if (!gate || !(e.target as Element).closest("button")) return;
            if (gate.press() !== "go") {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
        >
          {action}
        </span>
      }
    />
  );
}

/** Publish's optional contact email (one day), saving itself as today's did; Publish waits for it (PublishGate). */
export function PublishContactEmail(props: { action: Action; initial: string | null; kind?: SetupKind }) {
  const gate = useContext(GateContext);
  if (!gate) {
    return (
      <PublishGate>
        <PublishContactEmail {...props} />
      </PublishGate>
    );
  }
  return <ContactBox {...props} gate={gate} />;
}

function ContactBox({ action, initial, kind = "conference", gate }: { action: Action; initial: string | null; kind?: SetupKind; gate: Gate }) {
  const { auto } = gate;
  const w = setupWords(kind);
  const [email, setEmail] = useState(initial ?? "");
  const [left, setLeft] = useState(false);
  const id = useId();
  const problem = email.trim() && !email.includes("@") && left ? "Check the email address. It needs an @" : null;
  return (
    <ActionForm action={action} resetOnSuccess={false} className="space-y-1" onEdit={auto.edited} onSuccess={auto.saved} onError={auto.failed} quiet noToast>
      <Box label="Contact email (optional)" problem={problem} problemId={`${id}-email`} hint={`Shown only when every time is booked, so ${w.bookers} can ask about another`}>
        <Input
          name="contactEmail"
          type="email"
          inputMode="email"
          maxLength={200}
          autoComplete="email"
          enterKeyHint="done"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setLeft(true)}
          aria-invalid={Boolean(problem) || undefined}
          aria-describedby={problem ? `${id}-email` : undefined}
          className={bad(problem)}
        />
      </Box>
      {/* "Saving…" said once while Publish waits: the bar says what it's waiting for. */}
      {!gate.waiting && <ContactStatus status={auto.status} retry={auto.retry} />}
    </ActionForm>
  );
}
