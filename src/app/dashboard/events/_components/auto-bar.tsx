"use client";

import { useEffect } from "react";
import type { AutoStatus } from "@/components/autosave";
import { FILLED, SetupBar, useOnline, type BarStatus } from "@/components/setup-parts";
import { setStepStatus } from "@/components/step-status";

/**
 * A draft step's pinned bar for a form that saves itself (useAutosaveForm): the one save status on the left, and
 * "Next: … →" on the right, outlined while the step still has something to finish. The step bar's lists say the same.
 */
export function AutoBar({
  status,
  retry,
  next,
  todo,
}: {
  status: AutoStatus;
  retry: () => void;
  next: { href: string; label: string };
  /** Something half filled in, so it isn't saved: what to do ("Add a time"). */
  todo?: string | null;
}) {
  const online = useOnline();
  const incomplete = status.kind === "incomplete" ? `Fill in ${status.what}` : null;
  const need = todo ?? incomplete;
  const says = status.kind === "failed" ? "Not saved" : need;
  useEffect(() => {
    setStepStatus(says ?? null);
  }, [says]);
  useEffect(() => () => setStepStatus(null), []);
  if (status.kind === "failed" && status.retry && online)
    return (
      <SetupBar
        status={{ kind: "unadded", line: "Not saved", next: "Check your connection" }}
        stack="lines"
        action={
          <button type="button" onClick={retry} className={`${FILLED} shrink-0`}>
            Try again
          </button>
        }
      />
    );
  const bar: BarStatus =
    status.kind === "failed"
      ? online
        ? { kind: "unadded", line: "Not saved", next: status.error.replace(/\.$/, "") }
        : { kind: "offline" }
      : need
        ? { kind: "todo", line: need }
        : status.kind === "waiting" || status.kind === "saving"
          ? { kind: "saving" }
          : status.kind === "saved"
            ? { kind: "saved" }
            : { kind: "ready", line: "Saves as you go" };
  // Short words sit beside Next; a longer reason gets its own line on phones.
  return <SetupBar status={bar} stack={status.kind === "failed" ? "lines" : undefined} quiet={Boolean(need) || status.kind === "failed"} next={next} />;
}
