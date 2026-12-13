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
  /** New for every held tap, so an answer for an older tap is told apart from the current one. */
  id: string;
  eventId: string;
  /** Who tapped: only their own taps are sent, never someone else's who used this phone before. */
  userId: string;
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
  /**
   * It has been sent at least once and the answer never came: the database may already have it. It is sent again as it
   * is (the database says "already so" if it got there), and a later tap waits in `then` until that answer comes.
   */
  sent?: boolean;
  /** A tap made after this one was sent: where the person goes once the first answer is back. */
  then?: { to: DayStatus; kind: TapKind };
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

/** Where a held tap puts the person on screen. */
export const heldStatus = (h: HeldTap): DayStatus => h.then?.to ?? h.to;
export const heldKind = (h: HeldTap): TapKind => h.then?.kind ?? h.kind;

/**
 * Adds a tap to the list. One entry per person.
 * - Not sent yet: a second tap changes where they go but keeps what the page showed first (`expect`); a tap back to
 *   that (Undo, or changing it back) drops the entry: nothing needs sending.
 * - Sent, answer not back: the sent tap stays as it is, and the new one waits in `then` (or `then` clears, when the
 *   new tap is back to where the sent one goes).
 */
export function holdTap(list: HeldTap[], tap: HeldTap): HeldTap[] {
  const i = list.findIndex((x) => x.assignmentId === tap.assignmentId);
  if (i === -1) return tap.to === tap.expect ? list : [...list, tap];
  const old = list[i];
  const next = [...list];
  if (old.sent) {
    next[i] = { ...old, then: tap.to === old.to ? undefined : { to: tap.to, kind: tap.kind } };
    return next;
  }
  if (tap.to === old.expect) return list.filter((_, j) => j !== i);
  next[i] = { ...old, id: tap.id, to: tap.to, kind: tap.kind, t: tap.t };
  return next;
}

/** Marks a tap as sent (its answer may never come back). */
export function markSent(list: HeldTap[], id: string): HeldTap[] {
  return list.map((x) => (x.id === id && !x.sent ? { ...x, sent: true } : x));
}

export function dropTap(list: HeldTap[], assignmentId: string): HeldTap[] {
  return list.filter((x) => x.assignmentId !== assignmentId);
}

/**
 * The answer to a sent tap came back (any time later). `sent` is the tap as it was sent.
 * - `done`: it saved and nothing more is wanted: dropped.
 * - `next`: it saved, and a later tap (`then`) wants something else: that's now held, expecting what was saved.
 * - `refused`: the database said no for good (someone changed it, they left the shift, or event day ended): dropped,
 *   and the row says why.
 * - `keep`: no answer, or a passing error: it stays held and is tried again.
 * - `nothing`: the tap isn't held any more (another tab sent it, or it was replaced): nothing to do.
 */
export type Settle = { do: "done" } | { do: "next"; tap: HeldTap } | { do: "refused" } | { do: "keep" } | { do: "nothing" };

export type Answer = { ok: true; status: DayStatus; at: string | null } | { ok: false; final: boolean } | null;

export function settleTap(list: HeldTap[], sent: HeldTap, answer: Answer, now = Date.now()): { list: HeldTap[]; settle: Settle } {
  const current = list.find((x) => x.assignmentId === sent.assignmentId) ?? null;
  if (!current || current.id !== sent.id) return { list, settle: { do: "nothing" } };
  if (!answer || (!answer.ok && !answer.final)) return { list, settle: { do: "keep" } };
  if (!answer.ok) return { list: dropTap(list, sent.assignmentId), settle: { do: "refused" } };
  const then = current.then;
  if (!then || then.to === answer.status) return { list: dropTap(list, sent.assignmentId), settle: { do: "done" } };
  const tap: HeldTap = {
    ...current,
    id: tapId(now),
    to: then.to,
    kind: then.kind,
    expect: answer.status,
    expectAt: answer.at,
    t: now,
    sent: undefined,
    then: undefined,
  };
  return { list: list.map((x) => (x.assignmentId === sent.assignmentId ? tap : x)), settle: { do: "next", tap } };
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
        typeof (x as HeldTap).id === "string" &&
        typeof (x as HeldTap).assignmentId === "string" &&
        typeof (x as HeldTap).eventId === "string" &&
        typeof (x as HeldTap).userId === "string" &&
        typeof (x as HeldTap).t === "number" &&
        now - (x as HeldTap).t < HELD_MAX_AGE_MS,
    );
  } catch {
    return [];
  }
}
