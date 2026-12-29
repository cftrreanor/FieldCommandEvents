import "server-only";
import { providerReady } from "@/lib/video-accounts";

// What the public website says about a meeting for each booking (video links, slice 5): only the providers Zoom or
// Google have approved (ZOOM_APPROVED / GOOGLE_APPROVED), so no page promises what only testers can use.
// Wording: docs/design-reviews/2026-12-21-video-links-website-copy.md.

export type LiveVideo = {
  /** "Zoom", "Google", or "Zoom or Google": the account they connect. */
  account: string;
  /** "Zoom", "Google Meet", or "Zoom or Google Meet": the meeting they get. */
  video: string;
  /** Google Meet is offered: its meetings are already in the organizer's Google Calendar. */
  google: boolean;
};

export function liveVideo(): LiveVideo | null {
  const zoom = providerReady("zoom") && process.env.ZOOM_APPROVED === "true";
  const google = providerReady("google") && process.env.GOOGLE_APPROVED === "true";
  if (zoom && google) return { account: "Zoom or Google", video: "Zoom or Google Meet", google };
  if (zoom) return { account: "Zoom", video: "Zoom", google };
  if (google) return { account: "Google", video: "Google Meet", google };
  return null;
}
