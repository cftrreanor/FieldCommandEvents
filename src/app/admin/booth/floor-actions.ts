"use server";

import { after } from "next/server";
import { friendlyDbError } from "@/lib/action-state";
import { requirePlatformAdmin } from "@/lib/admin";
import { startBoothDevice } from "@/lib/booth-device";
import { readCode, type DrawKind, type Found, type SpinCard } from "@/lib/booth-floor";
import { sendDrawEmail } from "@/lib/booth-server";
import { getOrigin } from "@/lib/data";
import { hashPin } from "@/lib/kiosk";
import { validPin } from "@/lib/kiosk-rules";
import { createClient } from "@/lib/supabase/server";

// Running the booth from the owner's phone: the laptop, claim codes, and the drawing. The database checks the admin
// again on every call. Nothing here refreshes a page: they're used on weak Wi-Fi, and each page asks for what's new.

const UUID = /^[0-9a-f-]{36}$/;
const words = (e: { code?: string; message: string }) => (e.code === "P0001" || e.code === "42501" ? `${e.message}.` : friendlyDbError(e));
const RELOAD = "That didn't work. Reload the page and try again.";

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

/** Tells the booth screen which kind of winner is next. Draws nothing. */
export async function armDrawing(campaign: string, kind: DrawKind): Promise<{ error?: string }> {
  await requirePlatformAdmin();
  const { error } = await (await createClient()).rpc("admin_arm_booth", { p_campaign: campaign, p_kind: kind });
  return error ? { error: words(error) } : {};
}

/** Draws one name. `draw` is an id the page made, so trying again after a dropped connection is the same draw. */
export async function drawName(campaign: string, draw: string, kind: DrawKind): Promise<{ error?: string }> {
  await requirePlatformAdmin();
  if (!UUID.test(draw)) return { error: RELOAD };
  const { error } = await (await createClient()).rpc("admin_booth_draw", { p_campaign: campaign, p_draw: draw, p_kind: kind });
  if (error) return { error: words(error) };
  if (kind === "timed") {
    const origin = await getOrigin();
    after(() => sendDrawEmail(draw, origin));
  }
  return {};
}

export async function decideDraw(draw: string, what: "won" | "not_here" | "undo"): Promise<{ error?: string }> {
  await requirePlatformAdmin();
  if (!UUID.test(draw)) return { error: RELOAD };
  const { error } = await (await createClient()).rpc("admin_decide_booth_draw", { p_draw: draw, p_what: what });
  return error ? { error: words(error) } : {};
}

/** The code's prize, or null when we don't know it. */
export async function findCode(campaign: string, text: string): Promise<{ code: string | null } | { error: string }> {
  await requirePlatformAdmin();
  const code = readCode(text);
  if (!code) return { code: null };
  const { data, error } = await (await createClient()).rpc("admin_booth_code", { p_campaign: campaign, p_code: code });
  if (error) return { error: words(error) };
  return { code: (data as SpinCard | null)?.code ?? null };
}

export async function findPeople(campaign: string, q: string): Promise<{ people: Found[] } | { error: string }> {
  await requirePlatformAdmin();
  const { data, error } = await (await createClient()).rpc("admin_booth_find", { p_campaign: campaign, p_q: q.slice(0, 100) });
  return error ? { error: words(error) } : { people: (data ?? []) as Found[] };
}

/** Marks a prize as picked up, or undoes that. `done`: this tap changed it. */
export async function pickUp(spin: string, undo = false): Promise<{ card: SpinCard; done: boolean } | { error: string }> {
  await requirePlatformAdmin();
  if (!UUID.test(spin)) return { error: RELOAD };
  const { data, error } = await (await createClient()).rpc("admin_booth_pick_up", { p_spin: spin, p_undo: undo });
  if (error) return { error: words(error) };
  const { done, ...card } = data as SpinCard & { done: boolean };
  return { card, done };
}
