import { type NextRequest } from "next/server";
import { buildIcs } from "@/lib/ics";
import { canceledAmong } from "@/lib/canceled-event";
import { createAdminClient } from "@/lib/supabase/server";
import { toItemIcsEvent } from "@/lib/item-invite";
import { loadCalendarEntries, loadItemInvite, toIcsEvent } from "@/lib/volunteer-emails";

// "Apple or Outlook" link: downloads one shift as a calendar file.
// The token is the signup's private manage token, so only the volunteer has it.
// An item sign-up's manage token downloads the all-day event for everything that person is bringing (II1): the same
// details their emailed invite holds, nothing more.
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new Response("Not found", { status: 404 });

  const { data } = await createAdminClient()
    .from("volunteer_assignments")
    .select("id")
    .eq("manage_token", token)
    .maybeSingle();
  // Everyone, emails or not: a parent's link to their child's shift (the child has no email of their own) works too.
  const [entry] = data ? await loadCalendarEntries([data.id], false, true) : [];
  if (!entry) return items(token, request.nextUrl.origin);

  if (entry.event_id && (await canceledAmong([entry.event_id])).size) return new Response(`${entry.event_name} is canceled.`, { status: 410 });
  // PUBLISH: a plain "add this event". The same UID as the emailed invite means
  // calendars treat it as the same event rather than a duplicate.
  const ics = buildIcs("PUBLISH", toIcsEvent(entry, request.nextUrl.origin));
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="volunteer-shift.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}

/** What someone is bringing, from one of their item sign-ups' manage token. */
async function items(token: string, origin: string) {
  const { data } = await createAdminClient().from("item_signups").select("volunteer_id, event_id").eq("manage_token", token).maybeSingle();
  if (!data) return new Response("This shift is no longer on the schedule.", { status: 404 });
  const off = (await canceledAmong([data.event_id as string])).get(data.event_id as string);
  if (off) return new Response(`${off} is canceled.`, { status: 410 });
  const inv = await loadItemInvite(data.volunteer_id as string, origin, true);
  if (!inv?.items.length) return new Response("This sign-up is no longer on the list.", { status: 404 });
  // PUBLISH, with the emailed invite's UID, so calendars treat it as the same event.
  const ics = buildIcs("PUBLISH", { ...toItemIcsEvent(inv), attendee: undefined });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="what-to-bring.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
