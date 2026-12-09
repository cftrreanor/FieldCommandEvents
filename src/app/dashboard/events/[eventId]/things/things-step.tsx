"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { setPending, useLeaveGuard } from "@/components/pending-edits";
import { NameEdit, leaveOpenNames, nameNextWords, useOpenNames } from "@/components/name-edit";
import { useBackHold } from "@/components/open-names";
import { DoneNote, Ideas, FILLED, LINK, OUTLINE, SetupBar, Stepper, useOnline, type BarStatus } from "@/components/setup-parts";
import { newRequestId } from "@/lib/request-id";
import { Linkified } from "@/components/linkified";
import { Input, Textarea } from "@/components/ui";
import { IDEAS_KEY, THING_IDEAS, pastChoices, plural } from "@/lib/volunteer-setup";
import { addThing, addThingList, removeThing, renameThing, renameThingList, saveThingNote, setThingNeeded } from "@/app/dashboard/volunteer-steps-actions";
import type { SetupList } from "@/lib/volunteer-setup-data";
import { ListDetails, type DetailsEdit } from "./list-details";

// A volunteer event's Items to bring (never Optional: it's a step because the organizer checked Items to bring, spec
// 2026-12-07; spec R2.2b screens 15, 37, 56–58). The Add box comes first,
// then the organizer's own past items as chips and the folded "Need ideas?"; each item has a −/+ count, a note for
// volunteers (https:// links can be tapped), and Remove. "How many needed" is said once, as the column heading.
// A note, a list name, or a new list that's open and not saved yet is an open edit: the bar says so (never "Saved"),
// and Next saves it, the same as items typed and not added. An item's name opened with Edit (spec 2026-12-08) is open
// too: Next and every other way out save it if it passes Save's checks, or stay with "Fix the name first"; on a published
// event, leaving asks first ("Save the new name?"), inside the row (src/components/name-edit.tsx).

type Problem = { message: string; retry?: () => void } | null;
/** An open note, list name, or new list: what it is, and how to save it (true when saved, or nothing changed). */
type OpenEdit = { what: "note" | "list name" | "list" | "details"; save: () => Promise<boolean> };
type Track = (key: string, edit: OpenEdit | null) => void;
/** The first list's name before it's renamed; a list with this name isn't shown as a second heading. */
const DEFAULT_LIST = /^(items|things) to bring$/i;

