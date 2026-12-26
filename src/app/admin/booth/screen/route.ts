import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/admin";
import { BOOTH_PATH, type AdminBooth } from "@/lib/booth";
import { startBoothDevice } from "@/lib/booth-device";
import { SCREEN_PATH } from "@/lib/booth-floor";
import { createClient } from "@/lib/supabase/server";

/** Gives this computer the booth screen's own pass (it only reads), then opens the screen. The setup page posts here into a new window. */
export async function POST(req: Request) {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_booth", { p_path: BOOTH_PATH });
  const booth = data as AdminBooth | null;
  const error = booth
    ? await startBoothDevice("screen", (hash) => supabase.rpc("admin_start_booth_device", { p_campaign: booth.key, p_kind: "screen", p_token_hash: hash }))
    : { message: "no booth" };
  if (error) {
    console.error("Opening the booth screen failed", error);
    return new Response("We couldn't open the booth screen. Close this window and try again.", { status: 500 });
  }
  return NextResponse.redirect(new URL(SCREEN_PATH, req.url), 303);
}
