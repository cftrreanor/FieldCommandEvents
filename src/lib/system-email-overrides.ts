import "server-only";
import { systemEmail, systemEmailWords, systemPartWords, type SystemEmailText } from "@/lib/system-emails";
import { brand } from "@/lib/brand";
import { createAdminClient } from "@/lib/supabase/server";

// The daily job and a booking with several parents send many emails at once: keep each answer for a short while.
const recent = new Map<string, { at: number; value: SystemEmailText | null }>();
const KEEP_MS = 30_000;

/** An admin's saved wording for a system email, or null for the built-in wording (or before the database update). */
export async function loadSystemEmail(key: string): Promise<SystemEmailText | null> {
  const hit = recent.get(key);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.value;
  const value = await readSystemEmail(key);
  recent.set(key, { at: Date.now(), value });
  return value;
}

async function readSystemEmail(key: string): Promise<SystemEmailText | null> {
  try {
    const read = (columns: string) => createAdminClient().from("system_email_overrides").select(columns).eq("key", key).maybeSingle();
    let { data, error } = await read("subject, heading, body, button_label, parts");
    // Before the 20270302000000 update there are no edited sentences: read the rest.
    if (error?.code === "42703") ({ data, error } = await read("subject, heading, body, button_label"));
    if (error) {
      if (error.code !== "42P01" && error.code !== "PGRST205") console.error("loadSystemEmail failed", error.message);
      return null;
    }
    return data as unknown as SystemEmailText | null;
  } catch (e) {
    console.error("loadSystemEmail failed", e);
    return null;
  }
}

/** The saved wording filled in with these details, or null to use the built-in wording. */
export function customWords(key: string, saved: SystemEmailText | null, vars: Record<string, string>) {
  const email = systemEmail(key);
  if (!email || !saved) return null;
  return systemEmailWords(email, saved, { brand: brand.name, ...vars });
}

/**
 * One of an email's sentences added when they apply (or its footer), filled in: the saved words, or the starting
 * words when nothing is saved for it. "" when an admin left it blank: leave it out.
 */
export function partWords(key: string, saved: SystemEmailText | null, part: string, vars: Record<string, string>) {
  const email = systemEmail(key);
  return email ? systemPartWords(email, saved, part, { brand: brand.name, ...vars }) : "";
}

/** An email's words filled in: the saved ones, or the starting ones from the list. One place for both. */
export async function emailWords(key: string, vars: Record<string, string>) {
  const email = systemEmail(key);
  if (!email) throw new Error(`${key} isn't on the list of system emails`);
  return systemEmailWords(email, (await loadSystemEmail(key)) ?? email.starting, { brand: brand.name, ...vars });
}
