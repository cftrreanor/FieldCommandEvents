"use client";

import Link from "next/link";
import { useState } from "react";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { ChoiceRows, FILLED, OFF, OUTLINE } from "@/components/setup-parts";
import { duplicateHref } from "@/lib/duplicate-words";
import type { PastEvent } from "./start-from-event";

/**
 * Step 1's "Or copy one of your events ›": picks one of this kind's events in the setup drawer, then goes on to the
 * Duplicate page for its new dates. (The drawer's own copying steps come with part 2 of the redesign.)
 */
export function CopyEventLink({ events }: { events: PastEvent[] }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="-mt-3 inline-flex min-h-11 items-center gap-1 justify-self-start text-sm font-semibold text-brand underline underline-offset-4 sm:col-span-2 dark:text-foreground"
      >
        Or copy one of your events <span aria-hidden>›</span>
      </button>
      <SetupDrawer
        open={open}
        title="Copy one of your events"
        onClose={() => setOpen(false)}
        foot={
          <DrawerFoot>
            <button type="button" onClick={() => setOpen(false)} className={OUTLINE}>
              Cancel
            </button>
            {picked ? (
              <Link href={duplicateHref(picked, "new")} className={FILLED}>
                Copy event
              </Link>
            ) : (
              <button type="button" aria-disabled className={OFF}>
                Copy event
              </button>
            )}
          </DrawerFoot>
        }
      >
        <p className="mb-3 text-sm text-muted">Jobs, shifts, things to bring, and Coordinators come over. Sign-ups don&apos;t. You pick the new dates next</p>
        <ChoiceRows
          name="copy-from"
          legend="Event to copy"
          value={picked}
          onChange={setPicked}
          items={events.map((e) => ({ value: e.id, label: e.name, sub: `${e.dates} · ${e.summary}` }))}
        />
      </SetupDrawer>
    </>
  );
}
