"use server";

import { createHash, randomInt, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { orderReturn } from "@/lib/account-payment-server";
import { sendTeacherCode } from "@/lib/billing-emails";
import { cardPaymentsOn } from "@/lib/billing-run";
import { schoolEmailProblem } from "@/lib/order";
import { orderWho, place, quote, type Ask, type Placed, type Quote, type Who } from "@/lib/order-server";
import { createAdminClient } from "@/lib/supabase/server";

// The order page's actions. Each one checks again who's asking (the Account Host only) and that payments are on.

const OUT = "Your sign-in ran out. Sign in again, then come back to this page.";

async function host(): Promise<{ who: Who } | { error: string }> {
  const user = await getUser();
  if (!user) return { error: OUT };
  const who = await orderWho(user);
  if (!who) return { error: "We couldn't find your account. Reload the page, then try again." };
  if (!who.isHost) return { error: "Only the Account Host can pay for the account." };
  if (!(await cardPaymentsOn())) return { error: "Payment isn't available right now. Try again later." };
  return { who };
}

/** Only what the page can choose, whatever was sent. */
function clean(a: Ask): Ask {
  const text = (v: unknown, max: number) => (typeof v === "string" && v ? v.slice(0, max) : null);
  const id = text(a?.pass, 36);
  return {
    package: text(a?.package, 60),
    pass: id && /^[0-9a-f-]{36}$/.test(id) ? id : null,
    keep: a?.keep === true,
    billing: a?.billing === "monthly" ? "monthly" : "yearly",
    when: text(a?.when, 20),
    differentCard: a?.differentCard === true,
    setup: a?.setup === true,
    zip: a?.zip === undefined ? undefined : text(a.zip, 5),
  };
}

export async function quoteOrder(ask: Ask): Promise<Quote> {
  const h = await host();
  return "error" in h ? { state: "error", text: h.error } : quote(h.who, clean(ask));
}

export async function placeOrder(ask: Ask, seen: string, reason: string): Promise<Placed> {
  const h = await host();
  if ("error" in h) return h;
  const done = await place(h.who, clean(ask), String(seen), typeof reason === "string" ? reason : null);
  if ("go" in done) revalidatePath("/dashboard", "layout");
  return done;
}

/** Back from paying: where that order is, asking Stripe when it's still open. */
export async function checkOrder(id: string) {
  const user = await getUser();
  const who = user && (await orderWho(user));
  return who?.isHost ? orderReturn(who, String(id)) : null;
}

/** "Remind me later" at first sign-in: we don't ask again there. */
export async function setupLater(): Promise<{ ok: boolean }> {
  const h = await host();
  if ("error" in h) return { ok: false };
  const { error } = await createAdminClient().from("billing_profiles").upsert({ organization_id: h.who.org.id, setup_later_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  if (error) console.error("Saving Remind me later failed", error);
  return { ok: !error };
}

// The tax-exemption certificate --------------------------------------------------------------------------------------
const BUCKET = "tax-certificates";
const KINDS: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

/** Step 1: a one-time upload link into the account's own folder. The browser sends the file. */
export async function prepareCertificate(file: { contentType: string; size: number }): Promise<{ error: string } | { path: string; url: string }> {
  const h = await host();
  if ("error" in h) return h;
  const ext = KINDS[file.contentType];
  if (!ext) return { error: "Choose a PDF, JPG, or PNG file." };
  if (!(file.size > 0 && file.size <= 10 * 1024 * 1024)) return { error: "That file is over 10 MB. Try a smaller one." };
  const path = `${h.who.org.id}/${randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("Making a certificate upload link failed", error);
    return { error: "We couldn't start the upload. Try again." };
  }
  return { path, url: data.signedUrl };
}

/** Step 2: it's uploaded. We check it afterward; the tax comes off now. */
export async function saveCertificate(path: string, name: string): Promise<{ error?: string }> {
  const h = await host();
  if ("error" in h) return h;
  const org = h.who.org.id;
  const file = String(path).startsWith(`${org}/`) ? String(path).slice(org.length + 1) : "";
  if (!/^[0-9a-f-]{36}\.(pdf|jpg|png)$/.test(file)) return { error: "We couldn't find that file. Upload it again." };
  const admin = createAdminClient();
  const { data: there, error: listError } = await admin.storage.from(BUCKET).list(org, { search: file });
  if (listError || !there?.some((f) => f.name === file)) return { error: "The upload didn't finish. Try again." };
  const removed = await dropWaiting(org);
  if (removed) return { error: removed };
  const { error } = await admin.from("tax_certificates").insert({ organization_id: org, uploaded_by: h.who.user.id, file_path: path, file_name: String(name).slice(0, 200) || "Certificate" });
  if (error) {
    console.error("Saving a certificate failed", error);
    return { error: "We couldn't save that file. Try again." };
  }
  return {};
}

/** Take it off again (only one we haven't checked yet). */
export async function removeCertificate(): Promise<{ error?: string }> {
  const h = await host();
  if ("error" in h) return h;
  const error = await dropWaiting(h.who.org.id);
  return error ? { error } : {};
}

async function dropWaiting(org: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("tax_certificates").delete().eq("organization_id", org).eq("status", "to_check").select("file_path");
  if (error) {
    console.error("Removing a certificate failed", error);
    return "We couldn't remove that file. Try again.";
  }
  const files = (data ?? []).flatMap((c) => (c.file_path as string | null) ?? []);
  if (files.length) await admin.storage.from(BUCKET).remove(files);
  return null;
}

// The teacher rate (B9) ----------------------------------------------------------------------------------------------
const hashCode = (org: string, code: string) => createHash("sha256").update(`${org}:${code}`).digest("hex");

/** Emails a 6-digit code to their school address. */
export async function sendCode(school: string, email: string, packageName: string): Promise<{ fields?: { school?: string; email?: string }; error?: string }> {
  const h = await host();
  if ("error" in h) return h;
  const name = String(school).trim().replace(/\s+/g, " ").slice(0, 160);
  const to = String(email).trim().toLowerCase().slice(0, 254);
  const fields = { ...(name.length < 2 ? { school: "Enter your school's name" } : {}), ...(schoolEmailProblem(to) ? { email: schoolEmailProblem(to)! } : {}) };
  if (fields.school || fields.email) return { fields };
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { org, user } = h.who;
  const { error } = await createAdminClient().rpc("billing_teacher_code", { p_org: org.id, p_user: user.id, p_school: name, p_email: to, p_code_hash: hashCode(org.id, code) });
  if (error) {
    if (error.code === "P0001" || error.code === "42501") return { error: `${error.message}.` };
    console.error("Saving a teacher code failed", error);
    return { error: "We couldn't send the code. Try again." };
  }
  const sent = await sendTeacherCode({ to, code, packageName: String(packageName).slice(0, 80), until: new Date(Date.now() + 15 * 60_000), tz: org.default_timezone });
  return sent ? {} : { error: "We couldn't send the code. Check the address, then try again." };
}

export async function checkCode(code: string): Promise<{ ok: true } | { error: string; expired?: boolean }> {
  const h = await host();
  if ("error" in h) return h;
  const digits = String(code).replace(/\D/g, "");
  if (digits.length !== 6) return { error: "Enter the 6 digits from the email" };
  const { data, error } = await createAdminClient().rpc("billing_teacher_check", { p_org: h.who.org.id, p_user: h.who.user.id, p_code_hash: hashCode(h.who.org.id, digits) });
  if (error) {
    console.error("Checking a teacher code failed", error);
    return { error: "We couldn't check the code. Try again." };
  }
  if (data === "ok") return { ok: true };
  return data === "expired" ? { error: "That code doesn't work anymore. Send a new one.", expired: true } : { error: "That isn't the code we sent. Check it, then try again." };
}
