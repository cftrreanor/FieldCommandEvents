"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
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
  if (state === "undone")
    return (
      <p role="status" className="mb-4 rounded-lg border border-border bg-surface px-4 py-3 text-sm lg:col-span-2">
        Took back {plural(ids.length - kept, "job")}
        {kept ? `. ${plural(kept, "job")} already had shifts, so ${kept === 1 ? "it stays" : "they stay"}` : ""}
      </p>
    );
  return (
    <DoneNote
      className="mb-4 lg:col-span-2"
      undoing={state === "undoing"}
      onUndo={async () => {
        setState("undoing");
        const r = await undoAddedJobs(eventId, ids).catch(() => null);
        if (r?.ok) {
          setKept(r.kept);
          setState("undone");
          router.replace(`/dashboard/events/${eventId}`, { scroll: false });
        } else setState("added");
      }}
    >
      Added {plural(ids.length, "job")} to Jobs and shifts
    </DoneNote>
  );
}
