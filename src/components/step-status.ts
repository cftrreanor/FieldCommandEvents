"use client";

import { useSyncExternalStore } from "react";

/**
 * What a conference or meetings step's pinned bar says about the step right now ("Add your day and hours", "3 boxes to
 * fix"), so the step bar's lists say "Now · " and the same words (spec 2026-12-10, 3.2). Null when the bar has nothing
 * to say.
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
