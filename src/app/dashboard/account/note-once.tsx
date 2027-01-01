"use client";

import { useEffect } from "react";

/** Takes a finished note's ?switched= or ?card= out of the address, so a refresh or Back never shows old news. */
export function NoteOnce() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("switched") && !url.searchParams.has("card")) return;
    url.searchParams.delete("switched");
    url.searchParams.delete("card");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  });
  return null;
}
