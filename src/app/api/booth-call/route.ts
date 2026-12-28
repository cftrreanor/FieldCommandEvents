import { cookies } from "next/headers";
import { BOOTH_PATH, callSlug } from "@/lib/booth";
import { BOOTH_CALL_COOKIE, loadBoothPage, loadPrizePage } from "@/lib/booth-server";
import { createAdminClient } from "@/lib/supabase/server";

const go = (path: string) => new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });

/**
 * "Book a 15-minute call" on a prize page: opens our booking page with their name and email filled in. Who they are
 * travels in a cookie only that booking page gets, for 2 hours, so no address or log has their details or their link.
 */
export async function POST(req: Request) {
  // Only from our own pages: another site could otherwise fill in someone else's name.
  const from = req.headers.get("sec-fetch-site");
  const token = from && from !== "same-origin" ? null : (await req.formData().catch(() => null))?.get("token");
  const p = await loadPrizePage(typeof token === "string" ? token : "");
  if (!p) return go(`/${BOOTH_PATH}`);
  const [booth, { data: offer, error }] = await Promise.all([loadBoothPage(BOOTH_PATH), createAdminClient().from("campaigns").select("call_link").eq("key", p.campaign).maybeSingle()]);
  if (error) console.error("Reading the call link failed", error);
  const slug = callSlug(offer?.call_link ?? null);
  // Booked already, or calls were switched off since the page opened.
  if (p.call_at || !slug || booth.status !== "ok" || !booth.page.calls) return go(`/${BOOTH_PATH}/prize/${token}`);
  const path = `/e/${slug}/book`;
  (await cookies()).set(BOOTH_CALL_COOKIE, String(token), { path, maxAge: 2 * 60 * 60, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  return go(path);
}
