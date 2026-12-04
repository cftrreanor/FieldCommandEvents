import "server-only";
import { matchingAccounts, sameSchool, type WarnRequest } from "@/lib/campaign";
import { createAdminClient } from "@/lib/supabase/server";

// The admin's warnings on requests from a sign-up offer (decision 12): "Already has an account" and "Possible same
// school", worked out from the requests and the accounts, never typed. A warning asks the owner to look; it decides
// nothing (L9).

export type CampaignAccount = { id: string; name: string; school: string | null; emails: string[]; subscription_status: string; free_until: string | null };

/** Every account with its team's emails (for "Already has an account"). */
export async function loadAccountsForWarnings(): Promise<CampaignAccount[]> {
  const { data, error } = await createAdminClient()
    .from("organizations")
    .select("id, name, school, subscription_status, free_until, closed_at, organization_members(profiles(email))");
  if (error) return [];
  type Row = {
    id: string;
    name: string;
    school: string | null;
    subscription_status: string;
    free_until: string | null;
    closed_at: string | null;
    organization_members: { profiles: { email: string } | null }[];
  };
  return ((data ?? []) as unknown as Row[])
    .filter((o) => !o.closed_at)
    .map((o) => ({
      id: o.id,
      name: o.name,
      school: o.school,
      subscription_status: o.subscription_status,
      free_until: o.free_until,
      emails: o.organization_members.map((m) => m.profiles?.email ?? "").filter(Boolean),
    }));
}

export type Warnings<R> = { accounts: CampaignAccount[]; sameSchool: R[] };

/** The warnings for each request from a campaign, by id. An account the request itself set up isn't a warning. */
export function campaignWarnings<R extends WarnRequest & { organization_id?: string | null; says_has_account?: boolean }>(
  requests: readonly R[],
  accounts: readonly CampaignAccount[],
): Map<string, Warnings<R>> {
  const out = new Map<string, Warnings<R>>();
  for (const r of requests) {
    if (!r.campaign) continue;
    out.set(r.id, {
      accounts: matchingAccounts(r, accounts).filter((a) => a.id !== r.organization_id),
      sameSchool: sameSchool(r, requests),
    });
  }
  return out;
}

/** The warnings as short labels, for a card. */
export function warningLabels(w: Warnings<unknown> | undefined, saysHasAccount = false): string[] {
  if (!w) return saysHasAccount ? ["Says they have an account"] : [];
  const labels: string[] = [];
  if (w.accounts.length) labels.push("Already has an account");
  else if (saysHasAccount) labels.push("Says they have an account");
  if (w.sameSchool.length) labels.push(`Possible same school (${w.sameSchool.length + 1})`);
  return labels;
}
