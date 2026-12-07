"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DoneNote } from "@/components/setup-parts";
import { plural } from "@/lib/volunteer-setup";
import { undoAddedJobs } from "@/app/dashboard/volunteer-setup-actions";

/**
 * Next on Jobs and shifts added the names typed there and not added yet: the next step says so, with Undo (which
 * takes back the ones that still have nothing in them).
 */
export function AddedJobsNote({ eventId, ids }: { eventId: string; ids: string[] }) {
  const router = useRouter();
  const [state, setState] = useState<"added" | "undoing" | "undone">("added");
  const [kept, setKept] = useState(0);
  // Said once: the address loses ?added= straight away, so a refresh or a shared link doesn't offer Undo again.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("added")) return;
    url.searchParams.delete("added");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, []);
  if (state === "undone")
    return (
      <p role="status" className="mt-3 rounded-lg border border-border bg-surface px-4 py-3 text-sm lg:col-span-2">
        Took back {plural(ids.length - kept, "job")}
        {kept ? `. ${plural(kept, "job")} already had shifts, so ${kept === 1 ? "it stays" : "they stay"}` : ""}
      </p>
    );
  return (
    <DoneNote
      className="mt-3"
      undoing={state === "undoing"}
      onUndo={async () => {
        setState("undoing");
        const r = await undoAddedJobs(eventId, ids).catch(() => null);
        if (r?.ok) {
          setKept(r.kept);
          setState("undone");
          router.refresh();
        } else setState("added");
      }}
    >
      Added {plural(ids.length, "job")} to Jobs and shifts
    </DoneNote>
  );
}
