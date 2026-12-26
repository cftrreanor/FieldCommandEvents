import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/admin";
import { BOOTH_PATH } from "@/lib/booth";
import { createClient } from "@/lib/supabase/server";

/** What's happening at the booth now, for the open booth pages (use-floor.ts). A route: refreshing a page offline can break it. */
export async function GET() {
  await requirePlatformAdmin();
  const { data, error } = await (await createClient()).rpc("admin_booth_floor", { p_path: BOOTH_PATH });
  if (error || !data) return NextResponse.json(null, { status: 500 });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
