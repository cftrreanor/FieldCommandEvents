"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getOrigin } from "@/lib/data";
import { helpLinkSource } from "@/lib/help-link-source";
import { clearKioskCookie, deviceRun, hashPin, newSecret, pinMatches, sendKioskPinOffEmails, setKioskCookie, tokenHash } from "@/lib/kiosk";
import { KIOSK_DIDNT_SAVE, KIOSK_PATH, lockedWords, maskEmail, validPin } from "@/lib/kiosk-rules";
import { isSchemaError } from "@/lib/schema-check";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { checkSignup, payloadSchema, saveSignup, type SignupState } from "../e/[slug]/volunteer/save-signup";
import { kioskOpenState } from "./load";

// The volunteer sign-up kiosk's own server actions (issue 491; docs/design-specs/2026-12-13-volunteer-kiosk.md).
// The device proves itself with its httpOnly run cookie (src/lib/kiosk.ts), never the organizer's sign-in, and nothing
// here reads or writes the volunteer pass: the kiosk never remembers anyone.

export type StartState = { error?: string; started?: boolean };

/** "Start sign-up kiosk" (02): an organizer turns this device into the event's sign-up kiosk with a 4-digit PIN. */
export async function startKiosk(eventId: string, _prev: StartState, formData: FormData): Promise<StartState> {
  const pin = String(formData.get("pin") ?? "");
  const again = String(formData.get("again") ?? "");
  if (!validPin(pin)) return { error: "Choose a PIN of 4 numbers." };
  if (pin !== again) return { error: "The two PINs don't match. Type it again." };
  const secret = newSecret();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_kiosk", {
    p_event: eventId,
    p_token_hash: tokenHash(secret),
    p_pin_hash: await hashPin(pin),
    p_show_brand: formData.get("brand") === "1",
  });
  if (error || !data) {
    if (error && ["P0001", "42501"].includes(error.code ?? "")) return { error: error.message };
    if (error && isSchemaError(error)) return { error: "The sign-up kiosk isn't available until the next update. Please try again later." };
    console.error("start_kiosk failed", error);
    return { error: "We couldn't start the kiosk. Please try again." };
  }
  await setKioskCookie(data as string, secret);
  // The page then opens the kiosk with location.replace, so no organizer page sits behind it in history.
  return { started: true };
}

/** "End kiosk" (01b): from the Volunteering page, for a device that's lost or left running. */
export async function endKiosk(eventId: string): Promise<{ error?: string; people?: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("end_kiosk", { p_event: eventId });
  if (error) {
    if (error.code === "42501") return { error: error.message };
    console.error("end_kiosk failed", error);
    return { error: "We couldn't end the kiosk. Please try again." };
  }
  revalidatePath(`/dashboard/events/${eventId}/volunteering`);
  return { people: (data as number | null) ?? 0 };
}

export type PinState = {
  error?: string;
  /** Too many tries (14): the words to show, and the keypad stays faded. */
  locked?: string;
  /** When the lock ends (ISO), so the keypad comes back by itself. */
  lockedUntil?: string;
  /** The PIN no longer works there (after 10 wrong): only signing in ends it. */
  off?: boolean;
  /** The right PIN: open this page (18). */
  to?: string;
};

