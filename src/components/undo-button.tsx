"use client";

import { useEffect, useState } from "react";
import { UNDO_GUARD_MS, undoWords } from "@/lib/volunteer-day";

/** A clock for Undo that never jumps with the phone's own. */
export const tick = () => (typeof performance !== "undefined" ? performance.now() : 0);

/**
 * The Undo that takes the tapped button's place, the same size: a plain "↶ Undo" for 10 seconds, no countdown and no
 * bar (EV35). Taps in its first second are ignored (EV26). `at`: when it appeared (tick()).
 */
export function UndoButton({ onClick, className = "", label, at, saving }: { onClick: () => void; className?: string; label: string; at: number; saving: boolean }) {
  const [guarded, setGuarded] = useState(() => tick() - at < UNDO_GUARD_MS);
  useEffect(() => {
    const id = setTimeout(() => setGuarded(false), Math.max(0, UNDO_GUARD_MS - (tick() - at)));
    return () => clearTimeout(id);
  }, [at]);
  const words = undoWords(label);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={saving ? `Saving: ${label}` : words.label}
      aria-disabled={guarded || saving || undefined}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md border-2 border-brand bg-surface px-4 text-sm font-semibold text-brand hover:bg-brand-soft dark:border-foreground dark:text-foreground ${className}`}
    >
      {saving ? (
        "Saving…"
      ) : (
        <>
          <span aria-hidden>↶</span> {words.text}
        </>
      )}
    </button>
  );
}
