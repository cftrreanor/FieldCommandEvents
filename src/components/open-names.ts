// The names open for editing on a page (src/components/name-edit.tsx), kept outside React so every way out (the
// leave guard in pending-edits, a step's Next, "← All jobs") can save them or ask first (spec 2026-12-08, 1a; C2).
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

/** What an open name is doing: open, waiting to be fixed, waiting to be tried again, or saving (built check B4). */
export type NameHint = "open" | "fix" | "retry" | "saving";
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
  const hint: NameHint = (["fix", "retry", "saving"] as const).find((h) => all.some((e) => e.hint === h)) ?? "open";
  return { count: all.length, what: all[0].what, hint };
}

/** The bar's second line for an open name: the same words on every page (spec 1a; C2). */
export function nameNextWords(hint: NameHint, live: boolean) {
  return hint === "fix" ? "Fix the name first" : hint === "retry" ? "Try again above" : hint === "saving" ? "" : live ? "Going back asks first" : "Next saves it";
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

/** Marks the extra history entry useBackHold adds (kept beside Next's own state, which it copies in). */
const HOLD = "openNameHold";
const onHold = () => Boolean((window.history.state as Record<string, unknown> | null)?.[HOLD]);

/**
 * The phone's Back, held while a name is open on a page that is one address (Items to bring), the way the job page
 * holds it (built check B2; owner VB8 changed): opening a name adds one entry for this same address. Back takes it off;
 * the open name is then saved while setting up (or asked about on a published event), and Back goes on, or the page
 * stays when it can't be saved or the person keeps editing. Once the name is closed, the next Back steps over the extra
 * entry, so one Back is always one step. Returns `leaving()`: true when the page is on that entry (and lets it go), so a
 * step's Next replaces it instead of adding another.
 */
export function useBackHold(open: boolean) {
  const held = useRef(false);
  useEffect(() => {
    if (onHold()) held.current = true;
    // One leave at a time: a second Back while the first is saving or asking is held again and ignored, so the page
    // never goes back twice (re-check R1).
    let leaving = false;
    const onPop = () => {
      if (!held.current || onHold()) return;
      if (leaving) {
        window.history.pushState({ [HOLD]: true }, "", window.location.href);
        return;
      }
      if (hasOpenNames()) {
        leaving = true;
        window.history.pushState({ [HOLD]: true }, "", window.location.href);
        void leaveOpenNames()
          .then((ok) => {
            if (!ok) return;
            held.current = false;
            window.history.go(-2);
          })
          .finally(() => {
            leaving = false;
          });
        return;
      }
      held.current = false;
      window.history.back();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    if (!open || held.current) return;
    window.history.pushState({ [HOLD]: true }, "", window.location.href);
    held.current = true;
  }, [open]);
  return useCallback(() => {
    const was = held.current;
    held.current = false;
    return was;
  }, []);
}
