import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { getOrigin } from "@/lib/data";
import { callbackUrl, newOAuthState, OAUTH_COOKIE, providerOpenFor, safeReturnPath, zoomAuthorizeUrl } from "@/lib/video-accounts";

// "Connect Zoom": sends the organizer to Zoom's own sign-in, with a one-time state kept in a short-lived cookie so the
// answer can only come back to the person who asked (docs/design-specs/2026-12-20-video-links.md, slice 1).
export async function GET(request: NextRequest) {
  const origin = await getOrigin();
  const returnTo = safeReturnPath(request.nextUrl.searchParams.get("return"));
  const user = await getUser();
  // Not signed in (say, from "Add" in Zoom's App Marketplace): sign in, then start again from here.
  if (!user) {
    const login = new URL("/login", origin);
    login.searchParams.set("next", `/api/video/zoom/connect?return=${encodeURIComponent(returnTo)}`);
    return NextResponse.redirect(login);
  }
  if (!providerOpenFor("zoom", user.email)) return NextResponse.redirect(new URL(returnTo, origin));
  const { state, cookie } = newOAuthState("zoom", returnTo);
  const res = NextResponse.redirect(zoomAuthorizeUrl(callbackUrl(origin, "zoom"), state));
  res.cookies.set(OAUTH_COOKIE, cookie, { httpOnly: true, secure: origin.startsWith("https:"), sameSite: "lax", path: "/api/video", maxAge: 600 });
  return res;
}
