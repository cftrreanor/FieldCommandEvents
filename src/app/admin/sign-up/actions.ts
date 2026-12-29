"use server";

import { revalidatePath, updateTag } from "next/cache";
import { friendlyDbError, type ActionState } from "@/lib/action-state";
import { requirePlatformAdmin } from "@/lib/admin";
import { siteHost, worksOn } from "@/lib/passkeys";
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

/** The web address Supabase makes passkeys for, or null while they're off there. "unread": it didn't answer. */
async function passkeyAddress(): Promise<string | null | "unread"> {
  const { url, key } = requireSupabaseEnv();
  try {
    const res = await fetch(`${url}/auth/v1/passkeys/authentication/options`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as { options?: { rpId?: string; publicKey?: { rpId?: string } } } | null;
    if (res.status >= 500 || res.status === 429) return "unread";
    return (res.ok && (body?.options?.rpId ?? body?.options?.publicKey?.rpId)) || null;
  } catch {
    return "unread";
  }
}

/** Turn passkeys on or off (admin_set_passkey_site logs it). On only once Supabase makes them for this site's own address. */
export async function setPasskeys(on: boolean): Promise<ActionState> {
  await requirePlatformAdmin();
  let site: string | null = null;
  if (on) {
    site = await passkeyAddress();
    if (site === "unread") return { error: "Supabase didn't answer. Try again in a minute." };
    if (!site) return { error: "Turn on passkeys in Supabase first (Authentication, Passkeys). The setup guide has the steps." };
    const host = await siteHost();
    if (!worksOn(site, host))
      return { error: `Supabase makes passkeys for ${site}, and this page is on ${host}. Turn them on from ${site}, or fix the Relying Party ID in Supabase.` };
  }
  const { error } = await (await createClient()).rpc("admin_set_passkey_site", { p_site: site });
  if (error) return { error: friendlyDbError(error) };
  // passkeysOn() (src/lib/passkeys.ts) keeps it for a minute under this tag.
  updateTag("pricing-page");
  revalidatePath("/", "layout");
  return { ok: true };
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
