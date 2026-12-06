import Link from "next/link";
import type { ReactNode } from "react";
import { brand } from "@/lib/brand";
import { holdingEvent, loadAccountHost, loadAccountPlan, startableTypes } from "@/lib/plan";
import type { createClient } from "@/lib/supabase/server";

const OUTLINE =
  "inline-flex min-h-11 items-center justify-center rounded-md border-[1.5px] border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";

/**
 * Step 1's package line for a volunteer event (owner decision 14: one wording everywhere): another volunteer event
 * using the package's one published event, or a package without volunteer events, with who can change it. Null
 * when publishing this one isn't held up by the package.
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
    return live ? <p>{live.name} is using your one published event. Your package publishes one volunteer event at a time.</p> : null;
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
  const who = host.unknown || host.name === "your Account Host" ? "Your Account Host" : `${host.name}, your Account Host,`;
  const subject = encodeURIComponent("Volunteer events in our package");
  return (
    <>
      <p>Your package doesn&apos;t include volunteer events yet. You can set this one up now. {who} can change it before you publish.</p>
      {host.email ? (
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <a href={`mailto:${host.email}?subject=${subject}`} className={`${OUTLINE} mt-1`}>
            Email {host.name}
          </a>
          <span className="text-muted [overflow-wrap:anywhere]">{host.email}</span>
        </div>
      ) : (
        host.unknown && (
          <p className="mt-1">
            Or email us at{" "}
            <a href={`mailto:${brand.supportEmail}`} className="font-medium text-brand underline underline-offset-4 dark:text-foreground">
              {brand.supportEmail}
            </a>
          </p>
        )
      )}
    </>
  );
}
