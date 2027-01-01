import "server-only";
import { brand } from "@/lib/brand";
import { emailLayout, sendEmail } from "@/lib/email";
import { newCardLink } from "@/lib/card-links";
import { addDays, day as dayWord, monthName } from "@/lib/order";
import { taxOn, type Ctx } from "@/lib/order-stripe";
import { endsLines, overLines } from "@/lib/order-view";
import { loadTiers } from "@/lib/package-names";
import { canceledWords, cardFailedWords, chargeReminderWords, hostCardWords, movedToFreeWords, refundedWords, renewalWords, type EmailFacts, type EmailKind, type MailWords, type RefundNow, type Total } from "@/lib/payment-email-words";
import { typeWords } from "@/lib/plan";
import { passLabel } from "@/lib/pricing";
import { receiptWords, type Receipt } from "@/lib/receipt-words";
import { SITE_URL } from "@/lib/site-url";
import type { createAdminClient } from "@/lib/supabase/server";
import { customWords, emailWords, loadSystemEmail } from "@/lib/system-email-overrides";
import { formatTime, utcToZonedDate, zoneName } from "@/lib/time";
import { isQa } from "@/lib/qa";

// Payment emails: receipts (10a, 10e), the teacher rate's code (10k), and a bank payment that didn't go through.
// Stripe sends none of its own (B11c). They go to the Account Host.

type Admin = ReturnType<typeof createAdminClient>;

/** Links in emails sent with no page open (a Stripe event, the regular run). */
export const site = () => (isQa() && process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : SITE_URL);

