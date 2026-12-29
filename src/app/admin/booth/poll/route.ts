import { requirePlatformAdmin } from "@/lib/admin";
import { BOOTH_PATH, pollRows, type AdminBooth } from "@/lib/booth";
import { CSV_TYPE, csvFileName, toCsv } from "@/lib/csv";
import { createClient } from "@/lib/supabase/server";

/** The poll answers as a spreadsheet: one line per mix of answers. No names, no emails, and nothing anyone typed. */
export async function GET() {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data: b } = await supabase.rpc("admin_booth", { p_path: BOOTH_PATH });
  const booth = b as AdminBooth | null;
  const { data, error } = booth ? await supabase.rpc("admin_booth_poll", { p_campaign: booth.key }) : { data: null, error: { message: "no booth" } };
  if (error || !booth) {
    console.error("admin_booth_poll failed", error);
    return new Response("We couldn't make the spreadsheet. Go back and try again.", { status: 500 });
  }
  return new Response(toCsv(pollRows(data as Parameters<typeof pollRows>[0])), {
    headers: { "Content-Type": CSV_TYPE, "Content-Disposition": `attachment; filename="${csvFileName(`${booth.short_name} poll answers`)}"`, "Cache-Control": "no-store" },
  });
}
