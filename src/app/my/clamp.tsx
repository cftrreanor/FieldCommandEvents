"use client";

import { useState } from "react";

/** A shift's instructions on My volunteering: two lines, then Show more, which opens the rest in place (L37). */
export function ClampText({ text }: { text: string }) {
  const [all, setAll] = useState(false);
  const long = text.length > 110 || text.split("\n").length > 2;
  return (
    <div className="mt-1">
      <p className={`text-sm leading-6 whitespace-pre-line text-muted ${all || !long ? "" : "line-clamp-2"}`}>{text}</p>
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
