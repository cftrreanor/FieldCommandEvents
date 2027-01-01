import "server-only";
import { cardWords } from "@/lib/billing-emails";
import { day, money } from "@/lib/order";
import { passLabel } from "@/lib/pricing";
import { createAdminClient } from "@/lib/supabase/server";
import { utcToZonedDate } from "@/lib/time";
import { Panel, Tag } from "../kit";

type Refund = { id: string; amount_cents: number; tax_cents: number; reason: string | null; given_by: string; status: string; refunded_at: string };
type Payment = { id: string; item: string; event_type: string | null; amount_cents: number; tax_cents: number; status: string; method: string | null; card_brand: string | null; card_last4: string | null; charged_at: string; plan_tiers: { name: string } | null; billing_refunds: Refund[] };

const GIVEN: Record<string, string> = { self_serve: "by the Account Host", owner: "by us in Stripe", automatic: "on its own" };

/** The account's charges and refunds, with why (#16). Not there until something was charged. */
export async function PaymentsPanel({ orgId, timezone }: { orgId: string; timezone: string }) {
  const { data, error } = await createAdminClient()
    .from("billing_payments")
    .select("id, item, event_type, amount_cents, tax_cents, status, method, card_brand, card_last4, charged_at, plan_tiers(name), billing_refunds(id, amount_cents, tax_cents, reason, given_by, status, refunded_at)")
    .eq("organization_id", orgId)
    .order("charged_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(25);
  if (error || !data?.length) return null;
  const on = (iso: string) => day(utcToZonedDate(iso, timezone));
  return (
    <Panel title="Payments" flush>
      <ul className="divide-y divide-border text-sm">
        {(data as unknown as Payment[]).map((p) => (
          <li key={p.id} className="px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{money(p.amount_cents + p.tax_cents)}</span>
              <span>{p.item === "pass" ? passLabel(p.event_type ?? "") : `${p.plan_tiers?.name ?? "Package"}, ${p.item}`}</span>
              {p.status === "failed" && <Tag tone="danger">Didn&apos;t go through</Tag>}
            </div>
            <p className="text-xs text-muted">
              {on(p.charged_at)} · {p.method === "bank" ? "Bank account" : p.method === "check" ? "Check" : (cardWords(p.card_brand, p.card_last4) ?? "Card")}
            </p>
            {p.billing_refunds.map((r) => (
              <p key={r.id} className="mt-1 text-xs">
                {r.status === "done" ? "Refunded" : "Refunding"} {money(r.amount_cents + r.tax_cents)} on {on(r.refunded_at)}, {GIVEN[r.given_by] ?? r.given_by}
                {r.reason && <span className="block text-muted [overflow-wrap:anywhere]">Their reason: {r.reason}</span>}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
