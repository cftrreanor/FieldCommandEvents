// The names open for editing on a page (src/components/name-edit.tsx), kept outside React so every way out (the
// leave guard in pending-edits, a step's Next, "← All jobs") can save them or ask first (spec 2026-12-08, 1a; C2).
import { useSyncExternalStore } from "react";

export type NameHint = "open" | "fix" | "retry";
type Entry = { what: string; hint: NameHint; leave: () => Promise<boolean> };

const open = new Map<string, Entry>();
const listeners = new Set<() => void>();
let version = 0;
const notify = () => {
  version++;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Whether a name is open for editing anywhere on the page. */
export function hasOpenNames() {
  return open.size > 0;
}

/** Saves (or, on a published event, asks about) every open name, in turn. True when the page can be left. */
export async function leaveOpenNames() {
  for (const e of [...open.values()]) if (!(await e.leave())) return false;
  return true;
}

/** The open names, for the pinned bar: how many, the first one's words ("Item name"), and what the bar should say. */
export function useOpenNames(): {
  count: number;
  what: string;
  hint: NameHint;
} | null {
  useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
  const all = [...open.values()];
  if (!all.length) return null;
  const hint: NameHint = all.some((e) => e.hint === "fix") ? "fix" : all.some((e) => e.hint === "retry") ? "retry" : "open";
  return { count: all.length, what: all[0].what, hint };
}

/** The bar's second line for an open name: the same words on every page (spec 1a; C2). */
export function nameNextWords(hint: NameHint, live: boolean) {
  return hint === "fix" ? "Fix the name first" : hint === "retry" ? "Try again above" : live ? "Going back asks first" : "Next saves it";
}

/** For NameEdit: open, change what the bar says, and close. */
export const openNames = {
  add(id: string, what: string, leave: () => Promise<boolean>) {
    const prev = open.get(id);
    open.set(id, { what, hint: prev?.hint ?? "open", leave });
    // The bar only cares about what's open and its hint: a new leave function alone is no change (E9).
    if (!prev || prev.what !== what) notify();
  },
  hint(id: string, hint: NameHint) {
    const e = open.get(id);
    if (!e || e.hint === hint) return;
    open.set(id, { ...e, hint });
    notify();
  },
  remove(id: string) {
    if (open.delete(id)) notify();
  },
};
