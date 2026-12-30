import "server-only";
import { day, money } from "@/lib/order";
import { isSchemaError } from "@/lib/schema-check";
import type { createAdminClient } from "@/lib/supabase/server";
import { utcToZonedDate } from "@/lib/time";
import { ADMIN_TZ } from "@/lib/admin-crm";

type Row = { kind: string; organization_id: string | null; organization: string | null; since: string | null; alert_id: string | null; cents: number | null; answer_by: string | null; events: number | null; last_event: string | null };
export type PaymentCheck = { key: string; orgId: string | null; org: string; tag: string; tone: "neutral" | "warning" | "danger"; text: string; alert: string | null };

const n = (k: number, one: string) => `${k} ${one}${k === 1 ? "" : "s"}`;

/** What needs a person about payments (Admin home). Most days it's empty, and the panel isn't there. */
export async function loadPaymentChecks(admin: ReturnType<typeof createAdminClient>): Promise<PaymentCheck[]> {
  const { data, error } = await admin.rpc("billing_to_check");
  if (error) {
    // Before the update that adds it, there's nothing to check.
    if (!isSchemaError(error)) console.error("Reading the payments to check failed", error.message);
    return [];
  }
  const on = (iso: string | null) => (iso ? day(utcToZonedDate(iso, ADMIN_TZ)) : "");
  return ((data ?? []) as Row[]).map((r, i) => {
    const amount = r.cents ? `${money(r.cents)} ` : "";
    const still = `${n(r.events ?? 0, "event")} still to come${r.last_event ? ` through ${day(r.last_event)}` : ""}`;
    const say: Record<string, [string, PaymentCheck["tone"], string]> = {
      dispute: ["Dispute", "danger", `They told their bank they didn't agree to a ${amount}payment. Answer it in Stripe${r.answer_by ? ` by ${on(r.answer_by)}` : ""}.`],
      fraud_warning: ["Fraud warning", "danger", "The card's bank says a payment may be fraud. Look at it in Stripe, and refund it there if it isn't a real customer."],
      refund_failed: ["Refund failed", "danger", `Their bank sent a ${amount}refund back. Reach out to them, and give it another way.`],
      stop: ["Not canceled in Stripe", "danger", `Their package ended ${on(r.since)}, but Stripe hasn't confirmed the cancel. Cancel the subscription in Stripe.`],
      refund: ["Refund waiting", "danger", `A ${amount}refund from ${on(r.since)} hasn't gone through in Stripe. We keep trying. Check the payment in Stripe.`],
      invoice: ["Unpaid invoice open", "warning", "An unpaid Stripe invoice for time that's over is still open. Void it in Stripe."],
      email: ["Email not sent", "warning", `${n(r.events ?? 0, "payment email")} waiting since ${on(r.since)}. We keep trying.`],
      card: ["Card didn't go through", "warning", `The charge on ${on(r.since)} isn't paid yet. They have through ${r.last_event ? day(r.last_event) : "their 14 days"}.`],
      watch_card: ["Watch", "neutral", `Moved to Free after a failed card. ${still}.`],
      watch_canceled: ["Watch", "neutral", `Canceled monthly within 2 months. ${still}.`],
    };
    const [tag, tone, text] = say[r.kind] ?? ["Check", "neutral", r.kind];
    return { key: `${r.kind}-${r.alert_id ?? r.organization_id}-${i}`, orgId: r.organization_id, org: r.organization ?? "", tag, tone, text, alert: r.alert_id };
  });
}
