import "server-only";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getEventAccess } from "@/lib/data";
import { hasParents } from "@/lib/event-types";
import { ADULTS, parentRegistrationClosed, sortedAdults, type Child } from "@/lib/parents";
import { formatPhone } from "@/lib/phone";
import { missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";
import { utcToZonedDate } from "@/lib/time";
import { checkInSummary } from "@/lib/visitor-lists";
import type { ListedFamily } from "./families-list";

/** The event, for its Hosts and Co-hosts; anyone else on the team goes to the door check-in. */
export async function loadParentEvent(eventId: string) {
  const access = await getEventAccess(eventId);
  if (!access.isHost) redirect(`/dashboard/events/${eventId}/parents/check-in`);
  const supabase = await createClient();
  const { data: event } = await supabase
    .from("events")
    .select("id, slug, name, status, event_type, timezone, starts_on, ends_on, parent_registration_open, parent_registration_closes_at, parent_walk_ins_allowed")
    .eq("id", eventId)
    .maybeSingle();
  if (!event) missing();
  if (!hasParents(event.event_type)) redirect(`/dashboard/events/${eventId}`);
  return { supabase, event };
}

/** Parent registration's page and its Families page read the same things, so their counts agree. */
export async function loadParents(eventId: string) {
  const { supabase, event } = await loadParentEvent(eventId);
  const tz = event.timezone as string;
  // Practice check-ins from the day before don't count once the event starts.
  await supabase.rpc("clear_practice_parent_check_ins", { p_event: eventId });
  const [user, rows, emailRows, summary] = await Promise.all([
    requireUser(),
    supabase.from("parent_registrations").select(`id, parent_name, phone, children, created_at, ${ADULTS}`).eq("event_id", eventId).order("parent_name"),
    // Email addresses come only from this Host/Co-host function (never readable from the table).
    supabase.rpc("parent_registration_emails", { p_event: eventId }),
    // The report's numbers and state: live, final, or deleted (Hosts and Co-hosts).
    checkInSummary(supabase, eventId).catch(() => null),
  ]);
  if (!summary) missing();
  if (rows.error) {
    console.error("Reading the registered families failed", rows.error);
    throw new Error("Couldn't load the families");
  }
  if (emailRows.error) console.error("Reading families' email addresses failed", emailRows.error);
  const emails = new Map(((emailRows.data ?? []) as { registration_id: string; email: string }[]).map((e) => [e.registration_id, e.email]));
  const families: ListedFamily[] = (rows.data ?? [])
    .map((r) => ({
      id: r.id as string,
      adults: sortedAdults(r.adults).map((a) => ({
        id: a.id,
        name: a.full_name,
        firstName: a.first_name,
        lastName: a.last_name,
        sentToOffice: Boolean(a.sent_to_office_at),
        checkedIn: Boolean(a.checked_in_at),
      })),
      children: (r.children ?? []) as Child[],
      email: emails.get(r.id) ?? "",
      phone: r.phone ? formatPhone(r.phone) : null,
      registeredOn: utcToZonedDate(r.created_at, tz),
    }))
    // By the registering adult's last name, as the door looks people up.
    .sort((a, b) => sortName(a).localeCompare(sortName(b), "en", { sensitivity: "base" }));
  const today = utcToZonedDate(new Date().toISOString(), tz);
  const over = today > event.ends_on;
  const closesAt = event.parent_registration_closes_at as string | null;
  return {
    supabase,
    user,
    event,
    summary,
    families,
    today,
    over,
    isEventDay: today >= event.starts_on && !over,
    // The front-office mark can be set until check-in locks after the event's last day.
    canStop: summary.kept && !over,
    closed: parentRegistrationClosed(event),
    closesAt,
    deadlinePassed: Boolean(closesAt && new Date(closesAt) <= new Date()),
  };
}

const sortName = (f: ListedFamily) => `${f.adults[0]?.lastName ?? ""} ${f.adults[0]?.firstName ?? ""}`.trim();
