"use client";

import { useState, type ReactNode } from "react";
import { InfoLink } from "@/components/info-link";
import { directorKeptLine, forgetHint, forgetLabel } from "@/lib/trust";

/**
 * Around a director's Register button (trust signals, 2026-12-17): "Don't keep my details after this contest" above
 * it, unchecked (under the button it's easy to miss), and the deletion line under it, which follows the box.
 */
export function DirectorKeep({
  trust,
  word,
  children,
}: {
  trust: { organizer: string; lastDay: string; slug: string };
  /** "contest" or "festival". */
  word: string;
  /** The Register button. */
  children: ReactNode;
}) {
  const [forget, setForget] = useState(false);
  return (
    <>
      <div>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            name="forgetDetails"
            checked={forget}
            onChange={(e) => setForget(e.target.checked)}
            aria-describedby="forget-hint"
            className="size-6 shrink-0 accent-[var(--brand)]"
          />
          {forgetLabel(word)}
        </label>
        <p id="forget-hint" aria-live="polite" className="ml-9 text-sm">
          {forget ? forgetHint(trust.organizer) : null}
        </p>
      </div>
      {children}
      <p className="text-sm text-muted">
        {directorKeptLine({ lastDay: trust.lastDay, organizer: trust.organizer, word, forget })} <InfoLink slug={trust.slug} role="band" />
      </p>
    </>
  );
}
