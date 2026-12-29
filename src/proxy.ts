import { NextResponse, type NextRequest } from "next/server";
import { KIOSK_COOKIE, kioskLocks } from "@/lib/kiosk-rules";
import { QA_COOKIE, isQa, qaOpenPath, reviewerFromCookie } from "@/lib/qa";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // The QA site is for reviewers only (src/lib/qa.ts): everyone else gets the
  // passcode page, and nothing on it is listed by search engines.
  if (isQa()) {
    const { pathname, search } = request.nextUrl;
    if (!qaOpenPath(pathname) && !reviewerFromCookie(request.cookies.get(QA_COOKIE)?.value)) {
      const url = request.nextUrl.clone();
      url.pathname = "/qa/login";
      url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
      return noIndex(NextResponse.redirect(url));
    }
    return noIndex(await route(request));
  }
  return route(request);
}

async function route(request: NextRequest) {
  // If Supabase doesn't recognize our callback address it falls back to the
  // home page, with the sign-in code attached. Finish signing in anyway. Zoom's and Google's sign-ins come back to
  // /api/video/… with their own code, which is theirs to read.
  const { pathname, searchParams } = request.nextUrl;
  const videoCallback = pathname.startsWith("/api/video/");
  if (pathname !== "/auth/callback" && !videoCallback && (searchParams.has("code") || searchParams.has("token_hash"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }
  // A device running the sign-up kiosk: the signed-in pages lead back to it, until the PIN or a fresh sign-in ends it
  // (spec 2026-12-13). /kiosk/check looks the run up; an ended one lets go of the device and opens the page.
  if (request.cookies.has(KIOSK_COOKIE) && kioskLocks(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/kiosk/check";
    url.search = `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return updateSession(request);
}

function noIndex(response: NextResponse) {
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  // Skip static files and images.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
