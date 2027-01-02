import "server-only";
import { sortStations } from "@/lib/contest-day";
import { filesFor, type EventFile } from "@/lib/event-files";
import { reportTo } from "@/lib/report-to";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDate, formatDateRange, formatTimeRange, utcToZonedDate, zoneName } from "@/lib/time";
import { signupIsOpen } from "@/lib/volunteer-signup";
import type { PublicStation } from "../e/[slug]/volunteer/signup-form";

// What the kiosk shows (issue 491): today's public event page and sign-up sheet, read with the server's key (the device
// may still hold an organizer's sign-in, which must not change what the public sees), for the event the run belongs to.

const EVENT_COLUMNS =
  "id, slug, name, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_name, venue_address, public_notes, volunteer_signup_open, volunteer_signup_opens_on, volunteer_signup_opens_at, uses_shifts, uses_items, shifts_signup_closed, items_signup_closed, organization_id";

type EventRow = {
  id: string;
  slug: string;
  name: string;
  status: string;
  event_type: string;
  timezone: string;
  starts_on: string;
  ends_on: string;
  window_start: string | null;
  window_end: string | null;
  venue_name: string | null;
  venue_address: string | null;
  public_notes: string | null;
  volunteer_signup_open: boolean;
  volunteer_signup_opens_on: string | null;
  volunteer_signup_opens_at: string | null;
  uses_shifts: boolean | null;
  uses_items: boolean | null;
  shifts_signup_closed: boolean | null;
  items_signup_closed: boolean | null;
  organization_id: string | null;
};

async function loadEventRow(eventId: string) {
  const { data } = await createAdminClient().from("events").select(EVENT_COLUMNS).eq("id", eventId).maybeSingle();
  // Canceled while a kiosk was running: it ends there.
  return data?.status === "canceled" ? null : (data as EventRow | null);
}

/** The parts still taking sign-ups (a part switched off or closed on its own doesn't count). */
function openParts(e: EventRow) {
  return {
    shifts: e.uses_shifts !== false && !e.shifts_signup_closed,
    items: e.uses_items === true && !e.items_signup_closed,
  };
}

/** Open (the sign-up runs), or closed (17): unpublished, switched off, waiting for its day, or every part closed. */
export async function kioskOpenState(eventId: string): Promise<"open" | "closed"> {
  const e = await loadEventRow(eventId);
  if (!e || e.event_type !== "volunteer" || !signupIsOpen(e)) return "closed";
  const parts = openParts(e);
  return parts.shifts || parts.items ? "open" : "closed";
}

export type KioskData = {
  event: { id: string; slug: string; name: string; endsOn: string; dayLine: string; place: string; notes: string | null; tz: string; zone: string };
  state: "open" | "closed" | "full";
  stations: PublicStation[];
  counts: { openSpots: number | null; itemsNeeded: number | null };
  files: EventFile[];
  /** The kiosk's own account name, for the welcome card. */
  orgName: string | null;
};

