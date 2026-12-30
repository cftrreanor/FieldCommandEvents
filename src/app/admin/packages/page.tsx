import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/lib/admin";
import { botCheckConfigured } from "@/lib/bot-check";
import { pilotPhase } from "@/lib/site-pricing";
import { loadTiers } from "@/lib/package-names";
import { stripe, stripeConfigured, stripeTestMode } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/server";
import { PageHeader } from "../kit";
import { PackagesGrid } from "./grid";
import { PaymentSwitches } from "./payment-switches";

export const metadata: Metadata = { title: "Packages" };

/** What each package includes and costs, and each event pass's price. Changes apply to every account on the package. */
export default async function PackagesPage() {
  await requirePlatformAdmin();
  const admin = createAdminClient();
  const [tiers, { data: orgs }, { data: settings }, { data: pay, error: payError }, { data: taxRow, error: taxError }] = await Promise.all([
    loadTiers(),
    admin.from("organizations").select("package"),
    admin.from("site_settings").select("pricing_page_live").maybeSingle(),
    // Added by 20270318000000_stripe_payments.sql: until it runs, the switches don't show.
    admin.from("site_settings").select("card_payments_on, monthly_payments_on").maybeSingle(),
    // Added by 20270320000000_stripe_orders.sql, the same way.
    admin.from("site_settings").select("sales_tax_on").maybeSingle(),
  ]);
  // Before the 20270114000000 update, packages have no prices yet; before 20270211000000, no website fields.
  const needs =
    !tiers.length || !("price_month_cents" in tiers[0])
      ? "20270114000000_package_admin.sql"
      : !("show_on_website" in tiers[0])
        ? "20270211000000_pricing_page.sql"
        : null;
  if (needs) {
    return (
      <div>
        <PageHeader title="Packages" />
        <p className="text-sm">
          This page needs a database update. Run <code>supabase/migrations/{needs}</code> in the Supabase SQL Editor.
        </p>
      </div>
    );
  }
  const counts: Record<string, number> = {};
  for (const o of (orgs ?? []) as { package: string }[]) counts[o.package] = (counts[o.package] ?? 0) + 1;
  return (
    <div>
      <PageHeader
        title="Packages"
        sub="What each package includes and costs. Select a box to change it. Changes apply to every account on that package right away."
      />
      {!payError && (
        <div className="mb-4">
          <PaymentSwitches
            card={!!pay?.card_payments_on}
            monthly={!!pay?.monthly_payments_on}
            tax={taxError ? null : !!taxRow?.sales_tax_on}
            stripe={!stripeConfigured() || !stripe() ? "off" : stripeTestMode() ? "test" : "live"}
          />
        </div>
      )}
      <PackagesGrid
        packages={tiers.filter((t) => t.kind === "package")}
        passes={tiers.filter((t) => t.kind === "pass")}
        counts={counts}
        live={!!settings?.pricing_page_live}
        botCheck={botCheckConfigured()}
        phase={pilotPhase()}
      />
    </div>
  );
}
