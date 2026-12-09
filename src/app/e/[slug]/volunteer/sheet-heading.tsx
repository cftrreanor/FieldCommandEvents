"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";

// The sign-up sheet's heading (spec 2026-12-09, section 3): in full on the sheet's first screens (who you're signing up,
// "How would you like to help?"), and short on the steps after (the name and the day), so each step's own question
// shows on a phone's first screen. The sign-up form says which, only when its step changes (never while typing, E9).

let compact = false;
const listeners = new Set<() => void>();

/** Called by the sign-up form when its step changes. */
export function setSheetHeadingCompact(next: boolean) {
  if (next === compact) return;
  compact = next;
  listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function SheetHeading({ full, short }: { full: ReactNode; short: ReactNode }) {
  const isCompact = useSyncExternalStore(
    subscribe,
    () => compact,
    () => false,
  );
  return <>{isCompact ? short : full}</>;
}

/** The event's notes on the sheet: two lines, then Show more, which opens the rest in place (L37). */
export function ClampedNotes({ text }: { text: string }) {
  const [all, setAll] = useState(false);
  const long = text.length > 110 || text.split("\n").length > 2;
  return (
    <div className="mt-2">
      <p className={`leading-7 whitespace-pre-line ${all || !long ? "" : "line-clamp-2"}`}>{text}</p>
      {long && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground"
        >
          {all ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}