/** The organizer's PIN (13), checked only here. The try is counted before it's compared (kiosk_pin_try). */
export async function kioskPin(_prev: PinState, formData: FormData): Promise<PinState> {
  const pin = String(formData.get("pin") ?? "");
  const run = await deviceRun();
  if (!run || run.ended) return { to: KIOSK_PATH };
  if (!validPin(pin)) return { error: "Enter the 4-digit PIN." };
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("kiosk_pin_try", { p_run: run.id, p_token_hash: run.hash });
  if (error) {
    if (error.code === "P0009") return { locked: lockedWords(new Date(error.message)), lockedUntil: new Date(error.message).toISOString() };
    if (error.code === "P0010") return { off: true };
    if (error.code === "P0007") return { to: KIOSK_PATH };
    console.error("kiosk_pin_try failed", error);
    return { error: "Something went wrong. Please try again." };
  }
  const row = ((data ?? []) as { pin_hash: string; tries_total: number; locked_until: string | null; pin_off: boolean }[])[0];
  if (row && (await pinMatches(pin, row.pin_hash))) {
    // The right PIN wins, even on the try that would have locked it.
    const { error: endError } = await admin.rpc("kiosk_end_on_device", { p_run: run.id, p_token_hash: run.hash, p_how: "pin" });
    if (endError) {
      console.error("kiosk_end_on_device failed", endError);
      return { error: "Something went wrong. Please try again." };
    }
    await clearKioskCookie();
    revalidatePath(`/dashboard/events/${run.eventId}/volunteering`);
    return { to: `/dashboard/events/${run.eventId}/volunteering?kiosk=ended` };
  }
  if (row?.pin_off) {
    // The 10th wrong PIN: the organizer who started it hears about it (claimed once; the daily job retries).
    const origin = await getOrigin();
    after(() => sendKioskPinOffEmails(origin, run.id));
    return { off: true };
  }
  if (row?.locked_until && new Date(row.locked_until) > new Date()) return { locked: lockedWords(new Date(row.locked_until)), lockedUntil: row.locked_until };
  return { error: "That PIN didn't match. Try again." };
}

/**
 * One person's sign-up on the kiosk: today's checks and save (save-signup.ts), with the run (which tags everyone,
 * paces the kiosk, and checks it's still running), the shared-device line in the email, and no device pass. Returns
 * only the first name, the masked email, and whether the email went.
 */
export async function kioskSignUp(_prev: SignupState, formData: FormData): Promise<SignupState> {
  const run = await deviceRun();
  if (!run || run.ended) return { kioskStop: "ended" };
  const open = await kioskOpenState(run.eventId);
  if (open !== "open") return { kioskStop: "closed" };
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { error: "Something went wrong. Please try again." };
  }
  const parsed = payloadSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const checked = await checkSignup(run.eventId, parsed.data, null);
  if ("error" in checked) return checked;
  const result = await saveSignup(run.eventId, checked.args, helpLinkSource(null), { kioskRun: run.id });
  if (result.code === "P0007") return { kioskStop: "ended" };
  if (result.error) {
    // A refusal with its own words (full, overlap, ages, the kiosk's pace) shows as it is; anything else is "Didn't save".
    return { error: result.code ? result.error : KIOSK_DIDNT_SAVE };
  }
  const c = result.confirmed;
  if (!c) return { error: KIOSK_DIDNT_SAVE };
  const booked = c.shifts.length + c.items.length + c.people.length > 0;
  return {
    ok: true,
    kiosk: {
      firstName: parsed.data.booker.name.trim().split(/\s+/)[0],
      email: maskEmail(parsed.data.booker.email),
      // A sign-up that booked nothing new (a retry) sends no email, and that's fine: it shows Signed up (11).
      emailFailed: booked && !c.emailSent,
    },
  };
}

/** Open spots now, for the kiosk's quiet 30-second refresh (05). Only for a device with a running kiosk. */
export async function kioskSpots(): Promise<Record<string, number> | null> {
  const run = await deviceRun();
  if (!run || run.ended) return null;
  const { data } = await createAdminClient()
    .from("shifts")
    .select("id, max_capacity, registered_count, stations(*)")
    .eq("event_id", run.eventId)
    .gt("ends_at", new Date().toISOString());
  type Row = { id: string; max_capacity: number; registered_count: number; stations: { showing?: boolean } | null };
  return Object.fromEntries(
    ((data ?? []) as unknown as Row[]).filter((s) => s.stations?.showing !== false).map((s) => [s.id, s.max_capacity - s.registered_count]),
  );
}

/** Whether this device's kiosk is still running, for the welcome screen's check after a sign-up. */
export async function kioskRunning(): Promise<"running" | "ended" | "closed"> {
  const run = await deviceRun();
  if (!run || run.ended) return "ended";
  return (await kioskOpenState(run.eventId)) === "open" ? "running" : "closed";
}
