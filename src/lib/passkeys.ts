import "server-only";

// Passkeys (20270317000000_package_choice_and_passkeys.sql): Supabase keeps them and calls them experimental, so they have
// their own switch (Admin, Self sign-up). A passkey only works on the web address it was made on, so they show there only:
// a preview site never offers one.
import { unstable_cache } from "next/cache";
import { headers } from "next/headers";
import { sendSecurityEmail } from "@/lib/security-email";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const passkeySite = unstable_cache(
  async (): Promise<string | null> => {
    try {
      const { data, error } = await createAdminClient().from("site_settings").select("passkey_site").eq("id", true).maybeSingle();
      return error ? null : ((data?.passkey_site as string | null) ?? null);
    } catch {
      return null;
    }
  },
  ["passkey-site"],
  { revalidate: 60, tags: ["pricing-page"] },
);

/** This page's address, without its port. */
export async function siteHost(): Promise<string> {
  return ((await headers()).get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
}
/** A passkey made for `site` works on `host`: the same address, or one under it. */
export const worksOn = (site: string, host: string) => host === site || host.endsWith(`.${site}`);

export async function passkeysOn(): Promise<boolean> {
  const site = await passkeySite();
  return Boolean(site) && worksOn(site!, await siteHost());
}

/** `added`: "December 28, 2026", in Central time. */
export type Passkey = { id: string; name: string; added: string };
const dayAdded = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", month: "long", day: "numeric", year: "numeric" });
/** The signed-in person's own passkeys, or null when they can't be read. */
export async function myPasskeys(supabase: Awaited<ReturnType<typeof createClient>>): Promise<Passkey[] | null> {
  const { data, error } = await supabase.auth.passkey.list();
  // Off in Supabase: none of theirs works.
  if (error?.code === "passkey_disabled") return [];
  if (error || !data) {
    console.error("Reading passkeys failed", { code: error?.code, message: error?.message });
    return null;
  }
  return data.map((p) => ({ id: p.id, name: p.friendly_name || "Passkey", added: dayAdded.format(new Date(p.created_at)) }));
}

/**
 * Emails someone about a passkey on their account that they haven't been told about. The browser makes passkeys with
 * Supabase directly, so this runs right after one is made and again at every passkey sign-in: one that was made without
 * telling us is caught when it's first used. What they've been told is kept where only our server can write it. No email in
 * an account's first hour: making one is part of signing up.
 */
export async function tellAboutPasskeys(): Promise<void> {
  const supabase = await createClient();
  const [{ data: me }, passkeys] = await Promise.all([supabase.auth.getUser(), myPasskeys(supabase)]);
  if (!me.user?.email || !passkeys) return;
  const told = (me.user.app_metadata?.passkeys_told ?? []) as string[];
  if (passkeys.every((p) => told.includes(p.id))) return;
  const { error } = await createAdminClient().auth.admin.updateUserById(me.user.id, { app_metadata: { passkeys_told: passkeys.map((p) => p.id) } });
  if (error) console.error("Noting a new passkey failed", { code: error.code, message: error.message });
  if (Date.now() - new Date(me.user.created_at).getTime() < 60 * 60 * 1000) return;
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", me.user.id).maybeSingle();
  await sendSecurityEmail({ what: "passkey", change: "added to", to: me.user.email, name: String(profile?.full_name ?? "") });
}
