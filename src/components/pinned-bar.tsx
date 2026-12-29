"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { joinNames } from "@/lib/trust";

/**
 * The bar pinned to the bottom of a public form, holding its one main button (booking, volunteer sign-up, and parent
 * registration). It measures itself into --sheet-bar as it changes (a status line, the keyboard, a wrapped button), so
 * the page leaves exactly its height + 16 px under everything (globals.css [data-sheet-bar], spacing standard
 * 2026-12-09). Mount it only while its form shows.
 */
export function PinnedBar({ children, maxWidth = "max-w-2xl" }: { children: ReactNode; /** The page's own width. */ maxWidth?: string }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () => root.style.setProperty("--sheet-bar", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    const watch = new ResizeObserver(set);
    watch.observe(el);
    return () => {
      watch.disconnect();
      root.style.removeProperty("--sheet-bar");
    };
  }, []);
  return (
    <div
      ref={bar}
      data-sheet-bar
      className="fixed inset-x-0 bottom-[var(--pin-bottom,0px)] z-20 border-t-2 border-border bg-surface shadow-[0_-6px_16px_rgb(0_0_0/0.10)]"
    >
      <div className={`mx-auto ${maxWidth} px-4 py-3`}>{children}</div>
    </div>
  );
}

/**
 * What the bar says beside its button. Keep it inside the form, under a `data-bar-says-missing` wrapper: form:invalid
 * gives the button its muted "not ready yet" look, and form[data-missing] shows the red line (globals.css). With the
 * keyboard up only the button shows, unless the server has said something.
 */
export function SubmitBar({ error, needed, children, maxWidth }: { error?: string | null; needed: string[]; children: ReactNode; maxWidth?: string }) {
  return (
    <PinnedBar maxWidth={maxWidth}>
      <div className="sm:flex sm:items-center sm:gap-4">
        <div data-bar-lines className={`sm:flex-1 ${error ? "" : "kb-hide"} ${error || needed.length ? "mb-2 sm:mb-0" : ""}`}>
          {/* After the button is tapped early, whatever is missing: "Fill in the marked boxes." (globals.css). */}
          <p data-missing-line className="text-sm font-semibold text-danger" />
          {error ? (
            // The server's own message, in the bar where the person just tapped (L41), shown and read out with the keyboard up too.
            <p role="alert" tabIndex={-1} data-form-message className="text-sm font-semibold text-danger">
              {error}
            </p>
          ) : (
            needed.length > 0 && <p className="text-sm text-muted">Still needed: {listed(needed)}</p>
          )}
        </div>
        {children}
      </div>
    </PinnedBar>
  );
}

/** "your email and the photo ID box", with a comma when an item has its own "and" ("your child's teacher and grade, and the photo ID box"). */
const listed = (items: string[]) => (items.length === 2 && items.some((x) => x.includes(" and ")) ? items.join(", and ") : joinNames(items));
