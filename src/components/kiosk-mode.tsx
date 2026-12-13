"use client";

import { createContext, useContext } from "react";
import { LineIcon } from "@/components/line-icon";
import { Linkified } from "@/components/linkified";

/**
 * The volunteer sign-up kiosk (src/app/kiosk; docs/design-specs/2026-12-13-volunteer-kiosk.md) around today's sign-up
 * form. Null everywhere else: the form then works exactly as today.
 */
export type KioskMode = {
  /** Saved: the first name, the masked email, whether the email didn't go, and the shifts and items for screen 11. */
  done: (who: { firstName: string; email: string; emailFailed: boolean }, picked: { title: string; detail: string }[]) => void;
  /** The kiosk ended (03c) or sign-up closed (17) while someone was signing up. */
  stop: (why: "ended" | "closed") => void;
  /** Something is picked or typed, so Start over asks first (12b). */
  dirty: (any: boolean) => void;
  /** "Start a new sign-up" on the under-13 screen: erase and go to the welcome screen. */
  restart: () => void;
  /** The device has a connection: Confirm waits for it (15). */
  online: boolean;
  /** Open spots, fetched again every 30 seconds (05). */
  spots: Record<string, number> | null;
};

export const KioskContext = createContext<KioskMode | null>(null);

export function useKiosk() {
  return useContext(KioskContext);
}

/** Organizers' notes: links tappable as today, but plain text on the kiosk, so nobody can leave it by a link. */
export function NoteText({ text }: { text: string }) {
  return useKiosk() ? <>{text}</> : <Linkified text={text} />;
}

/** "No need to remember this": on the kiosk's job and item pages, the organizer's notes come by email (owner, 2026-12-13). */
export function EmailedNote({ items }: { items: boolean }) {
  return (
    <p className="mt-3 flex gap-2 rounded-lg bg-brand-soft px-3 py-2.5 text-sm">
      <LineIcon name="mail" className="mt-0.5 size-5 text-brand dark:text-foreground" />
      <span>
        No need to remember this. We&apos;ll email it to you:{" "}
        {items ? "what to bring, where to drop it off, and these notes." : "your shift times, where to report, and these notes."}
      </span>
    </p>
  );
}
