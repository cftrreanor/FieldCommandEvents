"use client";

import { useSyncExternalStore } from "react";

/**
 * What a setup step's pinned bar says is wrong right now ("Not saved", "Check the room"), so the step bar's header
 * says the same words beside the step's name (conference setup, K2). Null when the bar has nothing to warn about.
 */
let current: string | null = null;
const listeners = new Set<() => void>();

export function setStepStatus(line: string | null) {
  if (line === current) return;
  current = line;
  listeners.forEach((l) => l());
}

export function useStepStatus() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}
