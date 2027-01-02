"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { cardPaymentsOn } from "@/lib/billing-run";
import type { Seen, Target } from "@/lib/cancel-words";
import { getOrigin } from "@/lib/data";
import { orderWho, type Who } from "@/lib/order-server";
import { cancelPayments, cardPage, restartPayment, type Done } from "@/lib/self-serve";
import { createAdminClient } from "@/lib/supabase/server";

// The Account page's payment buttons. Each checks again who's asking: the Account Host only (the database does too).

async function host(): Promise<{ who: Who } | { error: string }> {
  const user = await getUser();
  if (!user) return { error: "Your sign-in ran out. Sign in again, then come back to this page." };
  const who = await orderWho(user);
  if (!who) return { error: "We couldn't find your account. Reload the page, then try again." };
  if (!who.isHost) return { error: "Only the Account Host can change the payment." };
  if (!(await cardPaymentsOn())) return { error: "Payment isn't available right now. Try again later." };
  return { who };
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Cancels everything they checked, in one step. If an amount changed since, nothing is canceled, and the list is read again. */
export async function cancelChecked(o: { items: { target: Target; pass: string | null; seen: Seen }[]; reason: string; request: string }): Promise<Done> {
  const h = await host();
  if ("error" in h) return h;
  // Only what the page can send, whatever was sent.
  const cents = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : -1);
  const items = (Array.isArray(o?.items) ? o.items : []).slice(0, 50).map((i) => ({
    target: i?.target === "pass" || i?.target === "next" ? i.target : ("package" as const),
    pass: typeof i?.pass === "string" && UUID.test(i.pass) ? i.pass : null,
    seen: { cents: cents(i?.seen?.cents), tax: cents(i?.seen?.tax), ends_on: typeof i?.seen?.ends_on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(i.seen.ends_on) ? i.seen.ends_on : null },
  }));
  if (!items.length || typeof o?.request !== "string" || !UUID.test(o.request)) return { error: "Check what you want to cancel, then try again." };
  const done = await cancelPayments(h.who, { items, reason: typeof o.reason === "string" ? o.reason.trim().slice(0, 1000) || null : null, request: o.request });
  // On success the window goes on to a fresh page itself. Reading this one again first would take the window off the page
  // (there's nothing left to cancel), and its way back in the history would undo that.
  if ("error" in done) revalidatePath("/dashboard", "layout");
  return done;
}

/** "Cancel your refund" on the reminder: it goes away, and the package or pass stays (RL5). */
export async function dismissRefund(): Promise<{ ok: true } | { error: string }> {
  const h = await host();
  if ("error" in h) return h;
  const { error } = await createAdminClient().rpc("billing_refund_dismiss", { p_org: h.who.org.id, p_user: h.who.user.id });
  if (error) {
    console.error("Taking the refund reminder off failed", error.message);
    return { error: "Something went wrong, and nothing changed. Try again." };
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

export async function restartPlan(): Promise<Done> {
  const h = await host();
  if ("error" in h) return h;
  const done = await restartPayment(h.who);
  if ("go" in done) revalidatePath("/dashboard", "layout");
  return done;
}

export async function updateCard(): Promise<Done> {
  const h = await host();
  if ("error" in h) return h;
  try {
    const go = await cardPage(h.who.org.id, h.who.user, await getOrigin());
    return go ? { go } : { error: "There's nothing to charge, so there's no card to update." };
  } catch (e) {
    console.error("Opening Stripe's page for a new card failed", e);
    return { error: "We couldn't open Stripe's page. Try again." };
  }
}