export function ThingsStep({
  eventId,
  lists,
  past,
  next,
  event,
  added,
  bringing = {},
}: {
  eventId: string;
  lists: SetupList[];
  /** Per list: how many people are bringing, and how many of them are under 18 (the email offer and the age note). */
  bringing?: Record<string, { people: number; minors: number; emails?: number }>;
  /** The account's past items, most recent first. */
  past: string[];
  next: { href: string; label: string } | null;
  /** A published event: "← <event name>" at the top and "Back to event" in the bar, in place of the steps. */
  event?: { name: string; href: string };
  /** "Added 8 jobs · Undo", when Next on Jobs and shifts added typed names. */
  added?: React.ReactNode;
}) {
  const router = useRouter();
  const online = useOnline();
  const [busy, setBusy] = useState(0);
  const [problem, setProblem] = useState<Problem>(null);
  // Typed in a list's Add box and not added yet, by list id ("" for the first list before it exists).
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [newList, setNewList] = useState<string | null>(null);
  const waiting = Object.values(typed).filter((t) => t.trim()).length;
  // Open notes, list names, and the new-list form, by key.
  const edits = useRef(new Map<string, OpenEdit>());
  const [openEdits, setOpenEdits] = useState<OpenEdit["what"][]>([]);
  const track = useCallback<Track>((key, edit) => {
    const had = edits.current.has(key);
    if (edit) edits.current.set(key, edit);
    else edits.current.delete(key);
    if (had !== Boolean(edit)) setOpenEdits([...edits.current.values()].map((e) => e.what));
  }, []);
  const names = useOpenNames();
  // The phone's Back with a name open saves it (or asks first), as on a job's page (B2).
  const leavingHold = useBackHold(Boolean(names));
  const itemsLine = waiting ? `${plural(waiting, "item")} not added` : null;
  const editCount = openEdits.length + (names?.count ?? 0);
  const editsLine = editCount
    ? editCount > 1
      ? `${editCount} changes not saved`
      : names
        ? `${names.what} not saved`
        : openEdits[0] === "note"
        ? "Note not saved"
        : openEdits[0] === "list"
          ? "New list not added"
          : openEdits[0] === "details"
            ? "List details not saved"
            : "List name not saved"
    : null;
  const pendingLine = [itemsLine, editsLine].filter(Boolean).join(" · ");
  useLeaveGuard("Your items to bring");
  useEffect(() => {
    // A name on its way to the database is "Saving…", not "not saved", on the step bar too (B4).
    const nameSaving = names?.hint === "saving" && editCount === 1 && !waiting;
    setPending("things-step", pendingLine && !nameSaving ? { kind: "unadded", line: pendingLine } : busy || nameSaving ? { kind: "saving" } : null);
    return () => setPending("things-step", null);
  }, [pendingLine, busy, names?.hint, editCount, waiting]);

  /** Runs a save; a failure keeps what was typed and says why. */
  const run = async <T extends { ok: boolean; error?: string }>(save: () => Promise<T>, retry?: () => void): Promise<T | null> => {
    setBusy((n) => n + 1);
    let r: T | null = null;
    try {
      r = await save();
    } catch {
      r = null;
    }
    setBusy((n) => n - 1);
    if (!r || !r.ok) {
      setProblem({ message: r?.error ?? "Couldn't save. Your changes are still here.", retry });
      return null;
    }
    setProblem(null);
    router.refresh();
    return r;
  };

  const shown = lists.length ? lists : [{ id: "", name: "Items to bring", instructions: null, things: [] }];
  const everything = lists.flatMap((l) => l.things.map((t) => t.name));

  // One request id per typed item, kept until it's added, so a retry never adds it twice.
  const typedIds = useRef<Record<string, string>>({});
  /** Next saves open notes and list names, adds whatever is typed, then goes on. */
  const saveAllThenGo = async () => {
    if (!(await leaveOpenNames())) return;
    for (const edit of [...edits.current.values()]) if (!(await edit.save())) return;
    for (const [listId, text] of Object.entries(typed)) {
      if (!text.trim()) continue;
      const req = (typedIds.current[listId] ??= newRequestId());
      const r = await run(() => addThing(eventId, listId || null, text, 1, req));
      if (!r) return;
      delete typedIds.current[listId];
    }
    setTyped({});
    setPending("things-step", null);
    const to = next?.href ?? event?.href;
    if (!to) return;
    // On the entry Back was held with: go on in its place, so Back from the next page comes straight here.
    if (leavingHold()) router.replace(to);
    else router.push(to);
  };

  const status: BarStatus = !online
    ? { kind: "offline" }
    : problem
      ? { kind: "failed", retry: problem.retry, message: problem.message.startsWith("Couldn't save") ? undefined : `Couldn't save. ${problem.message}` }
      : busy || names?.hint === "saving"
        ? { kind: "saving" }
        : pendingLine
          ? {
              kind: "unadded",
              line: pendingLine,
              // An open name says the same words on every page ("Next saves it", "Fix the name first").
              next:
                names && (names.hint !== "open" || (!waiting && editCount === 1))
                  ? nameNextWords(names.hint, !next)
                  : `${next ? "Next" : "Back to event"} ${waiting && editCount ? "saves and adds them" : editCount ? (editCount > 1 ? "saves them" : "saves it") : waiting > 1 ? "adds them" : "adds it"}`,
            }
          : { kind: "saved" };
  const quiet = Boolean(pendingLine);
  const barButton = `${quiet ? OUTLINE : FILLED} shrink-0`;
  const action = next ? (
    pendingLine ? (
      <button type="button" onClick={() => void saveAllThenGo()} disabled={busy > 0} className={`${barButton} disabled:opacity-70`}>
        {busy > 0 ? "Saving…" : <>Next: {next.label}&nbsp;<span aria-hidden>→</span></>}
      </button>
    ) : (
      <Link href={next.href} className={barButton}>
        Next: {next.label}&nbsp;<span aria-hidden>→</span>
      </Link>
    )
  ) : event ? (
    pendingLine ? (
      <button type="button" onClick={() => void saveAllThenGo()} disabled={busy > 0} className={`${barButton} disabled:opacity-70`}>
        {busy > 0 ? "Saving…" : "Back to event"}
      </button>
    ) : (
      <Link href={event.href} className={barButton}>
        Back to event
      </Link>
    )
  ) : undefined;
  // Only one list, still called Items to bring: the page title says it, so the list doesn't repeat it.
  const titled = shown.length > 1 || !DEFAULT_LIST.test(shown[0].name.trim());

  return (
    <div className="flex min-h-[calc(100dvh-12rem)] flex-col" data-sp1>
      {event && (
        <Link href={event.href} className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-brand underline underline-offset-4 [overflow-wrap:anywhere] dark:text-foreground">
          ← {event.name}
        </Link>
      )}
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Items to bring</h1>
      <p className="mt-1 text-sm text-muted">What people bring, like food or supplies</p>
      {added}
      <div className="mt-2 grid gap-3 sm:mt-3 sm:gap-4">
        {shown.map((list, i) => (
          <ThingList
            key={list.id || "first"}
            eventId={eventId}
            list={list}
            typed={typed[list.id] ?? ""}
            onType={(t) => setTyped((o) => ({ ...o, [list.id]: t }))}
            past={i === 0 ? past : []}
            everything={everything}
            run={run}
            track={track}
            titled={titled}
            live={Boolean(event)}
            bringing={bringing[list.id]}
            keepWords={next ? `Next: ${next.label}` : "Back to event"}
          />
        ))}
      </div>
      {/* The link's own 12 px of air is its gap to the card above and the bar below (spacing standard). */}
      <div className={newList === null ? "mb-1" : "mt-3 mb-4"}>
        {newList === null ? (
          <button type="button" onClick={() => setNewList("")} className={`${LINK} inline-flex min-h-11 items-center text-sm font-semibold`}>
            + Add another group of items
          </button>
        ) : (
          <NewList eventId={eventId} value={newList} onChange={setNewList} run={run} track={track} setProblem={setProblem} />
        )}
      </div>
      <SetupBar status={status} action={action ?? <span />} />
    </div>
  );
}

