"use client";

import { OUTLINE } from "@/components/setup-parts";

/** Opens the browser's print window, with the print sheet (Item, Bringing, Dropped off). */
export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={OUTLINE}>
      Print
    </button>
  );
}
