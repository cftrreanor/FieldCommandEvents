import "server-only";
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { openToken, sealToken } from "@/lib/video-crypto";
import type { ConferenceSettings } from "@/lib/conferences";

// Organizers' Zoom and Google accounts (docs/design-specs/2026-12-20-video-links.md). Slice 1: Zoom's connect,
// callback, and disconnect; slice 4: Google's. Each provider is off until its keys are set in Vercel, and then only Zoom's or Google's
// test accounts can connect until the app is approved (decision K5).

export type VideoProvider = "zoom" | "google";

export const PROVIDER_NAME: Record<VideoProvider, string> = { zoom: "Zoom", google: "Google" };

/** The cookie that carries the sign-in's one-time state and where to come back to. */
export const OAUTH_COOKIE = "video_oauth";

export function providerReady(provider: VideoProvider): boolean {
  if (!process.env.VIDEO_TOKEN_KEY) return false;
  if (provider === "zoom") return Boolean(process.env.ZOOM_CLIENT_ID && process.env.ZOOM_CLIENT_SECRET);
  return Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET);
}

/**
 * Until Zoom or Google approves the app, only its testers can connect (anyone else would be turned away at their
 * sign-in), so only they see it: ZOOM_TESTERS / GOOGLE_TESTERS list their emails, comma-separated. Set ZOOM_APPROVED
 * or GOOGLE_APPROVED to "true" once approved, and everyone sees it.
 */
