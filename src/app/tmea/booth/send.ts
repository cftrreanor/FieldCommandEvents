import "server-only";

import { after } from "next/server";
import { BOOTH_PATH, checkBoothForm, saysStudent, type BoothErrors, type BoothForm } from "@/lib/booth";
import { boothDevice, clearBoothDevice } from "@/lib/booth-device";
import type { LaptopState } from "@/lib/booth-floor";
import { sendBoothEmails } from "@/lib/booth-server";
import { getOrigin } from "@/lib/data";
import { pinMatches } from "@/lib/kiosk";
import { validPin } from "@/lib/kiosk-rules";
import { createAdminClient } from "@/lib/supabase/server";

// The booth laptop's requests. The laptop's own pass (an httpOnly cookie only an admin can put there) stands in for the
// bot check, and the database checks it on every call.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `token`: null when this email has a prize page already, so its link only goes to the email. */
export type LaptopAnswer =
  | { status: "won" | "out"; prize: string; token: string | null; entries: number }
  /** `refused`: the database won't take what was typed, however often it's sent. */
  | { status: "again" | "closed" | "student" | "off" | "refused" }
  | { status: "error"; errors?: BoothErrors };

/** Says the laptop is here, and gets the hours and stock. Null: no pass on this device. */
export async function laptopPing(waiting: number): Promise<LaptopState | null> {
  const device = await boothDevice("laptop");
  if (!device) return null;
  const { data, error } = await createAdminClient().rpc("booth_laptop_ping", { ...device, p_waiting: waiting });
  if (error) throw new Error(`booth_laptop_ping failed: ${error.message}`);
  return data as LaptopState | null;
}

/** `saved`: a spin the laptop already did offline, with its time and prize. */
export type SavedSpin = { at: string; prize: string | null } | null;
const savedArgs = (s: SavedSpin) => (s ? { p_at: Number.isNaN(Date.parse(s.at)) ? new Date().toISOString() : s.at, p_prize: s.prize && UUID.test(s.prize) ? s.prize : null } : {});

export async function laptopSpin(spin: string, typed: BoothForm, token: string, saved: SavedSpin): Promise<LaptopAnswer> {
  const device = await boothDevice("laptop");
  if (!device) return { status: "off" };
  if (!UUID.test(spin)) return { status: "error" };
  if (typed.role === "student" || (typed.role === "other" && saysStudent(typed.other))) return { status: "student" };
  const { form, errors } = checkBoothForm(typed);
  if (Object.keys(errors).length) return saved ? { status: "refused" } : { status: "error", errors };
  const { data, error } = await createAdminClient().rpc("booth_laptop_spin", {
    ...device,
    p_spin: spin,
    p_name: form.name,
    p_email: form.email,
    p_school: form.school,
    p_role: form.role,
    p_role_other: form.role === "other" ? form.other : null,
    p_news: form.news,
    p_poll: form.poll || null,
    p_new_token: /^[0-9a-f]{64}$/.test(token) ? token : null,
    ...savedArgs(saved),
  });
  if (error) {
    console.error("booth_laptop_spin failed", error.code);
    return { status: /^(P0001|22...|23514)$/.test(error.code) ? "refused" : "error" };
  }
  const r = data as { status: string; entrant?: string; prize?: string; token?: string | null; entries?: number };
  if (r.status === "ended") return { status: "off" };
  if (r.entrant) {
    const origin = await getOrigin();
    after(() => sendBoothEmails(BOOTH_PATH, r.entrant!, origin));
  }
  if (r.status === "won" || r.status === "out") return { status: r.status, prize: r.prize ?? "", token: r.token ?? null, entries: r.entries ?? 0 };
  return r.status === "again" || r.status === "closed" ? { status: r.status } : { status: "error" };
}

export async function laptopStudentSpin(spin: string, a: { level: string; part: string; poll: string }, saved: SavedSpin): Promise<LaptopAnswer> {
  const device = await boothDevice("laptop");
  if (!device) return { status: "off" };
  if (!UUID.test(spin)) return { status: "error" };
  const { data, error } = await createAdminClient().rpc("booth_laptop_student_spin", { ...device, p_spin: spin, p_level: a.level, p_part: a.part, p_poll: a.poll, ...savedArgs(saved) });
  if (error) {
    console.error("booth_laptop_student_spin failed", error.code);
    return { status: "error" };
  }
  const r = data as { status: string; prize?: string };
  if (r.status === "ended") return { status: "off" };
  if (r.status === "won" || r.status === "out") return { status: r.status, prize: r.prize ?? "", token: null, entries: 0 };
  return r.status === "closed" ? { status: "closed" } : { status: "error" };
}

export type PinAnswer = { status: "ok" | "wrong" | "error" } | { status: "locked"; until: string };

/** The PIN to leave booth mode. The right one takes the pass off this laptop. */
export async function laptopPin(pin: string): Promise<PinAnswer> {
  const device = await boothDevice("laptop");
  if (!device) return { status: "ok" };
  if (!validPin(pin)) return { status: "wrong" };
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("booth_pin_try", device);
  if (error) {
    console.error("booth_pin_try failed", error);
    return { status: "error" };
  }
  const r = data as { locked: boolean; pin_hash?: string; locked_until: string | null } | null;
  // Booth mode was already turned off from somewhere else.
  if (r && !r.locked && r.pin_hash && (await pinMatches(pin, r.pin_hash))) {
    const { error: endError } = await admin.rpc("booth_laptop_end", device);
    if (endError) {
      console.error("booth_laptop_end failed", endError);
      return { status: "error" };
    }
  } else if (r) return r.locked_until && new Date(r.locked_until) > new Date() ? { status: "locked", until: r.locked_until } : { status: "wrong" };
  await clearBoothDevice("laptop");
  return { status: "ok" };
}
