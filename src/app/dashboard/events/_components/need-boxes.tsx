"use client";

import { forwardRef, useState, type ReactNode } from "react";
import { DoneNote } from "@/components/setup-parts";
import { SetupDrawer } from "@/components/setup-drawer";
import { DANGER_FILLED, FILLED, OUTLINE } from "@/components/setup-parts";
import { setNeedsNote, useNeedsNote } from "@/components/needs-store";
import { formatPhone } from "@/lib/phone";
import { plural } from "@/lib/volunteer-setup";
import {
  needsDropInfo,
  setPartClosed,
  setVolunteerNeeds,
  type DropInfo,
  type DropPerson,
  type Needs,
  type NoEmailPerson,
  type Part,
} from "@/app/dashboard/volunteer-needs-actions";

// "What do you need help with?" on a volunteer event's Details (spec 2026-12-07, owner rows 25, 26, 28, and 31). Two
// checkboxes, nothing checked on a fresh event. A box changes only on a click, a tap, or Space, never on focus, so
// moving through the form opens nothing. Unchecking a box that has jobs or items behind it opens a confirm, and the box
// stays checked until the confirm's own button: Keep, Close, and Escape leave it as it was (R-B2). Once the event
// exists, every change saves straight away through set_volunteer_needs; before that, the answer goes in with the
// first save.

const BOXES: { part: Part; title: string; line: string }[] = [
  { part: "shifts", title: "People to work jobs and shifts", line: "Volunteers sign up for a time" },
  { part: "items", title: "Items to bring", line: "People pick something to bring" },
];

/** Something that just changed, for the page to show at its top ("✓ Jobs and shifts hidden …"), with Undo when it can be undone. */
export type NeedsNote = { text: string; undo?: () => Promise<void> };

/** `stale`: the words to show when the list changed since it was shown (or since the box was tapped). */
type Asking = { part: Part; info: DropInfo; fresh: Set<string>; stale: string | null };

const people = (n: number) => plural(n, "person", "people");

