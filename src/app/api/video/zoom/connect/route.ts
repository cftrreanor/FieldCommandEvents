import type { NextRequest } from "next/server";
import { connectRoute } from "@/lib/video-oauth-routes";

// "Connect Zoom" (src/lib/video-oauth-routes.ts).
export function GET(request: NextRequest) {
  return connectRoute("zoom", request);
}
