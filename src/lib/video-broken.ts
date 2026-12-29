import "server-only";
import { brand } from "@/lib/brand";
import { getOrigin } from "@/lib/data";
import { emailLayout, sendEmail } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/server";
import { loadSystemEmail } from "@/lib/system-email-overrides";
import { systemEmail, systemEmailWords } from "@/lib/system-emails";
import type { VideoProvider } from "@/lib/video-accounts";

// The organizer's two emails about video links that need them (docs/design-specs/2026-12-20-video-links.md, slice 3):
// their account stopped letting us make meetings (decision V2, once, when it breaks), and a link still missing at the
// day-before reminders (decision V1). Both use the saved wording from /admin/emails, or the starting words.

export const PROVIDER_NAME: Record<VideoProvider, string> = { zoom: "Zoom", google: "Google Meet" };
const ACCOUNT_NAME: Record<VideoProvider, string> = { zoom: "Zoom", google: "Google" };

/** The saved wording, or the email's starting words, filled in. */
async function words(key: string, vars: Record<string, string>) {
  const email = systemEmail(key);
  if (!email) throw new Error(`No system email ${key}`);
  const saved = await loadSystemEmail(key);
  return systemEmailWords(email, saved ?? email.starting, { brand: brand.name, ...vars });
}

/** How many upcoming bookings in this person's events are waiting for a link from this account. */
export async function waitingForLinks(userId: string, provider: VideoProvider) {
  const { count } = await createAdminClient()
    .from("video_meetings")
    .select("id", { count: "exact", head: true })
    .eq("owner_user", userId)
    .eq("provider", provider)
    .not("booking_id", "is", null)
    .is("join_url", null)
    .gt("target_start", new Date().toISOString());
  return count ?? 0;
}

/** Once, when Zoom or Google stops letting us make this person's meetings. */
export async function emailConnectionBroken(userId: string, provider: VideoProvider) {
  const admin = createAdminClient();
  const { data: who } = await admin.from("profiles").select("email").eq("id", userId).maybeSingle();
  if (!who?.email) return false;
  const waiting = await waitingForLinks(userId, provider);
  const w = await words("organizer_video_broken", {
    provider: ACCOUNT_NAME[provider],
    waiting: waiting ? `${waiting === 1 ? "1 person who booked is" : `${waiting} people who booked are`} waiting for theirs.` : "",
  });
  const origin = await getOrigin();
  return sendEmail({
    to: who.email,
    subject: w.subject,
    ...emailLayout({
      heading: w.heading,
      paragraphs: w.paragraphs,
      button: { label: w.button || `Reconnect ${ACCOUNT_NAME[provider]}`, url: `${origin}/dashboard/account` },
      footer: `Sent by ${brand.name}.`,
    }),
  });
}

/** At the day-before reminders: these bookings still have no link (decision V1). */
export async function emailLinksMissing(opts: {
  to: string;
  provider: VideoProvider;
  /** "The Patel family (3:40 PM)" or "Sam Lee (3:40 PM) and Ana Diaz (4:00 PM)". */
  who: string;
  kind: string;
  eventName: string;
  meetingsUrl: string;
  eventId: string;
}) {
  const w = await words("organizer_video_link_missing", {
    provider: PROVIDER_NAME[opts.provider],
    who: opts.who,
    kind: opts.kind,
    event_name: opts.eventName,
  });
  return sendEmail({
    to: opts.to,
    subject: w.subject,
    eventId: opts.eventId,
    ...emailLayout({
      heading: w.heading,
      paragraphs: w.paragraphs,
      button: { label: w.button || "Open your Meetings page", url: opts.meetingsUrl },
      footer: `Sent by ${brand.name}.`,
    }),
  });
}
