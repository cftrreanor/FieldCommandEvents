import Link from "next/link";
import type { ReactNode } from "react";
import { brand } from "@/lib/brand";
import { holdingEvent, loadAccountHost, loadAccountPlan, startableTypes } from "@/lib/plan";
import { formatDate } from "@/lib/time";
import type { createClient } from "@/lib/supabase/server";

const OUTLINE =
  "inline-flex min-h-11 items-center justify-center rounded-md border-[1.5px] border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";

/**
 * A volunteer event's package line, the same words on step 1 (under the name and date), in the copy drawer, and on
 * Publish (owner decision 18): another volunteer event using the package's one published event, until when, and how
 * to publish both; or a package without volunteer events. Whoever can't change the package (a co-host) is pointed to
 * the Account Host by name, with an Email button. Null when publishing this one isn't held up by the package.
 */
export async function volunteerLimit(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgId: string,
  userId: string,
  eventId: string | null,
): Promise<ReactNode> {
  const plan = await loadAccountPlan(supabase, orgId);
  if (!plan) return null;
  if (startableTypes(plan).includes("volunteer")) {
    if (!plan.one_at_a_time.includes("volunteer")) return null;
    const { data } = await supabase
      .from("events")
      .select("id, name, event_type, status, starts_on, ends_on, timezone")
      .eq("organization_id", orgId)
      .eq("event_type", "volunteer")
      .eq("status", "published");
    const live = holdingEvent("volunteer", (data ?? []).filter((e) => e.id !== eventId));
    if (!live) return null;
    const until = formatDate(live.ends_on, { weekday: undefined, year: undefined });
    const host = await loadAccountHost(supabase, orgId, userId);
    if (host.isMe)
      return (
        <p>
          {live.name} is using your one published event until {until}. To publish both,{" "}
          <Link href="/dashboard/account" className="font-medium text-brand underline underline-offset-4 dark:text-foreground">
            change your package
          </Link>
          .
        </p>
      );
    return (
      <>
        <p>
          {live.name} is using your one published event until {until}. To publish both, {accountHostWho(host)} can change your package.
        </p>
        <EmailHost host={host} subject="Publishing two volunteer events" />
      </>
    );
  }
  const host = await loadAccountHost(supabase, orgId, userId);
  if (host.isMe)
    return (
      <p>
        Your package doesn&apos;t include volunteer events yet. You can set this one up now and change your package before you publish.{" "}
        <Link href="/dashboard/account" className="font-medium text-brand underline underline-offset-4 dark:text-foreground">
          See your package
        </Link>
      </p>
    );
  return (
    <>
      <p>Your package doesn&apos;t include volunteer events yet. You can set this one up now. {accountHostWho(host, true)} can change it before you publish.</p>
      <EmailHost host={host} subject="Volunteer events in our package" />
    </>
  );
}

type Host = Awaited<ReturnType<typeof loadAccountHost>>;

/** "Dana Whitfield, your Account Host," (or "your Account Host" when we don't know their name). */
function accountHostWho(host: Host, start = false) {
  if (host.unknown || host.name === "your Account Host") return start ? "Your Account Host" : "your Account Host";
  return `${host.name}, your Account Host,`;
}

function EmailHost({ host, subject }: { host: Host; subject: string }) {
  if (host.email)
    return (
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <a href={`mailto:${host.email}?subject=${encodeURIComponent(subject)}`} className={`${OUTLINE} mt-1`}>
          Email {host.name}
        </a>
        <span className="text-muted [overflow-wrap:anywhere]">{host.email}</span>
      </div>
    );
  if (!host.unknown) return null;
  return (
    <p className="mt-1">
      Or email us at{" "}
      <a href={`mailto:${brand.supportEmail}`} className="font-medium text-brand underline underline-offset-4 dark:text-foreground">
        {brand.supportEmail}
      </a>
    </p>
  );
}
