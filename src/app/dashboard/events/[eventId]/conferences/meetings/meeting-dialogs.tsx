"use client";

import { useState, type ReactNode } from "react";
import { ActionForm, ActionFormMessage } from "@/components/action-form";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { SubmitButton } from "@/components/submit-button";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { DateField } from "@/components/date-field";
import { TimeField } from "@/components/time-field";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** An open time a meeting can move to: its value (when it starts) and how it reads, grouped by day. */
export type OpenSlot = { value: string; day: string; label: string };

/** The days a typed-in time can be on (the event's dates, in its time zone). */
export type DayRange = { min: string; max: string; zone: string };

/**
 * A button that opens a window on the shared window (src/components/setup-drawer.tsx): from the bottom on phones; from
 * 820 px a form slides in from the side (`shape="side"`) and a question is a box in the middle (`shape="center"`). The
 * title (and `sub`) stay at the top, the middle scrolls, and the buttons stay at the bottom, with the server's message
 * right above them (so it shows with the keyboard up). It closes on its way-out button, Escape, the phone's Back, a tap
 * outside, or a successful save. The form goes around the whole window, so the buttons in its foot send it.
 */
function DialogButton({
  label,
  title,
  sub,
  className,
  action,
  shape,
  foot,
  footNote,
  children,
}: {
  label: string;
  title: string;
  /** A line under the title that stays with it ("Now: …"). */
  sub?: string;
  className?: string;
  action: Action;
  shape: "side" | "center";
  /** The buttons: the way out first, then the action (stacked full width on phones, the action on top). */
  foot: (close: () => void) => ReactNode;
  /** A line right above the buttons: what pressing the action does ("We'll email … a new invite."). */
  footNote?: ReactNode;
  /** The window's middle, which scrolls. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // A fresh form each time it opens.
  const [opened, setOpened] = useState(0);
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
      <ActionForm key={opened} action={action} resetOnSuccess={false} onSuccess={close} messageInside className="contents">
        <SetupDrawer
          open={open}
          shape={shape}
          size="lg"
          title={title}
          sub={sub}
          onClose={close}
          foot={
            <DrawerFoot
              stack
              note={
                <>
                  {footNote && <p className="text-sm leading-6 text-muted">{footNote}</p>}
                  <ActionFormMessage />
                </>
              }
            >
              {foot(close)}
            </DrawerFoot>
          }
        >
          {open && <div className="space-y-3 pb-1 sm:space-y-4">{children}</div>}
        </SetupDrawer>
      </ActionForm>
    </>
  );
}

/** The button on each card that opens a window: 44 px, filling its half of the card's foot on phones. */
const OUTLINE = "inline-flex min-h-11 w-full items-center justify-center rounded-md border px-3 text-sm font-semibold";

/** The optional note added to the email the family gets. */
function NoteField({ who, hint }: { who: string; hint?: string | null }) {
  return (
    <Field label="Add a note to the email (optional)" hint={hint === null ? undefined : (hint ?? `${who} sees it in the email we send, under your name.`)}>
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
  current,
  slots,
  days,
  action,
}: {
  /** "Ava Lopez's family", or the person's name. */
  who: string;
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
      action={action}
      // Pick a time and add a note: a box in the middle on a laptop, like Cancel (owner, 2026-12-14).
      shape="center"
      // The action stays one word; what it sends is said right above it (owner, 2026-12-14).
      footNote={`We'll email ${who} a new invite.`}
      foot={(close) => (
        <>
          {/* The way out names what you keep (SW3). */}
          <Button type="button" variant="secondary" data-autofocus onClick={close}>
            Keep original time
          </Button>
          {/* Muted until a time is picked, like Book (owner CK4: the one "not ready" style); tapping it early says what's missing. */}
          <SubmitButton pendingText="Moving…">Reschedule</SubmitButton>
        </>
      )}
    >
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
      <NoteField who={who} hint={null} />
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
      action={action}
      // A question with a short note: a box in the middle on a laptop.
      shape="center"
      foot={(close) => (
        <>
          <Button type="button" variant="secondary" data-autofocus onClick={close}>
            Keep the meeting
          </Button>
          <SubmitButton variant="warn" pendingText="Canceling…">
            Cancel and email {them}
          </SubmitButton>
        </>
      )}
    >
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
        <li>We email {them} that it&apos;s canceled, with an update for their calendar.</li>
        <li>Their details are deleted, and the time opens up again.</li>
      </ul>
      <NoteField who={who} />
    </DialogButton>
  );
}

/**
 * Paste their link: a meeting the organizer made themselves, when Zoom or Google didn't make one (slice 3 of the video
 * links, screen 12). Saved as this booking's link and emailed to them with an updated calendar invite.
 */
export function PasteLinkButton({ who, them, label = "Paste their link", className, action }: { who: string; them: string; label?: string; className?: string; action: Action }) {
  return (
    <DialogButton
      label={label}
      title={`Paste a link for ${who}`}
      className={className ?? `${OUTLINE} border-field-border bg-surface hover:border-brand`}
      action={action}
      shape="center"
      foot={(close) => (
        <>
          <Button type="button" variant="secondary" onClick={close}>
            Not now
          </Button>
          <SubmitButton pendingText="Saving…">Save and email {them}</SubmitButton>
        </>
      )}
      footNote={`We email ${them} the link, with an updated calendar invite.`}
    >
      <Field label="Meeting link" hint="Make a meeting in Zoom, Meet, or Teams with its waiting room on, then paste its link or the whole invitation">
        <Input name="link" required data-autofocus inputMode="url" autoComplete="off" placeholder="https://" />
      </Field>
      <Field label="Passcode (optional)" hint="Only if it has one and the link doesn't include it">
        <Input name="passcode" maxLength={50} autoComplete="off" />
      </Field>
    </DialogButton>
  );
}