export const NeedBoxes = forwardRef<HTMLInputElement, {
  eventId: string | null;
  value: Needs;
  onChange: (needs: Needs) => void;
  /** Next was tried with nothing checked. */
  tried?: boolean;
  /** The copied event's name, while the copy's answer is still the copied one. */
  from?: string | null;
  /** A published event keeps at least one checked. */
  published?: boolean;
  onNote?: (note: NeedsNote | null) => void;
  /** A change that emailed people: its note goes at the top of the page and stays until dismissed. */
  onEmailed?: (text: string) => void;
  /** Inside a form with its own Save (Event settings): the boxes say they save on their own. */
  instant?: boolean;
  /** Still on the new-event page after the first save: saves don't refresh the page (DetailsInput.onNewPage). */
  onNewPage?: boolean;
}>(function NeedBoxes({ eventId, value, onChange, tried = false, from, published = false, onNote, onEmailed, instant = false, onNewPage = false }, firstBox) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [working, setWorking] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const err = tried && !value.shifts && !value.items;

  const save = async (next: Needs, seen: string[] = []) => {
    if (!eventId) {
      onChange(next);
      return { ok: true as const, changed: true, people: 0, signups: 0, kept: 0, noEmail: [] as NoEmailPerson[] };
    }
    const r = await setVolunteerNeeds(eventId, next, seen, onNewPage).catch(() => ({ ok: false as const, error: "Couldn't save. Check your connection and try again." }));
    if (r.ok) onChange(next);
    return r;
  };

  const toggle = async (part: Part) => {
    if (busy) return;
    setError(null);
    const next = { ...value, [part]: !value[part] };
    // Checking a box, or unchecking one before the event exists: nothing to hide.
    if (value[part] === false || !eventId) {
      onNote?.(null);
      setBusy(true);
      const r = await save(next);
      setBusy(false);
      if (!r.ok) setError(r.error);
      return;
    }
    if (published && !next.shifts && !next.items) {
      setError("Keep at least one checked while the event is published");
      return;
    }
    setBusy(true);
    const got = await needsDropInfo(eventId, part).catch(() => ({ ok: false as const, error: "Couldn't check. Check your connection and try again." }));
    setBusy(false);
    if (!got.ok) {
      setError(got.error);
      return;
    }
    const work = part === "shifts" ? got.info.jobs : got.info.items;
    if (!work && !got.info.people.length) {
      // Nothing behind the box: it changes at once. If someone signed up since, the confirm opens instead.
      onNote?.(null);
      setBusy(true);
      const r = await save(next);
      if (!r.ok && "stale" in r && r.stale) {
        const again = await needsDropInfo(eventId, part).catch(() => null);
        setBusy(false);
        if (again?.ok) {
          setListOpen(true);
          setAsking({ part, info: again.info, fresh: new Set(again.info.people.map((p) => p.key)), stale: STALE });
        } else setError("The sign-up list changed, and the new list didn't load. Nothing was canceled. Try again");
        return;
      }
      setBusy(false);
      if (!r.ok) setError(r.error);
      return;
    }
    setListOpen(false);
    setAsking({ part, info: got.info, fresh: new Set(), stale: null });
  };

  const before = value;
  const hide = async () => {
    if (!asking || !eventId) return;
    const { part, info } = asking;
    const next = { ...before, [part]: false };
    setWorking(true);
    const r = await save(
      next,
      info.people.flatMap((p) => p.ids),
    );
    if (!r.ok) {
      if ("stale" in r && r.stale) {
        // Someone signed up while the drawer was open: the list again, with anyone new first.
        const again = await needsDropInfo(eventId, part).catch(() => null);
        setWorking(false);
        if (again?.ok) {
          const seen = new Set(info.people.map((p) => p.key));
          const fresh = new Set(again.info.people.filter((p) => !seen.has(p.key) || p.ids.some((id) => !info.people.find((q) => q.key === p.key)?.ids.includes(id))).map((p) => p.key));
          setListOpen(true);
          setAsking({ part, info: again.info, fresh, stale: STALE });
        } else setError("The sign-up list changed, and the new list didn't load. Nothing was canceled. Try again");
        return;
      }
      setWorking(false);
      setError(r.error);
      return;
    }
    setWorking(false);
    setAsking(null);
    if (info.people.length) {
      // From the database's answer: how many addresses it's emailing, and everyone it can't, by name and cell phone, so
      // nobody has to remember them from a drawer that closed (re-check finding 1). It stays until dismissed.
      const text = [
        `${part === "items" ? "Item" : "Shift"} sign-ups canceled`,
        r.people ? `We're emailing ${people(r.people)}` : "",
        r.noEmail.length ? noEmailLine(r.noEmail) : "",
      ]
        .filter(Boolean)
        .join(". ");
      if (onEmailed) onEmailed(text);
      else onNote?.({ text });
    } else {
      const text =
        part === "shifts" ? `Jobs and shifts hidden. ${plural(info.jobs, "job")} saved, not deleted` : `Items to bring hidden. ${plural(info.items, "item")} saved, not deleted`;
      onNote?.({
        text,
        undo: async () => {
          const u = await save(before);
          if (u.ok) onNote?.(null);
          else setError(u.error);
        },
      });
    }
  };

  const closeInstead = async () => {
    if (!asking || !eventId) return;
    setWorking(true);
    const r = await setPartClosed(eventId, asking.part, true).catch(() => ({ ok: false as const, error: "Couldn't save. Check your connection and try again." }));
    setWorking(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    onNote?.({ text: `${asking.part === "items" ? "Item" : "Shift"} sign-up closed. Everyone keeps their sign-up, and nobody was emailed` });
    setAsking(null);
  };

  const c = asking ? confirmFor(asking, { listOpen, setListOpen, closeInstead, working }) : null;

  return (
    <fieldset aria-describedby="need-line" aria-invalid={err || undefined} className="sm:col-span-2" aria-busy={busy || undefined}>
      <legend className="text-sm font-semibold">
        What do you need help with? <span aria-hidden>*</span>
      </legend>
      {/* One line, always there: the hint, or in its place the error (so nothing jumps). */}
      <p id="need-line" className={`mt-0.5 min-h-5 text-sm ${err ? "font-medium text-danger" : "text-muted"}`}>
        {err ? (
          <>
            <span aria-hidden>▲ </span>Check at least one to see your next step
          </>
        ) : (
          `${from ? `From ${from}. ` : ""}Check one or both. ${instant ? "Changes to these boxes save right away" : "You can change this later"}`
        )}
      </p>
      <div className="mt-2 space-y-2">
        {BOXES.map((o, i) => (
          <label
            key={o.part}
            className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${
              value[o.part] ? "border-brand bg-brand-soft ring-1 ring-brand" : err ? "border-danger" : "border-field-border"
            }`}
          >
            <input
              ref={i === 0 ? firstBox : undefined}
              type="checkbox"
              checked={value[o.part]}
              onChange={() => void toggle(o.part)}
              className="size-5 shrink-0 accent-[var(--color-brand)]"
            />
            <span className="text-sm">
              <span className="block font-semibold">{o.title}</span>
              <span className="block text-muted">{o.line}</span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-danger">
          <span aria-hidden>▲ </span>
          {error.replace(/\.$/, "")}
        </p>
      )}
      <SetupDrawer
        open={Boolean(c)}
        title={c?.title ?? ""}
        onClose={() => !working && setAsking(null)}
        foot={
          c && (
            // Owner row 31: "You can't undo this" centered under the red button, normal weight. A red button with a
            // note stacks on phones (red first, so its long name stays on one line); side by side from 820 px.
            <div className={`flex gap-3 min-[820px]:flex-row min-[820px]:items-start min-[820px]:justify-end min-[820px]:[&>*]:flex-none ${c.danger ? "flex-col-reverse" : "[&>*]:flex-1"}`}>
              <button type="button" data-autofocus onClick={() => setAsking(null)} disabled={working} className={OUTLINE}>
                {c.keep}
              </button>
              <div className="flex flex-col items-stretch">
                <button type="button" onClick={() => void hide()} disabled={working} className={`${c.danger ? DANGER_FILLED : FILLED} disabled:opacity-60`}>
                  {working ? "Saving…" : c.go}
                </button>
                {c.danger && <p className="mt-1.5 text-center text-sm">You can&apos;t undo this</p>}
              </div>
            </div>
          )
        }
      >
        {c?.body}
      </SetupDrawer>
    </fieldset>
  );
});

function confirmFor(
  a: Asking,
  ui: { listOpen: boolean; setListOpen: (b: boolean) => void; closeInstead: () => void; working: boolean },
): { title: string; keep: string; go: string; danger: boolean; body: ReactNode } {
  const { part, info } = a;
  const coordLine = (live: boolean) => {
    const cs = info.coordinators;
    if (!cs.length) return null;
    if (cs.length === 1) {
      const c = cs[0];
      return live
        ? `${c.name}, Coordinator for ${joinList(c.jobs)}, gets one too and keeps read-only access.`
        : `${c.name} keeps read-only access as Coordinator for ${joinList(c.jobs)}`;
    }
    return live ? `The ${cs.length} Coordinators of these jobs get one too and keep read-only access.` : `${joinList(cs.map((c) => c.name))} keep read-only access as Coordinators`;
  };
  if (!info.people.length) {
    // A draft, or a published event nobody has signed up for in this part: hidden, not deleted, with Undo after.
    return part === "shifts"
      ? {
          title: `Hide ${plural(info.jobs, "job")} and ${plural(info.shifts, "shift")}?`,
          keep: "Keep jobs",
          go: "Hide jobs",
          danger: false,
          body: (
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6">
              <li>They&apos;re hidden, not deleted</li>
              <li>They leave the steps and the sign-up page</li>
              {coordLine(false) && <li>{coordLine(false)}</li>}
              {info.kept > 0 && <li>{keptLine(info.keptShifts, info.kept)}</li>}
              <li>Check People to work jobs and shifts again to show them</li>
            </ul>
          ),
        }
      : {
          title: `Hide ${plural(info.items, "item")}?`,
          keep: "Keep items",
          go: "Hide items",
          danger: false,
          body: (
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6">
              <li>They&apos;re hidden, not deleted</li>
              <li>Items to bring leaves the steps and the sign-up page</li>
              <li>Check Items to bring again to show them</li>
            </ul>
          ),
        };
  }
  const n = info.people.length;
  const k = info.signups;
  const none = info.noEmail.length;
  const list = [...info.people].sort((x, y) => Number(a.fresh.has(y.key)) - Number(a.fresh.has(x.key)));
  const items = part === "items";
  return {
    title: items ? `Hide items and cancel ${plural(k, "sign-up")}?` : `Hide jobs and cancel ${plural(k, "sign-up")}?`,
    keep: items ? "Keep items" : "Keep jobs",
    go: info.emails ? `Cancel sign-ups and email ${people(info.emails)}` : "Cancel sign-ups",
    danger: true,
    body: (
      <div className="text-sm leading-6">
        {a.stale && (
          <p role="alert" className="mb-3 rounded-lg border border-danger/40 bg-danger/5 px-3 py-2 font-medium text-danger">
            <span aria-hidden>▲ </span>
            {a.stale}
          </p>
        )}
        <p>
          {items
            ? `${people(n)} signed up to bring ${plural(k, "item")}. Their sign-ups are canceled, and checking Items to bring again doesn't restore them.`
            : `${people(n)} signed up for ${plural(k, "shift spot")}. Their sign-ups are canceled, and checking People to work jobs and shifts again doesn't restore them.`}
        </p>
        <p className="mt-2 text-muted">
          {items ? "Each person gets an email naming what they picked." : "Each person gets an email naming their shifts."}
          {!items && coordLine(true) ? ` ${coordLine(true)}` : ""}
          {info.others ? (items ? ` The ${plural(info.others, "volunteer")} on shifts aren't emailed.` : ` The ${people(info.others)} bringing items aren't emailed.`) : ""}
        </p>
        {!items && info.kept > 0 && <p className="mt-2">{keptLine(info.keptShifts, info.kept)}</p>}
        {none > 0 && (
          <p className="mt-2 font-medium">
            {none === 1 ? "1 person has no email." : `${none} people have no email.`} You&apos;ll need to tell them yourself:{" "}
            {joinList(info.noEmail.map(withPhone))}
          </p>
        )}
        <SeeList people={list} fresh={a.fresh} open={ui.listOpen} setOpen={ui.setListOpen} />
        <div className="mt-4 border-t border-border pt-3">
          <p className="font-semibold">Want to keep their sign-ups?</p>
          <p className="text-muted">Nobody new can pick {items ? "an item" : "a shift"}, and nobody is emailed.</p>
          <button type="button" onClick={ui.closeInstead} disabled={ui.working} className={`${OUTLINE} mt-2`}>
            Close {items ? "item" : "shift"} sign-up instead
          </button>
        </div>
      </div>
    ),
  };
}

/** "See the list": the people a change emails, opened in place. Everyone on it is emailed: no per-person uncheck (owner row 26). */
function SeeList({ people: list, fresh, open, setOpen }: { people: DropPerson[]; fresh: Set<string>; open: boolean; setOpen: (b: boolean) => void }) {
  return (
    <div className="mt-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="see-who"
        onClick={() => setOpen(!open)}
        className="-ml-2 inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-brand dark:text-foreground"
      >
        <span aria-hidden className={`inline-block ${open ? "rotate-90" : ""}`}>
          ›
        </span>
        <span className="underline underline-offset-4">{open ? "Hide the list" : "See the list"}</span>
      </button>
      {open && (
        <ul id="see-who" className="divide-y divide-border rounded-lg border border-border">
          {list.map((p) => (
            <li key={p.key} className="px-3 py-2 text-sm">
              {fresh.has(p.key) && <span className="mr-2 rounded bg-brand px-1.5 py-0.5 text-xs font-semibold text-brand-foreground">New</span>}
              <span className="font-semibold">{p.name}</span>
              <span className="text-muted"> · {p.line}</span>
              {p.noEmail && <span className="block font-medium">{p.phone ? `No email · cell ${phoneWords(p.phone)}` : "No email or cell phone"}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The words when the list changed under the drawer (a sign-up, a check-in, or a shift starting): finding 9. */
const STALE = "The sign-up list changed. The list below is updated. Check it before you continue";

/**
 * Row 44, re-check finding 2: sign-ups on shifts that have started, and of anyone checked in, aren't canceled. Both
 * counts come from volunteer_part_signups, the cancel's own rule.
 */
function keptLine(shifts: number, kept: number) {
  return `Shifts that have started, and anyone checked in, stay on the record: ${plural(shifts, "shift")}, ${people(kept)}. They aren't emailed`;
}

/** A cell phone as "512-555-0199", so it reads cleanly inside brackets after a name; never split across lines. */
const phoneWords = (e164: string) => formatPhone(e164).replace(/^\((\d{3})\) /, "$1-").replaceAll("-", "\u2011");

/** "Kai Rivers (512-555-0199)", or the name alone with no cell phone. */
function withPhone(p: NoEmailPerson) {
  return p.phone ? `${p.name} (${phoneWords(p.phone)})` : p.name;
}

/** "Kai Rivers (512-555-0199) and Lane Ortiz have no email, so tell them yourself" (re-check finding 1). */
function noEmailLine(list: NoEmailPerson[]) {
  return `${joinList(list.map(withPhone))} ${list.length === 1 ? "has" : "have"} no email, so tell them yourself`;
}

function joinList(xs: string[]) {
  if (xs.length <= 1) return xs[0] ?? "";
  if (xs.length === 2) return `${xs[0]} and ${xs[1]}`;
  return `${xs.slice(0, -1).join(", ")}, and ${xs[xs.length - 1]}`;
}

/** Event settings, Details: the boxes on their own, saving straight away, with what just changed above them. */
export function NeedsField({ eventId, initial, published }: { eventId: string; initial: Needs; published: boolean }) {
  const [needs, setNeeds] = useState(initial);
  const [note, setNote] = useState<NeedsNote | null>(null);
  const [undoing, setUndoing] = useState(false);
  return (
    <div className="space-y-3">
      {note && (
        <DoneNote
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
      <NeedBoxes
        eventId={eventId}
        value={needs}
        onChange={setNeeds}
        published={published}
        instant
        onNote={setNote}
        onEmailed={(text) => {
          setNote(null);
          setNeedsNote({ eventId, text });
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    </div>
  );
}

/** The top of Event settings: a change that emailed people, until it's dismissed (built check, severity 3). */
export function NeedsNoteSlot({ eventId }: { eventId: string }) {
  const text = useNeedsNote(eventId);
  if (!text) return null;
  return (
    <DoneNote className="mt-4" onDismiss={() => setNeedsNote(null)}>
      {text}
    </DoneNote>
  );
}
