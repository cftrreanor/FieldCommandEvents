import type { NextRequest } from "next/server";
import { callbackRoute } from "@/lib/video-oauth-routes";

// Google sends the organizer back here after its sign-in (src/lib/video-oauth-routes.ts).
export function GET(request: NextRequest) {
  return callbackRoute("google", request);
}
