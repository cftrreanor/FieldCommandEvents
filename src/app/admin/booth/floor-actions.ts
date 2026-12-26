"use server";

import { friendlyDbError } from "@/lib/action-state";
import { requirePlatformAdmin } from "@/lib/admin";
import { startBoothDevice } from "@/lib/booth-device";
import { hashPin } from "@/lib/kiosk";
import { validPin } from "@/lib/kiosk-rules";
import { createClient } from "@/lib/supabase/server";

// Turning booth mode on, and its PIN. Claim codes and the drawing go through run/route.ts. The database checks the
// admin again on every call.

const words = (e: { code?: string; message: string }) => (e.code === "P0001" || e.code === "42501" ? `${e.message}.` : friendlyDbError(e));

/** Turns this computer into the booth laptop, and signs the admin out on it (only here: their phone stays signed in). */
export async function startBoothMode(campaign: string, pin: string): Promise<{ error?: string }> {
  await requirePlatformAdmin();
  if (!validPin(pin)) return { error: "Choose a PIN with 4 numbers." };
  const supabase = await createClient();
  const pinHash = await hashPin(pin);
  const error = await startBoothDevice("laptop", (hash) => supabase.rpc("admin_start_booth_device", { p_campaign: campaign, p_kind: "laptop", p_token_hash: hash, p_pin_hash: pinHash }));
  if (error) return { error: words(error) };
  const { error: outError } = await supabase.auth.signOut({ scope: "local" });
  if (outError) {
    console.error("Signing out for booth mode failed", outError);
    return { error: "Booth mode is ready, but we couldn't sign you out on this laptop. Try again." };
  }
  return {};
}

export async function setBoothPin(campaign: string, pin: string): Promise<{ error?: string }> {
  await requirePlatformAdmin();
  if (!validPin(pin)) return { error: "Choose a PIN with 4 numbers." };
  const { error } = await (await createClient()).rpc("admin_set_booth_pin", { p_campaign: campaign, p_pin_hash: await hashPin(pin) });
  return error ? { error: words(error) } : {};
}
