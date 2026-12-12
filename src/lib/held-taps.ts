// Event day, offline (issue 475): taps on the Coordinator page (Mark as here, No-show, the ⋯ changes, and Undo) are
// held on the phone when there's no signal, or a save takes longer than 8 seconds, and sent when the signal comes
// back. Each held tap keeps the status and time the page showed when it was first tapped (`expect`, `expectAt`), so
// sending it later can never overwrite a change someone else made meanwhile: the database refuses it, and the page
// says who changed it. Pure, so `npm test` covers it; the page keeps the list in localStorage (survives a reload or the
// phone sleeping).

import type { DayStatus } from "./volunteer-day";

/** Which words the row uses for the tap (the page maps these to its "Marked as here" / "Not marked as here" lines). */
export type TapKind = "here" | "no_show" | "to_waiting" | "to_here" | "undo";

export type HeldTap = {
  /** New for every change, so an answer for an older version of the tap is told apart from the current one. */
  id: string;
  eventId: string;
  assignmentId: string;
  /** The person's name, for the screen-reader line when it sends. */
  name: string;
  to: DayStatus;
  /** What the page showed before the first held tap: the database refuses the change if it's no longer so. */
  expect: DayStatus;
  expectAt: string | null;
  /** The page's own `statusAt` at the first tap (keeps a sent change on screen until the next refresh). */
  base: string | null;
  kind: TapKind;
  /** When it was tapped (ms). */
  t: number;
};

export const HELD_KEY = "fieldcommand.heldTaps.v1";
/** Held taps older than this are dropped unsent: the event-day window has long closed (the database would refuse). */
export const HELD_MAX_AGE_MS = 48 * 60 * 60 * 1000;
/** While anything is held, try sending this often (and right away when the phone says it's back online). */
export const HELD_RETRY_MS = 15_000;

let counter = 0;
export function tapId(now = Date.now()): string {
  counter += 1;
  return `${now.toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Adds a tap to the list. One entry per person: a second tap on someone already held changes where they go but keeps
 * what the page showed first (`expect`), and a tap back to that (Undo, or changing it back) drops the entry: nothing
 * needs sending.
 */
export function holdTap(list: HeldTap[], tap: HeldTap): HeldTap[] {
  const i = list.findIndex((x) => x.assignmentId === tap.assignmentId);
  if (i === -1) return tap.to === tap.expect ? list : [...list, tap];
  const old = list[i];
  if (tap.to === old.expect) return list.filter((_, j) => j !== i);
  const next = [...list];
  next[i] = { ...old, id: tap.id, to: tap.to, kind: tap.kind, t: tap.t };
  return next;
}

export function dropTap(list: HeldTap[], assignmentId: string): HeldTap[] {
  return list.filter((x) => x.assignmentId !== assignmentId);
}

/**
 * The answer to a sent tap came back (any time later). `sent` is the tap as it was sent; `current` is what's held for
 * that person now (it may have changed, or been undone, while the answer was on its way).
 * - `done`: it saved and nothing more is wanted: drop it.
 * - `rebase`: it saved, but a later tap wants something else: keep that tap, now expecting what was saved.
 * - `reverse`: it saved, but it was undone meanwhile: send the way back.
 * - `refused`: the database said no (someone changed it, or the window closed): drop it, and the row says why.
 * - `keep`: no answer (no signal): it stays held.
 */
export type Settle =
  | { do: "done" }
  | { do: "rebase"; list: HeldTap[] }
  | { do: "reverse"; tap: HeldTap }
  | { do: "refused" }
  | { do: "keep" }
  | { do: "nothing" };

export function settleTap(
  list: HeldTap[],
  sent: HeldTap,
  answer: { ok: true; status: DayStatus; at: string | null } | { ok: false } | null,
  now = Date.now(),
): { list: HeldTap[]; settle: Settle } {
  const current = list.find((x) => x.assignmentId === sent.assignmentId) ?? null;
  if (!answer) return { list, settle: { do: "keep" } };
  if (!answer.ok) {
    if (!current) return { list, settle: { do: "nothing" } };
    return { list: dropTap(list, sent.assignmentId), settle: { do: "refused" } };
  }
  if (current && current.id === sent.id) return { list: dropTap(list, sent.assignmentId), settle: { do: "done" } };
  if (current) {
    if (current.to === answer.status) return { list: dropTap(list, sent.assignmentId), settle: { do: "done" } };
    const next = list.map((x) => (x.assignmentId === sent.assignmentId ? { ...x, expect: answer.status, expectAt: answer.at } : x));
    return { list: next, settle: { do: "rebase", list: next } };
  }
  // Undone (or changed back) while it was on its way: the database now has it, so send the way back.
  if (answer.status === sent.expect) return { list, settle: { do: "nothing" } };
  const back: HeldTap = {
    ...sent,
    id: tapId(now),
    to: sent.expect,
    expect: answer.status,
    expectAt: answer.at,
    kind: "undo",
    t: now,
  };
  return { list: [...list, back], settle: { do: "reverse", tap: back } };
}

/** Reads the held taps from storage, dropping anything unreadable or too old. Never throws. */
export function readHeld(raw: string | null, now = Date.now()): HeldTap[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter(
      (x): x is HeldTap =>
        !!x &&
        typeof x === "object" &&
        typeof (x as HeldTap).assignmentId === "string" &&
        typeof (x as HeldTap).eventId === "string" &&
        typeof (x as HeldTap).t === "number" &&
        now - (x as HeldTap).t < HELD_MAX_AGE_MS,
    );
  } catch {
    return [];
  }
}
