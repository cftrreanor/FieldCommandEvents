import "server-only";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { pilotPhaseOn, type PilotPhase } from "@/lib/pilot";
import { loadPricingPage, type PricingPage } from "@/lib/pricing";
import { schemaAwareFetch } from "@/lib/schema-check";
import { createAdminClient } from "@/lib/supabase/server";
import { requireSupabaseEnv } from "@/lib/supabase/env";
import { utcToZonedDate } from "@/lib/time";

// What the website's pages need to know about the pricing page (docs/design-decisions/2026-11-22-pricing-page.md):
// whether the owner has switched it on (site_settings.pricing_page_live), and where the free pilot stands.

/** Today as a Chicago date, the pilot's calendar (src/lib/pilot.ts): admin forms' suggested dates and hints follow it. */
export function pilotToday(now = new Date()): string {
  return utcToZonedDate(now.toISOString(), "America/Chicago");
}
/** Where the pilot stands today: its dates are Chicago dates (src/lib/pilot.ts). */
export function pilotPhase(now = new Date()): PilotPhase {
  return pilotPhaseOn(pilotToday(now));
}
/** The school pilot is over (after June 30, 2027): the website's after-pilot words, and "Get started request". */
export function pilotOver(now = new Date()): boolean {
  return pilotPhase(now) === "over";
}
/** The pilot for Schedule Command and other groups is over (after February 1, 2027): the meetings page switches. */
export function schedulePilotOver(now = new Date()): boolean {
  return pilotPhase(now) !== "both";
}

/**
 * Whether the pricing page is switched on, read with the server key (visitors can't read site_settings) and kept
 * for a minute, so every public page can ask without a database trip. Off when it can't be read (the database
 * update hasn't run, or no server key while building): links to the page only show when it surely exists.
 */
export const pricingPageLive = unstable_cache(
  async (): Promise<boolean> => {
    try {
      const { data, error } = await createAdminClient().from("site_settings").select("pricing_page_live").eq("id", true).maybeSingle();
      if (error) return false;
      return Boolean(data?.pricing_page_live);
    } catch {
      return false;
    }
  },
  ["pricing-page-live"],
  { revalidate: 60, tags: ["pricing-page"] },
);

/** Self sign-up's switch, kept for a minute like the pricing page's. Off when it can't be read (before the database update, say). */
export const selfSignUpOn = unstable_cache(
  async (): Promise<boolean> => {
    try {
      const { data, error } = await createAdminClient().from("site_settings").select("self_signup_on").eq("id", true).maybeSingle();
      return !error && Boolean(data?.self_signup_on);
    } catch {
      return false;
    }
  },
  ["self-signup-on"],
  { revalidate: 60, tags: ["pricing-page"] },
);

export type SitePricing = {
  live: boolean;
  /** The school pilot is over: every page's after-pilot words (the meetings page uses schedulePilotOver()). */
  afterPilot: boolean;
  phase: PilotPhase;
  /** People can create their own account (Admin, Self sign-up). */
  signUp: boolean;
};

/** Everything at once, for a page's header, menu, footer, and pilot lines. */
export async function sitePricing(): Promise<SitePricing> {
  const phase = pilotPhase();
  const [live, signUp] = await Promise.all([pricingPageLive(), selfSignUpOn()]);
  return { live, afterPilot: phase === "over", phase, signUp };
}

/**
 * A visitor's client with no cookies, so the pricing page can be built once a minute for everyone (ISR). It reads
 * only pricing_page(), which returns nothing until the page is switched on.
 */
export function createAnonClient() {
  const { url, key } = requireSupabaseEnv();
  return createPlainClient(url, key, { auth: { persistSession: false }, global: { fetch: schemaAwareFetch } });
}

/**
 * The live pricing page's data, for the website's lines drawn from it (the home page's cost answer, a pass line on
 * the page for its kind of event). Null while the page is hidden or when it can't be read.
 */
export async function livePricingPage(live: boolean): Promise<PricingPage | null> {
  if (!live) return null;
  try {
    const load = await loadPricingPage(createAnonClient());
    return load.status === "ok" ? load.page : null;
  } catch {
    return null;
  }
}
