import * as Sentry from "@sentry/nextjs";
import { NextResponse, type NextRequest } from "next/server";
import { forgetZoomUser } from "@/lib/video-accounts";
import { zoomSignatureOk, zoomUrlValidation } from "@/lib/zoom-webhook";

// Zoom calls this when an organizer removes our app from their Zoom account (required by Zoom's Marketplace), and
// once to check the address is ours. Only calls signed with ZOOM_WEBHOOK_SECRET are believed.
export async function POST(request: NextRequest) {
  const secret = process.env.ZOOM_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "ZOOM_WEBHOOK_SECRET is not set" }, { status: 503 });
  const body = await request.text();
  const signed = zoomSignatureOk(secret, { signature: request.headers.get("x-zm-signature"), timestamp: request.headers.get("x-zm-request-timestamp") }, body);
  if (!signed) return NextResponse.json({ error: "Bad signature" }, { status: 401 });
  let event: { event?: string; payload?: { plainToken?: string; user_id?: string } };
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Bad body" }, { status: 400 });
  }
  if (event.event === "endpoint.url_validation" && event.payload?.plainToken) {
    return NextResponse.json(zoomUrlValidation(secret, event.payload.plainToken));
  }
  if (event.event === "app_deauthorized" && event.payload?.user_id) {
    try {
      await forgetZoomUser(event.payload.user_id);
    } catch (e) {
      Sentry.captureException(e);
      return NextResponse.json({ error: "Try again" }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true });
}
