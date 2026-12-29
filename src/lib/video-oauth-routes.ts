import "server-only";
import { timingSafeEqual } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { getOrigin } from "@/lib/data";
import { loadConferenceSettings } from "@/lib/conference-settings";
import { createClient } from "@/lib/supabase/server";
import {
  callbackUrl,
  googleAuthorizeUrl,
  googleConnect,
  newOAuthState,
  OAUTH_COOKIE,
  providerOpenFor,
  readOAuthCookie,
  safeReturnPath,
  saveConnection,
  videoOwnerConnected,
  zoomAuthorizeUrl,
  zoomConnect,
  type VideoProvider,
} from "@/lib/video-accounts";

// The Connect and callback routes for Zoom and Google (docs/design-specs/2026-12-20-video-links.md, slices 1 and 4):
// /api/video/<provider>/connect and /api/video/<provider>/callback each call these with their provider.

const authorizeUrl = (p: VideoProvider, redirectUri: string, state: string) =>
  p === "zoom" ? zoomAuthorizeUrl(redirectUri, state) : googleAuthorizeUrl(redirectUri, state);
const connect = (p: VideoProvider, code: string, redirectUri: string) => (p === "zoom" ? zoomConnect(code, redirectUri) : googleConnect(code, redirectUri));

/**
 * "Connect": sends the organizer to the provider's own sign-in, with a one-time state kept in a short-lived cookie so
 * the answer can only come back to the person who asked.
 */
export async function connectRoute(provider: VideoProvider, request: NextRequest) {
  const origin = await getOrigin();
  const returnTo = safeReturnPath(request.nextUrl.searchParams.get("return"));
  const user = await getUser();
  // Not signed in (say, from "Add" in Zoom's App Marketplace): sign in, then start again from here.
  if (!user) {
    const login = new URL("/login", origin);
    login.searchParams.set("next", `/api/video/${provider}/connect?return=${encodeURIComponent(returnTo)}`);
    return NextResponse.redirect(login);
  }
  if (!providerOpenFor(provider, user.email)) return NextResponse.redirect(new URL(returnTo, origin));
  const { state, cookie } = newOAuthState(provider, returnTo);
  const res = NextResponse.redirect(authorizeUrl(provider, callbackUrl(origin, provider), state));
  res.cookies.set(OAUTH_COOKIE, cookie, { httpOnly: true, secure: origin.startsWith("https:"), sameSite: "lax", path: "/api/video", maxAge: 600 });
  return res;
}

/**
 * The provider sends the organizer back here after its sign-in. We check the one-time state, trade the code for its
 * keys, save them sealed, and return the organizer to the page they came from with ?video=<provider>-connected, or
 * ?video=<provider>-blocked when the provider said no (a school may need to approve the app first: screen 3).
 */
export async function callbackRoute(provider: VideoProvider, request: NextRequest) {
  const origin = await getOrigin();
  const saved = readOAuthCookie(request.cookies.get(OAUTH_COOKIE)?.value);
  const back = (result: string) => {
    const url = new URL(saved?.returnTo ?? "/dashboard/account", origin);
    url.searchParams.set("video", result);
    const res = NextResponse.redirect(url);
    res.cookies.set(OAUTH_COOKIE, "", { path: "/api/video", maxAge: 0 });
    return res;
  };
  // Started from the provider's side ("Add" in Zoom's App Marketplace): there's no state of ours to check, so the
  // code isn't trusted. Start our own Connect instead (signing in first if needed); the provider already said yes,
  // so it comes straight back here with a state we can check.
  if (!saved) return NextResponse.redirect(new URL(`/api/video/${provider}/connect?return=/dashboard/account`, origin));
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin));
  const params = request.nextUrl.searchParams;
  const state = params.get("state") ?? "";
  const code = params.get("code");
  const sameState =
    saved.provider === provider && state.length === saved.state.length && timingSafeEqual(Buffer.from(state), Buffer.from(saved.state));
  if (!sameState || !code) return back(`${provider}-blocked`);
  try {
    const connection = await connect(provider, code, callbackUrl(origin, provider));
    await saveConnection(user.id, provider, connection);
    await pointEventAtAccount(provider, saved.returnTo);
    return back(`${provider}-connected`);
  } catch (e) {
    Sentry.captureException(e);
    return back(`${provider}-blocked`);
  }
}

/**
 * Connected from an event's Where you'll meet with this provider chosen: that event's meetings are made in this account
 * now, unless someone else's still-connected account already makes them (use_my_video_account checks it's theirs).
 */
async function pointEventAtAccount(provider: VideoProvider, returnTo: string) {
  const m = /^\/dashboard\/events\/([0-9a-f-]{36})\/conferences\/place/.exec(returnTo);
  if (!m) return;
  const supabase = await createClient();
  const { settings } = await loadConferenceSettings(supabase, m[1]);
  if (settings.video_join !== provider || (await videoOwnerConnected(settings))) return;
  const { error } = await supabase.rpc("use_my_video_account", { ev: m[1], p_provider: provider });
  if (error) console.warn("use_my_video_account after connecting failed", { code: error.code });
}
