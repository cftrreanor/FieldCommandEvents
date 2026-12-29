"use client";

import { useEffect } from "react";
import { setPending, useLeaveGuard } from "@/components/pending-edits";
import { Button } from "@/components/ui";

const KEY = "booth-form";

/** Asks before leaving with changes that aren't saved. Returns the way to say they are. */
export function useUnsaved(changed: boolean) {
  useLeaveGuard("Your change");
  useEffect(() => {
    setPending(KEY, changed ? { kind: "unadded" } : null);
    return () => setPending(KEY, null);
  }, [changed]);
  return () => setPending(KEY, null);
}

/** Save, always in reach at the foot of the screen, with what went wrong right above it. */
export function SaveBar({ busy, error, onSave }: { busy: boolean; error: string | null; onSave: () => void }) {
  return (
    <div className="sticky bottom-0 z-10 mt-6 -mx-4 border-t-2 border-border bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div aria-live="polite">{error && <p className="mb-2 text-sm font-semibold text-danger">{error}</p>}</div>
      <Button type="button" className="w-full text-base" disabled={busy} onClick={onSave}>
        {busy ? "Saving…" : "Save"}
      </Button>
    </div>
  );
}
