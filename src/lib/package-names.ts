// Packages and passes as stored (plan_tiers): names, what each includes, and prices. The
// Packages admin page changes them, so pages read names from here instead of fixed text.
// Server only.

import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/server";

export type Tier = {
  code: string;
  kind: "package" | "pass";
  name: string;
  event_types: string[];
  one_at_a_time: string[];
  max_team: number | null;
  event_staff: boolean;
  volunteer_history: boolean;
  price_cents: number | null;
  sort: number;
  weekly_hours: boolean;
  // Added by 20270114000000_package_admin.sql (missing before it runs).
  price_month_cents?: number | null;
  price_year_cents?: number | null;
  teacher_month_cents?: number | null;
  teacher_year_cents?: number | null;
  teacher_rate?: boolean;
  // Added by 20270127000000_package_create_retire.sql: a retired package stays on its accounts but isn't offered.
  retired_at?: string | null;
  // Added by 20270211000000_pricing_page.sql: the pricing page's fields (new packages and passes start hidden).
  show_on_website?: boolean;
  // Added by 20270303000000_free_line_switch.sql: whether Free or Free Teacher's one line shows on the pricing page.
  free_line_shown?: boolean;
  best_for?: string | null;
  recommended?: boolean;
};

/**
 * A paid package the app may suggest as an upgrade: on the website and not retired (the database's upgrade_for()
 * says the same). Before 20270211000000_pricing_page.sql there's no website switch, so only retired ones are left out.
 */
export const isOfferedPackage = (t: Tier) =>
  t.kind === "package" && !t.retired_at && t.show_on_website !== false && t.code !== "free" && t.code !== "free_teacher";

/** A package someone can pay for on the order page: offered, with a yearly price set in admin. */
export const isSoldPackage = (t: Tier) => isOfferedPackage(t) && t.price_year_cents != null;

/** Every package and pass, smallest first (once per request). Empty if it can't be read. */
export const loadTiers = cache(async (): Promise<Tier[]> => {
  const { data, error } = await createAdminClient().from("plan_tiers").select("*").order("sort");
  if (error) {
    console.error("plan_tiers failed", error.message);
    return [];
  }
  return (data ?? []) as Tier[];
});

/** Packages that can be picked for an account: every package not retired, plus the one it's on now. */
export function packageChoices(tiers: Tier[], keep?: string | null): { value: string; label: string }[] {
  return tiers
    .filter((t) => t.kind === "package" && (!t.retired_at || t.code === keep))
    .map((t) => ({ value: t.code, label: t.retired_at ? `${t.name} (retired)` : t.name }));
}

/**
 * Packages an invitation can start someone on: every package not retired, Competition Command included (the TMEA
 * offer gives it: Marketing 3, 2026-12-04 review). An invitation or lead already saved on a package that's since been
 * retired keeps it (`keep`), so reopening it never quietly switches it to another package.
 */
export function invitePackageChoices(tiers: Tier[], keep?: string | null): { value: string; label: string }[] {
  return packageChoices(tiers, keep);
}

/** A package that exists and isn't retired (or is the one already in use). The database checks again. */
export async function isPickablePackage(code: string, keep?: string | null): Promise<boolean> {
  return packageChoices(await loadTiers(), keep).some((p) => p.value === code);
}

/** Package and pass names by code, as named on the Packages page. */
export async function tierNames(): Promise<Record<string, string>> {
  return Object.fromEntries((await loadTiers()).map((t) => [t.code, t.name]));
}
