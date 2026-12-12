// The phone's copy of held event-day taps (issue 475), in localStorage so they survive a reload, the phone sleeping,
// or the browser closing. One list for every event; the page reads its own. Read and written in try/catch: a blocked
// store (private browsing) still works for the page that's open, it just isn't kept.

import { useSyncExternalStore } from "react";
import { HELD_KEY, readHeld, type HeldTap } from "./held-taps";

const EMPTY: HeldTap[] = [];
let cache: HeldTap[] | null = null;
const subs = new Set<() => void>();

/** The held taps right now (the same array until it changes, as useSyncExternalStore needs). */
export function heldNow(): HeldTap[] {
  if (typeof window === "undefined") return EMPTY;
  if (cache) return cache;
  try {
    cache = readHeld(window.localStorage.getItem(HELD_KEY));
  } catch {
    cache = [];
  }
  return cache;
}

export function setHeld(next: HeldTap[]) {
  cache = next;
  try {
    if (next.length > 0) window.localStorage.setItem(HELD_KEY, JSON.stringify(next));
    else window.localStorage.removeItem(HELD_KEY);
  } catch {
    // Not kept on the phone; the open page still has it.
  }
  subs.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  subs.add(fn);
  // Another tab changed it.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== HELD_KEY) return;
    cache = null;
    fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    subs.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

export function useHeld(): HeldTap[] {
  return useSyncExternalStore(subscribe, heldNow, () => EMPTY);
}
