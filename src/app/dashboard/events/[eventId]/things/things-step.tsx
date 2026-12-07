"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { setPending, useLeaveGuard } from "@/components/pending-edits";
import { Ideas, FILLED, LINK, OUTLINE, SetupBar, Stepper, useOnline, type BarStatus } from "@/components/setup-parts";
import { Linkified } from "@/components/linkified";
import { Input, Textarea } from "@/components/ui";
import { IDEAS_KEY, THING_IDEAS, pastChoices, plural } from "@/lib/volunteer-setup";
import { addThing, addThingList, removeThing, renameThingList, saveThingNote, setThingNeeded } from "@/app/dashboard/volunteer-steps-actions";
import type { SetupList } from "@/lib/volunteer-setup-data";

// A volunteer event's Things to bring (step 3, optional; spec R2.2b screens 15, 37, 56–58). The Add box comes first,
// then the organizer's own past things as chips and the folded "Need ideas?"; each thing has a −/+ count, a note for
// volunteers (https:// links can be tapped), and Remove. "How many needed" is said once, as the column heading.

type Problem = { message: string; retry?: () => void } | null;

export function ThingsStep({
  eventId,
  lists,
  past,
  next,
  added,
}: {
  eventId: string;
  lists: SetupList[];
  /** The account's past things, most recent first. */
  past: string[];
  next: { href: string; label: string } | null;
  /** "Added 8 jobs to Jobs and shifts · Undo", when Next on Jobs and shifts added typed names. */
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
  useLeaveGuard("Your things to bring");
  useEffect(() => {
    setPending("things-step", waiting ? { kind: "unadded" } : busy ? { kind: "saving" } : null);
    return () => setPending("things-step", null);
  }, [waiting, busy]);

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

  const shown = lists.length ? lists : [{ id: "", name: "Things to bring", instructions: null, things: [] }];
  const everything = lists.flatMap((l) => l.things.map((t) => t.name));

  /** Next adds whatever is typed, then goes on. */
  const addTypedThenGo = async () => {
    for (const [listId, text] of Object.entries(typed)) {
      if (!text.trim()) continue;
      const r = await run(() => addThing(eventId, listId || null, text));
      if (!r) return;
    }
    setTyped({});
    setPending("things-step", null);
    if (next) router.push(next.href);
  };

  const status: BarStatus = !online
    ? { kind: "offline" }
    : problem
      ? { kind: "failed", retry: problem.retry, message: problem.message.startsWith("Couldn't save") ? undefined : `Couldn't save. ${problem.message}` }
      : busy
        ? { kind: "saving" }
        : waiting
          ? { kind: "unadded", line: `${plural(waiting, "thing")} not added`, next: "Next adds it" }
          : { kind: "saved" };

  return (
    <div className="flex min-h-[calc(100dvh-12rem)] flex-col">
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Things to bring</h1>
      <p className="mt-1 text-sm text-muted">Things people bring, like popsicles or paper towels</p>
      {added}
      <div className="mt-4 grid gap-4">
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
          />
        ))}
      </div>
      <div className="mt-3 mb-6">
        {newList === null ? (
          <button type="button" onClick={() => setNewList("")} className={`${LINK} inline-flex min-h-11 items-center text-sm font-semibold`}>
            + Add another list
          </button>
        ) : (
          <form
            className="grid max-w-md gap-2 rounded-lg border border-border bg-surface p-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newList.trim()) return setProblem({ message: "Add the list's name" });
              if (await run(() => addThingList(eventId, newList))) setNewList(null);
            }}
          >
            <label htmlFor="new-list" className="text-sm font-semibold">
              List name
            </label>
            <Input id="new-list" value={newList} maxLength={80} placeholder="Like Teacher lunch" onChange={(e) => setNewList(e.target.value)} autoFocus autoComplete="off" enterKeyHint="done" />
            <div className="flex gap-2">
              <button type="submit" className={OUTLINE}>
                Add list
              </button>
              <button type="button" onClick={() => setNewList(null)} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-muted underline underline-offset-4">
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
      <SetupBar status={status} next={next ?? undefined} quiet={waiting > 0} onNext={waiting ? () => void addTypedThenGo() : undefined} nextBusy={busy > 0 && waiting > 0} />
    </div>
  );
}

