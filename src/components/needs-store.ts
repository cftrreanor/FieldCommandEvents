"use client";

import { useSyncExternalStore } from "react";

/**
 * A volunteer event's answer to "What do you need help with?" as Details has it right now, so the step bar (in the
 * server layout) follows a box checked or unchecked straight away, before the page reloads its facts (spec
 * 2026-12-07, R1: "a box checked or unchecked updates the bar in place"). Cleared when Details closes.
 */
export type Needs = { shifts: boolean; items: boolean };

let current: { eventId: string | null; needs: Needs } | null = null;
const listeners = new Set<() => void>();

export function setNeedsNow(eventId: string | null, needs: Needs | null) {
  current = needs ? { eventId, needs } : null;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

/** Details' answer for this event, or null when Details isn't open. The new event's form (no id yet) is "" here. */
export function useNeedsNow(eventId: string | null): Needs | null {
  return useSyncExternalStore(
    subscribe,
    () => (current && (current.eventId === eventId || current.eventId === null || eventId === "") ? current.needs : null),
    () => null,
  );
}
