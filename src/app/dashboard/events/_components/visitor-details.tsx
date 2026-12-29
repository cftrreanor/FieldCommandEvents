"use client";

// A visitor check-in event's Event details step, phone first (owner, 2026-12-24): the name, day, hours, and place, with
// more than one day, the time zone, the description, and the logo under More details. The same fields go to the same
// actions as EventForm: a draft saves as you go (updateEvent), and a new event saves with Next (createEvent).

import { useEffect, useRef, useState, type ReactNode } from "react";
import { InfoLine } from "@/app/dashboard/team/team-parts";
import { ActionForm, ActionFormMessage } from "@/components/action-form";
import { useAutosaveForm } from "@/components/autosave";
import { DateField } from "@/components/date-field";
import { LineIcon } from "@/components/line-icon";
import { SetupBar } from "@/components/setup-parts";
import { SubmitButton } from "@/components/submit-button";
import { TimeField } from "@/components/time-field";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { VenuePicker, type VenueValue } from "@/components/venue-picker";
import type { ActionState } from "@/lib/action-state";
import { words } from "@/lib/kind-words";
import { US_TIMEZONES } from "@/lib/time";
import { AutoBar } from "./auto-bar";

const W = words("school_visit");

export function VisitorDetailsForm({
  action,
  organizationId,
  autosave,
  venueSearchEnabled,
  initial,
  next,
  more,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  organizationId: string;
  /** A draft that exists saves itself; a new event saves with Next. */
  autosave: boolean;
  venueSearchEnabled: boolean;
  initial: { name: string; timezone: string; startsOn?: string; endsOn?: string; startTime: string; endTime: string; description: string; venue?: VenueValue };
  next: { href: string; label: string };
  /** More to set up under More details (the logo and color, which save on their own). */
  more?: ReactNode;
}) {
  const auto = useAutosaveForm(autosave, "A change to the details");
  const [name, setName] = useState(initial.name);
  const [timezone, setTimezone] = useState(initial.timezone);
  const [multi, setMulti] = useState(Boolean(initial.startsOn && initial.endsOn && initial.endsOn !== initial.startsOn));
  const [start, setStart] = useState(initial.startsOn ?? "");
  const [end, setEnd] = useState(initial.endsOn ?? initial.startsOn ?? "");
  // Picked by hand (or saved that way): stays put when the first day changes, unless that passes it.
  const [endPicked, setEndPicked] = useState(multi);
  const [startT, setStartT] = useState(initial.startTime);
  const [open, setOpen] = useState(multi || Boolean(initial.description));
  const anchor = useRef<HTMLSpanElement>(null);
  // Day and place are picked from windows, so a change to one is told to the form that saves itself.
  const tell = () => {
    const f = anchor.current?.closest("form");
    if (autosave && f) auto.edited(f);
  };
  // "Lasts more than one day" and Remove change boxes without typing in them: save after they're on the page.
  const seen = useRef(multi);
  const tellRef = useRef(tell);
  useEffect(() => {
    tellRef.current = tell;
  });
  useEffect(() => {
    if (seen.current === multi) return;
    seen.current = multi;
    tellRef.current();
  }, [multi]);
  const empty = !name.trim();
  return (
    <ActionForm
      action={action}
      resetOnSuccess={false}
      className="mt-3 flex flex-1 flex-col"
      onEdit={autosave ? auto.edited : undefined}
      onSuccess={autosave ? auto.saved : undefined}
      onError={autosave ? auto.failed : undefined}
      quiet={autosave}
      noToast={autosave}
      messageInside
      enterNext
    >
      <span ref={anchor} hidden />
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="eventType" value="school_visit" />
      <input type="hidden" name="descriptionField" value="1" />
      {autosave && <input type="hidden" name="autosave" value="1" />}
      <div className="flex-1 space-y-4 pb-6 lg:max-w-2xl">
        <ActionFormMessage />
        <Field label="Event name">
          <Input name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="For example, Thanksgiving Lunch with Families" />
        </Field>
        <Field label={multi ? W.startDate : "Date"}>
          <DateField
            name="startsOn"
            required
            value={start}
            onChange={(e) => {
              const day = e.target.value;
              setStart(day);
              if (!endPicked || !end || end < day) setEnd(day);
            }}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={multi ? "Starts each day" : "Starts"}>
            <TimeField name="startTime" required value={startT} onChange={(e) => setStartT(e.target.value)} />
          </Field>
          <Field label={multi ? "Ends each day" : "Ends"}>
            <TimeField name="endTime" required defaultValue={initial.endTime} after={multi ? undefined : startT} />
          </Field>
        </div>
        <VenuePicker searchEnabled={venueSearchEnabled} initial={initial.venue} timezone={timezone} kind="School or place" example="For example, Oak Hill Elementary" onChange={tell} />
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <button
            type="button"
            aria-expanded={open}
            aria-controls="more-details"
            onClick={() => setOpen(!open)}
            className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm hover:bg-brand-soft"
          >
            <span>
              <span className="block font-semibold">More details</span>
              <span className="block text-muted">{more ? "More than one day, time zone, description, and logo" : "More than one day, time zone, and description"}</span>
            </span>
            <span aria-hidden className={`text-xl text-muted transition-transform ${open ? "rotate-90" : ""}`}>
              ›
            </span>
          </button>
          {/* Kept on the page while closed, so its boxes are always sent. */}
          <div id="more-details" hidden={!open} className="space-y-4 border-t border-border p-4">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
              <input
                type="checkbox"
                checked={multi}
                onChange={(e) => {
                  setMulti(e.target.checked);
                  // Starting over: the last day starts as the first.
                  setEndPicked(false);
                  setEnd(start);
                }}
                className="size-5 shrink-0 accent-[var(--brand)]"
              />
              {W.multiDay}
            </label>
            {multi ? (
              <Field label={W.endDate} hint={W.endHint}>
                <DateField
                  name="endsOn"
                  required
                  min={start || undefined}
                  value={end}
                  onChange={(e) => {
                    const day = e.target.value;
                    setEndPicked(true);
                    setEnd(day && start && day < start ? start : day);
                  }}
                />
              </Field>
            ) : (
              <input type="hidden" name="endsOn" value={start} />
            )}
            <Field label="Event time zone" hint="Every time on your event pages, in emails, and in calendar invites uses it">
              <Select name="timezone" required value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                {US_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label.replace(" Time (", " (")}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={W.descriptionLabel} hint={W.descriptionHint}>
              <Textarea name="description" maxLength={4000} rows={4} defaultValue={initial.description} />
            </Field>
            {more}
          </div>
        </div>
        <InfoLine
          className="text-sm"
          name="About families' details"
          line={
            <p className="flex items-center gap-2">
              <LineIcon name="lock" className="size-4 shrink-0" />
              Families&apos; details are kept for 30 days after the event, then deleted
            </p>
          }
        >
          <p>Parents enter their children&apos;s names, teachers, and grades. Only your event team can see them. Parents are told this when they register.</p>
        </InfoLine>
      </div>
      {autosave ? (
        <AutoBar status={auto.status} retry={auto.retry} next={next} />
      ) : (
        <SetupBar
          status={{ kind: "todo", line: empty ? "Add the event name" : "Next saves it" }}
          stack="lines"
          action={
            <SubmitButton pendingText="Saving…" className="shrink-0" variant={empty ? "secondary" : "primary"}>
              Next: {next.label}&nbsp;<span aria-hidden>→</span>
            </SubmitButton>
          }
        />
      )}
    </ActionForm>
  );
}
