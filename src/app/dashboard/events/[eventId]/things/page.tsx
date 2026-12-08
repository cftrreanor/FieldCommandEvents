import { redirect } from "next/navigation";
import { getEventAccess } from "@/lib/data";
import { missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";
import { loadVolunteerSetup } from "@/lib/volunteer-setup-data";
import { AddedJobsNote } from "../added-jobs-note";
import { ThingsStep } from "./things-step";

/** A volunteer event's Items to bring (the step before Publish, when Items to bring is checked): its lists of items people bring, each with a count and a note. */
export default async function ThingsPage({ params, searchParams }: PageProps<"/dashboard/events/[eventId]/things">) {
  const { eventId } = await params;
  const { added } = await searchParams;
  const access = await getEventAccess(eventId);
  if (!access.canManage) redirect(`/dashboard/events/${eventId}`);
  const supabase = await createClient();
  const { data: event, error } = await supabase.from("events").select("id, name, organization_id, status, event_type").eq("id", eventId).maybeSingle();
  if (error || !event) missing();
  if (event.event_type !== "volunteer") redirect(`/dashboard/events/${eventId}/volunteering`);
  const [{ lists }, { data: pastData }, { data: signupData }] = await Promise.all([
    loadVolunteerSetup(supabase, eventId),
    // "From your past events": this account's other events' items, newest first (names only).
    supabase
      .from("station_items")
      .select("name, created_at, events!inner(organization_id)")
      .eq("events.organization_id", event.organization_id)
      .neq("event_id", eventId)
      .order("created_at", { ascending: false })
      .limit(200),
    // Who's bringing, per list: the email offer counts people (P1), and Adults only says how many are under 18.
    supabase.from("item_signups").select("volunteer_id, station_items(station_id), volunteers(minor)").eq("event_id", eventId),
  ]);
  const bringing: Record<string, { people: number; minors: number; emails?: number }> = {};
  const seen = new Set<string>();
  for (const r of (signupData ?? []) as unknown as { volunteer_id: string; station_items: { station_id: string } | null; volunteers: { minor: boolean } | null }[]) {
    const list = r.station_items?.station_id;
    if (!list || seen.has(`${list}:${r.volunteer_id}`)) continue;
    seen.add(`${list}:${r.volunteer_id}`);
    bringing[list] ??= { people: 0, minors: 0 };
    bringing[list].people++;
    if (r.volunteers?.minor) bringing[list].minors++;
  }
  // "Email the N volunteers" counts addresses the way the send does (job_email_reach, built check); only a published
  // event offers it.
  if (event.status === "published") {
    const { data: reach, error: reachError } = await supabase.rpc("job_email_reach", { p_event: eventId });
    if (reachError) console.error("Counting the lists' email addresses failed", reachError);
    for (const r of (reach ?? []) as { job: string; emails: number }[]) {
      if (bringing[r.job]) bringing[r.job].emails = r.emails;
    }
  }
  const past = [...new Map(((pastData ?? []) as { name: string }[]).map((r) => [r.name.trim().toLowerCase(), r.name.trim()])).values()];
  const addedIds = typeof added === "string" ? added.split(",").filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 50) : [];
  return (
    <div className="mx-auto max-w-5xl">
      <ThingsStep
        eventId={eventId}
        lists={lists}
        bringing={bringing}
        past={past}
        next={event.status === "published" ? null : { href: `/dashboard/events/${eventId}`, label: "Publish" }}
        event={event.status === "published" ? { name: event.name, href: `/dashboard/events/${eventId}` } : undefined}
        added={addedIds.length > 0 ? <AddedJobsNote eventId={eventId} ids={addedIds} /> : undefined}
      />
    </div>
  );
}
