import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hasParents } from "@/lib/event-types";
import { formatPhone } from "@/lib/phone";
import { ADULTS, sortedAdults, type Child } from "@/lib/parents";
import { missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";
import { shortDate } from "@/lib/visitor-words";
import { utcToZonedDate } from "@/lib/time";
import { letParentCheckIn, setParentCheckedIn } from "../actions";
import { Door, type DoorParent } from "../door";

export const metadata: Metadata = { title: "Parent check-in" };

/**
 * School visitor events: the door. Each adult is checked in on their own,
 * after their photo ID. Its own page, like volunteer check-in, so it's all
 * there is on the phone or tablet at the door. Hosts and the event's team.
 */
export default async function ParentCheckInPage({ params }: PageProps<"/dashboard/events/[eventId]/parents/check-in">) {
  const { eventId } = await params;
  const supabase = await createClient();
  const [{ data: event }, { data: allowed }] = await Promise.all([
    supabase.from("events").select("id, name, event_type, timezone, starts_on, ends_on").eq("id", eventId).maybeSingle(),
    supabase.rpc("can_check_in_parents", { ev: eventId }),
  ]);
  if (!event) missing();
  if (!hasParents(event.event_type) || !allowed) redirect(`/dashboard/events/${eventId}`);

  // Practice check-ins from the day before don't count once the event starts; families show to the door team
  // from the day before (Hosts and Co-hosts any time).
  // Hosts and Co-hosts can also undo "Send to the front office" here ("Let Ben check in"); the door team can't.
  const [, { data: visible }, { data: isAdmin }] = await Promise.all([
    supabase.rpc("clear_practice_parent_check_ins", { p_event: eventId }),
    supabase.rpc("parent_families_visible", { ev: eventId }),
    supabase.rpc("is_event_admin", { ev: eventId }),
  ]);
  const { data } = await supabase
    .from("parent_registrations")
    .select(`id, parent_name, phone, children, ${ADULTS}`)
    .eq("event_id", eventId)
    .order("parent_name");
  const parents: DoorParent[] = (data ?? []).map((r) => ({
    id: r.id,
    phone: r.phone,
    phoneDisplay: r.phone ? formatPhone(r.phone) : null,
    children: (r.children ?? []) as Child[],
    // The registering parent first, then everyone they named, each checked in on their own.
    adults: sortedAdults(r.adults).map((a) => ({
      id: a.id,
      position: a.position,
      name: a.full_name,
      firstName: a.first_name,
      lastName: a.last_name,
      checkedIn: Boolean(a.checked_in_at),
      sentToOffice: Boolean(a.sent_to_office_at),
    })),
  }));
  // By the registering parent's last name, as the door looks people up.
  parents.sort((a, b) => sortName(a).localeCompare(sortName(b), "en", { sensitivity: "base" }));

  const today = utcToZonedDate(new Date().toISOString(), event.timezone);
  // Check-in buttons from the day before (a practice run) through the event, not weeks ahead.
  const opens = addDays(event.starts_on, -1);
  const phase = today > event.ends_on ? "after" : today >= opens ? "open" : "before";

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/dashboard/events/${eventId}`} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground">
        ← Back to {event.name}
      </Link>
      <h1 className="text-3xl font-medium leading-tight tracking-tight">Parent check-in</h1>
      {visible ? (
        <Door
          parents={parents}
          phase={phase}
          opensOn={shortDate(opens)}
          toggle={setParentCheckedIn.bind(null, eventId)}
          letIn={isAdmin ? letParentCheckIn.bind(null, eventId) : undefined}
        />
      ) : (
        <p className="mt-2 rounded-md border border-border bg-surface px-3 py-2 text-sm">
          Families show here from {shortDate(opens)} through the end of the event.
        </p>
      )}
    </div>
  );
}

const sortName = (p: DoorParent) => `${p.adults[0]?.lastName ?? ""} ${p.adults[0]?.firstName ?? ""}`.trim();

function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