export async function accountHosts(admin: Admin, orgId: string): Promise<string[]> {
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

// Reminders, a failed card, canceling, refunds, and the end (10c, 10d, 10f to 10i) ------------------------------------
type EmailRow = { id: string; organization_id: string; kind: EmailKind; subscription_id: string | null; refund_id: string | null; to_user: string | null };
type Sub = { id: string; package_code: string; billing: "yearly" | "monthly"; status: string; price_cents: number; starts_on: string | null; paid_through: string | null; next_charge_on: string | null; failed_at: string | null; grace_until: string | null; unpaid_canceled_at: string | null; canceled_at: string | null; ends_on: string | null; end_reason: string | null; ended_at: string | null; card_brand: string | null; card_last4: string | null; card_user: string | null };
type Org = { id: string; name: string; default_timezone: string; free_until: string | null; subscription_status: string; closed_at: string | null };

export const cardWords = (brandName: string | null, last4: string | null) => (last4 ? `${brandName ? brandName[0].toUpperCase() + brandName.slice(1) : "Card"} ending ${last4}` : null);

/** What an amount comes to with sales tax, the way it will be charged. */
export async function withTax(admin: Admin, ctx: Ctx | null, orgId: string, cents: number): Promise<Total> {
  if (!ctx?.taxOn) return { cents, tax: 0, more: false };
  const [{ data: profile }, { data: cert }] = await Promise.all([
    admin.from("billing_profiles").select("billing_zip").eq("organization_id", orgId).maybeSingle(),
    admin.from("tax_certificates").select("id").eq("organization_id", orgId).in("status", ["to_check", "accepted"]).limit(1).maybeSingle(),
  ]);
  if (cert) return { cents, tax: 0, more: false };
  const t = profile?.billing_zip ? await taxOn(ctx, cents, profile.billing_zip as string, false).catch((e) => (console.error("Working out tax for an email failed", e), "zip" as const)) : "zip";
  return t === "zip" ? { cents, tax: 0, more: true } : { cents, tax: t.cents, more: false };
}

/** Every payment email waiting to go. Each is marked first, so two runs at once can't both send it (E8). */
export async function sendBillingEmails(admin: Admin, ctx: Ctx | null, orgId: string): Promise<void> {
  const { data: waiting, error } = await admin.from("billing_emails").select("id, organization_id, kind, subscription_id, refund_id, to_user").eq("organization_id", orgId).is("sent_at", null).order("created_at");
  if (error) {
    // Before the update that adds them, there are none.
    if (error.code !== "42P01" && error.code !== "PGRST205") throw error;
    return;
  }
  let failed = 0;
  for (const row of (waiting ?? []) as EmailRow[]) {
    const { data: claimed, error: claimError } = await admin.from("billing_emails").update({ sent_at: new Date().toISOString() }).eq("id", row.id).is("sent_at", null).select("id");
    if (claimError) throw claimError;
    if (!claimed?.length) continue;
    let sent = false;
    try {
      sent = await sendBillingEmail(admin, ctx, row);
    } catch (e) {
      console.error(`Payment email ${row.id} (${row.kind}) failed`, e);
    }
    if (sent) continue;
    // Nobody got it: the next run tries again.
    failed++;
    const { error: undo } = await admin.from("billing_emails").update({ sent_at: null }).eq("id", row.id);
    if (undo) console.error(`Payment email ${row.id} couldn't go back on the list`, undo.message);
  }
  if (failed) throw new Error(`${failed} payment emails didn't send`);
}

async function sendBillingEmail(admin: Admin, ctx: Ctx | null, row: EmailRow): Promise<boolean> {
  const made = await billingEmail(admin, ctx, row);
  if (!made) {
    // It isn't true anymore (they paid, canceled, or renewed first).
    const { error } = await admin.from("billing_emails").update({ skipped: true }).eq("id", row.id);
    if (error) console.error(`Marking payment email ${row.id} skipped failed`, error.message);
    return true;
  }
  const { words: w, code } = made;
  const words = await emailWords(w.key, w.vars);
  const url = w.go === "card" ? await newCardLink(admin, row.organization_id, site()) : `${site()}${w.go === "renew" ? `/dashboard/order?package=${code}` : "/dashboard/account"}`;
  const { html, text } = emailLayout({
    heading: words.heading,
    paragraphs: [...words.paragraphs, ...w.after],
    rows: w.rows.map((r) => ({ ...r, plain: true })),
    button: words.button ? { label: words.button, url } : undefined,
    buttonNote: words.button ? (w.note ?? undefined) : undefined,
  });
  let to = await accountHosts(admin, row.organization_id);
  if (row.to_user) {
    const { data, error } = await admin.from("profiles").select("email").eq("id", row.to_user).maybeSingle();
    if (error) throw error;
    to = data?.email ? [data.email as string] : [];
  }
  // Nobody to tell is as done as it gets.
  if (!to.length) return true;
  let delivered = 0;
  for (const address of to) if (await sendEmail({ to: address, subject: words.subject, html, text, replyTo: brand.supportEmail })) delivered++;
  return delivered > 0;
}

/** The words for one waiting email from how things are now, or null when it isn't true anymore. */
async function billingEmail(admin: Admin, ctx: Ctx | null, row: EmailRow): Promise<{ words: MailWords; code: string } | null> {
  const orgId = row.organization_id;
  const read = async <T,>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data as T;
  };
  const [org, tiers, team, now] = await Promise.all([
    read<Org>(admin.from("organizations").select("id, name, default_timezone, free_until, subscription_status, closed_at").eq("id", orgId).single()),
    loadTiers(),
    read<number>(admin.rpc("billing_team", { p_org: orgId })),
    read<string>(admin.rpc("billing_now", { p_org: orgId })),
  ]);
  if (org.closed_at && row.kind !== "refunded") return null;
  const tz = org.default_timezone || "America/Chicago";
  const dayOf = (iso: string) => utcToZonedDate(iso, tz);
  const today = dayOf(now);
  const freeTier = tiers.find((t) => t.code === "free");
  const running = org.free_until && org.free_until >= today && ["comped", "trialing"].includes(org.subscription_status) ? org.free_until : null;
  const facts = (code: string, billing: "yearly" | "monthly", card: string | null): EmailFacts => {
    const t = tiers.find((x) => x.code === code);
    return {
      org: org.name,
      package: t?.name ?? "Your package",
      billing,
      card,
      ends: t && freeTier ? endsLines(t, freeTier, team, typeWords) : [],
      over: t && freeTier ? overLines(t, freeTier, team) : [],
      free: running,
    };
  };
  const sub = row.subscription_id ? await read<Sub | null>(admin.from("billing_subscriptions").select("*").eq("id", row.subscription_id).maybeSingle()) : null;
  const subFacts = sub && facts(sub.package_code, sub.billing, cardWords(sub.card_brand, sub.card_last4));
  const made = (words: MailWords, code: string) => ({ words, code });

  if (row.kind === "charge_reminder") {
    if (sub && subFacts) {
      if (sub.status !== "scheduled" || !sub.starts_on || sub.starts_on <= today) return null;
      return made(chargeReminderWords(subFacts, { total: await withTax(admin, ctx, orgId, sub.price_cents), date: sub.starts_on }), sub.package_code);
    }
    const n = await read<{ package_code: string; billing: "yearly" | "monthly"; price_cents: number; starts_on: string; how: string; card_brand: string | null; card_last4: string | null } | null>(admin.from("billing_next").select("*").eq("organization_id", orgId).maybeSingle());
    if (!n || n.how !== "saved_card" || n.starts_on <= today || n.starts_on > addDays(today, 7)) return null;
    return made(chargeReminderWords(facts(n.package_code, n.billing, cardWords(n.card_brand, n.card_last4)), { total: await withTax(admin, ctx, orgId, n.price_cents), date: n.starts_on }), n.package_code);
  }
  if (row.kind === "refunded") return refundEmail(admin, row, { read, facts, dayOf });
  if (!sub || !subFacts) return null;
  const failedCharge = async () => {
    const p = await read<{ amount_cents: number; tax_cents: number } | null>(admin.from("billing_payments").select("amount_cents, tax_cents").eq("subscription_id", sub.id).eq("status", "failed").order("charged_at", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle());
    return p ? { cents: p.amount_cents, tax: p.tax_cents, more: false } : withTax(admin, ctx, orgId, sub.price_cents);
  };
  switch (row.kind) {
    case "card_failed":
    case "card_reminder":
      if (sub.status !== "past_due" || sub.unpaid_canceled_at || !sub.failed_at || !sub.grace_until || sub.grace_until < today) return null;
      return made(cardFailedWords(subFacts, { total: await failedCharge(), charged: dayOf(sub.failed_at), until: sub.grace_until, again: row.kind === "card_reminder" }), sub.package_code);
    case "moved_to_free": {
      // They came back already, or a free period is running.
      const back = await read<{ id: string }[]>(admin.from("billing_subscriptions").select("id").eq("organization_id", orgId).neq("status", "ended"));
      if (back.length || running) return null;
      return made(movedToFreeWords(subFacts, sub.end_reason === "card_failed" ? { why: "card_failed", charged: dayOf(sub.failed_at!), until: sub.grace_until! } : { why: "year_ended", ended: sub.paid_through! }), sub.package_code);
    }
    case "renewal":
      if (sub.status !== "active" || !sub.paid_through || sub.paid_through < today) return null;
      return made(renewalWords(subFacts, sub.paid_through), sub.package_code);
    case "canceled": {
      // In a failed charge's 14 days: it stays on through the last of them.
      if (sub.unpaid_canceled_at) return made(canceledWords(subFacts, { on: dayOf(sub.unpaid_canceled_at), ends: sub.status === "past_due" ? sub.grace_until : null, again: true }), sub.package_code);
      if (!sub.canceled_at || (sub.status === "canceled" && !sub.ends_on)) return null;
      // Something follows it (a year they set up), so it isn't ending.
      const next = await read<{ how: string } | null>(admin.from("billing_next").select("how").eq("organization_id", orgId).in("how", ["saved_card", "paid"]).maybeSingle());
      if (next) return null;
      return made(canceledWords(subFacts, { on: dayOf(sub.canceled_at), ends: sub.status === "canceled" ? sub.ends_on : null }), sub.package_code);
    }
    case "host_card": {
      const host = await read<{ profiles: { full_name: string | null } | null } | null>(admin.from("organization_members").select("profiles(full_name)").eq("organization_id", orgId).eq("role", "owner").limit(1).maybeSingle());
      if (sub.status === "ended" || sub.card_user !== row.to_user) return null;
      return made(hostCardWords(subFacts, { host: host?.profiles?.full_name || "Someone else", price: sub.price_cents, next: sub.next_charge_on ?? (sub.status === "scheduled" ? sub.starts_on : null) }), sub.package_code);
    }
  }
}

type RefundEmailRow = { payment_id: string; amount_cents: number; tax_cents: number; rule: string; given_by: string; refunded_at: string; created_at: string; billing_payments: { item: string; package_code: string | null; event_type: string | null; subscription_id: string | null; method: string | null; card_brand: string | null; card_last4: string | null } | null };

/** One email for everything refunded together. */
async function refundEmail(
  admin: Admin,
  row: EmailRow,
  c: { read: <T>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>) => Promise<T>; facts: (code: string, billing: "yearly" | "monthly", card: string | null) => EmailFacts; dayOf: (iso: string) => string },
): Promise<{ words: MailWords; code: string } | null> {
  const columns = "payment_id, amount_cents, tax_cents, rule, given_by, refunded_at, created_at, billing_payments(item, package_code, event_type, subscription_id, method, card_brand, card_last4)";
  const first = await c.read<RefundEmailRow | null>(admin.from("billing_refunds").select(columns).eq("id", row.refund_id!).maybeSingle());
  if (!first?.billing_payments) return null;
  const all = await c.read<RefundEmailRow[]>(admin.from("billing_refunds").select(columns).eq("organization_id", row.organization_id).eq("created_at", first.created_at).eq("status", "done"));
  const p = first.billing_payments;
  const to = [...new Set(all.map((r) => (r.billing_payments?.method === "bank" ? "your bank account" : (cardWords(r.billing_payments?.card_brand ?? null, r.billing_payments?.card_last4 ?? null) ?? "the card that paid"))))];
  const sub = p.subscription_id ? await c.read<Sub | null>(admin.from("billing_subscriptions").select("*").eq("id", p.subscription_id).maybeSingle()) : null;
  const code = sub?.package_code ?? p.package_code ?? "free";
  // The pass is gone by now, so its order says which event it was for.
  const ordered = p.item === "pass" ? await c.read<{ events: { name: string } | null } | null>(admin.from("billing_orders").select("events(name)").eq("payment_id", first.payment_id).limit(1).maybeSingle()) : null;
  const now: RefundNow =
    first.given_by === "automatic"
      ? { now: "late" }
      : first.rule === "difference"
        ? { now: "smaller" }
        : first.given_by !== "self_serve"
          ? { now: "same" }
          : p.item === "pass"
            ? { now: "pass", event: ordered?.events?.name ?? null }
            : !sub
              ? { now: "next" }
              : sub.status === "canceled" && sub.ends_on
                ? { now: "stays", through: sub.ends_on }
                : { now: "free" };
  const f = c.facts(code, sub?.billing ?? (p.item === "monthly" ? "monthly" : "yearly"), null);
  return {
    code,
    words: refundedWords(f, {
      ...now,
      total: { cents: all.reduce((n, r) => n + r.amount_cents, 0), tax: all.reduce((n, r) => n + r.tax_cents, 0), more: false },
      on: c.dayOf(first.refunded_at),
      to: to.join(" and "),
      item: p.item === "pass" ? passLabel(p.event_type as string) : `${f.package}, ${sub?.billing ?? (p.item === "monthly" ? "monthly" : "yearly")}`,
    }),
  };
}