type Run = <T extends { ok: boolean; error?: string }>(save: () => Promise<T>, retry?: () => void) => Promise<T | null>;

function ThingList({
  eventId,
  list,
  typed,
  onType,
  past,
  everything,
  run,
}: {
  eventId: string;
  list: SetupList;
  typed: string;
  onType: (t: string) => void;
  past: string[];
  everything: string[];
  run: Run;
}) {
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [allPast, setAllPast] = useState(false);
  const adding = useRef(false);
  const needed = list.things.reduce((n, t) => n + t.needed, 0);
  const listed = new Set(list.things.map((t) => t.name.toLowerCase()));
  const chips = pastChoices(past, everything, "", allPast);

  const add = async (name: string, fromChip = false) => {
    if (adding.current || !name.trim()) return;
    adding.current = true;
    const r = await run(() => addThing(eventId, list.id || null, name));
    adding.current = false;
    if (!r) return;
    if (!fromChip) onType("");
    setJustAdded(name.trim());
  };
  const chip = (n: string) => (
    <button key={n} type="button" onClick={() => void add(n, true)} className="inline-flex min-h-11 max-w-full items-center rounded-md border-[1.5px] border-field-border bg-surface px-3 text-sm font-semibold hover:border-brand">
      <span aria-hidden className="text-muted">
        +&nbsp;
      </span>
      <span className="truncate">{n}</span>
    </button>
  );
  const boxId = `new-thing-${list.id || "first"}`;
  return (
    <section aria-labelledby={`${boxId}-title`} className="rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        {renaming === null ? (
          <h2 id={`${boxId}-title`} className="min-w-0 text-xl font-semibold [overflow-wrap:anywhere]">
            {list.name}
            {list.things.length > 0 && (
              <span className="block text-sm font-normal text-muted tabular-nums">
                {plural(list.things.length, "thing")} · {needed} needed
              </span>
            )}
          </h2>
        ) : (
          <form
            className="flex min-w-0 flex-1 flex-wrap items-end gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run(() => renameThingList(eventId, list.id, renaming))) setRenaming(null);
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
          <button type="button" onClick={() => setRenaming(list.name)} aria-label={`Rename ${list.name}`} className={`${LINK} inline-flex min-h-11 shrink-0 items-center text-sm`}>
            Rename
          </button>
        )}
      </div>
      <form
        className="mt-2 grid gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void add(typed);
        }}
      >
        <label htmlFor={boxId} className="text-sm font-semibold">
          Add a thing to bring
        </label>
        <div className="flex gap-2">
          <Input id={boxId} value={typed} maxLength={100} onChange={(e) => onType(e.target.value)} placeholder="Like Juice boxes (pack of 10)" enterKeyHint="done" autoComplete="off" className="min-w-0 flex-1" />
          <button type="submit" className={`${typed.trim() ? FILLED : OUTLINE} shrink-0`}>
            Add
          </button>
        </div>
        {typed.trim() && (
          <p className="text-sm font-medium text-warning">
            <span aria-hidden>◆ </span>Not added yet. Next adds it
          </p>
        )}
        {chips.total > 0 && (
          <div>
            <p className="text-sm font-semibold">From your past events</p>
            <div className="mt-1.5 flex flex-wrap gap-2">{chips.shown.map(chip)}</div>
            {!allPast && chips.total > chips.shown.length && (
              <button type="button" onClick={() => setAllPast(true)} className={`${LINK} mt-1 inline-flex min-h-11 items-center text-sm`}>
                Show all {chips.total}
              </button>
            )}
          </div>
        )}
        <Ideas storageKey={IDEAS_KEY.things} lead="Some groups ask for:" items={THING_IDEAS.filter((n) => !listed.has(n.toLowerCase()))} chip={chip} />
      </form>
      {justAdded && (
        <p role="status" className="mt-3 text-sm font-medium text-success">
          <span aria-hidden>✓ </span>Added {justAdded}. Set how many you need
        </p>
      )}
      {list.things.length > 0 ? (
        <>
          <p className="mt-4 flex justify-between border-b border-border pb-1 text-sm font-semibold">
            <span>Thing</span>
            <span>How many needed</span>
          </p>
          <ul className="divide-y divide-border">
            {list.things.map((t) => (
              <ThingRow
                key={t.id}
                eventId={eventId}
                thing={t}
                fresh={justAdded?.toLowerCase() === t.name.toLowerCase()}
                noteOpen={noteFor === t.id}
                onNote={(open) => setNoteFor(open ? t.id : null)}
                run={run}
              />
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-4 text-sm text-muted">Nothing yet</p>
      )}
    </section>
  );
}

function ThingRow({
  eventId,
  thing,
  fresh,
  noteOpen,
  onNote,
  run,
}: {
  eventId: string;
  thing: SetupList["things"][number];
  fresh: boolean;
  noteOpen: boolean;
  onNote: (open: boolean) => void;
  run: Run;
}) {
  const [count, setCount] = useState<number | null>(thing.needed);
  const [note, setNote] = useState(thing.note ?? "");
  const [asking, setAsking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The count saves itself a moment after it changes (never below what's already claimed).
  const change = (n: number | null) => {
    setCount(n);
    if (timer.current) clearTimeout(timer.current);
    if (n === null || n < 1 || n > 500) return;
    timer.current = setTimeout(() => void run(() => setThingNeeded(eventId, thing.id, n)), 700);
  };
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const noteId = `note-${thing.id}`;
  return (
    <li className={`py-2 ${fresh ? "-mx-2 rounded-md bg-brand-soft px-2" : ""}`}>
      <div className="flex items-start justify-between gap-x-4">
        <span className="min-w-0 flex-1 pt-2.5 text-sm [overflow-wrap:anywhere]">
          <span className="block font-semibold">{thing.name}</span>
          {thing.note && !noteOpen && (
            <span className="mt-0.5 block text-muted">
              <Linkified text={thing.note} />
            </span>
          )}
          {thing.claimed > 0 && <span className="mt-0.5 block text-muted tabular-nums">{thing.claimed} signed up to bring it</span>}
        </span>
        <Stepper srLabel label={`${thing.name}: how many needed`} noun={`${thing.name} needed`} min={Math.max(1, thing.claimed)} value={count} onChange={change} autoFocus={fresh} />
      </div>
      <div className="-ml-1 flex flex-wrap gap-x-4">
        {!noteOpen && (
          <button type="button" onClick={() => onNote(true)} className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-muted underline underline-offset-4 hover:text-foreground">
            {thing.note ? "Edit note" : "Add a note"}
            <span className="sr-only"> for {thing.name}</span>
          </button>
        )}
        {thing.claimed > 0 ? null : asking ? (
          <span className="flex flex-wrap items-center gap-x-3 text-sm">
            <span className="font-semibold">Remove {thing.name}?</span>
            <button type="button" onClick={() => setAsking(false)} className="inline-flex min-h-11 items-center px-1 font-semibold underline underline-offset-4">
              Keep it
            </button>
            <button type="button" onClick={() => void run(() => removeThing(eventId, thing.id))} className="inline-flex min-h-11 items-center px-1 font-semibold text-danger">
              Remove
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setAsking(true)} aria-label={`Remove ${thing.name}`} className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-danger">
            Remove
          </button>
        )}
      </div>
      {noteOpen && (
        <form
          className="mt-1 grid gap-1.5 pb-1"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => saveThingNote(eventId, thing.id, note))) onNote(false);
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
            <button type="submit" className={`${OUTLINE} shrink-0`}>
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
