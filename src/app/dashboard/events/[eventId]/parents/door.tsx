"use client";

import { memo, useCallback, useDeferredValue, useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { InfoLine } from "@/app/dashboard/team/team-parts";
import { AutoRefresh } from "@/components/auto-refresh";
import { confirmDialog } from "@/components/confirm-dialog";
import { CountFilter } from "@/components/count-filter";
import { LineIcon } from "@/components/line-icon";
import { Button, Card, Field, Input } from "@/components/ui";
import { tick, UndoButton } from "@/components/undo-button";
import type { ActionState } from "@/lib/action-state";
import type { Child } from "@/lib/parents";
import { SAVE_LIMIT_MS, UNDO_GUARD_MS, UNDO_MS } from "@/lib/volunteer-day";
import { letCheckIn, plural, SEND_TO_OFFICE } from "@/lib/visitor-words";

export type DoorAdult = {
  id: string;
  position: number;
  name: string;
  firstName: string;
  lastName: string;
  checkedIn: boolean;
  sentToOffice: boolean;
};
export type DoorParent = { id: string; phone: string | null; phoneDisplay: string | null; children: Child[]; adults: DoorAdult[] };

type Status = "not" | "in" | "office";
const statusOf = (a: DoorAdult): Status => (a.sentToOffice ? "office" : a.checkedIn ? "in" : "not");

/** A tap on this phone whose Undo is showing. `at`: when it saved (its 10 seconds and its guarded first second). */
type Recent = { at: number; saving: boolean };
/** A tap that didn't go through; gone as soon as the page shows what it wanted. */
type Failed = { message: string; wanted: Status };
type Marks = { recent: Record<string, Recent>; failed: Record<string, Failed> };
const NO_MARKS: Marks = { recent: {}, failed: {} };

const NOT_CONFIRMED = "Couldn't confirm that. Check your internet connection and tap again.";

function omit<T>(o: Record<string, T>, key: string): Record<string, T> {
  if (!(key in o)) return o;
  const rest = { ...o };
  delete rest[key];
  return rest;
}

/** An answer within 8 seconds, or "Couldn't confirm that": a tap never waits on a dead connection. */
async function answered<T extends ActionState>(send: Promise<T>): Promise<T | { error: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<{ error: string }>((resolve) => {
    timer = setTimeout(() => resolve({ error: NOT_CONFIRMED }), SAVE_LIMIT_MS);
  });
  try {
    return await Promise.race([send, late]);
  } catch {
    return { error: NOT_CONFIRMED };
  } finally {
    clearTimeout(timer);
  }
}

/** Keep the focus on the row whose button is about to be replaced (a keyboard or screen reader was on it). */
function keepFocus(id: string) {
  if ((document.activeElement as HTMLElement | null)?.dataset.doorAct !== id && !document.activeElement?.closest(`[data-door-act="${id}"]`)) return;
  requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-door-act="${id}"] button`)?.focus({ preventScroll: true }));
}

/**
 * The door: find a family, look at each adult's photo ID, and tap Check in. The tapped button becomes Undo for 10
 * seconds, then ⋯. The count buttons pick who shows; Hosts and Co-hosts (`letIn`) also get Front office.
 */
export function Door({
  parents,
  phase,
  opensOn,
  toggle,
  letIn,
}: {
  parents: DoorParent[];
  /** Check-in buttons work from the day before the event through its last day. */
  phase: "before" | "open" | "after";
  opensOn: string;
  toggle: (adultId: string, checkedIn: boolean) => Promise<ActionState & { already?: boolean }>;
  /** Hosts and Co-hosts only: undo "Send to the front office". */
  letIn?: (adultId: string) => Promise<ActionState>;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [families, setOptimistic] = useOptimistic(parents, (list, change: { adultId: string } & Partial<DoorAdult>) =>
    list.map((p) =>
      p.adults.some((a) => a.id === change.adultId)
        ? { ...p, adults: p.adults.map((a) => (a.id === change.adultId ? { ...a, ...change } : a)) }
        : p,
    ),
  );
  const [recent, setRecent] = useState<Marks["recent"]>({});
  const [failed, setFailed] = useState<Marks["failed"]>({});
  const [said, setSaid] = useState("");
  const [tab, setTab] = useState<Status>("not");
  const [query, setQuery] = useState("");
  // Who was where when this list was opened (a count button tapped, or the search changed). A family listed then stays
  // put as people are checked in, here or on another phone, so no row moves under a finger.
  const [opened, setOpened] = useState(() => new Map(parents.flatMap((p) => p.adults.map((a) => [a.id, statusOf(a)] as const))));
  const reopen = () => setOpened(new Map(families.flatMap((p) => p.adults.map((a) => [a.id, statusOf(a)] as const))));

  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  useEffect(() => {
    const all = timers.current;
    return () => Object.values(all).forEach(clearTimeout);
  }, []);
  const recentNow = useRef(recent);
  useEffect(() => {
    recentNow.current = recent;
  }, [recent]);

  const save = useCallback(
    (a: DoorAdult, checkedIn: boolean) => {
      const running = recentNow.current[a.id];
      if (running?.saving) return;
      // A second tap in Undo's first second was meant for Check in.
      if (!checkedIn && running && tick() - running.at < UNDO_GUARD_MS) return;
      clearTimeout(timers.current[a.id]);
      keepFocus(a.id);
      setFailed((f) => omit(f, a.id));
      setRecent((r) => (checkedIn ? { ...r, [a.id]: { at: tick(), saving: true } } : omit(r, a.id)));
      startTransition(async () => {
        setOptimistic({ adultId: a.id, checkedIn });
        const result = await answered(toggle(a.id, checkedIn));
        if (result.error) {
          keepFocus(a.id);
          setRecent((r) => omit(r, a.id));
          setFailed((f) => ({ ...f, [a.id]: { message: result.error!, wanted: checkedIn ? "in" : "not" } }));
          // What really happened (another phone's tap, say). Never with no connection: a refresh that can't load leaves
          // the page. AutoRefresh catches up once it's back.
          if (result.error !== NOT_CONFIRMED) router.refresh();
          return;
        }
        if (!checkedIn) return setSaid(`${a.name}: check-in undone.`);
        if ("already" in result && result.already) {
          keepFocus(a.id);
          setRecent((r) => omit(r, a.id));
          return setSaid(`${a.name} was already checked in.`);
        }
        setRecent((r) => ({ ...r, [a.id]: { at: tick(), saving: false } }));
        setSaid(`${a.name}: checked in. Undo is there for 10 seconds.`);
        timers.current[a.id] = setTimeout(() => {
          keepFocus(a.id);
          setRecent((r) => omit(r, a.id));
        }, UNDO_MS);
      });
    },
    [router, setOptimistic, toggle],
  );

  const undoLater = useCallback(
    async (a: DoorAdult) => {
      if (await confirmDialog({ title: `Undo ${a.name}'s check-in?`, cancelLabel: "Cancel", confirmLabel: "Undo check-in" })) save(a, false);
    },
    [save],
  );

  const onLetIn = useCallback(
    async (a: DoorAdult) => {
      if (!letIn) return;
      const ok = await confirmDialog({
        title: `Let ${a.name} check in?`,
        bullets: [
          `The note goes away and ${a.firstName}'s Check in button comes back, here and on every check-in phone`,
          `Do this once the front office has cleared ${a.firstName}`,
        ],
        cancelLabel: "Cancel",
        confirmLabel: letCheckIn(a.firstName),
      });
      if (!ok) return;
      setFailed((f) => omit(f, a.id));
      startTransition(async () => {
        setOptimistic({ adultId: a.id, sentToOffice: false });
        const result = await answered(letIn(a.id));
        if (result.error) {
          setFailed((f) => ({ ...f, [a.id]: { message: result.error!, wanted: "not" } }));
          if (result.error !== NOT_CONFIRMED) router.refresh();
        } else setSaid(`${a.name} can check in.`);
      });
    },
    [letIn, router, setOptimistic],
  );

  const counts = useMemo(() => {
    const n = { not: 0, in: 0, office: 0 };
    for (const p of families) for (const a of p.adults) n[statusOf(a)] += 1;
    return n;
  }, [families]);

  // Any adult's name, the children's names and teachers, and the phone (the door never gets email addresses).
  const typed = query.trim();
  const q = useDeferredValue(typed.toLowerCase());
  const shown = useMemo(() => {
    if (q)
      return families.filter((p) =>
        [...p.adults.map((a) => a.name), p.phone ?? "", p.phoneDisplay ?? "", ...p.children.flatMap((c) => [c.name, c.teacher])].some((x) =>
          x.toLowerCase().includes(q),
        ),
      );
    if (phase === "before") return families;
    const listed = (s: Status | undefined) => s === tab || (s === "office" && tab === "not" && !letIn);
    const list = families.filter((p) => p.adults.some((a) => listed(statusOf(a)) || listed(opened.get(a.id))));
    // Front office: the person sent there comes first in their family.
    return tab === "office"
      ? list.map((p) => ({ ...p, adults: [...p.adults].sort((a, b) => Number(opened.get(b.id) === "office") - Number(opened.get(a.id) === "office")) }))
      : list;
  }, [families, q, phase, tab, opened, letIn]);

  const letters = !q && (phase === "before" || tab !== "office");
  const empty = { not: "Everyone is checked in", in: "No one is checked in yet", office: "No one is at the front office" }[tab];
  const saving = Object.values(recent).some((r) => r.saving);

  return (
    <div>
      {phase === "before" ? (
        <p className="mt-2 rounded-md border border-border bg-surface px-3 py-2 text-sm">Check-in buttons turn on {opensOn}, the day before the event.</p>
      ) : phase === "after" ? (
        <p className="mt-2 rounded-md border border-border bg-surface px-3 py-2 text-sm">Check-in closed at the end of the event.</p>
      ) : (
        <>
          <InfoLine className="mt-1 text-sm" name="About photo ID and people not on the list" line={<p>Check each adult&apos;s photo ID, then tap Check in</p>}>
            <p>The name on the photo ID has to match the name here. Not on the list? Send them to the front office with their photo ID.</p>
          </InfoLine>
          <AutoRefresh seconds={10} status variant="short" paused={saving} className="mt-1" />
        </>
      )}
      <p role="status" className="sr-only">
        {said}
      </p>

      {families.length === 0 ? (
        <p className="mt-6 text-muted">No one has registered yet.</p>
      ) : (
        <>
          <div className="sticky top-0 z-10 -mx-4 mt-3 [@media(max-height:480px)]:static space-y-2 border-b border-border bg-background px-4 py-3">
            <FindBox
              value={query}
              onChange={(v) => {
                setQuery(v);
                reopen();
              }}
            />
            {typed ? (
              <p role="status" className="text-sm">
                {shown.length === 1 ? "1 family matches" : `${shown.length} families match`}
              </p>
            ) : phase === "before" ? (
              <p className="text-sm">
                {plural(counts.not + counts.in + counts.office, "adult", "adults")} in {plural(families.length, "family", "families")}
              </p>
            ) : (
              <CountFilter
                label="Show"
                value={tab}
                onChange={(t) => {
                  setTab(t);
                  reopen();
                }}
                options={[
                  { value: "not" as Status, label: phase === "after" ? "Not checked in" : "Not here yet", count: counts.not },
                  { value: "in" as Status, label: "Checked in", count: counts.in },
                  ...(letIn ? [{ value: "office" as Status, label: "Front office", count: counts.office }] : []),
                ]}
              />
            )}
          </div>

          {shown.length === 0 ? (
            <Card className="mt-4">
              {q ? (
                <>
                  <p className="font-semibold">No one matches “{typed}”</p>
                  <p className="mt-1 text-sm">Try a child&apos;s name or a teacher. Not registered? Send them to the front office with their photo ID.</p>
                </>
              ) : (
                <p className="font-semibold">{empty}</p>
              )}
            </Card>
          ) : (
            <ul className="mt-3 space-y-3">
              {shown.map((p, i) => {
                const letter = letterOf(p);
                return (
                  <li key={p.id}>
                    {letters && (i === 0 || letter !== letterOf(shown[i - 1])) && <h2 className="mb-2 text-sm font-semibold">{letter}</h2>}
                    <FamilyCard
                      family={p}
                      marks={p.adults.some((a) => recent[a.id] || failed[a.id]) ? { recent, failed } : NO_MARKS}
                      open={phase === "open"}
                      host={Boolean(letIn)}
                      onSave={save}
                      onUndoLater={undoLater}
                      onLetIn={onLetIn}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/** The registering adult's last initial, without its accent ("É" is under E). */
function letterOf(p: DoorParent) {
  const a = p.adults.find((x) => x.position === 0) ?? p.adults[0];
  return (a?.lastName || a?.name || "").normalize("NFD").charAt(0).toUpperCase();
}

function FindBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className="relative">
      <Field label="Find a family">
        <Input
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Adult, child, or teacher"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="pr-11"
        />
      </Field>
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            onChange("");
            box.current?.querySelector("input")?.focus();
          }}
          className="absolute right-0 bottom-0 min-h-11 min-w-11 font-semibold"
        >
          <span aria-hidden>✕</span>
        </button>
      )}
    </div>
  );
}

/** One family: each adult with their own button, then the children they're here for. */
const FamilyCard = memo(function FamilyCard({
  family: p,
  marks,
  open,
  host,
  onSave,
  onUndoLater,
  onLetIn,
}: {
  family: DoorParent;
  marks: Marks;
  open: boolean;
  /** Hosts and Co-hosts: they sent the person to the front office, and can bring the button back. */
  host: boolean;
  onSave: (a: DoorAdult, checkedIn: boolean) => void;
  onUndoLater: (a: DoorAdult) => void;
  onLetIn: (a: DoorAdult) => void;
}) {
  return (
    <Card className="!p-0">
      <ul className="divide-y divide-border">
        {p.adults.map((a) => {
          const status = statusOf(a);
          const just = marks.recent[a.id];
          const failure = marks.failed[a.id];
          const problem = failure && failure.wanted !== status && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {failure.message}
            </p>
          );
          const phone = a.position === 0 && p.phone && (
            <a
              href={`tel:${p.phone}`}
              aria-label={`Call ${a.name}, ${p.phoneDisplay}`}
              className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4 dark:text-foreground"
            >
              {p.phoneDisplay}
            </a>
          );
          if (status === "office")
            return (
              // A Host sent this adult to the front office: a note takes the Check in button's place (soft amber, not
              // button-shaped, nothing to tap through). Hosts and Co-hosts can undo it.
              <li key={a.id} className="space-y-2 px-4 py-3">
                <div>
                  <p className="font-semibold">{a.name}</p>
                  {phone}
                </div>
                <p role="note" className="flex gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm leading-6">
                  <LineIcon name="warning" className="mt-0.5 size-5 shrink-0 text-warning" />
                  <span>
                    <span className="block font-semibold">{SEND_TO_OFFICE}</span>
                    {host ? `Door staff are asking ${a.firstName} to go there.` : `Please ask ${a.firstName} to go there.`}
                  </span>
                </p>
                {host && open && (
                  <>
                    <p className="text-sm">Once {a.firstName} is cleared, this brings back the Check in button at the door.</p>
                    <Button type="button" variant="secondary" onClick={() => onLetIn(a)}>
                      {letCheckIn(a.firstName)}
                    </Button>
                  </>
                )}
                {problem}
              </li>
            );
          return (
            <li key={a.id} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
              <div className="min-w-0">
                <p className="font-semibold [overflow-wrap:anywhere]">{a.name}</p>
                {phone}
                {status === "in" && <p className="text-sm font-semibold text-success">✓ Checked in</p>}
                {problem}
              </div>
              {open && (
                <div data-door-act={a.id} className="shrink-0">
                  {just && status === "in" ? (
                    <UndoButton className="min-w-28" onClick={() => onSave(a, false)} label={`Checked in, ${a.name}`} at={just.at} saving={just.saving} />
                  ) : status === "in" ? (
                    <button
                      type="button"
                      aria-label={`Undo ${a.name}'s check-in`}
                      aria-haspopup="dialog"
                      onClick={() => onUndoLater(a)}
                      className="inline-flex size-11 items-center justify-center rounded-md text-xl leading-none font-bold text-muted hover:bg-background hover:text-foreground"
                    >
                      <span aria-hidden>⋯</span>
                    </button>
                  ) : (
                    <Button type="button" className="min-w-28" aria-label={`Check in ${a.name}, photo ID checked`} onClick={() => onSave(a, true)}>
                      Check in
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <ul className="border-t border-border px-4 py-3 text-sm">
        {p.children.map((c, i) => (
          <li key={i}>
            <span className="font-medium">{c.name}</span>{" "}
            <span className="text-muted">
              · {c.grade} · {c.teacher}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
});
