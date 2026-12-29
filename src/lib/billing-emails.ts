import "server-only";
import { brand } from "@/lib/brand";
import { emailLayout, sendEmail } from "@/lib/email";
import { day as dayWord, monthName } from "@/lib/order";
import { passLabel } from "@/lib/pricing";
import { receiptWords, type Receipt } from "@/lib/receipt-words";
import { SITE_URL } from "@/lib/site-url";
import type { createAdminClient } from "@/lib/supabase/server";
import { customWords, loadSystemEmail } from "@/lib/system-email-overrides";
import { formatTime, utcToZonedDate, zoneName } from "@/lib/time";
import { isQa } from "@/lib/qa";

// Payment emails: receipts (10a, 10e), the teacher rate's code (10k), and a bank payment that didn't go through.
// Stripe sends none of its own (B11c). They go to the Account Host.

type Admin = ReturnType<typeof createAdminClient>;

/** Links in emails sent with no page open (a Stripe event, the regular run). */
const site = () => (isQa() && process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : SITE_URL);

async function accountHosts(admin: Admin, orgId: string): Promise<string[]> {
  const { data, error } = await admin.from("organization_members").select("profiles(email)").eq("organization_id", orgId).eq("role", "owner");
  if (error) throw error;
  return (data ?? []).flatMap((m) => (m.profiles as unknown as { email: string | null } | null)?.email ?? []);
}

/** Every charge without a receipt yet. Each is marked first, so two runs at once can't both send it. */
export async function sendReceipts(admin: Admin, orgId: string): Promise<void> {
  const { data: waiting, error } = await admin
    .from("billing_payments")
    .select("*, plan_tiers(name, price_year_cents), billing_subscriptions(rate, status, next_charge_on, price_cents), event_passes(events(name))")
    .eq("organization_id", orgId)
    .eq("status", "paid")
    .eq("qa_simulated", false)
    .is("receipt_sent_at", null)
    .order("charged_at");
  if (error) {
    // Before the update that adds payments, there are none.
    if (error.code !== "42P01" && error.code !== "PGRST205") throw error;
    return;
  }
  if (!waiting?.length) return;
  const [{ data: org, error: orgError }, hosts] = await Promise.all([admin.from("organizations").select("name, default_timezone, free_until").eq("id", orgId).single(), accountHosts(admin, orgId)]);
  if (orgError) throw orgError;
  const tz = (org.default_timezone as string) || "America/Chicago";
  for (const p of waiting) {
    const { data: claimed, error: claimError } = await admin.from("billing_payments").update({ receipt_sent_at: new Date().toISOString() }).eq("id", p.id).is("receipt_sent_at", null).select("id");
    if (claimError) throw claimError;
    if (!claimed?.length) continue;
    const tier = p.plan_tiers as { name: string; price_year_cents: number | null } | null;
    const sub = p.billing_subscriptions as { rate: string; status: string; next_charge_on: string | null; price_cents: number } | null;
    const paidOn = utcToZonedDate(p.charged_at as string, tz);
    const monthly = Boolean(sub?.next_charge_on) && sub?.status === "active";
    const counted = p.item === "switch" ? await countedMonth(admin, p.id as string) : null;
    const taxRate = p.amount_cents ? p.tax_cents / p.amount_cents : 0;
    const receipt: Receipt = {
      item: p.item,
      name: p.item === "pass" ? passLabel(p.event_type as string) : (tier?.name ?? "Your package"),
      teacher: sub?.rate === "teacher" && p.item !== "pass",
      org: org.name as string,
      amount_cents: p.amount_cents,
      tax_cents: p.tax_cents,
      method: p.method === "bank" ? "bank" : "card",
      card: p.card_brand && p.card_last4 ? `${p.card_brand} ending ${p.card_last4}` : null,
      paid_on: paidOn,
      covers_from: p.covers_from,
      covers_through: p.covers_through,
      free_until: org.free_until && (org.free_until as string) >= paidOn ? (org.free_until as string) : null,
      event: (p.event_passes as { events: { name: string } | null } | null)?.events?.name ?? null,
      counted,
      next: monthly ? { day: sub!.next_charge_on!, cents: sub!.price_cents + Math.round(sub!.price_cents * taxRate) } : null,
      // The day of the charge and two more (B11e+), when there's a year to switch to.
      switchBy: p.item === "monthly" && monthly && tier?.price_year_cents != null ? `${dayWord(plusTwo(paidOn))} at 11:59 PM ${zoneName(tz)}` : null,
    };
    let delivered = 0;
    for (const to of hosts) if (await sendEmail({ to, ...(await receiptEmail(receipt)), replyTo: brand.supportEmail })) delivered++;
    // Nobody got it (email down, say): the next run tries again.
    if (hosts.length && !delivered) {
      await admin.from("billing_payments").update({ receipt_sent_at: null }).eq("id", p.id);
      throw new Error(`The receipt for payment ${p.id} didn't send`);
    }
  }
}