export function providerOpenFor(provider: VideoProvider, email: string | null | undefined): boolean {
  if (!providerReady(provider)) return false;
  const P = provider.toUpperCase();
  if (process.env[`${P}_APPROVED`] === "true") return true;
  const testers = (process.env[`${P}_TESTERS`] ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return Boolean(email && testers.includes(email.toLowerCase()));
}

/** The providers this person can connect, in the order they're shown. */
export function readyProviders(email: string | null | undefined): VideoProvider[] {
  return (["zoom", "google"] as const).filter((p) => providerOpenFor(p, email));
}

export function callbackUrl(origin: string, provider: VideoProvider) {
  return `${origin}/api/video/${provider}/callback`;
}

/** Only our own dashboard pages, so the sign-in can't be used to send someone elsewhere. */
export function safeReturnPath(raw: string | null | undefined): string {
  return raw && /^\/dashboard(\/[\w\-/]*)?(\?[\w\-=&%.]*)?$/.test(raw) ? raw : "/dashboard/account";
}

export function newOAuthState(provider: VideoProvider, returnTo: string) {
  const state = randomBytes(24).toString("base64url");
  return { state, cookie: JSON.stringify({ state, provider, returnTo: safeReturnPath(returnTo) }) };
}

export function readOAuthCookie(raw: string | undefined): { state: string; provider: VideoProvider; returnTo: string } | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { state?: unknown; provider?: unknown; returnTo?: unknown };
    if (typeof v.state !== "string" || (v.provider !== "zoom" && v.provider !== "google")) return null;
    return { state: v.state, provider: v.provider, returnTo: safeReturnPath(typeof v.returnTo === "string" ? v.returnTo : null) };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Zoom
// ---------------------------------------------------------------------------------------------------------------

function zoomBasic() {
  return `Basic ${Buffer.from(`${process.env.ZOOM_CLIENT_ID}:${process.env.ZOOM_CLIENT_SECRET}`).toString("base64")}`;
}

export function zoomAuthorizeUrl(redirectUri: string, state: string) {
  const u = new URL("https://zoom.us/oauth/authorize");
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", process.env.ZOOM_CLIENT_ID ?? "");
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("state", state);
  return u.toString();
}

/** Trades the sign-in's code for Zoom's keys, then reads who signed in. */
export async function zoomConnect(code: string, redirectUri: string) {
  const res = await fetch("https://zoom.us/oauth/token", {
    method: "POST",
    headers: { Authorization: zoomBasic(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Zoom token exchange failed: ${res.status}`);
  const tokens = (await res.json()) as { access_token?: string; refresh_token?: string };
  if (!tokens.access_token || !tokens.refresh_token) throw new Error("Zoom token exchange returned no keys");
  const me = await fetch("https://api.zoom.us/v2/users/me", { headers: { Authorization: `Bearer ${tokens.access_token}` }, cache: "no-store" });
  if (!me.ok) throw new Error(`Zoom users/me failed: ${me.status}`);
  const user = (await me.json()) as { id?: string; email?: string };
  return { refreshToken: tokens.refresh_token, accountEmail: user.email ?? null, providerUserId: user.id ?? null };
}

/** Tells Zoom to forget our key. Best effort: the connection is removed on our side either way. */
async function zoomRevoke(refreshToken: string) {
  const res = await fetch("https://zoom.us/oauth/revoke", {
    method: "POST",
    headers: { Authorization: zoomBasic(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: refreshToken }),
    cache: "no-store",
  });
  if (!res.ok) console.warn("Zoom revoke failed", { status: res.status });
}

// ---------------------------------------------------------------------------------------------------------------
// Google (slice 4): a Calendar event with no guests carries each booking's Meet link
// ---------------------------------------------------------------------------------------------------------------

/** Who signed in (openid, email) and their calendar's events, nothing else: not their other calendars or mail. */
export const GOOGLE_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.events"];

export function googleAuthorizeUrl(redirectUri: string, state: string) {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", process.env.GOOGLE_OAUTH_CLIENT_ID ?? "");
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("scope", GOOGLE_SCOPES.join(" "));
  // A refresh key, asked for every time, so a reconnect always gets one.
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent");
  u.searchParams.set("state", state);
  return u.toString();
}

/** Google let the person sign in but untick the calendar: without it we can't make meetings. */
export class GoogleCalendarNotAllowed extends Error {}

/** Trades the sign-in's code for Google's keys, then reads who signed in. */
export async function googleConnect(code: string, redirectUri: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Google token exchange failed: ${res.status}`);
  const tokens = (await res.json()) as { access_token?: string; refresh_token?: string; scope?: string };
  if (!tokens.access_token || !tokens.refresh_token) throw new Error("Google token exchange returned no keys");
  if (!(tokens.scope ?? "").split(" ").includes("https://www.googleapis.com/auth/calendar.events")) {
    await googleRevoke(tokens.refresh_token);
    throw new GoogleCalendarNotAllowed("Calendar access wasn't allowed");
  }
  const me = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${tokens.access_token}` }, cache: "no-store" });
  if (!me.ok) throw new Error(`Google userinfo failed: ${me.status}`);
  const user = (await me.json()) as { sub?: string; email?: string };
  return { refreshToken: tokens.refresh_token, accountEmail: user.email ?? null, providerUserId: user.sub ?? null };
}

/** Tells Google to forget our key (and every key from that grant). Best effort. */
async function googleRevoke(token: string) {
  const res = await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
    cache: "no-store",
  });
  if (!res.ok) console.warn("Google revoke failed", { status: res.status });
}

// ---------------------------------------------------------------------------------------------------------------
// Saving and removing
// ---------------------------------------------------------------------------------------------------------------

/** Saves (or replaces) the organizer's connection, sealed. Only server code holds the key. */
export async function saveConnection(
  userId: string,
  provider: VideoProvider,
  c: { refreshToken: string; accountEmail: string | null; providerUserId: string | null },
) {
  const admin = createAdminClient();
  const { error } = await admin.from("video_connections").upsert(
    {
      user_id: userId,
      provider,
      account_email: c.accountEmail,
      provider_user_id: c.providerUserId,
      refresh_token_enc: sealToken(c.refreshToken),
      status: "connected",
      broken_at: null,
      connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,provider" },
  );
  if (error) throw new Error(`Saving the video connection failed: ${error.message}`);
  // Reconnected: the links that were waiting on this account are tried again now, not on their slow retry clock.
  const { error: retryError } = await admin
    .from("video_meetings")
    .update({ state: "needed", tries: 0, next_try_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("owner_user", userId)
    .eq("provider", provider)
    .not("booking_id", "is", null)
    .is("join_url", null)
    .in("state", ["needed", "failed"]);
  if (retryError) console.error("Retrying the waiting video links failed", retryError);
}

/** Tells the provider to forget our key, then removes it here. */
export async function revokeStoredKey(userId: string, provider: VideoProvider) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("video_connections")
    .select("refresh_token_enc")
    .eq("user_id", userId)
    .eq("provider", provider)
    .maybeSingle();
  if (error) throw new Error(`Reading the video connection failed: ${error.message}`);
  if (!data) return;
  try {
    if (provider === "zoom") await zoomRevoke(openToken(data.refresh_token_enc));
    else await googleRevoke(openToken(data.refresh_token_enc));
  } catch (e) {
    console.warn("Revoking the stored key failed", { provider, message: e instanceof Error ? e.message : String(e) });
  }
}

/** Zoom said the organizer removed our app: forget their key. */
export async function forgetZoomUser(providerUserId: string) {
  const admin = createAdminClient();
  const { error } = await admin.from("video_connections").delete().eq("provider", "zoom").eq("provider_user_id", providerUserId);
  if (error) throw new Error(`Removing the Zoom connection failed: ${error.message}`);
}

/** The account an event's meetings are made in is still connected (Where you'll meet, Publish, the setup steps). */
export async function videoOwnerConnected(s: Pick<ConferenceSettings, "video_join" | "video_owner"> | null): Promise<boolean> {
  if (!s || (s.video_join !== "zoom" && s.video_join !== "google") || !s.video_owner) return false;
  const { data, error } = await createAdminClient()
    .from("video_connections")
    .select("status")
    .eq("user_id", s.video_owner)
    .eq("provider", s.video_join)
    .maybeSingle();
  return !error && data?.status === "connected";
}
