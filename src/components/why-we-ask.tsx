"use client";

import { useId, useState, type ReactNode } from "react";
import { InfoPanel } from "@/app/dashboard/team/team-parts";
import { LineIcon } from "@/components/line-icon";

/**
 * "Why do we need this?" under a form's contact boxes: what each one is for and who sees it, opened in place (owner,
 * 2026-12-23). The whole line is the button, so a tap on the words works too.
 */
export function WhyWeAsk({ children, label = "Why do we need this?" }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="-mb-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand dark:text-foreground"
      >
        {label}
        <span
          className={`inline-flex size-7 items-center justify-center rounded-full ${open ? "bg-brand text-brand-foreground dark:bg-foreground dark:text-background" : ""}`}
        >
          <LineIcon name="info" className="size-5" />
        </span>
      </button>
      {open && <InfoPanel id={id}>{children}</InfoPanel>}
    </div>
  );
}
