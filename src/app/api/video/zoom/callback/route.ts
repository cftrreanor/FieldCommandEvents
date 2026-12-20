import { timingSafeEqual } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { getOrigin } from "@/lib/data";
import { callbackUrl, OAUTH_COOKIE, readOAuthCookie, saveConnection, zoomConnect } from "@/lib/video-accounts";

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
    return back("zoom-connected");
  } catch (e) {
    Sentry.captureException(e);
    return back("zoom-blocked");
  }
}