/** "+ Add another group of items", opened: an open edit until it's added or canceled. */
function NewList({
  eventId,
  value,
  onChange,
  run,
  track,
  setProblem,
}: {
  eventId: string;
  value: string | null;
  onChange: (v: string | null) => void;
  run: Run;
  track: Track;
  setProblem: (p: Problem) => void;
}) {
  const req = useRef(newRequestId());
  const save = useCallback(async () => {
    const name = (value ?? "").trim();
    if (!name) {
      onChange(null);
      return true;
    }
    const r = await run(() => addThingList(eventId, name, req.current));
    if (!r) return false;
    req.current = newRequestId();
    onChange(null);
    return true;
  }, [eventId, value, onChange, run]);
  useEffect(() => {
    track("new-list", value?.trim() ? { what: "list", save } : null);
  }, [track, value, save]);
  useEffect(() => () => track("new-list", null), [track]);
  return (
    <form
      className="grid max-w-md gap-2 rounded-lg border border-border bg-surface p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!(value ?? "").trim()) return setProblem({ message: "Add the list's name" });
        await save();
      }}
    >
      <label htmlFor="new-list" className="text-sm font-semibold">
        List name
      </label>
      <Input id="new-list" value={value ?? ""} maxLength={80} placeholder="Like Teacher lunch" onChange={(e) => onChange(e.target.value)} autoFocus autoComplete="off" enterKeyHint="done" />
      <div className="flex gap-2">
        <button type="submit" className={OUTLINE}>
          Add list
        </button>
        <button type="button" onClick={() => onChange(null)} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-muted underline underline-offset-4">
          Cancel
        </button>
      </div>
    </form>
  );
}

const PHONE_CHIPS = 3;

type Run = <T extends { ok: boolean; error?: string }>(save: () => Promise<T>, retry?: () => void) => Promise<T | null>;

