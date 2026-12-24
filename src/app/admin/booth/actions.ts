"use server";

import { revalidatePath } from "next/cache";
import { friendlyDbError } from "@/lib/action-state";
import { requirePlatformAdmin } from "@/lib/admin";
import { BOOTH_PATH, type AdminBooth } from "@/lib/booth";
import { createClient } from "@/lib/supabase/server";

// The booth's prizes, stock, and hours. The database checks everything again and logs what changed.

const UUID = /^[0-9a-f-]{36}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const words = (e: { code?: string; message: string }) => (e.code === "P0001" || e.code === "42501" ? e.message : friendlyDbError(e));
/** What's left now, and how much really changed (a spin may have taken some first). */
export type Left = { left: number; by: number } | { error: string };

/** One prize's stock for a day, up or down by a number; answers with what's left now. */
export async function changeStock(prize: string, day: string, by: number): Promise<Left> {
  await requirePlatformAdmin();
  if (!UUID.test(prize) || !DATE.test(day) || !Number.isInteger(by)) return { error: "That didn't save. Reload the page and try again." };
  const { data, error } = await (await createClient()).rpc("admin_change_booth_stock", { p_prize: prize, p_day: day, p_by: by });
  return error ? { error: words(error) } : (data as { left: number; by: number });
}

export async function changeKits(campaign: string, by: number): Promise<Left> {
  await requirePlatformAdmin();
  if (!Number.isInteger(by)) return { error: "That didn't save. Reload the page and try again." };
  const { data, error } = await (await createClient()).rpc("admin_change_booth_kits", { p_campaign: campaign, p_by: by });
  return error ? { error: words(error) } : (data as { left: number; by: number });
}

/** What's left right now, after a save whose answer never came: it may or may not have gone through. */
export async function currentStock(): Promise<{ kits: number; prizes: Record<string, number> } | null> {
  await requirePlatformAdmin();
  const { data } = await (await createClient()).rpc("admin_booth", { p_path: BOOTH_PATH });
  const b = data as AdminBooth | null;
  return b && { kits: b.kits, prizes: Object.fromEntries(b.prizes.map((p) => [p.id, p.left])) };
}

export async function savePrize(campaign: string, id: string | null, prize: { name: string; audience: string; amounts: Record<string, number> }): Promise<{ error?: string }> {
  await requirePlatformAdmin();
  const { error } = await (await createClient()).rpc("admin_save_booth_prize", {
    p_campaign: campaign,
    p_id: id,
    p_name: prize.name,
    p_audience: prize.audience,
    p_amounts: prize.amounts,
  });
  if (error) return { error: words(error) };
  revalidatePath("/admin/booth", "layout");
  return {};
}

export async function removePrize(id: string): Promise<{ error?: string }> {
  await requirePlatformAdmin();
  const { error } = await (await createClient()).rpc("admin_remove_booth_prize", { p_prize: id });
  if (error) return { error: words(error) };
  revalidatePath("/admin/booth", "layout");
  return {};
}

export async function saveHours(campaign: string, drawingOn: boolean, booth: string, days: { day: string; opens: string; closes: string; drawing: string }[]): Promise<{ error?: string }> {
  await requirePlatformAdmin();
  const { error } = await (await createClient()).rpc("admin_save_booth_hours", {
    p_campaign: campaign, p_drawing_on: drawingOn, p_booth: booth,
    // An empty day is one we're closed.
    p_days: days.map((d) => ({ day: d.day, opens: d.opens || null, closes: d.closes || null, drawing: d.drawing || null })),
  });
  if (error) return { error: words(error) };
  revalidatePath("/admin/booth", "layout");
  // The offer page shows the booth number too.
  revalidatePath(`/${BOOTH_PATH}`);
  return {};
}
