"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * A ☰ button in the header bar that opens a small menu with the links that don't fit in the bar. Closes on a tap
 * outside, Escape, or moving to another page. `label` is the button's name for screen readers (default "Menu";
 * "Menu, 1 event to review" while something waits), and `dot` a mark drawn on the button (the review dot).
 */
export function HeaderMenu({ children, label = "Menu", dot }: { children: React.ReactNode; label?: React.ReactNode; dot?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  // Close after moving to another page.
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    // A window opened from the menu (Sign out's choices) isn't "outside": keep the menu, and so the window, open.
    const away = (e: PointerEvent) =>
      !ref.current?.contains(e.target as Node) && !(e.target as Element).closest?.("dialog") && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`relative flex h-11 w-11 items-center justify-center rounded-md hover:text-white ${open ? "bg-white/15 text-white" : "text-white/80"}`}
      >
        <span className="sr-only">{label}</span>
        {dot}
        <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 flex min-w-64 flex-col rounded-xl border border-white/15 bg-header p-1.5 shadow-lg">
          {children}
        </div>
      )}
    </div>
  );
}