function ThingList({
  eventId,
  list,
  typed,
  onType,
  past,
  everything,
  run,
  track,
  titled,
  live,
  keepWords,
  bringing,
}: {
  eventId: string;
  list: SetupList;
  bringing?: { people: number; minors: number; emails?: number };
  typed: string;
  onType: (t: string) => void;
  past: string[];
  everything: string[];
  run: Run;
  track: Track;
  /** False for the only list, still called Items to bring: its name isn't repeated under the page title. */
  titled: boolean;
  /** A published event: leaving with an item's name open asks first. */
  live: boolean;
  /** The bar's button, in its own words ("Next: Publish"), for the "not added yet" line (quick check C8). */
  keepWords: string;
}) {
  const [justAdded, setJustAdded] = useState<string | null>(null);
  // "✓ Removed Rolls (dozen) · Undo", where the row was (R2, Sev 3 #6).
  const [gone, setGone] = useState<{ id: string; name: string; needed: number; note: string | null; at: number; req: string } | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [allPast, setAllPast] = useState(false);
  const adding = useRef(false);
  const needed = list.things.reduce((n, t) => n + t.needed, 0);
  const claimed = list.things.reduce((n, t) => n + t.claimed, 0);
  const listed = new Set(list.things.map((t) => t.name.toLowerCase()));
  const chips = pastChoices(past, everything, "", allPast);
  // Phones: one row of past items, as many of the first 3 as fit whole, then "Show all N". 820 px and up: 6.
  const row = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(PHONE_CHIPS);
  const chipKey = chips.shown.join("|");
  useLayoutEffect(() => {
    const el = row.current;
    if (!el || allPast) return;
    const measure = () => {
      const kids = [...el.children] as HTMLElement[];
      if (!kids.length) return;
      const top = kids[0].offsetTop;
      setFit(Math.max(1, Math.min(PHONE_CHIPS, kids.filter((k) => k.offsetTop === top).length)));
    };
    // Measured with every chip showing, in one wrapping row.
    el.dataset.measuring = "";
    measure();
    delete el.dataset.measuring;
    const ro = new ResizeObserver(() => {
      el.dataset.measuring = "";
      measure();
      delete el.dataset.measuring;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [allPast, chipKey]);

  const renameSave = useCallback(async () => {
    if (renaming === null) return true;
    if (renaming.trim() === list.name) {
      setRenaming(null);
      return true;
    }
    const r = await run(() => renameThingList(eventId, list.id, renaming));
    if (!r) return false;
    setRenaming(null);
    return true;
  }, [eventId, list.id, list.name, renaming, run]);
  useEffect(() => {
    track(`rename-${list.id}`, renaming !== null ? { what: "list name", save: renameSave } : null);
  }, [track, list.id, renaming, renameSave]);
  useEffect(() => () => track(`rename-${list.id}`, null), [track, list.id]);

  const add = async (name: string, fromChip = false) => {
    if (adding.current || !name.trim()) return;
    adding.current = true;
    const req = newRequestId();
    const r = await run(
      () => addThing(eventId, list.id || null, name, 1, req),
      () => void run(() => addThing(eventId, list.id || null, name, 1, req)),
    );
    adding.current = false;
    if (!r) return;
    if (!fromChip) onType("");
    setJustAdded(name.trim());
  };
  // Phones show one row of past items (about 3) before "Show all N"; 820 px and up show 6.
  const chip = (n: string, i = 0, phoneHidden = false) => (
    <button
      key={n}
      type="button"
      onClick={() => void add(n, true)}
      className={`inline-flex min-h-11 max-w-full items-center rounded-md border-[1.5px] border-field-border bg-surface px-3 text-sm font-semibold hover:border-brand ${phoneHidden && i >= fit ? "max-[819px]:hidden max-[819px]:[[data-measuring]>&]:inline-flex" : ""}`}
    >
      <span aria-hidden className="text-muted">
        +&nbsp;
      </span>
      <span className="truncate">{n}</span>
    </button>
  );
  const boxId = `new-thing-${list.id || "first"}`;
  const onDetails = useCallback((edit: DetailsEdit) => track(`details-${list.id}`, edit ? { what: "details", save: edit.save } : null), [track, list.id]);
  return (
    <section id={list.id ? `list-${list.id}` : undefined} aria-labelledby={`${boxId}-title`} className="scroll-mt-4 rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        {renaming === null ? (
          <h2 id={`${boxId}-title`} className="min-w-0 text-xl font-semibold [overflow-wrap:anywhere]">
            <span className={titled ? undefined : "sr-only"}>{list.name}</span>
            {list.things.length > 0 && (
              <span className={`block text-sm text-muted tabular-nums ${titled ? "font-normal" : "font-semibold"}`}>
                {/* Published: how it's filling (mock-up 33); a draft: how many spots it asks for. */}
                {plural(list.things.length, "item")} · {live ? `${claimed} of ${needed} signed up` : `${needed} spots`}
              </span>
            )}
          </h2>
        ) : (
          <form
            className="flex min-w-0 flex-1 flex-wrap items-end gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              await renameSave();
            }}
          >
            <label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold" id={`${boxId}-title`}>
              List name
              <Input value={renaming} maxLength={80} onChange={(e) => setRenaming(e.target.value)} autoFocus autoComplete="off" enterKeyHint="done" />
            </label>
            <button type="submit" className={OUTLINE}>
              Save
            </button>
            <button type="button" onClick={() => setRenaming(null)} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-muted underline underline-offset-4">
              Cancel
            </button>
          </form>
        )}
        {list.id && renaming === null && (
          <button
            type="button"
            onClick={() => setRenaming(DEFAULT_LIST.test(list.name.trim()) ? "" : list.name)}
            aria-label={DEFAULT_LIST.test(list.name.trim()) ? undefined : `Rename ${list.name}`}
            className={`${LINK} inline-flex min-h-11 shrink-0 items-center text-sm`}
          >
            {/* A group still on its default name is named, not renamed. */}
            {DEFAULT_LIST.test(list.name.trim()) ? "Name this list" : "Rename"}
          </button>
        )}
      </div>
      {list.id && <ListDetails eventId={eventId} list={list} live={live} people={bringing?.emails ?? 0} minors={bringing?.minors ?? 0} onEdit={onDetails} />}
      <form
        className="mt-2 grid gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void add(typed);
        }}
      >
        <label htmlFor={boxId} className="text-sm font-semibold">
          Add an item
        </label>
        <div className="flex gap-2">
          <Input id={boxId} value={typed} maxLength={100} onChange={(e) => onType(e.target.value)} placeholder="Like juice boxes" enterKeyHint="done" autoComplete="off" className="min-w-0 flex-1" />
          <button type="submit" className={`${typed.trim() ? FILLED : OUTLINE} shrink-0`}>
            Add
          </button>
        </div>
        {typed.trim() && (
          <p className="text-sm font-medium text-warning">
            <span aria-hidden>◆ </span>Not added yet. Press Add or {keepWords} to keep it
          </p>
        )}
        {chips.total > 0 && (
          <div className="min-w-0">
            <p className="text-sm font-semibold">From your past events</p>
            <div ref={row} className="mt-1.5 flex flex-wrap gap-2">
              {chips.shown.map((n, i) => chip(n, i, !allPast))}
            </div>
            {!allPast && chips.total > fit && (
              <button
                type="button"
                onClick={() => setAllPast(true)}
                className={`${LINK} mt-1 inline-flex min-h-11 items-center text-sm ${chips.total > chips.shown.length ? "" : "min-[820px]:hidden"}`}
              >
                Show all {chips.total}
              </button>
            )}
          </div>
        )}
        <Ideas storageKey={IDEAS_KEY.things} lead="Some groups ask for:" items={THING_IDEAS.filter((n) => !listed.has(n.toLowerCase()))} chip={(n) => chip(n)} />
      </form>
      {justAdded && (
        <p role="status" className="mt-3 text-sm font-medium text-success">
          <span aria-hidden>✓ </span>Added {justAdded}. Set how many you need
        </p>
      )}
      {list.things.length > 0 || gone ? (
        <>
          <p className="mt-4 flex justify-between border-b border-border pb-1 text-sm font-semibold">
            <span>Item</span>
            <span>{live ? "Signed up" : "How many needed"}</span>
          </p>
          <ul className="divide-y divide-border">
            {(() => {
              const rows: ReactNode[] = list.things
                .filter((t) => t.id !== gone?.id)
                .map((t) => (
                  <ThingRow
                    key={t.id}
                    eventId={eventId}
                    thing={t}
                    others={list.things.filter((x) => x.id !== t.id).map((x) => x.name)}
                    live={live}
                    fresh={justAdded?.toLowerCase() === t.name.toLowerCase()}
                    noteOpen={noteFor === t.id}
                    onNote={(open) => setNoteFor(open ? t.id : null)}
                    run={run}
                    track={track}
                    onRemoved={() => {
                      setJustAdded(null);
                      setGone({ id: t.id, name: t.name, needed: t.needed, note: t.note, at: list.things.indexOf(t), req: newRequestId() });
                    }}
                  />
                ));
              if (gone)
                rows.splice(
                  Math.min(gone.at, rows.length),
                  0,
                  <li key="removed" className="py-2">
                    <DoneNote
                      undoing={undoing}
                      onUndo={async () => {
                        setUndoing(true);
                        // One request id per removal, so a retried Undo adds the item back once (E2).
                        const back = await run(() => addThing(eventId, list.id || null, gone.name, gone.needed, gone.req));
                        if (back?.ok && gone.note) await run(() => saveThingNote(eventId, back.id, gone.note ?? ""));
                        setUndoing(false);
                        if (back) setGone(null);
                      }}
                    >
                      Removed {gone.name}
                    </DoneNote>
                  </li>,
                );
              return rows;
            })()}
          </ul>
        </>
      ) : (
        <p className="mt-4 text-sm text-muted">No items yet</p>
      )}
      {live && list.things.length > 0 && (
        <Link href={`/dashboard/events/${eventId}/things/bringing`} className={`${OUTLINE} mt-3`}>
          See who&apos;s bringing what
        </Link>
      )}
    </section>
  );
}

