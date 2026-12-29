"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { eventInfoFor } from "@/app/your-info/actions";
import { SetupDrawer } from "@/components/setup-drawer";
import { EventInfoView, FullInfo } from "@/components/your-info";
import type { EventInfo } from "@/lib/your-info";
import { infoHref, type InfoRole } from "@/lib/your-info-words";

/**
 * "How we handle your info" after a deletion line. On a form it opens in the shared window, over the form, so nothing
 * typed is lost: Close, Escape, a tap outside, and Back close it, and it has no "Back to" link (design review
 * 2026-12-18 #1). A new tab, or no JavaScript, opens the page, with "Back to" the event. `role`: what the person is
 * doing at the event, so the window shows their answers.
 */
export function InfoLink({ slug, role, className = "" }: { slug?: string; role?: InfoRole; className?: string }) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  // undefined: not loaded yet; null: no event view (a draft, or no slug), so the full page.
  const [info, setInfo] = useState<EventInfo | null | undefined>(slug ? undefined : null);
  return (
    <>
      <a
        href={infoHref(slug, role)}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          setOpened(true);
          setOpen(true);
          if (slug && info === undefined) {
            eventInfoFor(slug, role ?? "").then(setInfo, () => setInfo(null));
          }
        }}
        className={`font-medium text-brand underline underline-offset-4 ${className}`}
      >
        How we handle your info
      </a>
      {/* Made on the first tap, at the end of the page: the link sits inside a paragraph, which can't hold a window (the
          browser moved it out, and React then rebuilt the whole page as it loaded). */}
      {opened &&
        createPortal(
          <SetupDrawer open={open} title="How we handle your info" onClose={() => setOpen(false)} guard={false}>
            {info === undefined ? (
              <p className="text-muted" role="status">
                Loading…
              </p>
            ) : info ? (
              <EventInfoView info={info} inWindow />
            ) : (
              <FullInfo inWindow />
            )}
          </SetupDrawer>,
          document.body,
        )}
    </>
  );
}
