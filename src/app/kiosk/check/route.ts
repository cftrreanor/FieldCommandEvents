import { NextResponse, type NextRequest } from "next/server";
import { clearKioskCookie, deviceRun } from "@/lib/kiosk";
import { KIOSK_PATH } from "@/lib/kiosk-rules";
import { safeNext } from "@/lib/safe-next";

// The proxy sends a signed-in page here while this device holds a kiosk cookie: a running kiosk keeps the device, and
// an ended one (PIN, End kiosk, or a fresh sign-in) lets go of it and opens the page asked for.
export async function GET(request: NextRequest) {
  const run = await deviceRun();
  if (run && !run.ended) return NextResponse.redirect(new URL(KIOSK_PATH, request.nextUrl.origin));
  await clearKioskCookie();
  return NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get("next")) ?? "/dashboard", request.nextUrl.origin));
}
