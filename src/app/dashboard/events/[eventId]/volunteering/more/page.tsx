import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getEventAccess } from "@/lib/data";
import { missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";
import { jobHref } from "@/lib/volunteer-links";
import { signupBadge } from "@/lib/volunteer-signup";
import { LINK } from "@/components/setup-parts";
import { MoreOptions } from "./more-options";

export const metadata: Metadata = { title: "More options" };

/**
 * A volunteer job's More options (spec 2026-12-08, sections 3–5, B1): where volunteers report and its age rules, a page
 * of its own so the phone's Back returns to the job. Every other kind of event, an items list, and a check-in stop keep
 * today's `?station=` page (E4).
 */
export default async function MoreOptionsPage({ params, searchParams }: PageProps<"/dashboard/events/[eventId]/volunteering/more">) {
  const { eventId } = await params;
  const { job: jobParam } = await searchParams;
  const jobId = typeof jobParam === "string" ? jobParam : "";
  const access = await getEventAccess(eventId);
  if (!access.canManage) redirect(`/dashboard/events/${eventId}`);
  const supabase = await createClient();
  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id, name, status, event_type, volunteer_signup_open, volunteer_signup_opens_on, volunteer_signup_opens_at, timezone, starts_on, ends_on")
    .eq("id", eventId)
    .maybeSingle();
  if (eventError || !event) missing();
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) redirect(`/dashboard/events/${eventId}/volunteering`);
  // Every column: location_checked_at arrives with the 20270226000000 update (missing() says so before it's run).
  const { data: job, error } = await supabase.from("stations").select("*").eq("id", jobId).eq("event_id", eventId).maybeSingle();
  if (error) missing();
  if (!job) {
    // Deleted in another tab, or an old link (section 5).
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">More options</h1>
        <p className="mt-2 text-sm">
          This job was deleted.{" "}
          <Link href={`/dashboard/events/${eventId}/volunteering`} className={LINK}>
            Back to all jobs
          </Link>
        </p>
      </div>
    );
  }
  if (event.event_type !== "volunteer" || job.signup_kind === "items" || job.checkpoint_kind) {
    if (event.event_type === "volunteer" && job.signup_kind === "items") redirect(jobHref(event, job, "job"));
    redirect(`/dashboard/events/${eventId}/volunteering?station=${job.id}&more=1`);
  }
  if (!("location_checked_at" in job)) missing();

  const published = event.status === "published";
  const [{ data: shiftData }, { data: counts }, { data: reach, error: reachError }] = await Promise.all([
    supabase.from("shifts").select("id, max_capacity, registered_count, adults_only").eq("station_id", job.id),
    supabase.rpc("job_age_counts", { p_job: job.id }),
    // "Email the N volunteers" counts addresses the way the send does (job_email_reach, built check). Only published
    // events email anyone, so a draft doesn't ask.
    published ? supabase.rpc("job_email_reach", { p_event: eventId }) : Promise.resolve({ data: null, error: null }),
  ]);
  if (reachError) console.error("Counting a job's email addresses failed", reachError);
  const emails = ((reach ?? []) as { job: string; emails: number }[]).find((r) => r.job === job.id)?.emails ?? 0;
  const shifts = (shiftData ?? []) as { id: string; max_capacity: number; registered_count: number; adults_only: boolean | null }[];
  // Under-18s on each shift (counts only): what a new "Adults needed" would leave over, before it's saved (14).
  const { data: minorRows } = shifts.length
    ? await supabase
        .from("volunteer_assignments")
        .select("shift_id, volunteers!inner(minor)")
        .in(
          "shift_id",
          shifts.map((s) => s.id),
        )
        .eq("volunteers.minor", true)
    : { data: [] };
  const minorsBy = new Map<string, number>();
  for (const r of (minorRows ?? []) as { shift_id: string }[]) minorsBy.set(r.shift_id, (minorsBy.get(r.shift_id) ?? 0) + 1);
  const signedUp = shifts.reduce((n, s) => n + s.registered_count, 0);
  const c = (counts ?? {}) as { minors?: number; shifts_over?: number };
  // Live: published, or people have signed up (the job page's rule): changes save with Save changes (rule 21).
  const live = event.status === "published" || signedUp > 0;

  return (
    <div className="mx-auto max-w-3xl">
      <MoreOptions
        key={job.id}
        eventId={eventId}
        job={{
          id: job.id,
          name: job.name,
          location: job.location ?? "",
          locationChecked: Boolean(job.location_checked_at),
          adultsOnly: Boolean(job.adults_only),
          minAdults: job.min_adults ?? null,
        }}
        shifts={shifts.map((s) => ({ people: s.max_capacity, minors: minorsBy.get(s.id) ?? 0, adultsOnly: Boolean(s.adults_only) }))}
        live={live}
        emails={published ? emails : 0}
        badge={published ? signupBadge(event) : null}
        spots={{ filled: signedUp, total: shifts.reduce((n, s) => n + s.max_capacity, 0) }}
        minors={c.minors ?? 0}
        shiftsOver={c.shifts_over ?? 0}
        jobHref={jobHref(event, job, "job")}
        seeWhoHref={`${jobHref(event, job, "job")}#whos-signed-up`}
      />
    </div>
  );
}
