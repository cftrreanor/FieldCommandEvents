"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { cardPaymentsOn } from "@/lib/billing-run";
import type { CancelView } from "@/lib/cancel-words";
import { getOrigin } from "@/lib/data";
import { orderWho, type Who } from "@/lib/order-server";
import { cancelPayment, cardPage, restartPayment, type Done } from "@/lib/self-serve";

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

export async function cancelPlan(o: { target: CancelView["target"]; pass: string | null; seen: CancelView["seen"]; reason: string }): Promise<Done> {
  const h = await host();
  if ("error" in h) return h;
  // Only what the page can send, whatever was sent.
  const cents = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : -1);
  const ends = o?.seen?.ends_on;
  const done = await cancelPayment(h.who, {
    target: o?.target === "pass" || o?.target === "next" ? o.target : "package",
    pass: typeof o?.pass === "string" && /^[0-9a-f-]{36}$/.test(o.pass) ? o.pass : null,
    seen: { cents: cents(o?.seen?.cents), tax: cents(o?.seen?.tax), ends_on: typeof ends === "string" && /^\d{4}-\d{2}-\d{2}$/.test(ends) ? ends : null },
    reason: typeof o?.reason === "string" ? o.reason.trim().slice(0, 1000) || null : null,
  });
  if ("go" in done) revalidatePath("/dashboard", "layout");
  return done;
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
