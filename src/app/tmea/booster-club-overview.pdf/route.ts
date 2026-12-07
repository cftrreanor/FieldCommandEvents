import { NextResponse } from "next/server";
import { CAMPAIGN_FILES_BUCKET } from "@/lib/campaign-server";
import { createAdminClient } from "@/lib/supabase/server";

// The booster club overview's fixed address: the file itself is private (campaign-files), so this hands out a link
// that works for a minute, long enough to start the download. Gone (404) until a file is uploaded in admin.
export const dynamic = "force-dynamic";

export async function GET() {
  const gone = () => new NextResponse("The booster club overview isn't available right now.", { status: 404 });
  const admin = createAdminClient();
  const { data, error } = await admin.from("campaigns").select("pdf_path").eq("page_path", "tmea").maybeSingle();
  if (error || !data?.pdf_path) return gone();
  const { data: signed } = await admin.storage
    .from(CAMPAIGN_FILES_BUCKET)
    .createSignedUrl(data.pdf_path as string, 60, { download: "booster-club-overview.pdf" });
  if (!signed?.signedUrl) return gone();
  return NextResponse.redirect(signed.signedUrl);
}
