import { PublishPay } from "@/components/publish-pay";
import Link from "next/link";
import { SetupBar } from "@/components/setup-parts";
import { Card } from "@/components/ui";
import { brand } from "@/lib/brand";
import { parentsOpenEffect, volunteerSignupEffect } from "@/lib/setup-checklist";
import { loadSetupFacts } from "@/lib/setup-facts";
import type { createClient } from "@/lib/supabase/server";
import { formatDateRange, formatTimeRange } from "@/lib/time";
import { deletionDay, joinNames, plural } from "@/lib/visitor-words";
import { publishVisitorEvent } from "../../actions";
import { ActionButton } from "./forms";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type VisitorEvent = {
  id: string;
  name: string;
  timezone: string;
  starts_on: string;
  ends_on: string;
  window_start: string | null;
  window_end: string | null;
  venue_name: string | null;
  venue_address: string | null;
};

// Copies of setup-parts' classes: a server component can't read a client module's strings.
const OUTLINE =
  "inline-flex min-h-11 items-center justify-center rounded-md border-[1.5px] border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";
const LINK = "inline-flex min-h-11 shrink-0 items-center font-medium text-brand underline underline-offset-4 dark:text-foreground";
const TITLE = "text-lg font-semibold leading-tight";

/**
 * A visitor check-in event's Publish step (owner, 2026-12-24): what's set, what publishing does (it opens parent
 * registration too), and what comes later. Publishing goes on to Parent registration, where the link for families is.
 */
export async function VisitorPublishStep({ supabase, event, viewerId }: { supabase: Supabase; event: VisitorEvent; viewerId: string }) {
  const [facts, hostRows, settings] = await Promise.all([
    loadSetupFacts(event.id),
    supabase.rpc("event_hosts", { p_event: event.id }),
    supabase.from("events").select("parent_walk_ins_allowed").eq("id", event.id).maybeSingle(),
  ]);
  if (hostRows.error) console.error("Reading the event's hosts failed", hostRows.error);
  const hosts = (hostRows.data ?? []) as { user_id: string; full_name: string | null; kind: "owner" | "every" | "event" }[];
  const cohosts = hosts.filter((h) => h.kind !== "owner").map((h) => h.full_name?.trim() || "A Co-host");
  const accountHost = hosts.find((h) => h.kind === "owner");
  const base = `/dashboard/events/${event.id}`;
  const block = facts?.planBlock ?? null;
  const times = event.window_start && event.window_end ? formatTimeRange(event.window_start, event.window_end, event.timezone) : null;
  const jobs = facts?.stations ?? 0;
  const rows: { label: string; value: string; action: { label: string; href: string } | null }[] = [
    { label: "Registration closes", value: facts?.parentClosesLabel ?? "When you close it", action: { label: "Change", href: `${base}/parents` } },
    { label: "Families who miss it", value: settings.data?.parent_walk_ins_allowed === false ? "Contact the school" : "Go to the front office", action: { label: "Change", href: `${base}/parents` } },
    { label: "Volunteers", value: jobs ? plural(jobs, "job", "jobs") : "No jobs yet", action: { label: jobs ? "Change" : "Add", href: `${base}/volunteering` } },
    {
      label: "Co-hosts",
      value: cohosts.length ? (cohosts.length > 3 ? `${cohosts.length} people` : joinNames(cohosts)) : "None yet",
      // Only the Account Host adds Co-hosts.
      action: accountHost?.user_id === viewerId ? { label: "Add", href: `${base}/edit?section=team&tab=hosts` } : null,
    },
  ];
  return (
    // data-sp1: the spacing standard (2026-12-09, SP1), as the other steps.
    <div className="mx-auto flex min-h-[calc(100dvh-9rem)] max-w-5xl flex-col" data-sp1 id="publish">
      <h1 className="text-3xl leading-tight font-medium tracking-tight sm:text-4xl">Publish</h1>
      <div className="flex-1 pb-6">
        {block?.pay && <PublishPay eventId={event.id} event={event.name} block={block} className="mt-4" />}
        {block && !block.pay && (
          <div role="note" className="mt-4 space-y-3 rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm">
            <p>
              <span className="font-semibold">Can&apos;t publish yet.</span> {block.reason} Write to us at{" "}
              <a href={`mailto:${brand.supportEmail}`} className="font-semibold underline underline-offset-4">
                {brand.supportEmail}
              </a>
            </p>
            {block.other && (
              <Link href={`/dashboard/events/${block.other.id}`} className={OUTLINE}>
                Open {block.other.name}
              </Link>
            )}
          </div>
        )}
        {facts?.parentClosesPast && (
          <p role="note" className="mt-4 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm">
            <span aria-hidden className="text-warning">
              ◆{" "}
            </span>
            <span className="font-semibold">Registration&apos;s closing time has passed.</span> It stays closed when you publish.{" "}
            <Link href={`${base}/parents`} className={LINK}>
              Change the closing time
            </Link>
          </p>
        )}
        <div className="lg:grid lg:grid-cols-2 lg:gap-8">
          <Card className="mt-4 self-start">
            <h2 className={`${TITLE} [overflow-wrap:anywhere]`}>{event.name}</h2>
            <p className="mt-1 text-sm">{[formatDateRange(event.starts_on, event.ends_on), times].filter(Boolean).join(" · ")}</p>
            <p className="text-sm">{event.venue_name || event.venue_address}</p>
            <ul className="mt-3 divide-y divide-border border-t border-border text-sm">
              {rows.map((r) => (
                <li key={r.label} className="flex min-h-11 items-center justify-between gap-3 py-2">
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="block text-muted">{r.label}</span>
                    <span className="block font-medium">{r.value}</span>
                  </span>
                  {r.action && (
                    <Link href={r.action.href} aria-label={`${r.action.label}: ${r.label}`} className={LINK}>
                      {r.action.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </Card>
          <section className="mt-6 lg:mt-4">
            <h2 className={TITLE}>When you publish</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              <li>Your event page goes online</li>
              {facts && <li>{parentsOpenEffect(facts)}</li>}
              {facts && jobs > 0 && <li>{volunteerSignupEffect(facts).replace(/\.$/, "")}</li>}
              <li>Families only find out when you share the link, on the next screen</li>
              <li>You can keep editing everything, and unpublish at any time</li>
            </ul>
            <h2 className={`${TITLE} mt-6`}>What comes later</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              <li>
                Before the day, your front office downloads the adults&apos; names for the school&apos;s visitor system. {cohosts.length ? "Any Co-host can" : "Add them as a Co-host so they can"}
              </li>
              <li>Afterward, you or your front office saves the visitor check-in report before it&apos;s deleted on {deletionDay(event.ends_on)}</li>
            </ul>
          </section>
        </div>
      </div>
      <SetupBar
        stack="lines"
        status={block ? { kind: "held", head: "Can't publish yet", sub: "Your draft is saved" } : { kind: "ready", line: "Ready to publish" }}
        action={
          block ? undefined : (
            <ActionButton action={publishVisitorEvent.bind(null, event.id)} pendingText="Publishing…" className="shrink-0">
              Publish event
            </ActionButton>
          )
        }
      />
    </div>
  );
}
