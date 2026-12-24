import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { redirect } from "next/navigation";
import { SavedBy } from "@/components/saved-by";
import { SuccessToast } from "@/components/toaster";
import { getOrigin } from "@/lib/data";
import { formatDateRange, utcToZonedDate, utcToZonedTime, zoneName } from "@/lib/time";
import { visitorListStatus, type VisitorListStatus } from "@/lib/visitor-lists";
import { closesLabel, deletionDay, plural, shortDate } from "@/lib/visitor-words";
import { ConferenceStepPage } from "../conferences/step-page";
import { saveParentSettings } from "./actions";
import { loadParents } from "./load";
import { ParentRegistration } from "./registration";
import { RegistrationStep, type RegistrationValues } from "./settings-form";
import type { NameToCheck } from "./visitor-controls";

export async function generateMetadata(): Promise<Metadata> {
  return { title: "Parent registration" };
}

/**
 * School visitor events, for Hosts and Co-hosts. A draft: the Parent registration setup step (when it closes, and
 * whether a family who misses it can still come). Once published: where registration stands with the one thing to do
 * now, a few rows, and the families (registration.tsx). Checking parents in at the door is its own page (check-in/);
 * the team only ever goes there.
 */
export default async function ParentRegistrationPage({ params, searchParams }: PageProps<"/dashboard/events/[eventId]/parents">) {
  const { eventId } = await params;
  const { tab, open, published } = await searchParams;
  const base = `/dashboard/events/${eventId}/parents`;
  // The old tabs' links (bookmarks and sent emails) land on what took their place.
  if (tab === "families") redirect(`${base}/families`);
  if (tab === "import") redirect(`${base}/import`);
  const { supabase, user, event, summary, families, today, over, isEventDay, closed, closesAt, deadlinePassed } = await loadParents(eventId);
  const tz = event.timezone;
  const zone = zoneName(tz);
  const values: RegistrationValues = {
    date: closesAt ? utcToZonedDate(closesAt, tz) : "",
    time: closesAt ? utcToZonedTime(closesAt, tz) : "",
    late: event.parent_walk_ins_allowed ? "yes" : "no",
  };
  const settings = saveParentSettings.bind(null, eventId, tz);

  if (event.status !== "published")
    return (
      <ConferenceStepPage eventId={eventId} area="parents" title="Parent registration">
        <p className="text-sm text-muted">Parents register their children ahead, then check in with a photo ID. Registration opens when you publish.</p>
        <RegistrationStep
          action={settings}
          initial={values}
          zone={zone}
          importHref={`${base}/import`}
          families={families.length ? { count: plural(families.length, "family is", "families are"), href: `${base}/families` } : null}
          next={{ href: `/dashboard/events/${eventId}/volunteering`, label: "Jobs and shifts" }}
        />
      </ConferenceStepPage>
    );

  const link = `${await getOrigin()}/e/${event.slug}/parents`;
  const [list, checkRows, hostRows, svg, png] = await Promise.all([
    // The visitor list's last download, and what's new or corrected since (while families' details are kept).
    summary.kept
      ? visitorListStatus(supabase, eventId).catch((e): VisitorListStatus | null => {
          console.error("Reading the visitor list's state failed", e);
          return null;
        })
      : null,
    // Names the app split from one box, where the split could be wrong.
    supabase.from("parent_registration_adults").select("id, first_name, last_name, typed_name, full_name").eq("event_id", eventId).eq("name_needs_check", true).order("last_name").order("first_name"),
    supabase.rpc("event_hosts", { p_event: eventId }),
    QRCode.toString(link, { type: "svg", margin: 1, width: 160 }),
    QRCode.toDataURL(link, { margin: 2, width: 1024 }),
  ]);
  if (checkRows.error) console.error("Reading the names to check failed", checkRows.error);
  if (hostRows.error) console.error("Reading the event's hosts failed", hostRows.error);
  const names: NameToCheck[] = ((checkRows.data ?? []) as { id: string; first_name: string; last_name: string; typed_name: string | null; full_name: string }[]).map((a) => ({
    id: a.id,
    typed: a.typed_name || a.full_name,
    first: a.first_name,
    last: a.last_name,
  }));
  const hosts = (hostRows.data ?? []) as { user_id: string; full_name: string | null; kind: "owner" | "every" | "event" }[];
  const accountHost = hosts.find((h) => h.kind === "owner");
  const dayBefore = new Date(`${event.starts_on}T12:00:00Z`);
  dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
  const eve = dayBefore.toISOString().slice(0, 10);
  const on = (iso: string | null | undefined) => (iso ? shortDate(utcToZonedDate(iso, tz)) : null);

  return (
    <div className="mx-auto max-w-5xl" data-required-marks data-sp1>
      <Link href={`/dashboard/events/${eventId}`} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground [overflow-wrap:anywhere]">
        ← Back to {event.name}
      </Link>
      <h1 className="text-3xl leading-tight font-medium tracking-tight sm:text-4xl">Parent registration</h1>
      <p className="mt-1 text-sm text-muted">{formatDateRange(event.starts_on, event.ends_on)}</p>
      <SavedBy eventId={eventId} area="parents" className="mt-1" />
      {published === "1" && <SuccessToast message={closed ? "Published. Parent registration is closed" : "Published. Parent registration is open"} />}
      <ParentRegistration
        startOpen={open === "settings" || tab === "settings" ? "settings" : null}
        facts={{
          eventId,
          link,
          slug: event.slug,
          zone,
          phase: over ? "after" : isEventDay ? "day" : today === eve ? "eve" : "before",
          closed: closed === "draft" ? "closed" : closed,
          deadlinePassed,
          closesOn: closesAt ? closesLabel(closesAt, tz) : null,
          values,
          families,
          summary,
          list,
          names,
          days: {
            starts: shortDate(event.starts_on),
            opens: shortDate(eve),
            deletes: deletionDay(event.ends_on),
            lastDownload: on(list?.last_at),
            saved: on(summary.saved_at),
            copied: on(summary.copy_confirmed_at),
          },
          team: {
            cohosts: hosts.filter((h) => h.kind !== "owner").map((h) => h.full_name?.trim() || "A Co-host"),
            isAccountHost: accountHost?.user_id === user.id,
            accountHost: accountHost?.full_name?.trim() || "your Account Host",
          },
          qr: { svg, png },
          settings,
        }}
      />
    </div>
  );
}
