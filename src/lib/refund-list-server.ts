// "Cancel or get a refund", server side: the list, doing it, and the message after. The database decides what comes
// back (billing_refund_list) and does everything checked in one step (billing_cancel_many); self-serve.ts tells Stripe.

import "server-only";
import { canceledWords, refundView, type CanceledItem, type RefundListData, type RefundView } from "@/lib/cancel-words";
import { day } from "@/lib/order";
import { endsLines } from "@/lib/order-view";
import { loadTiers } from "@/lib/package-names";
import { typeWords } from "@/lib/plan";
import { passLabel } from "@/lib/pricing";
import { isSchemaError } from "@/lib/schema-check";
import { createAdminClient } from "@/lib/supabase/server";

type Org = { id: string; name: string };

/** Everything the account pays for that can be canceled, for the Account Host. Null: nothing, or it couldn't be read. */
export async function loadRefunds(org: Org, team: number): Promise<RefundView | null> {
  const admin = createAdminClient();
  const [{ data, error }, { data: sub }, { data: next }, { data: row }, tiers] = await Promise.all([
    admin.rpc("billing_refund_list", { p_org: org.id }),
    admin.from("billing_subscriptions").select("id, package_code, billing, status, paid_through, next_charge_on, unpaid_canceled_at").eq("organization_id", org.id).neq("status", "ended").maybeSingle(),
    admin.from("billing_next").select("package_code").eq("organization_id", org.id).maybeSingle(),
    admin.from("organizations").select("free_until, subscription_status").eq("id", org.id).maybeSingle(),
    loadTiers(),
  ]);
  if (error) {
    if (!isSchemaError(error)) console.error("Reading what can be refunded failed", error.message);
    return null;
  }
  const d = data as RefundListData;
  // Only the reminder says the next charge: the last one again, tax included.
  const { data: last } = d.started && sub?.next_charge_on
    ? await admin.from("billing_payments").select("amount_cents, tax_cents").eq("subscription_id", sub.id).eq("status", "paid").order("charged_at", { ascending: false }).limit(1).maybeSingle()
    : { data: null };
  const name = (code: string) => tiers.find((t) => t.code === code)?.name ?? code;
  const tier = sub && tiers.find((t) => t.code === sub.package_code);
  const free = tiers.find((t) => t.code === "free");
  return refundView(d, {
    org: org.name,
    sub: sub && { name: name(sub.package_code), billing: sub.billing, on: ["active", "past_due"].includes(sub.status) && !sub.unpaid_canceled_at, through: sub.paid_through },
    nextName: next && name(next.package_code),
    ends: tier && free ? endsLines(tier, free, team, typeWords) : [],
    free: row?.free_until && row.free_until >= d.today && ["comped", "trialing"].includes(row.subscription_status) ? row.free_until : null,
    nextCharge: last && sub?.next_charge_on ? { cents: last.amount_cents + last.tax_cents, day: sub.next_charge_on } : null,
    passName: passLabel,
  });
}

type Done = { items: (Omit<CanceledItem, "name"> & { type?: string; package?: string })[] };
const named = (items: Done["items"], tiers: Awaited<ReturnType<typeof loadTiers>>): CanceledItem[] =>
  items.map((i) => ({ ...i, name: i.type ? passLabel(i.type) : (tiers.find((t) => t.code === i.package)?.name ?? "Your package") }));

/** What they just canceled, in words (screens 5 and 6b): for 10 minutes, so an old link says nothing. */
export async function canceledNote(orgId: string, request: string | undefined) {
  if (!request || !/^[0-9a-f-]{36}$/.test(request)) return null;
  const [{ data, error }, tiers] = await Promise.all([createAdminClient().from("billing_cancel_requests").select("result, created_at").eq("request", request).eq("organization_id", orgId).maybeSingle(), loadTiers()]);
  if (error && !isSchemaError(error)) console.error("Reading what was canceled failed", error.message);
  if (!data || Date.now() - new Date(data.created_at as string).getTime() > 10 * 60_000) return null;
  return canceledWords(named((data.result as Done).items, tiers));
}

/** The pass that went back with the package, for "Event Command and your band contest pass ended on ...". */
export async function endedWith(orgId: string, name: string, on: string): Promise<string> {
  const { data } = await createAdminClient().from("billing_cancel_requests").select("result").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const items = (data?.result as Done | undefined)?.items ?? [];
  const passes = items.some((i) => i.target === "package" && !i.ends_on) ? items.filter((i) => i.type).map((i) => passLabel(i.type!)) : [];
  const also = passes.length === 1 ? ` and your ${passes[0][0].toLowerCase()}${passes[0].slice(1)}` : passes.length ? ` and ${passes.length} event passes` : "";
  return `${name}${also} ended on ${day(on)}.`;
}
