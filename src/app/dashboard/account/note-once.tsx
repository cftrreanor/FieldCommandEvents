"use client";

import { useEffect } from "react";

/** Takes a finished note's ?switched=, ?canceled=, or ?card= out of the address, so a refresh or Back never shows old news. */
export function NoteOnce() {
  useEffect(() => {
    const url = new URL(window.location.href);
    const notes = ["switched", "canceled", "card"].filter((k) => url.searchParams.has(k));
    if (!notes.length) return;
    for (const k of notes) url.searchParams.delete(k);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    // The note is at the top; a window that just closed puts the page back where it was.
    requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
  });
  return null;
}
