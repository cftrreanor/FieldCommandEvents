"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActionForm, ActionFormMessage } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Button, Field, Select, Textarea } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { DateField } from "@/components/date-field";
import { TimeField } from "@/components/time-field";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** An open time a meeting can move to: its value (when it starts) and how it reads, grouped by day. */
export type OpenSlot = { value: string; day: string; label: string };

/** The days a typed-in time can be on (the event's dates, in its time zone). */
export type DayRange = { min: string; max: string; zone: string };

const dialogClass =
  // team-window: in dark mode a raised color with a visible edge, over a darker page (globals.css).
  "team-window m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border border-border p-0 text-foreground shadow-elevated open:flex open:flex-col " +
  // Phones: a bottom sheet, like the setup drawer (components/setup-drawer.tsx, mobile standards 2). It sits on the
  // keyboard (--kb) and is never taller than what's visible (--vvh), so its title and buttons stay in view (L40).
  "max-sm:mx-0 max-sm:mt-auto max-sm:mb-[var(--kb,0px)] max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 " +
  "max-h-[calc(var(--vvh,100dvh)-0.75rem)]";

/**
 * A button that opens a dialog; the dialog closes on its own Cancel, a click outside, or a successful save. On phones
 * it opens from the bottom edge: the title (and `sub`) stay at the top, the middle scrolls, and the buttons stay at the
 * bottom. From 640 px it's the centered window.
 */
function DialogButton({
  label,
  title,
  sub,
  className,
  children,
}: {
  label: string;
  title: string;
  /** A line under the title that stays with it ("Now: …"), on one line. */
  sub?: string;
  className?: string;
  children: (close: () => void) => ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  // A fresh form each time it opens.
  const [opened, setOpened] = useState(0);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  const close = () => setOpen(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpened((n) => n + 1);
          setOpen(true);
        }}
        className={className}
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-label={title}
        onClose={close}
        onClick={(e) => e.target === e.currentTarget && close()}
        className={dialogClass}
      >
        {open && (
          <div key={opened} className="flex min-h-0 flex-1 flex-col">
            {/* The sheet's head: it never scrolls away under the keyboard, and a rule ends it on phones. */}
            <div className={sub ? "border-b border-border pb-2 sm:border-0" : ""}>
              <h2 className="px-4 pt-4 text-xl font-semibold leading-tight sm:px-6 sm:pt-6">{title}</h2>
              {sub && <p className="mt-1 truncate px-4 text-sm text-muted sm:px-6">{sub}</p>}
            </div>
            {children(close)}
          </div>
        )}
      </dialog>
    </>
  );
}

/** The window's middle, which scrolls. */
function Body({ children }: { children: ReactNode }) {
  return <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-4 pt-3 sm:px-6">{children}</div>;
}

/** The window's foot: the server's message right above the buttons (so it shows with the keyboard up), then the buttons,
 * stacked full width with the main one first on phones, side by side at the right from 640 px. */
function Foot({ children }: { children: ReactNode }) {
  return (
    <div className="border-t border-border pb-[env(safe-area-inset-bottom)] sm:border-0 sm:pb-0">
      <ActionFormMessage className="mx-4 mt-3 sm:mx-6" />
      <div className="grid gap-2 px-4 py-3 sm:flex sm:flex-row-reverse sm:justify-start sm:px-6 sm:pb-6 sm:pt-0">{children}</div>
    </div>
  );
}

/** The button on each card that opens a window: 44 px, filling its half of the card's foot on phones. */
const OUTLINE = "inline-flex min-h-11 w-full items-center justify-center rounded-md border px-3 text-sm font-semibold";

/** The optional note added to the email the family gets. */
function NoteField({ who }: { who: string }) {
  return (
    <Field label="Add a note to the email (optional)" hint={`${who} sees it in the email we send, under your name.`}>
      <Textarea name="note" rows={3} maxLength={1000} placeholder="e.g. Sorry for the change. Something came up at that time." />
    </Field>
  );
}

/**
 * Reschedule: pick an open time, or type in a day and time (any time on the
 * event's days, even outside the open hours), with an optional note. The
 * database checks the time is free and on one of the event's days.
 */
