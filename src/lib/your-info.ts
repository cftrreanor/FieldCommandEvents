import "server-only";
import { loadNotifyRecipients } from "@/lib/notify-recipients";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";
import { eventView, roleForEvent, type EventFacts, type EventView, type InfoRole } from "@/lib/your-info-words";

// "How we handle your info" for one event (design review 2026-12-18-your-info-by-event): the facts its answers come
// from. Published events only: a draft's name and day are never shown.

export type EventInfo = EventView & {
  event: string;
  slug: string;
  role: InfoRole;
  /** "Oak Hill PTO · Fri, Feb 12, 2027". */
  byline: string;
};

export const isSlug = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{1,100}$/.test(v);

export async function loadEventInfo(slug: string, asRole?: InfoRole | null): Promise<EventInfo | null> {
  if (!isSlug(slug)) return null;
  const admin = createAdminClient();
  const { data: e } = await admin
    .from("events")
    .select("id, name, slug, status, event_type, starts_on, ends_on, created_by, organizations(name, plan_tiers(volunteer_history))")
    .eq("slug", slug)
    .maybeSingle();
  if (!e || e.status !== "published") return null;
  const org = e.organizations as { name?: string | null; plan_tiers?: { volunteer_history?: boolean } | null } | null;
  const group = org?.name?.trim() || null;
  const kind = String(e.event_type);
  const role = roleForEvent(kind, asRole);
  if (!role) return null;
  const organizer = group ?? e.name;
  let facts: EventFacts;
  if (role === "visit") {
    facts = { role, organizer, startsOn: e.starts_on, endsOn: e.ends_on };
  } else if (role === "booking") {
    const [{ data: settings }, { data: teacher }, notify] = await Promise.all([
      admin.from("conference_settings").select("schedule").eq("event_id", e.id).maybeSingle(),
      e.created_by ? admin.from("profiles").select("full_name").eq("id", e.created_by).maybeSingle() : Promise.resolve({ data: null }),
      loadNotifyRecipients(e.id),
    ]);
    const meeting = kind === "meeting";
    facts = {
      role,
      organizer: group,
      teacher: teacher?.full_name?.trim() || (meeting ? "Your organizer" : "Your teacher"),
      shared: Boolean(notify.get("bookings")?.extraEmails.length),
      conference: !meeting,
      weekly: settings?.schedule === "weekly",
      endsOn: e.ends_on,
    };
  } else if (role === "band") {
    facts = { role, organizer, lastDay: e.ends_on, word: kind === "group_event" ? "festival" : "contest" };
  } else {
    const [{ data: stations }, { count: shifts }, { count: items }, notify] = await Promise.all([
      admin.from("stations").select("adults_only, signup_kind").eq("event_id", e.id),
      admin.from("shifts").select("id", { count: "exact", head: true }).eq("event_id", e.id),
      admin.from("station_items").select("id", { count: "exact", head: true }).eq("event_id", e.id),
      loadNotifyRecipients(e.id),
    ]);
    const hasShifts = (shifts ?? 0) > 0;
    facts = {
      role: "signup",
      organizer,
      lastDay: e.ends_on,
      keepsHistory: org?.plan_tiers?.volunteer_history === true && hasShifts,
      hasShifts,
      hasItems: (items ?? 0) > 0,
      // Under-18s sign up for shifts, on jobs that aren't adults-only (not item lists).
      minors: (stations ?? []).some((s) => s.signup_kind !== "items" && s.adults_only === false),
      dailyList: Boolean(notify.get("volunteer_digest")?.extraEmails.length),
    };
  }
  const day = formatDate(e.starts_on, {});
  return { ...eventView(facts), event: e.name, slug: e.slug, role, byline: group ? `${group} · ${day}` : day };
}
