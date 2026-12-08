"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { FILLED, OUTLINE, SetupBar, type BarStatus } from "@/components/setup-parts";
import { SpreadsheetImport, type ImportBarState } from "@/components/spreadsheet-import";
import { importFields, type Choice, type ImportRecord, type RowProblem } from "@/lib/imports";
import { checkImportAges, importVolunteers } from "@/app/dashboard/import-actions";

// The import card and its pinned bar (12d): the page's one filled button is Import, with its count once known (L13).

const yes = (s: string) => /^(y|yes|true|x|1|✓|under 18|minor|student)$/i.test(s.trim());

export function ImportVolunteers({ eventId, shifts, published, back }: { eventId: string; shifts: Choice[]; published: boolean; back: string }) {
  // Every row's under-18 against its shift's age rules, in the database's words (B21).
  const ages = useCallback(
    async (records: ImportRecord[]): Promise<RowProblem[]> => {
      const minors = records.filter((r) => r.values.shift && yes(r.values.minor ?? ""));
      if (!minors.length) return [];
      const why = await checkImportAges(
        eventId,
        minors.map((r) => r.values.shift),
      );
      return minors
        .filter((r) => why[r.values.shift])
        .map((r) => ({ rows: [r.row], message: `${(r.values.name ?? "").trim() || "This person"} is under 18, and ${why[r.values.shift]}` }));
    },
    [eventId],
  );
  // The bar sits after the card, at the foot of the page (a portal: the import draws it from its own state).
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const bar = (s: ImportBarState) => {
    const status: BarStatus =
      s.kind === "missing"
        ? { kind: "unadded", line: `Pick a column for ${s.what}`, next: "Then each row is checked" }
        : s.kind === "checking"
          ? { kind: "saving" }
          : s.kind === "ready"
            ? {
                kind: "unadded",
                line: `${s.count} ${s.count === 1 ? s.noun.one : s.noun.many} ready`,
                next: s.skipped ? `${s.skipped} ${s.skipped === 1 ? "row won't" : "rows won't"} be imported` : "Not imported yet",
              }
            : s.kind === "done"
              ? { kind: "saved" }
              : { kind: "ready", line: "" };
    const action =
      s.kind === "missing" ? (
        <button type="button" onClick={s.tryImport} className={`${FILLED} shrink-0`}>
          Import
        </button>
      ) : s.kind === "ready" ? (
        <button type="button" onClick={s.submit} aria-disabled={s.pending || s.count === 0 || undefined} className={`${FILLED} shrink-0`}>
          {s.pending ? "Importing…" : `Import ${s.count} ${s.count === 1 ? s.noun.one : s.noun.many}`}
        </button>
      ) : (
        <Link href={back} className={`${OUTLINE} shrink-0`}>
          Back to Jobs and shifts
        </Link>
      );
    return slot ? createPortal(<SetupBar status={status} action={action} />, slot) : null;
  };
  return (
    <div className="mt-4 flex flex-1 flex-col">
      <div className="mb-6 rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6">
        <SpreadsheetImport
          kind="volunteers"
          fields={importFields("volunteers", { volunteerEvent: true })}
          choices={{ shift: shifts }}
          noun={{ one: "sign-up", many: "sign-ups" }}
          templateName="volunteers.csv"
          emailOption="Email each volunteer a confirmation with their shifts and a calendar invite"
          emailOff={published ? undefined : "Not before you publish: their links don't work yet. To email them, import after publishing"}
          extraProblems={ages}
          shiftExample={shifts[0]?.label}
          action={importVolunteers.bind(null, eventId)}
          bar={bar}
        />
      </div>
      <div ref={setSlot} className="contents" />
    </div>
  );
}
