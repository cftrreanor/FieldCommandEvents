"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { BOT_CHECK_FAILED, botCheckConfigured, passesBotCheck } from "@/lib/bot-check";
import { confirmAgeProblem } from "@/lib/confirm-age";
import { confirmSource, helpLinkSource } from "@/lib/help-link-source";
import { PHONE_ON_FILE } from "@/lib/group-signup";
import { normalizePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/server";
import { formatTime } from "@/lib/time";
import { addToPass, forgetPass, readPass } from "@/lib/volunteer-pass";
import { passContact } from "./remembered";
import { checkSignup, payloadSchema, saveSignup, uuid, type SignupState } from "./save-signup";

export type { ConfirmedShift, GroupConfirmation, SignupPayload, SignupState } from "./save-signup";

/** Spots left on each shift right now, for the review screen. */
export async function currentSpots(eventId: string): Promise<Record<string, number>> {
  const { data } = await createAdminClient()
    .from("shifts")
    // stations(*): showing arrives with the 20270105000000 update. Hidden jobs aren't listed.
    .select("id, max_capacity, registered_count, stations(*)")
    .eq("event_id", eventId)
    .gt("ends_at", new Date().toISOString());
  type Row = { id: string; max_capacity: number; registered_count: number; stations: { showing?: boolean } | null };
  return Object.fromEntries(
    ((data ?? []) as unknown as Row[]).filter((s) => s.stations?.showing !== false).map((s) => [s.id, s.max_capacity - s.registered_count]),
  );
}

/**
 * Public volunteer sign-up: the booker's shifts and items, and everyone they
 * add, each on their own shifts. Runs with the server's privileged key because
 * the visitor isn't signed in; sign_up_group() checks ages and spots and
 * saves everyone together, or no one.
 */
export async function signUpVolunteer(eventId: string, _prev: SignupState, formData: FormData): Promise<SignupState> {
  // Simple bot traps: a hidden field people never fill in, and a minimum time on the page.
  const startedAt = Number(formData.get("startedAt"));
  if (String(formData.get("website") ?? "") || !startedAt || Date.now() - startedAt < 2500) {
    return { error: "Something went wrong. Please try again." };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { error: "Something went wrong. Please try again." };
  }
  const parsed = payloadSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { booker } = parsed.data;
  // "Phone ending 0142" carried over from this device's sign-up: the number is read again here, never from the page,
  // and only for the same adult (same email) the device remembers for this account.
  const onFile = booker.phone === PHONE_ON_FILE && !booker.minor ? await passContact(await readPass(), eventId) : null;
  const carried = onFile && !onFile.minor && onFile.phone && onFile.email.toLowerCase() === booker.email.trim().toLowerCase() ? onFile.phone : null;
  const checked = await checkSignup(eventId, parsed.data, carried);
  if ("error" in checked) return checked;
  if (!(await passesBotCheck(formData))) return { error: BOT_CHECK_FAILED };

  const result = await saveSignup(eventId, checked.args, helpLinkSource(formData.get("via")), { remember: addToPass });
  delete result.code;
  return result;
}

// ---------------------------------------------------------------------------------------------------------------
// The confirm step: arriving from "More ways to help" or the organization page with ?shift=, details carried over
// from the sign-up this device remembers. Its own action (owner decision, 2026-11-20): no 2.5-second timer (a
// remembered parent can confirm at once), an invisible bot check, and limits per device, per network address, and
// per shift.
// ---------------------------------------------------------------------------------------------------------------

export type ConfirmState = SignupState & {
  /** The shift filled up before they confirmed: nothing was saved. */
  filled?: { job: string; at: string };
};

const CONFIRM_WINDOW_MS = 10 * 60 * 1000;
/** Confirms per device (or per network address, with no pass yet) in ten minutes. */
const CONFIRM_LIMIT = 6;
/** Confirms from one network address in ten minutes, whatever the device (a looser line for shared wifi). */
const CONFIRM_IP_LIMIT = 30;
/** Sign-ups on one shift in ten minutes before the confirm step sends people to the full form instead. */
const CONFIRM_SHIFT_LIMIT = 10;
const recentConfirms = new Map<string, number[]>();

/** Under the limit for this key: counts this try. Over it: false (this server's memory, a first line). */
function underLimit(key: string, limit: number) {
  const now = Date.now();
  const times = (recentConfirms.get(key) ?? []).filter((t) => now - t < CONFIRM_WINDOW_MS);
  if (times.length >= limit) return false;
  recentConfirms.set(key, [...times, now]);
  if (recentConfirms.size > 5000) recentConfirms.delete(recentConfirms.keys().next().value!);
  return true;
}

/** The visitor's address from the header our host sets (Vercel's x-real-ip), else the first forwarded hop. */
function clientIp(h: Headers) {
  return h.get("x-real-ip")?.trim() || h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
}

/**
 * The device, kept the same across sign-ups: the oldest volunteer token in its pass (new ones are added in front,
 * so this one doesn't change when a sign-up adds another), or, with no pass yet, its network address.
 */
function deviceKey(pass: { v: string[]; a: string[] }, ip: string) {
  const anchor = pass.v.at(-1) ?? pass.a.at(-1);
  return anchor ? `pass:${createHash("sha256").update(anchor).digest("hex")}` : `ip:${ip}`;
}

/** Shifts booked under one email in the last ten minutes, everywhere (the limit that survives restarts). */
async function recentBookings(email: string) {
  const since = new Date(Date.now() - CONFIRM_WINDOW_MS).toISOString();
  // Every record the email reaches: its own, and a teen's own record reached at it (contact_email, from the
  // 20270212000000 update; before it, that lookup finds nothing).
  const bookedBy = (column: "email" | "contact_email") =>
    createAdminClient().from("volunteers").select("volunteer_assignments!inner(id)").eq(column, email).gte("volunteer_assignments.created_at", since);
  const [own, reached] = await Promise.all([bookedBy("email"), bookedBy("contact_email")]);
  return [...((own.data ?? []) as { volunteer_assignments: unknown[] }[]), ...((reached.data ?? []) as { volunteer_assignments: unknown[] }[])].reduce(
    (n, v) => n + (v.volunteer_assignments?.length ?? 0),
    0,
  );
}

/** Sign-ups on one shift in the last ten minutes (survives restarts too). */
async function recentOnShift(shiftId: string) {
  const since = new Date(Date.now() - CONFIRM_WINDOW_MS).toISOString();
  const { count } = await createAdminClient()
    .from("volunteer_assignments")
    .select("id", { count: "exact", head: true })
    .eq("shift_id", shiftId)
    .gte("created_at", since);
  return count ?? 0;
}

const confirmSchema = z.object({
  shift: uuid,
  fresh: z.boolean(),
  adult: z.boolean(),
  name: z.string().trim().max(200),
  email: z.string().trim().toLowerCase().max(320),
  phone: z.string().trim().max(40, "Please enter a 10-digit cell phone number."),
});

const TOO_MANY = "That's a lot of sign-ups in a few minutes. Please wait a little, then try again.";

/**
 * Signs the remembered person (pass_contact for this event's account, read again here: never from the page) up for
 * one shift, filling in only what the device doesn't have (name, email, phone) from the form. One adult only: the
 * remembered booker is an adult, or, with no details on this device, "I'm 18 or older" is checked (confirmAgeProblem);
 * anyone under 18 uses the full form, which checks ages and asks for a guardian's consent. Through sign_up_group like
 * every sign-up; the new shift joins this device's pass, the usual confirmation email goes out, and the sign-up is
 * counted under the confirm step's own source.
 */
export async function confirmWithPass(eventId: string, _prev: ConfirmState, formData: FormData): Promise<ConfirmState> {
  // The bot trap field still applies; the timer doesn't.
  if (String(formData.get("website") ?? "")) return { error: "Something went wrong. Please try again." };
  const parsed = confirmSchema.safeParse({
    shift: formData.get("shift"),
    fresh: formData.get("fresh") === "1",
    adult: formData.get("adult") === "1",
    name: formData.get("name") ?? "",
    email: formData.get("email") ?? "",
    phone: formData.get("phone") ?? "",
  });
  if (!parsed.success) return { error: "Something went wrong. Please try again." };
  const { shift, fresh, adult, name, email, phone: typedPhone } = parsed.data;

  const pass = await readPass();
  const remembered = fresh ? null : await passContact(pass, eventId);
  const { data: kindRow } = await createAdminClient().from("events").select("event_type").eq("id", eventId).maybeSingle();
  const ageProblem = confirmAgeProblem({ remembered, adultChecked: adult, vol: kindRow?.event_type === "volunteer" });
  if (ageProblem) return { error: ageProblem };
  // The first-time path leans on the invisible bot check: without it set up on the live site, it's refused.
  if (!remembered && !botCheckConfigured() && process.env.VERCEL_ENV === "production") {
    return { error: "Signing up from this link isn't available right now. Please use the full sign-up form." };
  }
  const who = {
    name: remembered?.fullName ?? name,
    email: remembered?.email ?? email,
    phone: remembered?.phone ?? typedPhone,
  };
  if (who.name.length < 2) return { error: "Please enter your first and last name." };
  if (!z.string().email().safeParse(who.email).success) return { error: "Please enter a valid email address." };
  const phone = normalizePhone(who.phone);
  if (!phone) return { error: who.phone ? "Please enter a 10-digit cell phone number." : "Please enter your cell phone number." };

  const ip = clientIp(await headers());
  if (!underLimit(deviceKey(pass, ip), CONFIRM_LIMIT) || (ip && !underLimit(`net:${ip}`, CONFIRM_IP_LIMIT)) || (await recentBookings(who.email)) >= 12) {
    return { error: TOO_MANY };
  }
  if (!underLimit(`shift:${shift}`, CONFIRM_SHIFT_LIMIT) || (await recentOnShift(shift)) >= CONFIRM_SHIFT_LIMIT) {
    return { error: "Lots of people are signing up for this shift right now. Please use the full sign-up form, or try again in a few minutes." };
  }
  if (!(await passesBotCheck(formData))) return { error: BOT_CHECK_FAILED };

  const admin = createAdminClient();
  const { data: picked } = await admin.from("shifts").select("id, event_id, starts_at, stations(name)").eq("id", shift).maybeSingle();
  if (!picked || picked.event_id !== eventId) return { error: "That shift isn't part of this event. Please pick another." };
  // Never one already under way (the block and the organization page leave them out too).
  if (new Date(picked.starts_at) <= new Date()) return { error: "That shift has already started. Please pick another." };

  const result = await saveSignup(
    eventId,
    { booker: { name: who.name, email: who.email, phone, minor: false, age: null }, shiftIds: [shift], items: [], people: [], others: [], consent: null },
    confirmSource(formData.get("via")),
    { remember: addToPass },
  );
  if (result.code === "P0002") {
    const { data: ev } = await admin.from("events").select("timezone").eq("id", eventId).maybeSingle();
    const job = (picked.stations as unknown as { name: string } | null)?.name ?? "This shift";
    return { filled: { job, at: formatTime(picked.starts_at, ev?.timezone ?? "America/Chicago") } };
  }
  delete result.code;
  return result;
}

/** "Forget this device" on the confirm step: drops this browser's pass, then shows the step again with empty fields. */
export async function forgetDevice(formData: FormData) {
  await forgetPass();
  const back = String(formData.get("back") ?? "");
  redirect(/^\/e\/[a-z0-9-]+\/volunteer(\?[\w=&%-]*)?$/.test(back) ? back : "/my");
}
