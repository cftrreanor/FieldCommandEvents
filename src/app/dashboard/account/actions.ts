"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { friendlyDbError, type ActionState } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { MIN_PASSWORD, passwordStrength } from "@/lib/password-strength";
import { normalizePhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { PROVIDER_NAME, revokeStoredKey, type VideoProvider } from "@/lib/video-accounts";

export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const fullName = String(formData.get("fullName") ?? "").trim();
  const phoneRaw = String(formData.get("phone") ?? "").trim();
  if (!fullName) return { error: "Please enter your name." };
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) return { error: "Mobile phone: please enter a 10-digit US number." };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ full_name: fullName, phone }).eq("id", user.id);
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/dashboard/account");
  return { ok: true, message: "Saved." };
}

const passwordSchema = z
  .object({
    password: z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters.`).max(72, "That's too long (72 characters max)."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The two passwords don't match." });

export async function setPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = passwordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const strength = passwordStrength(parsed.data.password, { email: user.email, name: profile?.full_name ?? "" });
  if (strength.blocked) return { error: strength.tip ?? "Please choose a different password." };

  // has_password lets the Account page say whether one is set (Supabase doesn't expose that).
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
    data: { has_password: true, password_set_at: new Date().toISOString() },
  });
  if (error) {
    if (error.code === "weak_password") return { error: "That password is too easy to guess. Try a longer one." };
    if (error.code === "same_password") return { ok: true, message: "That's already your password." };
    if (error.code === "reauthentication_needed") {
      return { error: "For security, sign out and back in with an email link, then set your password." };
    }
    console.error("updateUser password failed", { code: error.code, message: error.message });
    return { error: "We couldn't save that password. Please try again." };
  }
  revalidatePath("/dashboard/account");
  return { ok: true, message: "Password saved. Next time, choose “Sign in with a password instead” on the sign-in page." };
}

/**
 * Disconnect Zoom or Google (screen 6, after its confirm): Zoom is told to forget our key, then the connection is
 * removed through delete_my_video_connection, which only ever touches the signed-in organizer's own.
 */
export async function disconnectVideo(provider: VideoProvider): Promise<ActionState> {
  const user = await requireUser();
  if (provider !== "zoom" && provider !== "google") return { error: "That isn't a video account we connect." };
  try {
    await revokeStoredKey(user.id, provider);
  } catch (e) {
    console.error("disconnectVideo revoke failed", { provider, message: e instanceof Error ? e.message : String(e) });
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_my_video_connection", { p_provider: provider });
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/dashboard/account");
  return { ok: true, message: `${PROVIDER_NAME[provider]} disconnected.` };
}
