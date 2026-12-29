"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { parsePicks } from "@/lib/qa-payments";
import { clearPayments, moveQaDate, setUpSituation } from "@/lib/qa-payments-server";
import { qaReviewer } from "@/lib/qa-reviewer";
import { createAdminClient } from "@/lib/supabase/server";
import { zonedToUtc } from "@/lib/time";

// The QA tools' Payments section (src/components/qa-payments.tsx). QA site only: qaReviewer() refuses elsewhere,
// and each action works on the reviewer's own test account.

async function reviewerWithOrg() {
  const admin = createAdminClient();
  const who = await qaReviewer(admin);
  if ("error" in who) return { admin, error: who.error };
  if (!who.orgId) return { admin, error: "Start your organization first: on Your events, fill in your organization's name, then try again." };
  return { admin, who: { ...who, orgId: who.orgId } };
}

/** Put the test account in a payment situation (a ready-made one, or one pick per row). */
export async function setPaymentSituation(raw: unknown): Promise<ActionState & { note?: string }> {
  const picks = parsePicks(raw);
  if (!picks) return { error: "Pick one in each row." };
  const r = await reviewerWithOrg();
  if (!r.who) return { error: r.error };
  const done = await setUpSituation(r.admin, r.who, picks);
  if (done.error) return { error: done.error };
  revalidatePath("/", "layout");
  return { ok: true, note: done.note };
}

/** Move the QA date ahead: some days, or to a date ("2028-04-14", 9 AM in the account's time zone). */
export async function moveQaDateAhead(by: { days: number } | { to: string }): Promise<ActionState & { note?: string }> {
  const r = await reviewerWithOrg();
  if (!r.who) return { error: r.error };
  const { data: clock, error } = await r.admin.from("billing_clocks").select("now_at").eq("organization_id", r.who.orgId).maybeSingle();
  if (error) return { error: "We couldn't read the QA date. Try again." };
  if (!clock) return { error: "Set up a situation first." };
  let to: Date;
  if ("days" in by) {
    if (![1, 7, 30].includes(by.days)) return { error: "Pick how far to move." };
    to = new Date(new Date(clock.now_at as string).getTime() + by.days * 86400_000);
  } else {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(by.to)) return { error: "Pick a date." };
    to = zonedToUtc(by.to, "09:00", r.who.tz);
  }
  const moved = await moveQaDate(r.admin, r.who.orgId, to);
  if (moved.error) return { error: moved.error };
  revalidatePath("/", "layout");
  return { ok: true, note: moved.note };
}

/** Clear the payment details on the test account (its events stay). */
export async function clearQaPayments(): Promise<ActionState> {
  const r = await reviewerWithOrg();
  if (!r.who) return { error: r.error };
  const done = await clearPayments(r.admin, r.who);
  if (done.error) return { error: done.error };
  revalidatePath("/", "layout");
  return { ok: true };
}
