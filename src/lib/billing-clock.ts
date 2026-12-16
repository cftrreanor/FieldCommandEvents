// The one clock every payment rule reads for "now" (decision #35). It's the real time, except on the QA site,
// where the QA tools can move one account's QA date ahead (billing_clocks; the database's billing_now() reads the
// same row). Production never has a QA date: only the QA site's tools write one, and this ignores them elsewhere.

import "server-only";
import { isQa } from "@/lib/qa";
import { createAdminClient } from "@/lib/supabase/server";

/** "Now" for this account's payment rules. */
export async function billingNow(orgId: string | null | undefined): Promise<Date> {
  if (!orgId || !isQa()) return new Date();
  const { data, error } = await createAdminClient().from("billing_clocks").select("now_at").eq("organization_id", orgId).maybeSingle();
  if (error) {
    // Before the update that adds it, or a passing failure: the real time is the safe answer.
    console.error("Reading the QA date failed", error.message);
    return new Date();
  }
  return data?.now_at ? new Date(data.now_at as string) : new Date();
}