const plusTwo = (d: string) => new Date(new Date(`${d}T12:00:00Z`).getTime() + 2 * 86400_000).toISOString().slice(0, 10);

async function countedMonth(admin: Admin, payment: string): Promise<Receipt["counted"]> {
  const { data: order } = await admin.from("billing_orders").select("counts_payment_id").eq("payment_id", payment).maybeSingle();
  if (!order?.counts_payment_id) return null;
  const { data: month } = await admin.from("billing_payments").select("amount_cents, tax_cents, covers_from").eq("id", order.counts_payment_id).maybeSingle();
  return month?.covers_from ? { cents: month.amount_cents + month.tax_cents, month: monthName(month.covers_from as string) } : null;
}

export async function receiptEmail(r: Receipt) {
  const w = receiptWords(r);
  const custom = customWords(w.key, await loadSystemEmail(w.key), w.vars);
  const link = r.switchBy && w.key === "monthly_receipt" ? { label: "Switch to yearly", url: `${site()}/dashboard/order?billing=yearly` } : undefined;
  const { html, text } = emailLayout({
    heading: custom?.heading || w.heading,
    paragraphs: [...(custom?.paragraphs ?? w.paragraphs), ...w.after],
    rows: w.rows.map((x) => ({ ...x, plain: true })),
    button: { label: custom?.button || "Go to Account", url: `${site()}/dashboard/account` },
    link,
  });
  return { subject: custom?.subject || w.subject, html, text };
}

/** The 6-digit code for the teacher rate. */
export async function sendTeacherCode(o: { to: string; code: string; packageName: string; until: Date; tz: string }): Promise<boolean> {
  const time = `${formatTime(o.until.toISOString(), o.tz)} ${zoneName(o.tz)}`;
  const vars = { code: o.code, package: o.packageName, until: time };
  const custom = customWords("teacher_rate_code", await loadSystemEmail("teacher_rate_code"), vars);
  const { html, text } = emailLayout({
    heading: custom?.heading || "Your code",
    paragraphs: custom?.paragraphs ?? [`Enter it on the order page to unlock the teacher rate for ${o.packageName}. It works for 15 minutes, until ${time}.`, "Didn't ask for this? You can ignore this email."],
    rows: [{ title: "Your code", detail: o.code, strong: true }],
    preheader: `${o.code} is your code`,
  });
  return sendEmail({ to: o.to, subject: custom?.subject || `Your ${brand.name} code: ${o.code}`, html, text, replyTo: brand.supportEmail });
}

/** A bank payment failed days after they ordered: nothing turned on, and they can pay another way. */
export async function sendBankFailed(admin: Admin, orderId: string): Promise<void> {
  const { data: o, error } = await admin.from("billing_orders").select("organization_id, kind, event_type, event_id, package_code, status, plan_tiers(name), organizations(name)").eq("id", orderId).maybeSingle();
  if (error || !o || o.status !== "failed") return;
  const what = o.kind === "pass" ? passLabel(o.event_type as string) : ((o.plan_tiers as unknown as { name: string } | null)?.name ?? "your package");
  const vars = { what, organization: (o.organizations as unknown as { name: string } | null)?.name ?? "your group" };
  const custom = customWords("bank_payment_failed", await loadSystemEmail("bank_payment_failed"), vars);
  const { html, text } = emailLayout({
    heading: custom?.heading || "Your bank payment didn't go through",
    paragraphs: custom?.paragraphs ?? [`The bank payment for ${what} (${vars.organization}) didn't go through, so it isn't on. You weren't charged.`, "You can pay with a card or another bank account."],
    button: { label: custom?.button || "Pay another way", url: `${site()}/dashboard/order?${o.kind === "pass" ? `pass=${o.event_id}` : `package=${o.package_code}`}` },
  });
  for (const to of await accountHosts(admin, o.organization_id as string)) await sendEmail({ to, subject: custom?.subject || `Your bank payment for ${what} didn't go through`, html, text, replyTo: brand.supportEmail });
}
