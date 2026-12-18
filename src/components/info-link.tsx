"use client";

import { useState } from "react";
import { SetupDrawer } from "@/components/setup-drawer";
import { YourInfo } from "@/components/your-info";
import { INFO_PATH } from "@/lib/trust";

/**
 * "How we handle your info" after a deletion line. On a form it opens in the shared window, over the form, so nothing
 * typed is lost (panel finding 8); a new tab, or no JavaScript, opens the page, with "Back to" the event.
 */
export function InfoLink({ slug, className = "" }: { slug?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const href = slug ? `${INFO_PATH}?${new URLSearchParams({ from: slug })}` : INFO_PATH;
  return (
    <>
      <a
        href={href}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          setOpen(true);
        }}
        className={`font-medium text-brand underline underline-offset-4 ${className}`}
      >
        How we handle your info
      </a>
      <SetupDrawer open={open} title="How we handle your info" onClose={() => setOpen(false)} guard={false}>
        <YourInfo headingLevel={3} />
      </SetupDrawer>
    </>
  );
}
