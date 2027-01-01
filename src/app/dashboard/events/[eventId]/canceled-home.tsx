import Link from "next/link";
import { Callout } from "@/components/callout";
import { Badge, Card } from "@/components/ui";
import { deleteEvent } from "@/app/dashboard/actions";
import { NoteOnce } from "@/app/dashboard/account/note-once";
import { FILLED, OUTLINE } from "@/lib/button-classes";
import { addDays, canDuplicateKind, duplicateHref } from "@/lib/duplicate-words";
import { hasConferences, hasEnsembles, hasParents, hasRooms, usesJobs } from "@/lib/event-types";
import { words } from "@/lib/kind-words";
import { formatDate, formatDateRange, utcToZonedDate } from "@/lib/time";
import { createAdminClient } from "@/lib/supabase/server";
import { DeleteEventButton } from "./delete-event";

type Ev = { id: string; name: string; event_type: string; starts_on: string; ends_on: string; timezone: string };

/** A canceled event's own page, for its hosts and team: what happened, who signed up while we still have it, and a copy. */
export async function CanceledHome({ event: e, isHost, canManage, isAccountHost, arrived }: { event: Ev; isHost: boolean; canManage: boolean; isAccountHost: boolean; arrived: "1" | "0" | null }) {
  const admin = createAdminClient();
  const [{ data: row }, { data: how }, { count: unsent }] = await Promise.all([
    admin.from("events").select("canceled_at").eq("id", e.id).maybeSingle(),
    admin.from("event_cancellations").select("emailed").eq("event_id", e.id).maybeSingle(),
    admin.from("event_cancel_emails").select("id", { count: "exact", head: true }).eq("event_id", e.id).eq("status", "gave_up"),
  ]);
  const on = row?.canceled_at ? utcToZonedDate(row.canceled_at, e.timezone) : null;
  const today = utcToZonedDate(new Date().toISOString(), e.timezone);
  const until = (days: number) => (on ? addDays(on, days) : null);
  const base = `/dashboard/events/${e.id}`;
  // Who to let know, until their details are deleted (volunteers 10 days, families 30).
  const lists: { label: string; href: string; until: string | null }[] = [
    ...(hasEnsembles(e.event_type) && isHost ? [{ label: hasRooms(e.event_type) ? "See groups" : "See bands", href: `${base}/bands`, until: null }] : []),
    ...(hasParents(e.event_type) && isHost ? [{ label: "See families", href: `${base}/parents/families`, until: until(30) }] : []),
    ...(hasConferences(e.event_type) && isHost ? [{ label: "See bookings", href: `${base}/conferences/meetings`, until: until(30) }] : []),
    ...(usesJobs(e.event_type) && canManage ? [{ label: "See volunteers", href: `${base}/volunteers`, until: until(10) }] : []),
  ].filter((l) => !l.until || l.until >= today);
  const copy = isHost && canDuplicateKind(e.event_type);
  return (
    <main className="mx-auto w-full max-w-5xl space-y-4 sm:space-y-6">
      {arrived && (
        <div role="status">
          <NoteOnce />
          <Callout tone="info">
            <p className="font-semibold">{e.name} is canceled</p>
            <p className="leading-6">{arrived === "1" ? "We're emailing the people who signed up." : "Let the people who signed up know yourself."}</p>
          </Callout>
        </div>
      )}
      <div>
        <Link href="/dashboard" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline-offset-4 hover:underline">
          ← Back to My events
        </Link>
        <h1 className="mt-1 text-3xl leading-tight font-medium [overflow-wrap:anywhere] sm:text-4xl">{e.name}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-2">
          <Badge tone="neutral">Canceled</Badge>
          <span>{formatDateRange(e.starts_on, e.ends_on)}</span>
        </p>
      </div>
      <Card>
        <h2 className="text-xl leading-tight font-semibold">{on ? `Canceled on ${formatDate(on, { weekday: undefined })}` : "Canceled"}</h2>
        <p className="mt-2 leading-6">
          Its page says it&apos;s canceled, and nobody can sign up.{" "}
          {how ? (how.emailed ? "We emailed the people who signed up." : "The people who signed up weren't emailed about it, so let them know yourself.") : ""}
        </p>
        {Boolean(unsent) && isHost && (
          <p className="mt-2 leading-6 font-semibold">{unsent === 1 ? "1 email" : `${unsent} emails`} didn&apos;t go through, so check that everyone knows.</p>
        )}
        {lists.some((l) => l.until) && (
          <p className="mt-2 leading-6">
            {lists
              .filter((l) => l.until)
              .map((l) => `${l.label.replace("See ", "").replace(/^./, (c) => c.toUpperCase())}' details are deleted after ${formatDate(l.until!, { weekday: undefined })}.`)
              .join(" ")}
          </p>
        )}
        {(copy || lists.length > 0) && (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {copy && (
              <Link href={duplicateHref(e.id, "events")} className={FILLED}>
                {words(e.event_type).copy.Verb} to run it again
              </Link>
            )}
            {lists.map((l) => (
              <Link key={l.href} href={l.href} className={OUTLINE}>
                {l.label}
              </Link>
            ))}
          </div>
        )}
      </Card>
      {isAccountHost && (
        <Card>
          <h2 className="text-xl leading-tight font-semibold">Delete this event</h2>
          <p className="mt-2 mb-4 leading-6">Removes the event and everything in it. This can&apos;t be undone.</p>
          <DeleteEventButton name={e.name} action={deleteEvent.bind(null, e.id)} />
        </Card>
      )}
    </main>
  );
}
