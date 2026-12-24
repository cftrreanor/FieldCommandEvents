import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { plural } from "@/lib/visitor-words";
import { Families } from "../families-list";
import { loadParents } from "../load";

export const metadata: Metadata = { title: "Families" };

/** Everyone who registered or was imported, one row per family by last name (Hosts and Co-hosts). */
export default async function FamiliesPage({ params }: PageProps<"/dashboard/events/[eventId]/parents/families">) {
  const { eventId } = await params;
  const base = `/dashboard/events/${eventId}/parents`;
  const { event, summary, families, over, isEventDay, canStop } = await loadParents(eventId);
  // After the clean-up there's no one to list: the page before says so, with the totals kept.
  if (summary.deleted) redirect(base);
  const marks = event.status === "published" && (over || isEventDay);
  const adults = families.flatMap((f) => f.adults);
  const children = families.reduce((n, f) => n + f.children.length, 0);
  return (
    <div className="mx-auto max-w-5xl" data-sp1>
      <Link href={base} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground">
        ← Back to parent registration
      </Link>
      <h1 className="text-3xl leading-tight font-medium tracking-tight sm:text-4xl">Families</h1>
      <p className="mt-1 mb-6 text-sm text-muted">
        {marks
          ? `${adults.filter((a) => a.checkedIn).length} of ${plural(adults.length, "adult", "adults")} checked in`
          : `${plural(families.length, "family", "families")} · ${plural(adults.length, "adult", "adults")} · ${plural(children, "child", "children")}`}
      </p>
      {families.length ? <Families eventId={eventId} families={families} canStop={canStop} marks={marks} all /> : <p className="text-sm">None yet. They show here as they register.</p>}
    </div>
  );
}
