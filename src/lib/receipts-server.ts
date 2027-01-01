import "server-only";
import { cardWords } from "@/lib/billing-emails";
import type { Organization } from "@/lib/data";
import { day, money } from "@/lib/order";
import { loadTiers } from "@/lib/package-names";
import { passLabel } from "@/lib/pricing";
import { createAdminClient } from "@/lib/supabase/server";
import { utcToZonedDate } from "@/lib/time";

export type ReceiptCard = { id: string; title: string; refunded: string | null; rows: { label: string; value: string; strong?: boolean }[] };
type Row = {
  id: string;
  item: string;
  package_code: string | null;
  event_type: string | null;
  amount_cents: number;
  tax_cents: number;
  status: string;
  method: string | null;
  covers_from: string | null;
  covers_through: string | null;
  card_brand: string | null;
  card_last4: string | null;
  paid_by_name: string | null;
  charged_at: string;
  event_passes: { events: { name: string } | null } | null;
  billing_refunds: { amount_cents: number; tax_cents: number; status: string; refunded_at: string }[];
};

/** Every payment that went through, with its refunds, for the Receipts page. The page checks it's the Account Host. */
export async function loadReceipts(org: Organization): Promise<ReceiptCard[]> {
  const admin = createAdminClient();
  const [{ data, error }, tiers, orders] = await Promise.all([
    admin
      .from("billing_payments")
      .select("id, item, package_code, event_type, amount_cents, tax_cents, status, method, covers_from, covers_through, card_brand, card_last4, paid_by_name, charged_at, event_passes(events(name)), billing_refunds(amount_cents, tax_cents, status, refunded_at)")
      .eq("organization_id", org.id)
      .neq("status", "failed")
      .order("charged_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200),
    loadTiers(),
    // A refunded pass is gone, so its order says which event it was for.
    admin.from("billing_orders").select("payment_id, events(name)").eq("organization_id", org.id).eq("kind", "pass").not("payment_id", "is", null),
  ]);
  if (error) throw new Error(error.message);
  if (orders.error) throw new Error(orders.error.message);
  const ordered = new Map((orders.data as unknown as { payment_id: string; events: { name: string } | null }[]).map((o) => [o.payment_id, o.events?.name]));
  const on = (iso: string) => day(utcToZonedDate(iso, org.default_timezone));
  return ((data ?? []) as unknown as Row[]).map((p) => {
    const name = tiers.find((t) => t.code === p.package_code)?.name ?? "Your package";
    const how = p.method === "bank" ? "Bank account" : p.method === "check" ? "Check" : (cardWords(p.card_brand, p.card_last4) ?? "Card");
    const event = p.item === "pass" ? (p.event_passes?.events?.name ?? ordered.get(p.id)) : null;
    return {
      id: p.id,
      title: p.item === "pass" ? passLabel(p.event_type ?? "") : p.item === "monthly" ? `${name}, monthly` : p.item === "upgrade" ? `Switch to ${name}` : `${name}, yearly`,
      refunded: p.status === "refunded" ? "Refunded" : p.status === "partly_refunded" ? "Partly refunded" : null,
      rows: [
        ...(event ? [{ label: "Event", value: event }] : []),
        { label: "Paid on", value: on(p.charged_at) },
        ...(p.covers_from && p.covers_through ? [{ label: "Covers", value: `${day(p.covers_from)} through ${day(p.covers_through)}` }] : []),
        { label: "Price", value: money(p.amount_cents) },
        { label: "Sales tax", value: money(p.tax_cents) },
        { label: "Total", value: money(p.amount_cents + p.tax_cents), strong: true },
        { label: "Paid with", value: how },
        ...(p.paid_by_name ? [{ label: "Paid by", value: p.paid_by_name }] : []),
        ...p.billing_refunds.map((r) => ({ label: r.status === "done" ? `Refunded on ${on(r.refunded_at)}` : "Refund on its way", value: `− ${money(r.amount_cents + r.tax_cents)}` })),
      ],
    };
  });
}
