import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { importParents } from "@/app/dashboard/import-actions";
import { SpreadsheetImport } from "@/components/spreadsheet-import";
import { Card } from "@/components/ui";
import { GRADE_CHOICES, importFields } from "@/lib/imports";
import { utcToZonedDate } from "@/lib/time";
import { loadParentEvent } from "../load";

export const metadata: Metadata = { title: "Import families" };

/** Families from a form or spreadsheet the school already has (Hosts and Co-hosts, until the event is over). */
export default async function ImportFamiliesPage({ params }: PageProps<"/dashboard/events/[eventId]/parents/import">) {
  const { eventId } = await params;
  const base = `/dashboard/events/${eventId}/parents`;
  const { event } = await loadParentEvent(eventId);
  if (utcToZonedDate(new Date().toISOString(), event.timezone) > event.ends_on) redirect(base);
  return (
    <div className="mx-auto max-w-5xl" data-required-marks data-sp1>
      <Link href={base} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground">
        ← Back to parent registration
      </Link>
      <h1 className="text-3xl leading-tight font-medium tracking-tight sm:text-4xl">Import families</h1>
      <p className="mt-1 max-w-3xl text-sm text-muted">
        Already collected registrations, like from a Google Form? Add them so they&apos;re on the check-in list. Use one row for each child. Rows with the same email become one family. Families
        already registered are left as they are.
      </p>
      <Card className="mt-4">
        <SpreadsheetImport
          kind="parents"
          fields={importFields("parents")}
          choices={{ grade: GRADE_CHOICES }}
          noun={{ one: "family", many: "families" }}
          templateName="parent-registrations.csv"
          emailOption="Email each family a confirmation with their link, a calendar invite, and the photo ID reminder"
          action={importParents.bind(null, eventId)}
        />
      </Card>
    </div>
  );
}
