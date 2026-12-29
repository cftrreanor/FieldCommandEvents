import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { isPlacesConfigured } from "@/lib/places";
import { readyProviders, type VideoProvider } from "@/lib/video-accounts";
import { saveMeetingPlace } from "../actions";
import { ConferencePlaceForm } from "../conference-steps";
import { lastRoomFrom, loadMeetingSetup } from "../load";
import { ConferenceStepPage } from "../step-page";

export const metadata: Metadata = { title: "Where you'll meet" };

/**
 * Setup step 3: in person (the place and room), video (one link), phone calls, or any mix. Conferences and meetings
 * (specs 2026-12-08 and 2026-12-10): the same step page before and after publishing. Once published, or with people
 * booked, it saves all or nothing with Save, and emails nobody, as before (issue 418).
 */
export default async function MeetingPlaceStep({ params, searchParams }: PageProps<"/dashboard/events/[eventId]/conferences/place">) {
  const { eventId } = await params;
  const { video: videoResult } = (await searchParams) as { video?: string };
  const s = await loadMeetingSetup(eventId);
  // Zoom and Google, for organizers who can connect them (the tester switch: lib/video-accounts).
  const user = await requireUser();
  const providers = readyProviders(user.email);
  const [{ data: mine }, { data: me }] = providers.length
    ? await Promise.all([s.supabase.rpc("my_video_connections"), s.supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle()])
    : [{ data: null }, { data: null }];
  const connected: Partial<Record<VideoProvider, string>> = {};
  for (const c of (mine ?? []) as { provider: VideoProvider; account_email: string | null; status: string }[]) {
    if (c.status === "connected") connected[c.provider] = c.account_email ?? "";
  }
  const live = s.published || s.booked > 0;
  const last = s.settings.room ? null : await lastRoomFrom(s.supabase, s.event.organization_id, eventId);
  return (
    <ConferenceStepPage eventId={eventId} title="Where you'll meet" back={s.published ? { href: `/dashboard/events/${eventId}`, label: s.event.name } : undefined}>
      <ConferencePlaceForm
        action={saveMeetingPlace.bind(null, eventId)}
        initial={s.settings}
        hours={s.hours}
        venue={{ name: s.event.venue_name, address: s.event.venue_address, placeId: s.event.venue_place_id, lat: s.event.venue_lat, lng: s.event.venue_lng }}
        venueSearchEnabled={isPlacesConfigured}
        timezone={s.tz}
        lastRoom={last?.room ?? null}
        lastRoomFrom={last?.from ?? null}
        saved={!s.placeTodo}
        // People with an upcoming booking: who a change of place would reach (spec 2026-12-10, M3 interpretations).
        booked={live ? s.upcoming : 0}
        meetingsHref={`${s.base}/meetings`}
        kind={s.meeting ? "meeting" : "conference"}
        videoAccounts={
          providers.length
            ? {
                providers,
                connected,
                ownerElsewhere: Boolean(s.videoConnected && s.settings.video_owner && s.settings.video_owner !== user.id),
                returnTo: `${s.base}/place`,
                blocked: videoResult === "zoom-blocked" || videoResult === "google-blocked",
                name: me?.full_name?.trim() || "you",
              }
            : undefined
        }
        draft={
          live
            ? undefined
            : {
                next: s.weekly ? { href: `${s.base}/options`, label: "More options" } : { href: `/dashboard/events/${eventId}#publish`, label: "Publish" },
              }
        }
      />
    </ConferenceStepPage>
  );
}
