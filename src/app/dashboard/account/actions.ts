"use server";

import { revalidatePath } from "next/cache";
import { friendlyDbError, type ActionState } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { notifyAdmins } from "@/lib/admin-alerts";
import { brand } from "@/lib/brand";
import { getMyOrganization, getOrigin } from "@/lib/data";
import { emailLayout } from "@/lib/email";
import { tierNames } from "@/lib/package-names";
import { newPasswordProblem } from "@/lib/password-strength";
import { tellAboutPasskeys } from "@/lib/passkeys";
import { sendSecurityEmail } from "@/lib/security-email";
import { normalizePhone } from "@/lib/phone";
import { createAdminClient, createClient } from "@/lib/supabase/server";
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

export async function setPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const password = String(formData.get("password") ?? "");
  if (password !== String(formData.get("confirm") ?? "")) return { error: "The two passwords don't match" };

  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const name = String(profile?.full_name ?? "");
  const problem = newPasswordProblem(password, { email: user.email, name });
  if (problem) return { error: problem };

  // has_password lets the Account page say whether one is set (Supabase doesn't expose that).
  const { error } = await supabase.auth.updateUser({
    password,
    data: { has_password: true, password_set_at: new Date().toISOString() },
  });
  if (error) {
    if (error.code === "weak_password") return { error: "That password is too easy to guess. Try a longer one." };
    if (error.code === "same_password") return formData.get("secure") ? { error: "That's your password now. Choose a new one." } : { ok: true, message: "That's already your password." };
    if (error.code === "reauthentication_needed") {
      return { error: "For security, sign out and back in with an email link, then set your password." };
    }
    console.error("updateUser password failed", { code: error.code, message: error.message });
    return { error: "We couldn't save that password. Please try again." };
  }
  await sendSecurityEmail({ what: "password", to: user.email, name });
  revalidatePath("/dashboard/account");
  if (formData.get("secure")) {
    // From a security email: whoever else is signed in is out now.
    const { error: outError } = await supabase.auth.signOut({ scope: "others" });
    if (outError) {
      console.error("Signing out everywhere else failed", { code: outError.code, message: outError.message });
      return { error: `Your password is saved, but we couldn't sign you out everywhere else. Write to us at ${brand.supportEmail}, and we'll do it.` };
    }
    return { ok: true, message: "Password saved. Your other devices are signed out within an hour." };
  }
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

/** Their name, for a security email's greeting. */
const myName = async (supabase: Awaited<ReturnType<typeof createClient>>, id: string) =>
  String((await supabase.from("profiles").select("full_name").eq("id", id).maybeSingle()).data?.full_name ?? "");

/** A passkey was just set up in the browser: emails about it, and stops offering one on My events. */
export async function passkeyAdded(): Promise<void> {
  await requireUser();
  await tellAboutPasskeys();
  await (await createClient()).auth.updateUser({ data: { passkey_offer: "off" } });
  revalidatePath("/dashboard/account");
  revalidatePath("/dashboard");
}

/** "Not now" on My events: it isn't offered again. The Account page still has it. */
export async function stopPasskeyOffer(): Promise<ActionState> {
  await requireUser();
  const { error } = await (await createClient()).auth.updateUser({ data: { passkey_offer: "off" } });
  if (error) return { error: "That didn't save. Try again." };
  revalidatePath("/dashboard");
  return { ok: true };
}

/** Removes one of their own passkeys (Supabase only ever touches the signed-in person's). */
export async function removePasskey(id: string): Promise<ActionState> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.auth.passkey.delete({ passkeyId: id });
  if (error) {
    console.error("Removing a passkey failed", { code: error.code, message: error.message });
    return { error: "We couldn't remove that passkey. Try again." };
  }
  // Whoever signed in with it is signed out too.
  const { error: outError } = await supabase.auth.signOut({ scope: "others" });
  if (outError) console.error("Signing out everywhere else failed", { code: outError.code, message: outError.message });
  await sendSecurityEmail({ what: "passkey", change: "removed from", to: user.email, name: await myName(supabase, user.id) });
  revalidatePath("/dashboard/account");
  return { ok: true, message: "Passkey removed. Your other devices are signed out within an hour." };
}

export type ChoosePackageResult = { ok: true; status: "switched" | "asked" | "already" | "same" } | { ok: false; error: string };

/** Changes the package during a pilot, or asks us for one after it (choose_my_package checks who's asking and what's offered). */
export async function choosePackage(code: string): Promise<ChoosePackageResult> {
  const user = await requireUser();
  const org = await getMyOrganization();
  if (!org) return { ok: false, error: "We couldn't find your account. Reload the page, then try again." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("choose_my_package", { p_org: org.id, p_package: code });
  if (error) return { ok: false, error: friendlyDbError(error) };
  const { status } = data as { status: "switched" | "asked" | "already" | "same" };
  if (status === "asked") {
    const [name, names, origin] = [await myName(supabase, user.id), await tierNames(), await getOrigin()];
    const { html, text } = emailLayout({
      heading: `${org.name} asked for ${names[code] ?? code}`,
      paragraphs: [`${name || user.email} asked for this package from their Account page. Reply to this email to reach them, then change their package in admin.`],
      button: { label: "Open their account", url: `${origin}/admin/accounts/${org.id}` },
    });
    const sent = await notifyAdmins({ subject: `Package request: ${org.name}`, html, text, replyTo: user.email }).catch(() => false);
    if (!sent) {
      // Nobody heard about it, so they shouldn't be told we did: the next try is a fresh one.
      const { error: undoError } = await createAdminClient()
        .from("admin_log")
        .delete()
        .eq("organization_id", org.id)
        .eq("action", "package_asked")
        .eq("details->>package", code)
        .gte("created_at", new Date(Date.now() - 60 * 1000).toISOString());
      console.error("A package request didn't reach us", { organization: org.id, undoError });
      return { ok: false, error: `We couldn't send your request. Try again, or write to us at ${brand.supportEmail}.` };
    }
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true, status };
}
