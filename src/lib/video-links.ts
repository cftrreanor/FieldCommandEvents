import "server-only";
import { pause, sendEmail } from "@/lib/email";
import { bookingEmail, bookingLink, withCallPhone, type Booking } from "@/lib/conference-bookings";
import { getOrigin } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/server";
import { loadConference } from "@/app/e/[slug]/book/data";
import { ownLinksFor, type OwnLink } from "@/lib/video-own-links";

export { ownLinksFor, type OwnLink };

// Each family's own video link (docs/design-specs/2026-12-20-video-links.md, slice 2): read for the booking page,
// emails, and invites; owed when the confirmation went out before Zoom answered; and sent in a "Your meeting link"
// email once it's made.

/** One booking with its own link attached, when it has one. */
export async function withOwnLink<T extends Booking>(b: T): Promise<T> {
  const own = (await ownLinksFor([b.id])).get(b.id);
  return own ? { ...b, own_link: own } : b;
}

/**
 * The confirmation is about to go out. If the link isn't made yet, the family is owed a follow-up email with it; in
 * one statement, so a link made a moment later is either in the confirmation or followed up, never neither.
 * Returns the link when it is ready.
 */
export async function owedOrReady(bookingId: string): Promise<OwnLink | null> {
  const admin = createAdminClient();
  const { data: owed, error } = await admin
    .from("video_meetings")
    .update({ link_owed: true, updated_at: new Date().toISOString() })
    .eq("booking_id", bookingId)
    .is("join_url", null)
    .select("id");
  if (error) return null;
  if (owed?.length) return { link: null, passcode: null };
  return (await ownLinksFor([bookingId])).get(bookingId) ?? null;
}

/**
 * The family's "Your meeting link" email, once, after a confirmation that said the link was on its way. Claimed in one
 * statement so it goes once; let go again if it couldn't be sent, so the next pass retries. Its calendar invite is a
 * new version, so calendars take the link.
 */
export async function sendOwedLink(videoMeetingId: string) {
  const admin = createAdminClient();
  const { data: row, error: readError } = await admin
    .from("video_meetings")
    .select("booking_id, join_url, passcode")
    .eq("id", videoMeetingId)
    .eq("link_owed", true)
    .is("link_emailed_at", null)
    .not("join_url", "is", null)
    .maybeSingle();
  if (readError) throw new Error(`Reading the owed link failed: ${readError.message}`);
  if (!row?.booking_id) return;
  const { data } = await withCallPhone((columns) =>
    admin.from("conference_bookings").select(`${columns}, event_id, access_token`).eq("id", row.booking_id).maybeSingle(),
  );
  const booking = data as (Booking & { event_id: string; access_token: string }) | null;
  if (!booking) return;
  const conf = await loadConference({ id: booking.event_id });
  if (!conf) throw new Error("The conference for an owed link couldn't be read");
  const { data: claimed, error } = await admin
    .from("video_meetings")
    .update({ link_emailed_at: new Date().toISOString() })
    .eq("id", videoMeetingId)
    .is("link_emailed_at", null)
    .select("id");
  if (error) throw new Error(`Claiming the link email failed: ${error.message}`);
  if (!claimed?.length) return;
  // A new version of the invite: calendars ignore one with the same number as the confirmation's.
  const sequence = booking.calendar_sequence + 1;
  const { error: seqError } = await admin.from("conference_bookings").update({ calendar_sequence: sequence }).eq("id", booking.id);
  if (seqError) console.error("Bumping the calendar version failed", seqError);
  const link = bookingLink(await getOrigin(), conf.event.slug, booking.access_token);
  const b = { ...booking, calendar_sequence: seqError ? booking.calendar_sequence : sequence, own_link: { link: row.join_url, passcode: row.passcode } };
  let sent = 0;
  for (const [i, p] of b.parents.entries()) {
    if (i) await pause();
    const message = await bookingEmail("link", b, conf.event, conf.settings, conf.teacher, link, p);
    if (await sendEmail({ to: p.email, ...message, eventId: conf.event.id })) sent++;
  }
  if (!sent) {
    await admin.from("video_meetings").update({ link_emailed_at: null }).eq("id", videoMeetingId);
    throw new Error("The link email couldn't be sent");
  }
}
