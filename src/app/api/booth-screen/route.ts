import { NextResponse } from "next/server";
import { boothDevice } from "@/lib/booth-device";
import { createAdminClient } from "@/lib/supabase/server";

/** What the booth screen shows now (first names and last initials only), for a monitor with a pass. */
export async function GET() {
  const device = await boothDevice("screen");
  if (!device) return NextResponse.json({ state: null });
  const { data, error } = await createAdminClient().rpc("booth_screen", device);
  if (error) {
    console.error("booth_screen failed", error);
    return NextResponse.json(null, { status: 500 });
  }
  return NextResponse.json({ state: data }, { headers: { "Cache-Control": "no-store" } });
}