/** Everything the kiosk's screens need for one event, or null when the event is gone. */
export async function loadKiosk(eventId: string): Promise<KioskData | null> {
  const e = await loadEventRow(eventId);
  if (!e) return null;
  const admin = createAdminClient();
  const tz = e.timezone;
  const [{ data: stations }, { data: shifts }, { data: items }, { data: needRows }, { data: org }] = await Promise.all([
    // Every column: showing arrives with the 20270105000000 update.
    admin.from("stations").select("*").eq("event_id", e.id).order("sort_order").order("created_at"),
    admin.from("shifts").select("*").eq("event_id", e.id).gt("ends_at", new Date().toISOString()).order("starts_at"),
    admin.from("station_items").select("id, station_id, name, needed, claimed_count, host_note").eq("event_id", e.id).order("sort_order").order("created_at"),
    admin.rpc("shift_adult_needs", { p_event_id: e.id }),
    e.organization_id ? admin.from("organizations").select("name").eq("id", e.organization_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const adultsNeeded = new Map(((needRows ?? []) as { shift_id: string; adults_needed: number }[]).map((r) => [r.shift_id, r.adults_needed]));
  const multiDay = e.starts_on !== e.ends_on;
  const parts = openParts(e);
  // The same jobs, shifts, and items as today's sign-up sheet (src/app/e/[slug]/volunteer/page.tsx), only the parts
  // still taking sign-ups.
  const all: PublicStation[] = sortStations((stations ?? []).filter((st) => (st as { showing?: boolean }).showing !== false))
    .map((st) => ({
      id: st.id,
      name: st.name,
      location: reportTo(st, e.event_type)?.text ?? null,
      placeLabel: reportTo(st, e.event_type)?.label ?? null,
      instructions: st.instructions,
      adults_only: st.adults_only,
      minAdults: st.signup_kind !== "items" && !st.adults_only ? (st.min_adults ?? null) : null,
      shifts: (st.signup_kind === "items" || !parts.shifts ? [] : (shifts ?? []))
        .filter((s) => s.station_id === st.id)
        .map((s) => ({
          id: s.id,
          title: s.title,
          description: s.description,
          when: `${multiDay ? `${formatDate(utcToZonedDate(s.starts_at, tz), { year: undefined })} · ` : ""}${formatTimeRange(s.starts_at, s.ends_at, tz)}`,
          startsAt: s.starts_at,
          endsAt: s.ends_at,
          spotsLeft: s.max_capacity - s.registered_count,
          adultsOnly: st.adults_only || Boolean((s as { adults_only?: boolean }).adults_only),
          minAge: (s as { min_age?: number | null }).min_age ?? null,
          adultsNeeded: adultsNeeded.get(s.id) ?? 0,
        })),
      items: (!parts.items ? [] : (items ?? []))
        .filter((i) => i.station_id === st.id)
        .map((i) => ({ id: i.id, name: i.name, left: i.needed - i.claimed_count, needed: i.needed, note: (i as { host_note?: string | null }).host_note ?? null })),
    }))
    .filter((st) => st.shifts.length > 0 || st.items.length > 0);
  const openSpots = all.flatMap((st) => st.shifts).reduce((n, sh) => n + Math.max(sh.spotsLeft, 0), 0);
  const itemsNeeded = all.flatMap((st) => st.items).reduce((n, it) => n + Math.max(it.left, 0), 0);
  // Every shift full but items still open (17b): only that part shows.
  const pickable = all
    .map((st) => ({ ...st, shifts: openSpots > 0 ? st.shifts : [], items: itemsNeeded > 0 ? st.items : [] }))
    .filter((st) => st.shifts.length > 0 || st.items.length > 0);
  const open = e.event_type === "volunteer" && signupIsOpen(e) && (parts.shifts || parts.items) && all.length > 0;
  const state: KioskData["state"] = !open ? "closed" : openSpots + itemsNeeded === 0 ? "full" : "open";
  // "Maps & info": only files shared with Everyone (a shared device; never Volunteers' or the team's).
  const files = e.status === "published" ? await filesFor([e.id], ["public"], () => tz) : [];
  return {
    event: {
      id: e.id,
      slug: e.slug,
      endsOn: e.ends_on,
      name: e.name,
      dayLine:
        e.starts_on === e.ends_on && e.window_start && e.window_end
          ? `${formatDate(e.starts_on)} · ${formatTimeRange(e.window_start, e.window_end, tz)}`
          : formatDateRange(e.starts_on, e.ends_on),
      place: [e.venue_name, e.venue_address].filter(Boolean).join(" · "),
      notes: e.public_notes,
      tz,
      zone: zoneName(tz),
    },
    state,
    stations: pickable,
    counts: { openSpots: parts.shifts && openSpots > 0 ? openSpots : null, itemsNeeded: parts.items && itemsNeeded > 0 ? itemsNeeded : null },
    files,
    orgName: (org as { name?: string } | null)?.name ?? null,
  };
}
