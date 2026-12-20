import { timingSafeEqual } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { getOrigin } from "@/lib/data";
import { loadConferenceSettings } from "@/lib/conference-settings";
import { createClient } from "@/lib/supabase/server";
import { callbackUrl, OAUTH_COOKIE, readOAuthCookie, saveConnection, videoOwnerConnected, zoomConnect } from "@/lib/video-accounts";

// Zoom sends the organizer back here after its sign-in. We check the one-time state, trade the code for Zoom's keys,
// save them sealed, and return the organizer to the page they came from with ?video=zoom-connected, or
// ?video=zoom-blocked when Zoom said no (a school may need to approve the app first: screen 3).
export async function GET(request: NextRequest) {
  const origin = await getOrigin();
  const saved = readOAuthCookie(request.cookies.get(OAUTH_COOKIE)?.value);
  const back = (result: string) => {
    const url = new URL(saved?.returnTo ?? "/dashboard/account", origin);
    url.searchParams.set("video", result);
    const res = NextResponse.redirect(url);
    res.cookies.set(OAUTH_COOKIE, "", { path: "/api/video", maxAge: 0 });
    return res;
  };
  // Started from Zoom's side ("Add" in Zoom's App Marketplace): there's no state of ours to check, so the code isn't
  // trusted. Start our own Connect instead (signing in first if needed); Zoom already said yes, so it comes straight
  // back here with a state we can check.
  if (!saved) return NextResponse.redirect(new URL("/api/video/zoom/connect?return=/dashboard/account", origin));
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin));
  const params = request.nextUrl.searchParams;
  const state = params.get("state") ?? "";
  const code = params.get("code");
  const sameState =
    saved?.provider === "zoom" && state.length === saved.state.length && timingSafeEqual(Buffer.from(state), Buffer.from(saved.state));
  if (!sameState || !code) return back("zoom-blocked");
  try {
    const connection = await zoomConnect(code, callbackUrl(origin, "zoom"));
    await saveConnection(user.id, "zoom", connection);
    await pointEventAtAccount(saved?.returnTo ?? "");
    return back("zoom-connected");
  } catch (e) {
    Sentry.captureException(e);
    return back("zoom-blocked");
  }
}

/**
 * Connected from an event's Where you'll meet with Zoom chosen: that event's meetings are made in this account now,
 * unless someone else's still-connected account already makes them (use_my_video_account checks it's theirs to set).
 */
async function pointEventAtAccount(returnTo: string) {
  const m = /^\/dashboard\/events\/([0-9a-f-]{36})\/conferences\/place/.exec(returnTo);
  if (!m) return;
  const supabase = await createClient();
  const { settings } = await loadConferenceSettings(supabase, m[1]);
  if (settings.video_join !== "zoom" || (await videoOwnerConnected(settings))) return;
  const { error } = await supabase.rpc("use_my_video_account", { ev: m[1], p_provider: "zoom" });
  if (error) console.warn("use_my_video_account after connecting failed", { code: error.code });
}