function ThingRow({
  eventId,
  thing,
  others,
  live,
  fresh,
  noteOpen,
  onNote,
  run,
  track,
  onRemoved,
}: {
  eventId: string;
  thing: SetupList["things"][number];
  /** The list's other items' names (a name can't be on the list twice). */
  others: string[];
  live: boolean;
  fresh: boolean;
  noteOpen: boolean;
  onNote: (open: boolean) => void;
  run: Run;
  track: Track;
  onRemoved: () => void;
}) {
  const [count, setCount] = useState<number | null>(thing.needed);
  const [note, setNote] = useState(thing.note ?? "");
  const [asking, setAsking] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The count saves itself a moment after it changes (never below what's already claimed).
  const change = (n: number | null) => {
    setCount(n);
    if (timer.current) clearTimeout(timer.current);
    if (n === null || n < 1 || n > 500) return;
    timer.current = setTimeout(() => void run(() => setThingNeeded(eventId, thing.id, n)), 700);
  };
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const saveNote = useCallback(async () => {
    if (note.trim() === (thing.note ?? "").trim()) {
      onNote(false);
      return true;
    }
    const r = await run(() => saveThingNote(eventId, thing.id, note));
    if (!r) return false;
    onNote(false);
    return true;
  }, [eventId, thing.id, thing.note, note, onNote, run]);
  useEffect(() => {
    track(`note-${thing.id}`, noteOpen ? { what: "note", save: saveNote } : null);
  }, [track, thing.id, noteOpen, saveNote]);
  useEffect(() => () => track(`note-${thing.id}`, null), [track, thing.id]);
  const noteId = `note-${thing.id}`;
  const saveName = useCallback(
    async (name: string) => {
      const r = await renameThing(eventId, thing.id, name);
      if (r.ok) router.refresh();
      return r;
    },
    [eventId, thing.id, router],
  );
  const neededNow = count ?? thing.needed;
  return (
    <li className={`py-2 ${fresh || renaming ? "-mx-2 rounded-md bg-brand-soft px-2" : ""}`}>
      <NameEdit
        id={`thing-${thing.id}`}
        name={thing.name}
        label="Item name"
        noun="item"
        editLabel={`Edit name: ${thing.name}`}
        maxLength={100}
        others={others}
        sameWords={["Already on this list", "Use a different name"]}
        live={live}
        editing={renaming}
        onEditing={setRenaming}
        save={saveName}
        below={
          <>
            {/* Someone already signed up: a rename is for spelling, and nobody is emailed (owner VF1; C1). */}
            {/* Who sees it first, in one line (B5; the "for spelling fixes" line is dropped, VB12). */}
            {thing.claimed > 0 && (
              <p className="text-sm">
                {thing.claimed === 1 ? "The volunteer who signed up sees the new name" : `The ${thing.claimed} volunteers who signed up see the new name`}. Nobody is emailed
              </p>
            )}
            {/* The count, tucked away while the name is open, kept as it was (spec section 1; C8). */}
            <p className="text-sm text-muted tabular-nums">
              {neededNow} needed{thing.claimed > 0 ? ` · ${thing.claimed} signed up` : ""}
            </p>
          </>
        }
        view={(edit, renamed, shown) => (
          <div className="flex items-start justify-between gap-x-4">
            <div className="min-w-0 flex-1 text-sm">
              {/* Edit sits right after the name; when both don't fit on one line it drops under the name, as drawn
                  (owner VB1, B16). */}
              <div className="flex flex-wrap items-start">
                <span className="mr-2 max-w-full min-w-0 py-3 leading-5 font-semibold [overflow-wrap:anywhere]">{shown}</span>
                <span className="-ml-2 flex">{edit}</span>
              </div>
              {renamed}
              {thing.note && !noteOpen && (
                <span className="mt-0.5 block text-muted">
                  <Linkified text={thing.note} />
                </span>
              )}
              {!live && thing.claimed > 0 && <span className="mt-0.5 block text-muted tabular-nums">{thing.claimed} signed up</span>}
            </div>
            {live ? (
              // Published (mock-up 33): how it's filling, in the Signed up column.
              <span className="shrink-0 py-3 text-sm leading-5 text-muted tabular-nums">
                {thing.claimed} of {neededNow}
              </span>
            ) : (
              <Stepper srLabel label={`${thing.name}: how many needed`} noun={`${thing.name} needed`} min={Math.max(1, thing.claimed)} value={count} onChange={change} autoFocus={fresh} />
            )}
          </div>
        )}
      />
      {/* Published: the count still changes here, on its own line under the item (the −/+ stepper around a
          NumberInput, mobile standards 1). */}
      {live && !renaming && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <span className="text-sm text-muted">How many needed</span>
          <Stepper srLabel label={`${thing.name}: how many needed`} noun={`${thing.name} needed`} min={Math.max(1, thing.claimed)} value={count} onChange={change} autoFocus={fresh} />
        </div>
      )}
      {/* "Add note" or "Edit note" at the left, "Remove" at the right, both navy (R2, Sev 3 #6), 8 px under the name's
          Edit (C7). Hidden while the name is open: one thing at a time. */}
      {!renaming && (
        <div className="-mx-1 mt-2 flex flex-wrap items-center justify-between gap-x-4">
        {noteOpen ? (
          <span />
        ) : (
          <button type="button" onClick={() => onNote(true)} className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground">
            <span aria-hidden>{thing.note ? "Edit note" : "Add note"}</span>
            <span className="sr-only">{`${thing.note ? "Edit note" : "Add note"}: ${thing.name}`}</span>
          </button>
        )}
        {thing.claimed > 0 ? null : asking ? (
          <span className="flex flex-wrap items-center gap-x-3 text-sm">
            <span className="font-semibold">Remove {thing.name}?</span>
            <button type="button" onClick={() => setAsking(false)} className="inline-flex min-h-11 items-center px-1 font-semibold underline underline-offset-4">
              Keep it
            </button>
            <button
              type="button"
              onClick={async () => {
                const r = await run(() => removeThing(eventId, thing.id));
                if (r) onRemoved();
              }}
              className="inline-flex min-h-11 items-center px-1 font-semibold text-danger"
            >
              Remove
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setAsking(true)} aria-label={`Remove ${thing.name}`} className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground">
            Remove
          </button>
        )}
        </div>
      )}
      {noteOpen && !renaming && (
        <form
          className="mt-1 grid gap-1.5 pb-1"
          onSubmit={async (e) => {
            e.preventDefault();
            await saveNote();
          }}
        >
          <label htmlFor={noteId} className="text-sm font-semibold">
            Note for {thing.name} (optional)
          </label>
          <Textarea id={noteId} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} enterKeyHint="done" autoFocus aria-describedby={`${noteId}-hint`} />
          <p id={`${noteId}-hint`} className="text-sm text-muted">
            Links starting with https:// can be tapped
          </p>
          <div className="flex gap-2">
            {/* The one filled button while a note is open (L13). */}
            <button type="submit" className={`${FILLED} shrink-0`}>
              Save note
            </button>
            <button
              type="button"
              onClick={() => {
                setNote(thing.note ?? "");
                onNote(false);
              }}
              className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-muted underline underline-offset-4"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </li>
  );
}
