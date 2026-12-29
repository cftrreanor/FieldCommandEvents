"use server";

import { revalidatePath, updateTag } from "next/cache";
import { friendlyDbError, type ActionState } from "@/lib/action-state";
import { requirePlatformAdmin } from "@/lib/admin";
import { requireSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

/** Supabase's "Confirm email" setting is off, or can't be read: an email could sign in without being proven. */
async function emailsUnproven() {
  const { url, key } = requireSupabaseEnv();
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, cache: "no-store" });
    return !res.ok || ((await res.json()) as { mailer_autoconfirm?: boolean }).mailer_autoconfirm !== false;
  } catch {
    return true;
  }
}

/** Turn self sign-up on or off (admin_set_self_signup checks it's an admin and logs it). Every page that links to it refreshes. */
export async function setSelfSignUp(on: boolean): Promise<ActionState> {
  await requirePlatformAdmin();
  if (on && (await emailsUnproven()))
    return { error: "Turn on Confirm email in Supabase first (Authentication, Sign In / Providers, Email). Without it, someone could sign in with an email that isn't theirs." };
  const { error } = await (await createClient()).rpc("admin_set_self_signup", { p_on: on });
  if (error) return { error: friendlyDbError(error) };
  // selfSignUpOn() (src/lib/site-pricing.ts) keeps the switch for a minute under this tag: clear it now.
  updateTag("pricing-page");
  revalidatePath("/", "layout");
  return { ok: true };
}
