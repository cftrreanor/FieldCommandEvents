"use server";

import { revalidatePath } from "next/cache";
import { fieldErrorState, friendlyDbError, type ActionState } from "@/lib/action-state";
import { requirePlatformAdmin } from "@/lib/admin";
import { CAMPAIGN_FILES_BUCKET, MAX_CAMPAIGN_PDF_BYTES } from "@/lib/campaign-server";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const refresh = (key: string, path: string) => {
  revalidatePath(`/admin/offers/${key}`);
  revalidatePath("/admin/offers");
  // The page itself is built once a minute; this rebuilds it now.
  revalidatePath(`/${path}`);
};

/**
 * Save a sign-up offer's settings (admin_save_campaign checks them again and logs what changed). Words from the
 * review: "Free through can only move later, so no one gets less than they were told" (PO 15).
 */
export async function saveCampaign(key: string, path: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await requirePlatformAdmin();
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const fieldErrors: Record<string, string> = {};
  for (const [k, label] of [
    ["offerEndsOn", "the offer's last day"],
    ["freeThrough", "the free-through date"],
    ["conventionStartsOn", "the convention's first day"],
    ["conventionEndsOn", "the convention's last day"],
  ] as const) {
    if (!DATE.test(get(k))) fieldErrors[k] = `Pick ${label}`;
  }
  if (get("shortName").length < 2 || get("shortName").length > 40) fieldErrors.shortName = "Keep the short name to 2 to 40 characters";
  if (get("city").length < 2) fieldErrors.city = "Enter the convention's city";
  if (get("booth").length > 10) fieldErrors.booth = "Keep the booth number to 10 characters";
  const link = get("callLink");
  if (link && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(link)) fieldErrors.callLink = "Start the link with https://";
  const packages = formData.getAll("packages").map(String);
  if (!packages.length) fieldErrors.packages = "Choose at least one package";
  if (Object.keys(fieldErrors).length) return fieldErrorState(fieldErrors);

  const { error } = await (await createClient()).rpc("admin_save_campaign", {
    p_key: key,
    p_short_name: get("shortName"),
    p_offer_ends_on: get("offerEndsOn"),
    p_free_through: get("freeThrough"),
    p_convention_starts_on: get("conventionStartsOn"),
    p_convention_ends_on: get("conventionEndsOn"),
    p_city: get("city"),
    p_booth: get("booth") || null,
    p_call_link: link || null,
    p_packages: packages,
    p_note: get("note") || null,
  });
  if (error) return { error: error.code === "P0001" || error.code === "42501" ? error.message : friendlyDbError(error) };
  // Its own function, so a site without the payment update still saves the rest.
  if (formData.has("paymentSetupShown")) {
    const { error: setupError } = await (await createClient()).rpc("admin_set_campaign_payment_setup", { p_key: key, p_on: formData.get("paymentSetup") === "on" });
    if (setupError) {
      console.error("Saving the offer's payment setup failed", setupError);
      refresh(key, path);
      return { error: "The other settings saved, but “Ask for payment setup” didn't. Try again." };
    }
  }
  refresh(key, path);
  return { ok: true, message: "Saved. The page shows the changes within a minute." };
}

/** Step 1 of the overview PDF: a one-time upload link into the offer's own folder. The browser sends the file. */
export async function prepareCampaignPdf(key: string, file: { contentType: string; size: number }): Promise<{ error?: string; path?: string; url?: string }> {
  await requirePlatformAdmin();
  if (file.contentType !== "application/pdf") return { error: "Choose a PDF file." };
  if (file.size < 1 || file.size > MAX_CAMPAIGN_PDF_BYTES) return { error: "That PDF is over 10 MB. Try a smaller one." };
  if (!/^[a-z0-9-]{2,40}$/.test(key)) return { error: "That sign-up offer wasn't found." };
  const path = `${key}/${crypto.randomUUID()}.pdf`;
  const { data, error } = await createAdminClient().storage.from(CAMPAIGN_FILES_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("createSignedUploadUrl failed", error);
    return { error: "We couldn't start the upload. Try again." };
  }
  return { path, url: data.signedUrl };
}

/** Step 2: use the uploaded file (or, with no path, remove it). The old file is deleted from storage. */
export async function saveCampaignPdf(
  key: string,
  path: string,
  file: { path: string | null; name: string | null; pages: number | null; bytes: number | null },
): Promise<{ error?: string }> {
  await requirePlatformAdmin();
  const { data: old, error } = await (await createClient()).rpc("admin_set_campaign_pdf", {
    p_key: key,
    p_path: file.path,
    p_file_name: file.name,
    p_pages: file.pages,
    p_bytes: file.bytes,
  });
  if (error) {
    if (file.path) await createAdminClient().storage.from(CAMPAIGN_FILES_BUCKET).remove([file.path]);
    return { error: error.code === "P0001" || error.code === "42501" ? error.message : friendlyDbError(error) };
  }
  if (old) await createAdminClient().storage.from(CAMPAIGN_FILES_BUCKET).remove([old as string]);
  refresh(key, path);
  return {};
}
