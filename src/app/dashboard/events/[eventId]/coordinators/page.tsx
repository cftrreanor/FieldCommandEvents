import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getEventAccess } from "@/lib/data";
import { loadAccountPlan } from "@/lib/plan";
import { missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";
import { loadVolunteerSetup } from "@/lib/volunteer-setup-data";
import { CoordinatorsStep, type TeamPerson } from "./coordinators-step";

type Member = { user_id: string; role: string; profiles: { full_name: string | null; email: string | null } | null };
const ROLE: Record<string, string> = { owner: "Account Host", admin: "Co-host", co_host: "Co-host", volunteer_director: "Volunteer Lead", section_lead: "Coordinator" };

/**
 * A volunteer event's Coordinators (step 4, optional): each job and who coordinates it. The drawer lists the team: the
 * account's hosts for anyone on the account, and this event's own team (a co-host of one event sees only that: B9).
 */
export default async function CoordinatorsPage({ params, searchParams }: PageProps<"/dashboard/events/[eventId]/coordinators">) {
  const { eventId } = await params;
  const { job } = await searchParams;
  const access = await getEventAccess(eventId);
  if (!access.canManage) redirect(`/dashboard/events/${eventId}`);
  const user = await requireUser();
  const supabase = await createClient();
  const { data: event, error } = await supabase.from("events").select("id, organization_id, status, event_type, uses_shifts, uses_items").eq("id", eventId).maybeSingle();
  if (error || !event) missing();
  if (event.event_type !== "volunteer") redirect(`/dashboard/events/${eventId}/volunteering`);
  // Coordinators run jobs: an event without People to work jobs and shifts has none (B7), and says how to change that.
  if (!event.uses_shifts)
    return (
      <div className="mx-auto max-w-5xl">
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Coordinators</h1>
        <p className="mt-3 text-sm leading-6">This event has no jobs, so it has no Coordinators</p>
        <Link href={`/dashboard/events/${eventId}/edit`} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground">
          Change what you need help with
        </Link>
      </div>
    );
  const { data: onAccount } = await supabase.rpc("is_org_admin", { org: event.organization_id });
  const [{ jobs }, plan, { data: staff }, { data: members }] = await Promise.all([
    loadVolunteerSetup(supabase, eventId),
    loadAccountPlan(supabase, event.organization_id),
    supabase.from("event_staff").select("user_id, role, profiles(full_name, email)").eq("event_id", eventId),
    onAccount
      ? supabase.from("organization_members").select("user_id, role, profiles(full_name, email)").eq("organization_id", event.organization_id).order("created_at")
      : Promise.resolve({ data: [] }),
  ]);
  const team = new Map<string, TeamPerson>();
  for (const m of [...((members ?? []) as unknown as Member[]), ...((staff ?? []) as unknown as Member[])]) {
    if (team.has(m.user_id)) continue;
    team.set(m.user_id, { id: m.user_id, name: m.profiles?.full_name || m.profiles?.email || "A team member", line: ROLE[m.role] ?? "On the team" });
  }
  // Someone already coordinating here says which jobs: "Coordinator · Relay races".
  for (const p of team.values()) {
    const theirs = jobs.filter((j) => j.leads.some((l) => l.userId === p.id)).map((j) => j.name);
    if (theirs.length) p.line = `${p.line} · ${theirs.length > 2 ? `${theirs.slice(0, 2).join(", ")}, and ${theirs.length - 2} more` : theirs.join(" and ")}`;
  }
  // The viewer first, then everyone else by name.
  const list = [...team.values()].sort((a, b) => (a.id === user.id ? -1 : b.id === user.id ? 1 : a.name.localeCompare(b.name)));
  const full = plan ? plan.max_team !== null && plan.team >= plan.max_team : false;
  return (
    <div className="mx-auto max-w-5xl">
      <CoordinatorsStep
        eventId={eventId}
        jobs={jobs}
        team={list}
        teamFull={full}
        maxTeam={plan?.max_team ?? null}
        packageName={plan?.package_name ?? null}
        off={plan ? !plan.event_staff : false}
        viewerId={user.id}
        openJob={typeof job === "string" ? job : null}
        next={
          event.status === "published"
            ? null
            : event.uses_items
              ? { href: `/dashboard/events/${eventId}/things`, label: "Items to bring" }
              : { href: `/dashboard/events/${eventId}`, label: "Publish" }
        }
      />
    </div>
  );
}
