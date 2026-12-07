"use client";

import { newRequestId } from "@/lib/request-id";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { DateField } from "@/components/date-field";
import { enterMoves } from "@/components/enter-moves";
import { TimeField } from "@/components/time-field";
import { VenuePicker } from "@/components/venue-picker";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { setPending, useLeaveGuard } from "@/components/pending-edits";
import { DoneNote, FILLED, SetupBar, useOnline, type BarStatus } from "@/components/setup-parts";
import { setNeedsNow } from "@/components/needs-store";
import { US_TIMEZONES } from "@/lib/time";
import { saveVolunteerDetails, type DetailsBase, type DetailsInput } from "@/app/dashboard/volunteer-setup-actions";
import type { Needs } from "@/app/dashboard/volunteer-needs-actions";
import { NeedBoxes, type NeedsNote } from "./need-boxes";

export type DetailsValue = {
  name: string;
  startsOn: string;
  endsOn: string;
  startTime: string;
  endTime: string;
  timezone: string;
  venueName: string;
  venueAddress: string;
  venuePlaceId: string;
  venueLat: number | null;
  venueLng: number | null;
  description: string;
};

/**
 * A volunteer event's step 1 (round 2): the name and date first, and it saves by itself as soon as both are in
 * (owner decision 13). The first save makes the draft once (one request id per page, so a double tap or a retry
 * makes one event) and the address bar moves to the draft's own page without reloading. Times and the place can
 * wait until publishing; the place says "Needed before you publish" once the draft is saved.
 */