export function RescheduleButton({
  who,
  them,
  current,
  slots,
  days,
  action,
}: {
  /** "Ava Lopez's family", or the person's name. */
  who: string;
  /** "the family", or "them". */
  them: string;
  /** The meeting's time now, as it reads. */
  current: string;
  slots: OpenSlot[];
  days: DayRange;
  action: Action;
}) {
  const [how, setHow] = useState<"open" | "custom">(slots.length ? "open" : "custom");
  const oneDay = days.min === days.max;
  const byDay = [...new Set(slots.map((s) => s.day))];
  return (
    <DialogButton
      label="Reschedule"
      title={`Reschedule the meeting with ${who}`}
      sub={`Now: ${current}`}
      // On phones, outlined buttons with room between them (text links were hard to tap).
      className={`${OUTLINE} border-field-border bg-surface text-brand hover:bg-background dark:text-foreground`}
    >
      {(close) => (
        <ActionForm action={action} resetOnSuccess={false} onSuccess={close} messageInside className="flex min-h-0 flex-1 flex-col">
          <Body>
            <fieldset className="space-y-1">
              <legend className="sr-only">New time</legend>
              <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
                <input
                  type="radio"
                  name="how"
                  value="open"
                  checked={how === "open"}
                  onChange={() => setHow("open")}
                  disabled={!slots.length}
                  className="team-radio"
                />
                Pick an open time{!slots.length && <span className="font-normal text-muted"> (none left)</span>}
              </label>
              {how === "open" && (
                <Select name="slot" required aria-label="Open time" defaultValue="">
                  <option value="" disabled>
                    Choose a time
                  </option>
                  {byDay.map((d) => (
                    <optgroup key={d} label={d}>
                      {slots
                        .filter((s) => s.day === d)
                        .map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </Select>
              )}
              <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
                <input type="radio" name="how" value="custom" checked={how === "custom"} onChange={() => setHow("custom")} className="team-radio" />
                Type in a {oneDay ? "time" : "day and time"}
              </label>
              {how === "custom" && (
                <div className="space-y-1">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {oneDay ? (
                      <input type="hidden" name="date" value={days.min} />
                    ) : (
                      <Field label="Day">
                        <DateField name="date" required min={days.min} max={days.max} />
                      </Field>
                    )}
                    <Field label={`Start time (${days.zone})`}>
                      <TimeField name="time" required step={5} />
                    </Field>
                  </div>
                  <p className="text-sm text-muted">Any time {oneDay ? "that day" : "on the event's days"}, even outside your open hours. It can&apos;t overlap another meeting.</p>
                </div>
              )}
            </fieldset>
            <NoteField who={who} />
          </Body>
          <Foot>
            {/* The window's one filled button, filled even before a time is picked (data-solid): tapping it early says what's missing. */}
            <SubmitButton pendingText="Moving…" data-solid className="w-full sm:w-auto">
              Reschedule and email {them}
            </SubmitButton>
            {/* The way out names what you keep (L13). */}
            <Button type="button" variant="secondary" onClick={close} className="w-full sm:w-auto">
              Never mind
            </Button>
          </Foot>
        </ActionForm>
      )}
    </DialogButton>
  );
}

/** Cancel, with what happens spelled out and an optional note for the email. */
export function CancelMeetingButton({ who, them, action }: { who: string; them: string; action: Action }) {
  return (
    <DialogButton
      label="Cancel meeting"
      title={`Cancel the meeting with ${who}?`}
      // Quieter than Reschedule in both modes (dark mode's muted text is white, lesson L6).
      className={`${OUTLINE} border-danger/60 bg-surface text-danger hover:bg-danger/10`}
    >
      {(close) => (
        <ActionForm action={action} resetOnSuccess={false} onSuccess={close} messageInside className="flex min-h-0 flex-1 flex-col">
          <Body>
            <ul className="list-disc space-y-1 pl-5 text-sm leading-6 text-muted">
              <li>We email {them} that it&apos;s canceled, with an update for their calendar.</li>
              <li>Their details are deleted, and the time opens up again.</li>
            </ul>
            <NoteField who={who} />
          </Body>
          <Foot>
            <SubmitButton variant="warn" pendingText="Canceling…" className="w-full sm:w-auto">
              Cancel and email {them}
            </SubmitButton>
            <Button type="button" variant="secondary" onClick={close} className="w-full sm:w-auto">
              Keep the meeting
            </Button>
          </Foot>
        </ActionForm>
      )}
    </DialogButton>
  );
}
