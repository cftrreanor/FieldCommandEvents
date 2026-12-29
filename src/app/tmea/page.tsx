import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brand } from "@/lib/brand";
import { loadBoothPage } from "@/lib/booth-server";
import { loadCampaignPage, offerOpen, pageMeta } from "@/lib/campaign";
import { missing } from "@/lib/schema-check";
import { createAnonClient, selfSignUpOn } from "@/lib/site-pricing";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { OfferView } from "./view";

// The page for booth visitors at TMEA 2027 (docs/design-briefs/2026-12-04-tmea-page.md). Built for everyone at once and
// refreshed every minute (ISR), so the offer leaves the page within a minute of 11:59 PM Central on its last day. Not
// in the main menu; kept out of search while the offer runs.
export const revalidate = 60;

const PATH = "tmea";

async function load() {
  if (!isSupabaseConfigured) return null;
  return loadCampaignPage(createAnonClient(), PATH);
}

export async function generateMetadata(): Promise<Metadata> {
  const res = await load();
  if (!res || res.status !== "ok") return { title: "Events without the clipboards", robots: { index: false, follow: false } };
  const c = res.page;
  const open = offerOpen(c, c.today);
  const meta = pageMeta(c, open);
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: `/${PATH}` },
    robots: open ? { index: false, follow: false } : undefined,
    openGraph: { title: `${meta.title} · ${brand.name}`, description: meta.description, url: `/${PATH}` },
  };
}

export default async function OfferPage() {
  const res = await load();
  // Built without the database keys (a check build): nothing to show.
  if (!res) notFound();
  if (res.status === "missing") missing();
  if (res.status !== "ok") notFound();
  // The drawing's strip. The offer page never waits on it: without it, the plain booth line shows.
  const booth = await loadBoothPage(PATH).catch((e) => {
    console.error("The offer page couldn't read the drawings", e);
    return null;
  });
  return <OfferView c={res.page} today={res.page.today} booth={booth?.status === "ok" ? booth.page : null} signUp={await selfSignUpOn()} />;
}
