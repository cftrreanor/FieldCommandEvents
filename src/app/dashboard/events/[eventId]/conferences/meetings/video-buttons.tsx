"use client";

import { useState, useTransition } from "react";
import { copyDialog } from "@/components/confirm-dialog";
import { toast } from "@/components/toaster";
import type { ActionState } from "@/lib/action-state";

// Your meetings' video buttons (docs/design-specs/2026-12-20-video-links.md, slice 3, screens 12–14). Each says what
// happened in a toast, or why not under the card.

/** The card foot's 44 px buttons, filling half the foot on phones (as Reschedule and Cancel). */
export const VIDEO_OUTLINE = "inline-flex min-h-11 w-full items-center justify-center rounded-md border border-field-border bg-surface px-3 text-sm font-semibold hover:border-brand disabled:opacity-60 sm:w-auto";
const FILLED = "inline-flex min-h-11 w-full items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:opacity-90 disabled:opacity-60 sm:w-auto";

/** Copy their link (and passcode) to paste into a message. */
export function CopyLinkButton({ link, passcode, className = VIDEO_OUTLINE }: { link: string; passcode: string | null; className?: string }) {
  const text = passcode ? `${link}\nPasscode: ${passcode}` : link;
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast("Copied the link");
        } catch {
          await copyDialog("Copy this link", text);
        }
      }}
    >
      Copy link
    </button>
  );
}

/** A button that runs one action and says how it went. */
export function ActionButton({
  label,
  pendingLabel,
  action,
  className = VIDEO_OUTLINE,
  onError,
}: {
  label: string;
  pendingLabel: string;
  action: () => Promise<ActionState>;
  className?: string;
  onError?: (message: string) => void;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={className}
      disabled={pending}
      onClick={() =>
        start(async () => {
          try {
            const r = await action();
            if (r.error) (onError ?? toast)(r.error);
            else if (r.message) toast(r.message);
          } catch {
            (onError ?? toast)("That didn't go through. Check your signal and try again.");
          }
        })
      }
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

/**
 * Start on event day: asks for a fresh host link, then opens it in a new tab. The tab opens at the tap (so the browser
 * allows it) and goes to the meeting once the link comes back.
 */
export function StartButton({
  provider,
  action,
  primary,
  label,
}: {
  provider: string;
  action: () => Promise<{ url?: string; error?: string }>;
  primary: boolean;
  /** For screen readers: whose meeting it starts. */
  label: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="contents">
      <button
        type="button"
        aria-label={label}
        className={primary ? FILLED : VIDEO_OUTLINE}
        disabled={pending}
        onClick={() => {
          setError(null);
          const tab = window.open("", "_blank");
          if (tab) tab.opener = null;
          start(async () => {
            try {
              const r = await action();
              if (r.url) {
                if (tab) tab.location.href = r.url;
                else window.location.href = r.url;
              } else {
                tab?.close();
                setError(r.error ?? "That didn't work. Try again.");
              }
            } catch {
              tab?.close();
              setError("That didn't go through. Check your signal and try again.");
            }
          });
        }}
      >
        {pending ? "Opening…" : primary ? `Start on ${provider}` : "Start"}
      </button>
      {error && (
        <span role="alert" className="col-span-2 text-sm text-danger sm:basis-full sm:text-right">
          {error}
        </span>
      )}
    </span>
  );
}
