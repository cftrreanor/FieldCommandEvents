import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brand } from "@/lib/brand";
import { botCheckMissingLive } from "@/lib/bot-check";
import { loadCampaignPage, NOT_SURE, offerOpen } from "@/lib/campaign";
import { missing } from "@/lib/schema-check";
import { createAnonClient } from "@/lib/site-pricing";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { OfferHeader } from "../parts";
import { SiteFooter } from "@/components/site-footer";
import { submitCampaignRequest } from "./actions";
import { CampaignRequestForm } from "./form";

// The offer page's request form ("Request your free account", or after the offer "Request an account": decision 6, a
// form that always works). Read as a visitor, like the page.
const PATH = "tmea";

export const metadata: Metadata = { title: "Request your account", robots: { index: false, follow: false } };

export default async function OfferRequestPage({ searchParams }: { searchParams: Promise<{ package?: string }> }) {
  // Read first, so the form is built for each visit (the package picked comes from the address).
  const { package: picked } = await searchParams;
  if (!isSupabaseConfigured) notFound();
  const res = await loadCampaignPage(createAnonClient(), PATH);
  if (res.status === "missing") missing();
  if (res.status !== "ok") notFound();
  const c = res.page;
  const known = c.packages.some((p) => p.code === picked);
  return (
    <div className="flex flex-1 flex-col">
      <OfferHeader pricingLive={c.pricing_live} />
      <main className="flex-1">
        <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
          <CampaignRequestForm
            c={{
              key: c.key,
              shortName: c.short_name,
              path: c.page_path,
              offerEndsOn: c.offer_ends_on,
              freeThrough: c.free_through,
              open: offerOpen(c, c.today),
              pricingLive: c.pricing_live,
              free: c.free,
              packages: c.packages.map((p) => ({
                code: p.code,
                name: p.name,
                max_team: p.max_team,
                price_year_cents: p.price_year_cents,
                price_month_cents: p.price_month_cents,
              })),
            }}
            picked={known ? picked! : picked === NOT_SURE ? NOT_SURE : null}
            supportEmail={brand.supportEmail}
            productName={brand.name}
            action={submitCampaignRequest.bind(null, c.key)}
            paused={botCheckMissingLive()}
          />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
