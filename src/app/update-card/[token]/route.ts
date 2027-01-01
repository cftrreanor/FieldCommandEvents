import { NextResponse, type NextRequest } from "next/server";
import { readCardLink } from "@/lib/card-links";
import { getOrigin } from "@/lib/data";
import { cardPage } from "@/lib/self-serve";
import { createAdminClient } from "@/lib/supabase/server";

/** "Update card" in an email (#26): straight to Stripe's secure page, with no sign-in. Good for 7 days. */
export async function GET(_: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const origin = await getOrigin();
  let to = "/update-card?card=old";
  try {
    const org = await readCardLink(createAdminClient(), token);
    if (org) to = (await cardPage(org, null, origin)) ?? "/update-card?card=nothing";
  } catch (e) {
    console.error("Opening an Update card link failed", e);
    to = "/update-card?card=trouble";
  }
  return NextResponse.redirect(new URL(to, origin), { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
