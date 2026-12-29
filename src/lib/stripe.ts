// Stripe, server side only (docs/STRIPE-SETUP.md). The keys come from the deployment's settings:
//   STRIPE_SECRET_KEY        sk_test_… on the QA site (sk_live_… only when live payments start)
//   STRIPE_WEBHOOK_SECRET    whsec_…, from the webhook endpoint made in Stripe
// Without them, payments are simply off: stripe() is null, the webhook answers "not set up", and the QA tools
// work on the database alone. Nothing here may crash a page.

import "server-only";
import Stripe from "stripe";
import { isQa } from "@/lib/qa";

let client: Stripe | null | undefined;

/** Whether Stripe's keys are set (both: the secret key, and the webhook's signing secret). */
export const stripeConfigured = () => Boolean(process.env.STRIPE_SECRET_KEY?.trim() && process.env.STRIPE_WEBHOOK_SECRET?.trim());

/** Test-mode keys (sk_test_ or rk_test_). The QA site refuses anything else. */
export const stripeTestMode = () => /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY?.trim() ?? "");

/**
 * The Stripe client, or null when payments are off (no keys) or the QA site was given live keys (QA is test mode
 * only, decision #35).
 */
export function stripe(): Stripe | null {
  if (client !== undefined) return client;
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key || !stripeConfigured() || (isQa() && !stripeTestMode())) {
    if (key && isQa() && !stripeTestMode()) console.error("The QA site has a live Stripe key. Stripe stays off on QA until a test key replaces it.");
    client = null;
    return client;
  }
  client = new Stripe(key, {
    // Pinned, so a change on Stripe's side can't change what the webhook reads.
    apiVersion: "2026-11-18.endive",
    appInfo: { name: "fieldcommand" },
    maxNetworkRetries: 2,
    timeout: 20_000,
  });
  return client;
}

/** The webhook's signing secret (whsec_…), or null. */
export const webhookSecret = () => process.env.STRIPE_WEBHOOK_SECRET?.trim() || null;

/** "https://dashboard.stripe.com/test/customers/cus_…": a customer in Stripe's test view. */
export const stripeTestView = (customer: string | null) =>
  customer ? `https://dashboard.stripe.com/test/customers/${encodeURIComponent(customer)}` : "https://dashboard.stripe.com/test/dashboard";

/**
 * A recurring price for a package, made the first time it's needed and found again by its lookup key (which
 * carries the amount, so a new price in admin makes a new Stripe price).
 */
export async function packagePrice(
  s: Stripe,
  p: { code: string; name: string; rate: "standard" | "teacher"; billing: "monthly" | "yearly"; cents: number },
): Promise<string> {
  const lookup = `fce_${p.code}_${p.rate}_${p.billing}_${p.cents}`;
  const found = await s.prices.list({ lookup_keys: [lookup], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const made = await s.prices.create({
    currency: "usd",
    unit_amount: p.cents,
    lookup_key: lookup,
    recurring: { interval: p.billing === "monthly" ? "month" : "year" },
    product_data: { name: p.rate === "teacher" ? `${p.name} (teacher rate)` : p.name, metadata: { package: p.code } },
    metadata: { package: p.code, rate: p.rate },
  });
  return made.id;
}
