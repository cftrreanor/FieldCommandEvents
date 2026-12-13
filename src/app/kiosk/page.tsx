import type { Metadata } from "next";
import { EventHeading } from "@/components/event-brand";
import { brandThemeCss } from "@/lib/brand-color";
import { eventLogoUrl, loadEventBrand } from "@/lib/event-brand";
import { deviceRun } from "@/lib/kiosk";
import { createAdminClient } from "@/lib/supabase/server";
import { KioskApp, KioskEnded } from "./kiosk-app";
import { kioskSignUp } from "./actions";
import { loadKiosk } from "./load";

// The volunteer sign-up kiosk (issue 491; docs/design-specs/2026-12-13-volunteer-kiosk.md): one route for every event,
// the device's httpOnly run cookie says which run, and so which event. No address leads anywhere else.

export const metadata: Metadata = { title: "Volunteer sign-up", robots: { index: false, follow: false } };

/** Whether this event's account keeps a 2-year volunteer history (for the review's "how long details are kept"). */
async function keepsVolunteerHistory(eventId: string) {
  const { data } = await createAdminClient().from("events").select("organizations(plan_tiers(volunteer_history))").eq("id", eventId).maybeSingle();
  const org = data?.organizations as { plan_tiers?: { volunteer_history?: boolean } | null } | null | undefined;
  return org?.plan_tiers?.volunteer_history === true;
}

export default async function KioskPage() {
  const run = await deviceRun();
  // No kiosk on this device, or it has ended (03c).
  if (!run || run.ended) return <KioskEnded />;
  const data = await loadKiosk(run.eventId);
  if (!data) return <KioskEnded />;
  const { event } = data;
  const [brand, keepsHistory] = await Promise.all([loadEventBrand(event.slug), keepsVolunteerHistory(event.id)]);
  const band = !!brand.color;
  // Branding as on today's public pages: with the account's logo, it sits beside ours in the header, in place of the
  // group's name block. The organizer can leave the logo and name off when starting (02).
  const logo = run.showBrand ? eventLogoUrl(event.slug, brand.logoPath) : null;
  const group = run.showBrand && !logo && data.orgName ? data.orgName : null;
  const heading = (
    <EventHeading band={band} title={event.name}>
      <p className="mt-2 text-muted">{event.dayLine}</p>
      {event.place && <p className="mt-1 text-muted">{event.place}</p>}
      {event.notes && <p className="mt-3 whitespace-pre-line">{event.notes}</p>}
    </EventHeading>
  );
  const short = (
    <EventHeading band={band} eyebrow={data.counts.openSpots == null ? "Sign-up" : "Volunteer sign-up"} title={event.name} compact>
      <p className="mt-1 text-muted">{event.dayLine}</p>
    </EventHeading>
  );
  const app = (
    <KioskApp
      // A refreshed page (new open spots) keeps the person's place: only the data changes.
      data={data}
      band={band}
      logo={logo}
      group={group}
      heading={heading}
      short={short}
      keepsHistory={keepsHistory}
      action={kioskSignUp}
      pin={{ off: run.pinOff, lockedUntil: run.lockedUntil }}
    />
  );
  return brand.color ? (
    <div className="event-brand contents">
      <style>{brandThemeCss(".event-brand", brand.color)}</style>
      {app}
    </div>
  ) : (
    app
  );
}