export function VolunteerDetails({
  organizationId,
  eventId: savedId,
  initial,
  placesOn,
  limit,
  more,
  copy,
  needs: initialNeeds,
  from,
  copiedLine,
}: {
  organizationId: string;
  eventId: string | null;
  initial: DetailsValue;
  placesOn: boolean;
  /** The package's limit for volunteer events, said once here (decision 14). */
  limit?: ReactNode;
  /** More options' other parts (the account's logo). */
  more?: ReactNode;
  /** "Or copy one of your events ›", before anything is typed. */
  copy?: ReactNode;
  /** "What do you need help with?" as saved (nothing checked on a fresh event; a copy's own). */
  needs: Needs;
  /** The copied event's name, for "From Winter Carnival. Check one or both …". */
  from?: string | null;
  /** "Copied from Winter Carnival. Every shift moved to Sat, Dec 4, 2027": a copy not yet published. */
  copiedLine?: string;
}) {
  const key = useId();
  const [v, setV] = useState(initial);
  const [multi, setMulti] = useState(initial.endsOn !== "" && initial.endsOn !== initial.startsOn);
  const [id, setId] = useState(savedId);
  // Opened as a new event: after the first save the address bar names the draft, but this is still the new-event page.
  const [onNewPage] = useState(!savedId);
  const [status, setStatus] = useState<"idle" | "waiting" | "saving" | "saved" | "failed">(savedId ? "saved" : "idle");
  const [error, setError] = useState<string | null>(null);
  const [tzOpen, setTzOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(Boolean(initial.description));
  const [nudge, setNudge] = useState(false);
  const [hasPlace, setHasPlace] = useState(Boolean(initial.venueAddress.trim()));
  // "Needed before you publish" waits until the place box has been left empty (or a saved draft is reopened): L22.
  const [placeLeft, setPlaceLeft] = useState(Boolean(savedId));
  const [needs, setNeeds] = useState(initialNeeds);
  const [tried, setTried] = useState(false);
  const [note, setNote] = useState<NeedsNote | null>(null);
  const [undoing, setUndoing] = useState(false);
  const firstBox = useRef<HTMLInputElement>(null);
  const online = useOnline();
  const form = useRef<HTMLFormElement>(null);
  const requestId = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = useRef(false);
  const again = useRef(false);
  const latest = useRef({ v, multi, id, needs });
  // What this page last saved: a save over someone else's newer change is refused (version check).
  const base = useRef<DetailsBase | null>(
    savedId ? { name: initial.name.trim(), startsOn: initial.startsOn, endsOn: initial.endsOn || initial.startsOn, venueAddress: initial.venueAddress.trim() || null } : null,
  );
  useEffect(() => {
    latest.current = { v, multi, id, needs };
  });
  // The step bar follows the boxes straight away (R1), and goes back to the saved facts when Details closes.
  useEffect(() => {
    setNeedsNow(id ?? null, needs);
  }, [id, needs]);
  useEffect(() => () => setNeedsNow(null, null), []);
  useLeaveGuard("Your event details");

  // The save below, for retries it schedules itself (a function can't name itself before it's declared).
  const saveSoon = useRef<() => void>(() => {});
  const ready = (x: DetailsValue) => x.name.trim() !== "" && /^\d{4}-\d{2}-\d{2}$/.test(x.startsOn);

  const save = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const { v: now, multi: many, id: current, needs: checks } = latest.current;
    if (!ready(now)) return;
    if (!navigator.onLine) {
      setPending(key, { kind: "saving", flush: () => saveSoon.current() });
      return;
    }
    // One save at a time: a change made while saving goes in right after it (so the first save makes one draft).
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    setStatus("saving");
    setPending(key, { kind: "saving" });
    requestId.current ??= newRequestId();
    // The place, as the place box has it now (search or typed).
    const fd = form.current ? new FormData(form.current) : null;
    const str = (k: string) => String(fd?.get(k) ?? "");
    const num = (k: string) => (str(k) === "" ? null : Number(str(k)));
    const input: DetailsInput = {
      eventId: current,
      organizationId,
      requestId: requestId.current,
      base: base.current,
      onNewPage,
      ...now,
      endsOn: many && now.endsOn ? now.endsOn : now.startsOn,
      venueName: str("venueName"),
      venueAddress: str("venueAddress"),
      venuePlaceId: str("venuePlaceId"),
      venueLat: num("venueLat"),
      venueLng: num("venueLng"),
      usesShifts: checks.shifts,
      usesItems: checks.items,
    };
    let r: Awaited<ReturnType<typeof saveVolunteerDetails>>;
    try {
      r = await saveVolunteerDetails(input);
    } catch {
      r = { ok: false, error: "Couldn't save. Your changes are still here." };
    }
    busy.current = false;
    if (r.ok) {
      base.current = r.base;
      if (!current) {
        setId(r.id);
        latest.current.id = r.id;
        // The draft's own page from now on, without a reload (Back and a refresh both find it).
        window.history.replaceState(null, "", `/dashboard/events/${r.id}/edit`);
      }
      setError(null);
      if (again.current) {
        again.current = false;
        saveSoon.current();
        return;
      }
      setStatus(timer.current ? "waiting" : "saved");
      if (!timer.current) setPending(key, null);
    } else {
      again.current = false;
      setError(r.error);
      setStatus("failed");
      setPending(key, { kind: "failed", flush: () => saveSoon.current() });
    }
  }, [key, organizationId, onNewPage]);
  useEffect(() => {
    saveSoon.current = () => void save();
  }, [save]);

  // A moment after each change; straight away when a box is left.
  const changed = useCallback(() => {
    if (!ready(latest.current.v)) {
      setPending(key, latest.current.id ? null : { kind: "incomplete" });
      return;
    }
    setStatus("waiting");
    setPending(key, { kind: "saving", flush: () => void save() });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), 900);
  }, [key, save]);

  const set = <K extends keyof DetailsValue>(k: K, value: DetailsValue[K]) => {
    setV((x) => ({ ...x, [k]: value }));
    latest.current.v = { ...latest.current.v, [k]: value };
    changed();
  };

  // Back online: whatever is waiting goes now.
  useEffect(() => {
    if (online && (status === "waiting" || status === "failed") && ready(latest.current.v)) void save();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);
  useEffect(() => () => setPending(key, null), [key]);

  // The place saves too: typed, picked from search, or cleared. VenuePicker says when (inside React's own event), not a
  // listener on the DOM: a store update from a native "input" listener re-renders before React reads the box, which
  // wiped each letter typed in the search box (engineering lessons: native listeners and controlled inputs).
  const placeChanged = (address: string | null | undefined) => {
    setHasPlace(Boolean(address?.trim()));
    changed();
  };

  const zone = US_TIMEZONES.find((t) => t.value === v.timezone);
  const answered = needs.shifts || needs.items;
  const next = needs.shifts ? { href: `/dashboard/events/${id}/volunteering`, label: "Jobs and shifts" } : { href: `/dashboard/events/${id}/things`, label: "Items to bring" };

  const barStatus: BarStatus = !online
    ? { kind: "offline" }
    : status === "failed"
      ? { kind: "failed", retry: () => void save(), message: error && !error.startsWith("Couldn't save") ? `Couldn't save. ${error}` : undefined }
      : status === "saving" || status === "waiting"
        ? ready(v)
          ? { kind: "saving" }
          : { kind: "todo", line: "Add a name and date to save" }
        : id
          ? { kind: "draft-saved" }
          : { kind: "todo", line: "Add a name and date to save" };

  return (
    <form
      ref={form}
      // The keyboard's Next goes through the boxes; the last closes the keyboard (keyboard spec, rule 4e).
      {...enterMoves()}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="flex flex-1 flex-col"
    >
      {note && (
        <DoneNote
          className="mb-4"
          undoing={undoing}
          onUndo={
            note.undo
              ? () => {
                  setUndoing(true);
                  void note.undo!().finally(() => setUndoing(false));
                }
              : undefined
          }
        >
          {note.text}
        </DoneNote>
      )}
      {/* Phones: the form sits on the page (no card edge), so the name and date are in the top half of the screen. */}
      <div className="grid gap-4 rounded-lg border border-border bg-surface p-4 shadow-card sm:grid-cols-2 sm:p-6 max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none">
        {copy && !id && !v.name && <div className="sm:col-span-2">{copy}</div>}
        {copiedLine && <p className="rounded-lg bg-brand-soft px-4 py-2.5 text-sm sm:col-span-2">{copiedLine}</p>}
        <Field label="Event name" className="sm:col-span-2" error={nudge && !v.name.trim() ? "Add the event's name" : undefined}>
          <Input
            name="name"
            required
            value={v.name}
            maxLength={120}
            onChange={(e) => set("name", e.target.value)}
            onBlur={() => timer.current && void save()}
            enterKeyHint="next"
            autoComplete="off"
          />
        </Field>
        <Field label={multi ? "First day" : "Date"} error={nudge && !v.startsOn ? "Pick the date" : undefined}>
          <DateField name="startsOn" required value={v.startsOn} onChange={(e) => set("startsOn", e.target.value)} />
        </Field>
        {multi ? (
          <Field label="Last day">
            <DateField
              name="endsOn"
              required
              value={v.endsOn}
              min={v.startsOn || undefined}
              rangeMessage="The last day can't be before the first day"
              onChange={(e) => set("endsOn", e.target.value)}
            />
          </Field>
        ) : (
          <span className="max-sm:hidden" />
        )}
        <label className="-mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium sm:col-span-2">
          <input
            type="checkbox"
            checked={multi}
            onChange={(e) => {
              setMulti(e.target.checked);
              latest.current.multi = e.target.checked;
              changed();
            }}
            className="size-5 shrink-0 accent-[var(--color-brand)]"
          />
          Runs more than one day
        </label>
        {limit && <div className="rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm leading-6 sm:col-span-2">{limit}</div>}
        <NeedBoxes
          ref={firstBox}
          eventId={id}
          onNewPage={onNewPage}
          value={needs}
          tried={tried}
          from={needs.shifts === initialNeeds.shifts && needs.items === initialNeeds.items ? from : null}
          onChange={(n) => {
            setNeeds(n);
            latest.current.needs = n;
          }}
          onNote={setNote}
        />
        <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
          <Field label="Start time">
            <TimeField name="startTime" value={v.startTime} onChange={(e) => set("startTime", e.target.value)} />
          </Field>
          <Field label="End time">
            <TimeField name="endTime" value={v.endTime} after={v.startTime || undefined} onChange={(e) => set("endTime", e.target.value)} />
          </Field>
        </div>
        {multi && <p className="-mt-2 text-sm text-muted sm:col-span-2">The same hours each day. Shifts can differ</p>}
        <div
          className="sm:col-span-2"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPlaceLeft(true);
          }}
        >
          {placesOn ? (
            <VenuePicker
              searchEnabled
              required={false}
              kind="Place"
              example="For example, Lincoln Elementary"
              timezone={v.timezone}
              onChange={(p) => placeChanged(p.address)}
              initial={{ name: initial.venueName, address: initial.venueAddress, placeId: initial.venuePlaceId || null, lat: initial.venueLat, lng: initial.venueLng }}
            />
          ) : (
            <Field label="Place">
              <Input name="venueAddress" defaultValue={initial.venueAddress} onChange={(e) => placeChanged(e.target.value)} placeholder="School name or address" maxLength={300} enterKeyHint="done" autoComplete="off" className={id && !hasPlace && placeLeft ? "border-warning!" : ""} />
            </Field>
          )}
          {id && !hasPlace && placeLeft && (
            <p className="mt-1.5 text-sm font-medium text-warning">
              <span aria-hidden>◆ </span>Needed before you publish
            </p>
          )}
        </div>
        {tzOpen ? (
          <Field label="Event time zone" className="sm:col-span-2">
            <Select name="timezone" value={v.timezone} onChange={(e) => set("timezone", e.target.value)}>
              {US_TIMEZONES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
              {!zone && <option value={v.timezone}>{v.timezone}</option>}
            </Select>
          </Field>
        ) : (
          <button
            type="button"
            aria-expanded={false}
            onClick={() => setTzOpen(true)}
            className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-field-border px-3 text-left text-sm sm:col-span-2"
          >
            <span>
              <span className="font-semibold">Event time zone:</span> {zone ? zone.label.replace(" Time (", " (") : v.timezone}
            </span>
            <span aria-hidden className="text-muted">
              ▾
            </span>
          </button>
        )}
        <div className="sm:col-span-2">
          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(!moreOpen)}
            className="flex min-h-12 w-full items-center justify-between rounded-md border border-field-border px-3 text-left text-sm"
          >
            <span>
              <span className="font-semibold">More options</span>
              <span className="text-muted"> · description{more ? ", logo" : ""}</span>
            </span>
            <span aria-hidden className={`text-xl text-muted transition-transform ${moreOpen ? "rotate-90" : ""}`}>
              ›
            </span>
          </button>
          {moreOpen && (
            <div className="mt-4 space-y-5">
              <Field label="Description (optional)" hint="Shown on your event page, under the name">
                <Textarea name="description" rows={4} value={v.description} onChange={(e) => set("description", e.target.value)} />
              </Field>
              {more}
            </div>
          )}
        </div>
      </div>
      <div className="mt-6 flex-1" />
      <SetupBar
        status={barStatus}
        next={id && answered ? next : undefined}
        action={
          id && answered ? undefined : (
            // Filled, like every step's Next: it says what's missing (the name and date, then the boxes). Until a box
            // is checked it's a plain "Next": the next step isn't known yet.
            <button
              type="button"
              onClick={() => {
                if (!ready(v)) {
                  setNudge(true);
                  form.current?.querySelector<HTMLInputElement>(!v.name.trim() ? "input[name=name]" : "input[name=startsOn], [data-date-field] input")?.focus();
                  return;
                }
                if (answered) {
                  void save();
                  return;
                }
                setTried(true);
                firstBox.current?.focus();
              }}
              className={`${FILLED} shrink-0`}
            >
              {answered ? `Next: ${next.label}` : "Next"}&nbsp;<span aria-hidden>→</span>
            </button>
          )
        }
      />
    </form>
  );
}
