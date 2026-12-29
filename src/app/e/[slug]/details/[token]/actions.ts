"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { createClient } from "@/lib/supabase/server";

/**
 * A director's choice from the link in their confirmation email (trust signals, 2026-12-17): `forget` true deletes their
 * details 30 days after the contest, with their access to the registration; false keeps them for 2 years.
 */
export async function setDetailsChoice(slug: string, token: string, forget: boolean): Promise<ActionState> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return { error: "This link isn't right. Open it from your confirmation email." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_band_details_choice", { p_token: token, p_forget: forget });
  if (error) return { error: "We couldn't save that. Please try again in a moment." };
  if (!data) return { error: "This registration's details have already been deleted, so there's nothing to change." };
  revalidatePath(`/e/${slug}/details/${token}`);
  return { ok: true };
}
