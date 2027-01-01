import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { createAdminClient } from "@/lib/supabase/server";

// "Update card" in an email: a private link that works without signing in, for 7 days (#26). It only opens Stripe's page
// to save a card; it shows nothing about the account. Only the token's SHA-256 is kept.

type Admin = ReturnType<typeof createAdminClient>;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function newCardLink(admin: Admin, orgId: string, site: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const { error } = await admin.from("billing_card_links").insert({ organization_id: orgId, token_hash: hash(token), expires_at: new Date(Date.now() + 7 * 864e5).toISOString() });
  if (error) throw error;
  return `${site}/update-card/${token}`;
}

/** The account a link is for, or null: wrong, or older than 7 days. */
export async function readCardLink(admin: Admin, token: string): Promise<string | null> {
  if (!/^[\w-]{43}$/.test(token)) return null;
  const { data, error } = await admin.from("billing_card_links").select("organization_id").eq("token_hash", hash(token)).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error) throw error;
  return (data?.organization_id as string | undefined) ?? null;
}
