"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { setPending, useLeaveGuard } from "@/components/pending-edits";
import { NextLabel } from "@/components/next-label";

// Setup steps that save themselves (lessons L3 and L18): a moment after each change the form is
// sent, and one bar under it says Saving…, Saved, Not saved yet, or Not saved (Retry), with the
// next step on the right. Used by Event details and the meeting setup steps.

export type AutoStatus = { kind: "idle" | "waiting" | "saving" | "saved" } | { kind: "incomplete"; what: string } | { kind: "failed"; error: string; retry: boolean };

/**
 * Saves the form a moment after each change, once every required box is filled in. `onResult` hears how each save
 * ended (saved, failed, or not sent because a box isn't filled in), from the save itself: something waiting on it,
 * such as Publish waiting for the contact email (spec 2026-12-10-meetings-setup.md, section 8).
 */
export function useAutosaveForm(on: boolean, what = "A change", onResult?: (status: AutoStatus) => void) {
  const key = useId();
  const [statusNow, setStatusNow] = useState<AutoStatus>({ kind: "idle" });
  const resultRef = useRef(onResult);
  useEffect(() => {
    resultRef.current = onResult;
  });
  const status = statusNow;
  const setStatus = (s: AutoStatus) => {
    setStatusNow(s);
    if (s.kind === "saved" || s.kind === "failed" || s.kind === "incomplete") resultRef.current?.(s);
  };
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const form = useRef<HTMLFormElement | null>(null);
  useLeaveGuard(what);

  const submit = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const f = form.current;
    if (!f) return;
    // Any box the browser would refuse (text areas and menus too, or the form would quietly not send).
    // Checked quietly: nothing turns red until they leave a box or try to move on.
    const bad = [...f.elements].find(
      (el): el is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement =>
        (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) && el.willValidate && !el.validity.valid,
    );
    if (bad) {
      // The box's name only (a Field's label also holds its hint).
      const label = bad.labels?.[0];
      const what = (label?.querySelector("[data-field-label]") ?? label)?.textContent?.replace("*", "").trim() || "A box";
      setStatus({ kind: "incomplete", what });
      setPending(key, { kind: "incomplete", flush: submit });
      return;
    }
    setStatus({ kind: "saving" });
    setPending(key, { kind: "saving" });
    f.requestSubmit();
  };

  useEffect(() => () => setPending(key, null), [key]);
  return {
    status,
    retry: submit,
    edited: (f: HTMLFormElement) => {
      if (!on) return;
      form.current = f;
      setStatus({ kind: "waiting" });
      setPending(key, { kind: "saving", flush: submit });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(submit, 1200);
    },
    saved: () => {
      // A newer change waiting to save keeps it "waiting".
      if (timer.current) return;
      setStatus({ kind: "saved" });
      setPending(key, null);
    },
    failed: (error: string) => {
      // Trying again only helps when the connection dropped; a refusal says why and waits for a change.
      const retry = error.startsWith("Something went wrong");
      setStatus({ kind: "failed", error: retry ? "Check your connection, then select Retry." : error, retry });
      setPending(key, { kind: "failed", flush: retry ? submit : undefined });
    },
  };
}

/** The pinned bar under a draft's Details: whether everything is saved. */
export function AutosaveBar({
  status,
  retry,
  next,
  todo,
}: {
  status: AutoStatus;
  retry: () => void;
  next?: { href: string; label: string };
  /** The step has nothing saved yet ("Add your day and hours"): said instead of "Saves as you go", with Next lighter until then. */
  todo?: string | null;
}) {
  return (
    // While typing it stays one line: "◆ Not saved yet" beside Next, its second part stepping aside (keyboard spec, K8).
    // With no Next beside it (Event settings on a draft) there's room, so the reason stays (quick check C6).
    <div className="kb-one-line sticky bottom-[var(--pin-bottom,0px)] z-10 -mx-4 -mb-4 flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 rounded-b-lg border-t-2 border-border bg-surface px-4 py-3 shadow-[0_-6px_16px_rgb(0_0_0/0.10)] sm:-mx-6 sm:-mb-6 sm:px-6">
      {/* A long "not saved yet" note takes its own line on phones, above the button, instead of a narrow column. */}
      {/* Its own line above the button when the two don't fit side by side. */}
      <div className={`min-w-[min(100%,9.5rem)] flex-1 text-sm ${todo || status.kind === "incomplete" ? "basis-full sm:basis-auto" : ""}`} role="status">
        {status.kind === "failed" ? (
          <p className="flex flex-wrap items-center gap-x-2 font-semibold text-danger">
            <span>
              <span aria-hidden>▲ </span>Not saved. {status.error}
            </span>
            {status.retry && (
              <button type="button" onClick={retry} className="inline-flex min-h-11 items-center rounded-md border-[1.5px] border-danger px-3">
                Retry
              </button>
            )}
          </p>
        ) : status.kind === "incomplete" ? (
          <p className="font-medium text-warning">
            <span aria-hidden>◆ </span>Not saved yet<span className={next ? "kb-hide" : undefined}>. Fill in “{status.what}”.</span>
          </p>
        ) : status.kind === "saving" || status.kind === "waiting" ? (
          <p className="text-muted">Saving…</p>
        ) : status.kind === "saved" ? (
          <p className="font-medium">
            <span aria-hidden className="text-success">
              ✓{" "}
            </span>
            Saved
          </p>
        ) : todo ? (
          <p className="font-medium text-warning">
            <span aria-hidden>◆ </span>Not saved yet<span className={next ? "kb-hide" : undefined}>. {todo}</span>
          </p>
        ) : (
          // Short, so the bar stays one line over the form on phones; the same words at every width.
          <p className="text-muted">Saves as you go</p>
        )}
      </div>
      {next && (
        <Link
          href={next.href}
          className={`ml-auto inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold ${
            todo && status.kind !== "saved" ? "border border-field-border bg-surface hover:bg-background" : "bg-brand text-brand-foreground hover:bg-brand-hover"
          }`}
        >
          <NextLabel label={next.label} />
        </Link>
      )}
    </div>
  );
}

