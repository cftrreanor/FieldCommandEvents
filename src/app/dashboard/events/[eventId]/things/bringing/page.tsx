import Link from "next/link";
import { redirect } from "next/navigation";
import { getEventAccess } from "@/lib/data";
import { isSchemaError, missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatTime, formatTimeRange, utcToZonedDate } from "@/lib/time";
import { loadVolunteerSetup } from "@/lib/volunteer-setup-data";
import { PrintButton } from "./print-button";

/**
 * "See who's bringing what" (spec 2026-12-07, screens 25 and 26): each item with who signed up to bring it, and a
 * print sheet for the day. Only the event's hosts, co-hosts, and Volunteer Leads (the same rule as the roster, and
 * item_signups' own Row Level Security). It says who sees the names (L16) and that sign-up may still change it (L28).
 */
export default async function BringingPage({ params }: PageProps<"/dashboard/events/[eventId]/things/bringing">) {
  const { eventId } = await params;
  const access = await getEventAccess(eventId);
  if (!access.canManage) redirect(`/dashboard/events/${eventId}`);
  const supabase = await createClient();
  const { data: event, error } = await supabase
    .from("events")
    .select("id, name, timezone, starts_on, window_start, window_end, venue_name, venue_address, volunteer_signup_open, event_type")
    .eq("id", eventId)
    .maybeSingle();
  if (error || !event) missing();
  // A volunteer events page only (finding 13): other kinds keep their own Things to bring and never open this one.
  if (event.event_type !== "volunteer") redirect(`/dashboard/events/${eventId}/things`);
  const [{ lists }, { data: signups, error: signupsError }, { data: flags, error: flagsError }] = await Promise.all([
    loadVolunteerSetup(supabase, eventId),
    supabase.from("item_signups").select("item_id, created_at, volunteers(full_name)").eq("event_id", eventId).order("created_at"),
    supabase.from("events").select("items_signup_closed").eq("id", eventId).maybeSingle(),
  ]);
  // A failed read would print an empty sheet that looks right; show the page's error instead.
  if (signupsError || (flagsError && !isSchemaError(flagsError))) {
    console.error("Reading who's bringing what failed", signupsError ?? flagsError);
    throw new Error("Couldn't load who's bringing what");
  }
  const names = new Map<string, string[]>();
  for (const r of (signups ?? []) as unknown as { item_id: string; volunteers: { full_name: string | null } | null }[]) {
    names.set(r.item_id, [...(names.get(r.item_id) ?? []), r.volunteers?.full_name || "A volunteer"]);
  }
  const rows = lists.flatMap((l) => l.things.map((it) => ({ it, list: l.name, names: names.get(it.id) ?? [] })));
  const claimed = rows.reduce((n, r) => n + r.names.length, 0);
  const needed = rows.reduce((n, r) => n + r.it.needed, 0);
  const now = new Date().toISOString();
  const tz = event.timezone;
  const updated = formatTime(now, tz);
  const printed = `${formatDate(utcToZonedDate(now, tz))}, ${updated}`;
  const open = event.volunteer_signup_open && !(flags as { items_signup_closed?: boolean } | null)?.items_signup_closed;
  const when = [
    formatDate(event.starts_on),
    event.window_start && event.window_end ? formatTimeRange(event.window_start, event.window_end, tz, { zone: false }) : null,
    event.venue_name || event.venue_address,
  ]
    .filter(Boolean)
    .join(" · ");
  const several = lists.length > 1;

  return (
    <div className="mx-auto max-w-3xl pb-10">
      <div className="print:hidden">
        <Link
          href={`/dashboard/events/${eventId}`}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 [overflow-wrap:anywhere] dark:text-foreground"
        >
          ← {event.name}
        </Link>
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Who&apos;s bringing what</h1>
        <p className="mt-1 text-sm text-muted tabular-nums">
          {claimed} of {needed} spots filled · Updated {updated}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {rows.length > 0 && <PrintButton />}
          <p className="text-sm text-muted">Only the event&apos;s team sees these names</p>
        </div>
        {rows.length === 0 ? (
          <p className="mt-4 text-sm text-muted">No items yet</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {rows.map(({ it, list, names: who }) => (
              <li key={it.id} className="rounded-lg border border-border bg-surface px-4 py-3 text-sm">
                <p className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold [overflow-wrap:anywhere]">
                    {it.name}
                    {several && <span className="font-normal text-muted"> · {list}</span>}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted">
                    {who.length} of {it.needed}
                  </span>
                </p>
                <p className={who.length ? "mt-0.5" : "mt-0.5 font-medium text-warning"}>
                  {who.length ? (
                    who.join(", ")
                  ) : (
                    <>
                      <span aria-hidden>◆ </span>Nobody yet
                    </>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* The print sheet: one row per person with a box to mark them dropped off, then a blank line per open spot. */}
      <div className="hidden text-black print:block">
        <p className="text-sm">{[event.name, when].filter(Boolean).join(" · ")}</p>
        <h1 className="mt-1 text-2xl font-semibold">Who&apos;s bringing what</h1>
        <p className="mt-1 text-sm">
          Printed {printed}.{open ? " Sign-up is still open, so this list may change" : ""}
        </p>
        <table className="mt-4 w-full border-collapse text-sm">
          <colgroup>
            <col className="w-[38%]" />
            <col />
            <col className="w-24" />
          </colgroup>
          <thead>
            <tr className="border-b-2 border-black text-left">
              <th className="py-1.5 pr-3">Item</th>
              <th className="py-1.5 pr-3">Bringing</th>
              <th className="py-1.5 text-center">Dropped off</th>
            </tr>
          </thead>
          {rows.map(({ it, names: who }) => {
            const left = Math.max(0, it.needed - who.length);
            // At most 5 blank lines an item; the rest is one line ("+ 55 more spots"), so a big need stays one page.
            const blanks = Math.min(left, 5);
            const lines = [...who, ...Array.from({ length: blanks }, () => ""), ...(left > blanks ? [`+ ${left - blanks} more ${left - blanks === 1 ? "spot" : "spots"}`] : [])];
            return (
              <tbody key={it.id} className="break-inside-avoid border-b border-black">
                {lines.map((nm, i) => (
                  <tr key={i} className={i < lines.length - 1 ? "border-b border-black/25" : ""}>
                    <td className="py-2 pr-3 align-top">
                      {i === 0 && (
                        <>
                          <span className="block font-semibold">{it.name}</span>
                          <span className="block text-xs">{left ? `Needs ${left} more` : "Covered"}</span>
                        </>
                      )}
                    </td>
                    <td className={`py-2 pr-3 align-bottom ${nm.startsWith("+ ") && i >= who.length ? "text-xs" : ""}`}>
                      {nm || <span aria-label="Open spot" className="block border-b border-black/60 pt-4" />}
                    </td>
                    <td className="py-2 text-center align-bottom">
                      {!(nm.startsWith("+ ") && i >= who.length) && <span aria-hidden className="inline-block size-4 border border-black" />}
                    </td>
                  </tr>
                ))}
              </tbody>
            );
          })}
        </table>
        <p className="mt-3 text-xs">Only the event&apos;s team sees this list. Please shred it after the event</p>
      </div>
    </div>
  );
}
