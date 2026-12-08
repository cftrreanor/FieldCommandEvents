import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui";
import { FILLED, LINK } from "@/components/setup-parts";
import { getEventAccess } from "@/lib/data";
import type { Choice } from "@/lib/imports";
import { missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";
import { eachDate, formatDate, formatTimeRange, utcToZonedDate } from "@/lib/time";
import { jobHref } from "@/lib/volunteer-links";
import { signupBadge } from "@/lib/volunteer-signup";
import { ImportVolunteers } from "./import-volunteers";

export const metadata: Metadata = { title: "Import volunteers" };

/**
 * A volunteer event's Import volunteers (spec 2026-12-08, 12d; screens 43–48, 58–61), reached from Jobs and shifts.
 * Every other kind keeps its tab on today's page (E4).
 */
export default async function ImportPage({ params }: PageProps<"/dashboard/events/[eventId]/volunteering/import">) {
  const { eventId } = await params;
  const access = await getEventAccess(eventId);
  if (!access.canManage) redirect(`/dashboard/events/${eventId}`);
  const supabase = await createClient();
  const { data: event, error } = await supabase
    .from("events")
    .select("id, name, status, event_type, timezone, starts_on, ends_on, volunteer_signup_open, volunteer_signup_opens_on, volunteer_signup_opens_at")
    .eq("id", eventId)
    .maybeSingle();
  if (error || !event) missing();
  if (event.event_type !== "volunteer") redirect(jobHref(event, null, "import"));
  const [{ data: stationData, error: stationsError }, { data: shiftData }] = await Promise.all([
    supabase.from("stations").select("*").eq("event_id", eventId).order("sort_order").order("created_at"),
    supabase.from("shifts").select("id, station_id, title, starts_at, ends_at").eq("event_id", eventId).order("starts_at"),
  ]);
  if (stationsError) missing();
  const stations = (stationData ?? []) as { id: string; name: string; showing?: boolean | null; signup_kind?: string | null; checkpoint_kind?: string | null }[];
  const tz = event.timezone;
  const multiDay = eachDate(event.starts_on, event.ends_on).length > 1;
  // A shift's name as volunteers pick it: "Face painting · 10:00 AM – 12:00 PM" (C6 shows one as the example).
  const shifts: Choice[] = ((shiftData ?? []) as { id: string; station_id: string; title: string | null; starts_at: string; ends_at: string }[])
    .filter((sh) => stations.some((st) => st.id === sh.station_id && st.showing !== false && !st.checkpoint_kind))
    .map((sh) => {
      const job = stations.find((s) => s.id === sh.station_id)?.name ?? "";
      const time = formatTimeRange(sh.starts_at, sh.ends_at, tz, { zone: false });
      const day = multiDay ? `${formatDate(utcToZonedDate(sh.starts_at, tz), { year: undefined })} ` : "";
      const title = sh.title && sh.title !== job ? ` ${sh.title}` : "";
      return {
        value: sh.id,
        label: `${job}${title} · ${day}${time}`,
        also: [job, `${job} ${time}`, `${job}${title} ${time}`, `${job} ${day}${time}`, ...(sh.title ? [sh.title, `${sh.title} ${time}`] : [])],
      };
    });
  const published = event.status === "published";
  const back = `/dashboard/events/${eventId}/volunteering`;
  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex min-h-[calc(100dvh-12rem)] flex-col">
        <Link href={back} className={`${LINK} inline-flex min-h-11 items-center self-start text-sm font-semibold`}>
          <span aria-hidden>←&nbsp;</span>Jobs and shifts
        </Link>
        <h1 className="mt-1 text-3xl font-medium tracking-tight sm:text-4xl">Import volunteers</h1>
        {published ? (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
            <Badge tone={signupBadge(event).tone}>{signupBadge(event).text}</Badge>
            Sign-ups from a spreadsheet, added to your shifts
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted">Sign-ups from a spreadsheet, added to your shifts</p>
        )}
        {shifts.length === 0 ? (
          <div className="mt-4 mb-6 flex-1">
            <div className="rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6">
              <h2 className="text-lg font-semibold">Add a shift first</h2>
              <p className="text-sm text-muted">Each volunteer you import goes onto one of your shifts</p>
              <Link href={back} className={`${FILLED} mt-3 max-sm:w-full`}>
                Add shifts on Jobs and shifts
              </Link>
            </div>
          </div>
        ) : (
          <ImportVolunteers eventId={eventId} shifts={shifts} published={published} back={back} />
        )}
      </div>
    </div>
  );
}
