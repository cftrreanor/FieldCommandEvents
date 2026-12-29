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
  return (await volunteerLimitParts(supabase, orgId, userId, eventId))?.node ?? null;
}

/**
 * The same, in parts, for Publish: the card's words with no button of their own (the other event is a link), and the
 * one filled button for the bar ("Change your package" or "Email Pat Rivera"), which fixes it (L13).
 */
export async function volunteerLimitParts(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgId: string,
  userId: string,
  eventId: string | null,
): Promise<{ node: ReactNode; card: ReactNode; action: { href: string; label: string } | null; titled?: boolean } | null> {
  const plan = await loadAccountPlan(supabase, orgId);
  if (!plan) return null;
  const host = () => loadAccountHost(supabase, orgId, userId);
  const action = (h: Host, subject: string) =>
    h.isMe ? { href: "/dashboard/account?package=1#plan", label: "Change your package" } : h.email ? { href: `mailto:${h.email}?subject=${encodeURIComponent(subject)}`, label: `Email ${h.name}` } : null;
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
    const h = await host();
    const subject = "Publishing two volunteer events";
    const tail = h.isMe ? "To publish both, change your package." : `To publish both, ${accountHostWho(h)} can change your package.`;
    return {
      node: (
        <>
          <p>
            {live.name} is using your one published event until {until}. {tail}
          </p>
          {h.isMe ? (
            <Link href="/dashboard/account?package=1#plan" className={`${OUTLINE} mt-2`}>
              Change your package
            </Link>
          ) : (
            <EmailHost host={h} subject={subject} />
          )}
        </>
      ),
      card: (
        <>
          <p className="font-semibold">You can publish one volunteer event at a time</p>
          <p>
            <Link href={`/dashboard/events/${live.id}`} className="font-medium text-brand underline underline-offset-4 dark:text-foreground">
              {live.name}
            </Link>{" "}
            is using your one published event until {until}. {tail}
          </p>
          {!h.isMe && h.email && <p className="mt-1 text-muted [overflow-wrap:anywhere]">{h.email}</p>}
          {!h.isMe && !h.email && h.unknown && <EmailHost host={h} subject={subject} />}
        </>
      ),
      action: action(h, subject),
      titled: true,
    };
  }
  const h = await host();
  const subject = "Volunteer events in our package";
  const words = h.isMe ? (
    <p>Your package doesn&apos;t include volunteer events yet. You can set this one up now and change your package before you publish.</p>
  ) : (
    <p>Your package doesn&apos;t include volunteer events yet. You can set this one up now. {accountHostWho(h, true)} can change it before you publish.</p>
  );
  return {
    node: (
      <>
        {words}
        {h.isMe ? (
          <Link href="/dashboard/account?package=1#plan" className={`${OUTLINE} mt-2`}>
            Change your package
          </Link>
        ) : (
          <EmailHost host={h} subject={subject} />
        )}
      </>
    ),
    card: (
      <>
        {words}
        {!h.isMe && h.email && <p className="mt-1 text-muted [overflow-wrap:anywhere]">{h.email}</p>}
        {!h.isMe && !h.email && h.unknown && <EmailHost host={h} subject={subject} />}
      </>
    ),
    action: action(h, subject),
  };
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
