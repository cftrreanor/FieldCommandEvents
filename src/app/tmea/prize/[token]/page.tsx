import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BOOTH_PATH } from "@/lib/booth";
import { loadBoothPage, loadPrizePage } from "@/lib/booth-server";
import { qrPath } from "@/lib/qr-path";
import { missing } from "@/lib/schema-check";
import { selfSignUpOn } from "@/lib/site-pricing";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { NoPrizePage, PrizeView } from "./view";

// Private: the address is the key, so search engines stay out and no other site ever sees it.
export const metadata: Metadata = { title: "Your prize page", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** A visitor's own prize page, by the long random link from their email. */
export default async function PrizePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string }> }) {
  const [{ token }, { new: fresh }] = await Promise.all([params, searchParams]);
  if (!isSupabaseConfigured) notFound();
  const res = await loadBoothPage(BOOTH_PATH);
  if (res.status === "missing") missing();
  if (res.status !== "ok") notFound();
  const p = await loadPrizePage(token);
  if (!p || p.campaign !== res.page.key) return <NoPrizePage booth={res.page.booth} />;
  return <PrizeView token={token} p={p} page={res.page} qr={p.spin ? qrPath(p.spin.code) : null} fresh={fresh === "1"} signUp={await selfSignUpOn()} />;
}
