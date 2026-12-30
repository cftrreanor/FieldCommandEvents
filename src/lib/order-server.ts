// The order pages, server side: an account's facts, what the page shows for them (src/lib/order-view.ts), and placing
// the order. Placing it works everything out again and goes ahead only if the amounts are the ones on their screen.

import "server-only";
import { createHash } from "node:crypto";
import { changePublished } from "@/lib/publish-event";
import type { SessionUser } from "@/lib/auth";
import { billingNow } from "@/lib/billing-clock";
import { billingCtx, billingDb, paymentSwitches, settle } from "@/lib/billing-run";
import { getMyOrganization, getOrigin, type Organization } from "@/lib/data";
import { includedLines, loadAccountPlan, typeWords, type AccountPlan } from "@/lib/plan";
import { day } from "@/lib/order";
import {
  DbError,
  chargeOrder,
  customerFor,
  declined,
  downgradeMonthly,
  endMonthly,
  finishSession,
  openCheckout,
  reopenOrClose,
  taxOn,
  upgradeMonthly,
  upgradePreview,
  type Ctx,
  type Line,
  type OrderRow,
} from "@/lib/order-stripe";
import { keepView, packageView, passView, type Built, type Facts, type Input, type OrderTier, type OrderView } from "@/lib/order-view";
import { isOfferedPackage, isSoldPackage, loadTiers, type Tier } from "@/lib/package-names";
import { passLabel } from "@/lib/pricing";
import { stripe } from "@/lib/stripe";
import { monthlyCharge, subscriptionNow } from "@/lib/stripe-events";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { utcToZonedDate, zoneName } from "@/lib/time";

type Admin = ReturnType<typeof createAdminClient>;

/** What they're ordering, from the page's address and choices. */
export type Ask = Input & {
  /** A package's code, or a pass for this event, or taking off what's set up next. */
  package?: string | null;
  pass?: string | null;
  keep?: boolean;
  zip?: string | null;
};
/** "yearly, 75454": what the page sends back so nobody pays an amount they didn't see. */
export type Shown = OrderView & { seen: string };
export type Quote =
  | { state: "ok"; view: Shown; teacher: { yearly: number; monthly: number | null; code: "ask" | { email: string; until: string } } | null; packageName: string }
  | { state: "nothing"; title: string; text: string }
  | { state: "error"; text: string };

const seenOf = (v: OrderView) => createHash("sha256").update(JSON.stringify([v.rows, v.button, v.lead, v.when?.value])).digest("hex").slice(0, 16);

export type Who = { org: Organization; user: SessionUser; host: { name: string } | null; isHost: boolean };

/** Who's asking and for which account. Only the Account Host pays. */
export async function orderWho(user: SessionUser): Promise<Who | null> {
  const org = await getMyOrganization();
  if (!org) return null;
  const { data, error } = await createAdminClient().from("organization_members").select("user_id, profiles(full_name)").eq("organization_id", org.id).eq("role", "owner");
  if (error) throw error;
  const isHost = (data ?? []).some((m) => m.user_id === user.id);
  const name = (data?.[0]?.profiles as unknown as { full_name: string | null } | null)?.full_name ?? null;
  return { org, user, host: name ? { name } : null, isHost };
}

type Loaded = { facts: Facts; tiers: Tier[]; customer: string | null; subscription: string | null; paymentMethod: string | null; nextOrdered: boolean; now: Date };

async function loadFacts(admin: Admin, org: Organization, target: string | null, zip: string | null | undefined): Promise<Loaded> {
  const now = await billingNow(org.id);
  const today = utcToZonedDate(now.toISOString(), org.default_timezone);
  const one = async <T>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data as T;
  };
  type Sub = { id: string; package_code: string; rate: "standard" | "teacher"; billing: "yearly" | "monthly"; status: "scheduled" | "active" | "past_due" | "canceled"; price_cents: number; starts_on: string | null; paid_through: string | null; next_charge_on: string | null; ends_on: string | null; card_brand: string | null; card_last4: string | null; stripe_subscription_id: string | null; stripe_payment_method_id: string | null };
  const [tiers, switches, row, sub, next, profile, cert, teacher, team] = await Promise.all([
    loadTiers(),
    paymentSwitches(admin),
    one<{ package: string; rate: string; free_until: string | null; subscription_status: string; stripe_customer_id: string | null }>(admin.from("organizations").select("package, rate, free_until, subscription_status, stripe_customer_id").eq("id", org.id).single()),
    one<Sub | null>(admin.from("billing_subscriptions").select("*").eq("organization_id", org.id).neq("status", "ended").maybeSingle()),
    one<{ package_code: string; how: NonNullable<Facts["next"]>["how"]; billing: "yearly" | "monthly"; starts_on: string; order_id: string | null } | null>(admin.from("billing_next").select("*").eq("organization_id", org.id).maybeSingle()),
    one<{ billing_zip: string | null } | null>(admin.from("billing_profiles").select("billing_zip").eq("organization_id", org.id).maybeSingle()),
    one<{ file_name: string | null; status: string } | null>(admin.from("tax_certificates").select("file_name, status").eq("organization_id", org.id).in("status", ["to_check", "accepted"]).order("status").order("created_at", { ascending: false }).limit(1).maybeSingle()),
    one<{ status: string } | null>(admin.from("teacher_rate_requests").select("status").eq("organization_id", org.id).neq("status", "code_sent").order("created_at", { ascending: false }).limit(1).maybeSingle()),
    // As the person asking: the same count their Account page shows.
    createClient().then((c) => loadAccountPlan(c, org.id)),
  ]);
  const [charge, block, paidTax] = await Promise.all([
    sub?.billing === "monthly"
      ? one<{ id: string; charged_at: string; covers_from: string; amount_cents: number; tax_cents: number } | null>(
          admin.from("billing_payments").select("id, charged_at, covers_from, amount_cents, tax_cents").eq("subscription_id", sub.id).eq("item", "monthly").eq("status", "paid").order("charged_at", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        )
      : null,
    target && sub?.billing === "yearly" ? admin.rpc("billing_blocking_event", { p_org: org.id, p_package: target }).then(({ data, error }) => { if (error) throw new Error(error.message); return ((data ?? []) as { id: string; name: string; event_type: string; ends_on: string }[])[0] ?? null; }) : null,
    sub?.billing === "yearly" ? one<{ amount_cents: number; tax_cents: number }[]>(admin.from("billing_payments").select("amount_cents, tax_cents").eq("subscription_id", sub.id).in("status", ["paid", "partly_refunded"])) : [],
  ]);
  const name = (code: string) => tiers.find((t) => t.code === code)?.name ?? code;
  const running = row.free_until && row.free_until >= today && ["comped", "trialing"].includes(row.subscription_status) ? row.free_until : null;
  const paid = paidTax.reduce((n, p) => n + p.amount_cents, 0);
  return {
    now,
    tiers,
    customer: row.stripe_customer_id,
    subscription: sub?.stripe_subscription_id ?? null,
    paymentMethod: sub?.stripe_payment_method_id ?? null,
    nextOrdered: Boolean(next?.order_id),
    facts: {
      orgName: org.name,
      today,
      zone: zoneName(org.default_timezone),
      free: running ? { until: running, word: row.subscription_status === "trialing" ? "trial" : "pilot" } : null,
      now: { code: row.package, name: name(row.package) },
      sub: sub && {
        package_code: sub.package_code,
        rate: sub.rate,
        billing: sub.billing,
        status: sub.status,
        price_cents: sub.price_cents,
        starts_on: sub.starts_on,
        paid_through: sub.paid_through,
        next_charge_on: sub.next_charge_on,
        ends_on: sub.ends_on,
        card: sub.card_brand && sub.card_last4 ? { brand: sub.card_brand, last4: sub.card_last4 } : null,
        inStripe: Boolean(sub.stripe_payment_method_id),
      },
      next: next && { how: next.how, name: name(next.package_code), billing: next.billing, starts_on: next.starts_on },
      lastCharge: charge && { id: charge.id, day: utcToZonedDate(charge.charged_at, org.default_timezone), covers_from: charge.covers_from, amount_cents: charge.amount_cents, tax_cents: charge.tax_cents },
      taxShare: paid ? paidTax.reduce((n, p) => n + p.tax_cents, 0) / paid : 0,
      tiers: tiers.filter((t) => t.kind === "package").map(orderTier),
      team: team?.team ?? 0,
      monthlyOn: switches.monthly,
      taxOn: switches.tax,
      zip: zip === undefined ? (profile?.billing_zip ?? null) : zip && /^\d{5}$/.test(zip) ? zip : null,
      certificate: cert && { name: cert.file_name ?? "Your certificate", accepted: cert.status === "accepted" },
      teacher: row.rate === "teacher" || ["verified", "confirmed", "approved"].includes(teacher?.status ?? ""),
      blocking: block && { id: block.id, name: block.name, ends_on: block.ends_on, type: block.event_type, noun: typeWords(block.event_type).replace(/s$/, "") },
    },
  };
}

function orderTier(t: Tier): OrderTier {
  return {
    code: t.code,
    name: t.name,
    price_year_cents: t.price_year_cents ?? null,
    price_month_cents: t.price_month_cents ?? null,
    teacher_year_cents: t.teacher_rate === false ? null : (t.teacher_year_cents ?? null),
    teacher_month_cents: t.teacher_rate === false ? null : (t.teacher_month_cents ?? null),
    event_types: t.event_types,
    max_team: t.max_team,
    event_staff: t.event_staff,
    volunteer_history: t.volunteer_history,
    included: includedLines({ own_event_types: t.event_types, one_at_a_time: t.one_at_a_time, weekly_hours: t.weekly_hours, max_team: t.max_team, event_staff: t.event_staff, volunteer_history: t.volunteer_history } as AccountPlan),
  };
}

type Worked = { built: Built; loaded: Loaded; name: string; pkg: OrderTier | null } | { nothing: { title: string; text: string } };

/** The page for what they asked for, from the account as it is right now. */
async function work(admin: Admin, ctx: Ctx, who: Who, ask: Ask): Promise<Worked> {
  const loaded = await loadFacts(admin, who.org, ask.package ?? null, ask.zip);
  const { facts, tiers } = loaded;
  const calls = {
    tax: (cents: number) => taxOn(ctx, cents, facts.zip!, Boolean(facts.certificate)),
    upgrade: (daysLeft: number) => upgradePreview(ctx, switchTo(loaded, ask.package!, facts, daysLeft)),
  };
  if (ask.keep) {
    const built = keepView(facts);
    return built ? { built, loaded, name: "", pkg: null } : { nothing: { title: "Nothing to change", text: "There's no payment or switch set up to come next." } };
  }
  if (ask.pass) {
    const { data: ev, error } = await admin.from("events").select("id, name, event_type, starts_on, status, event_passes(id)").eq("id", ask.pass).eq("organization_id", who.org.id).maybeSingle();
    if (error) throw new Error(error.message);
    const tier = ev && tiers.find((t) => t.kind === "pass" && t.event_types.includes(ev.event_type as string) && t.price_cents != null);
    if (!ev || !tier) return { nothing: { title: "Event pass", text: "We couldn't find a pass for that event. Open the event again, then try from its Publish step." } };
    if ((ev.event_passes as unknown as unknown[] | null)?.length) return { nothing: { title: "This event has its pass", text: `The pass for ${ev.name} is paid for. Go back to Publish when you're ready.` } };
    const name = passLabel(ev.event_type as string);
    const always = tiers.find((t) => isOfferedPackage(t) && t.event_types.includes(ev.event_type as string) && !t.one_at_a_time.includes(ev.event_type as string) && t.price_year_cents != null);
    const built = await passView(facts, { event_type: ev.event_type as string, name, price_cents: tier.price_cents! }, { name: ev.name as string, starts_on: ev.starts_on as string }, always ? orderTier(always) : null, calls);
    return { built, loaded, name, pkg: null };
  }
  const tier = tiers.find((t) => t.code === ask.package);
  const mine = facts.sub?.package_code === ask.package;
  if (!tier || (!isOfferedPackage(tier) && !mine)) return { nothing: { title: "Choose a package", text: "We couldn't find that package. Choose one on your Account page." } };
  const pkg = orderTier(tier);
  const built = await packageView(facts, pkg, ask, typeWords, calls);
  if (built) return { built, loaded, name: pkg.name, pkg };
  if (facts.next?.how === "paid") return { nothing: { title: "Your next year is paid", text: `${facts.next.name} starts ${day(facts.next.starts_on)}. There's nothing more to pay until it ends.` } };
  if (mine) return { nothing: { title: `You have ${pkg.name}`, text: "There's nothing to pay right now. Your Account page has your dates." } };
  return { nothing: { title: `Get ${pkg.name}`, text: "This package doesn't have a price online. Write to us, and we'll help you set it up." } };
}

const switchTo = (l: Loaded, code: string, f: Facts, daysLeft: number) => {
  const t = f.tiers.find((x) => x.code === code)!;
  const rate = f.teacher && t.teacher_month_cents != null ? ("teacher" as const) : ("standard" as const);
  return { subscription: l.subscription!, price: { code, name: t.name, rate, cents: (rate === "teacher" ? t.teacher_month_cents : t.price_month_cents)! }, daysLeft, now: l.now };
};

/** The page: its words and amounts now, or why there's nothing to order. */
export async function quote(who: Who, ask: Ask): Promise<Quote> {
  const s = stripe();
  if (!s) return { state: "error", text: "Payment isn't available right now. Try again later." };
  const admin = createAdminClient();
  try {
    const w = await work(admin, await billingCtx(admin, s), who, ask);
    if ("nothing" in w) return { state: "nothing", ...w.nothing };
    const v = w.built.view;
    const f = w.loaded.facts;
    const offer = w.pkg?.teacher_year_cents != null && !f.teacher && w.built.act.do === "order" && !f.sub ? w.pkg : null;
    return { state: "ok", view: { ...v, seen: seenOf(v) }, packageName: w.name, teacher: offer && { yearly: offer.teacher_year_cents!, monthly: f.monthlyOn ? offer.teacher_month_cents : null, code: await waitingCode(admin, who.org.id) } };
  } catch (e) {
    console.error("Working out an order failed", e);
    return { state: "error", text: "We couldn't work out the amount. Nothing was charged. Try again." };
  }
}

async function waitingCode(admin: Admin, orgId: string): Promise<"ask" | { email: string; until: string }> {
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { data } = await admin.from("teacher_rate_requests").select("school_email, code_sent_at").eq("organization_id", orgId).eq("status", "code_sent").not("code_hash", "is", null).gt("code_sent_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data?.school_email ? { email: data.school_email as string, until: new Date(new Date(data.code_sent_at as string).getTime() + 15 * 60_000).toISOString() } : "ask";
}

export type Placed = { go: string } | { changed: Quote } | { error: string };

/** Which package the page is for when its address doesn't say: the one they pay for, or the one they're trying. */
export async function defaultPackage(who: Who): Promise<string | null> {
  const admin = createAdminClient();
  const [{ data: sub }, { data: org }, tiers] = await Promise.all([
    admin.from("billing_subscriptions").select("package_code").eq("organization_id", who.org.id).neq("status", "ended").maybeSingle(),
    admin.from("organizations").select("package").eq("id", who.org.id).maybeSingle(),
    loadTiers(),
  ]);
  if (sub?.package_code) return sub.package_code as string;
  return tiers.some((t) => t.code === org?.package && isSoldPackage(t)) ? (org!.package as string) : null;
}

/** How they pay now: a monthly account changing its package stays monthly unless it asks for yearly. */
export async function defaultBilling(who: Who): Promise<"yearly" | "monthly"> {
  const { data } = await createAdminClient().from("billing_subscriptions").select("billing").eq("organization_id", who.org.id).neq("status", "ended").maybeSingle();
  return data?.billing === "monthly" ? "monthly" : "yearly";
}

const ACCOUNT = "/dashboard/account";
/** Where they land after paying: the event a pass is for, or the Account page. */
const doneUrl = (pass: string | null, order: string) => `${pass ? `/dashboard/events/${pass}` : ACCOUNT}?order=${order}`;
const TRY_AGAIN = "Something went wrong. Nothing was charged. Try again.";

/** Go ahead: to Stripe's page, or done here with the card on file. */
export async function place(who: Who, ask: Ask, seen: string, reason: string | null): Promise<Placed> {
  if (!who.isHost) return { error: "Only the Account Host can pay for the account." };
  const s = stripe();
  const admin = createAdminClient();
  if (!s || !(await paymentSwitches(admin)).card) return { error: "Payment isn't available right now. Try again later." };
  try {
    const ctx = await billingCtx(admin, s);
    const w = await work(admin, ctx, who, ask);
    if ("nothing" in w) return { changed: { state: "nothing", ...w.nothing } };
    const { view, act } = w.built;
    if (view.missing) return { error: `${view.missing} first.` };
    if (seenOf(view) !== seen) return { changed: await quote(who, ask) };
    const p: Placing = { admin, ctx, who, ask, w, view, reason: reason?.trim().slice(0, 1000) || null };
    switch (act.do) {
      case "order":
        return await placeOrder(p, act);
      case "monthly_upgrade":
        return await placeUpgrade(p, act.daysLeft);
      case "monthly_downgrade":
        return await placeNext(p, { how: "monthly_change", price: act.price, startsOn: act.startsOn, event: null });
      case "next":
        return await placeNext(p, act);
      case "keep":
        return await placeKeep(p);
      case "downgrade_now":
        return await placeDowngrade(p, act);
    }
  } catch (e) {
    // The database said no, in words meant for them.
    if (e instanceof DbError && (e.code === "P0001" || e.code === "42501")) return { error: `${e.message}.` };
    console.error("Placing an order failed", e);
    return { error: TRY_AGAIN };
  }
}

type Placing = { admin: Admin; ctx: Ctx; who: Who; ask: Ask; w: Extract<Worked, { built: Built }>; view: OrderView; reason: string | null };

/** The ZIP and Stripe's customer, up to date with what they entered. */
async function buyer(p: Placing): Promise<string> {
  const { facts, customer } = p.w.loaded;
  if (facts.zip) {
    const { error } = await p.admin.from("billing_profiles").upsert({ organization_id: p.who.org.id, billing_zip: facts.zip, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
  }
  const id = await customerFor(p.ctx, { orgId: p.who.org.id, name: p.who.org.name, email: p.who.user.email, customer, zip: facts.zip, exempt: facts.taxOn && Boolean(facts.certificate) });
  if (id !== customer) {
    const { error } = await p.admin.from("organizations").update({ stripe_customer_id: id }).eq("id", p.who.org.id);
    if (error) throw new Error(error.message);
  }
  return id;
}

async function placeOrder(p: Placing, act: Extract<Built["act"], { do: "order" }>): Promise<Placed> {
  const { ctx, who, ask, w } = p;
  const { facts } = w.loaded;
  const customer = await buyer(p);
  const taxKey = facts.taxOn ? `${facts.zip}|${facts.certificate ? "exempt" : ""}` : "off";
  const pass = act.kind === "pass" ? ask.pass! : null;
  const start = () =>
    ctx.rpc<{ status: "new" | "reuse" | "other"; order: OrderRow }>("billing_order_start", {
      p_org: who.org.id,
      p_user: who.user.id,
      p_kind: act.kind,
      p_mode: act.mode,
      p_package: w.pkg?.code ?? null,
      p_rate: rateOf(w.pkg, facts),
      p_event: pass,
      p_price: act.price,
      p_due: act.due,
      p_starts_on: act.startsOn,
      p_paid_through: act.through,
      p_counts: act.counts,
    });
  let order: OrderRow | null = null;
  for (let i = 0; i < 3 && !order; i++) {
    const got = await start();
    if (got.status === "new" || (act.mode === "saved_card" && got.status === "reuse")) order = got.order;
    else {
      const page = await reopenOrClose(ctx, got.order, got.status === "reuse", taxKey);
      if (page === "finished") return { go: doneUrl(pass, got.order.id) };
      if (page) return { go: page };
    }
  }
  if (!order) throw new Error("Another order kept getting in the way");
  if (act.mode === "saved_card") return chargeSwitch(p, act, order, customer);

  const origin = await getOrigin();
  const back = new URLSearchParams({ ...(pass ? { pass } : { package: w.pkg!.code, billing: ask.billing }), ...(ask.when ? { when: ask.when } : {}), ...(ask.setup ? { setup: "1" } : {}), left: "1" });
  const dates = act.startsOn && act.through ? ` · ${day(act.startsOn)} through ${day(act.through)}` : act.startsOn && act.mode === "save_card" ? ` · from ${day(act.startsOn)}` : "";
  const event = pass ? await eventName(p.admin, pass) : null;
  const total = p.view.rows.find((r) => r.label.startsWith("Total, charged") || r.label.startsWith("Each month"));
  try {
    const url = await openCheckout(
      ctx,
      order,
      customer,
      {
        name: act.kind === "pass" ? w.name : act.kind === "upgrade" ? `${w.name}, for the rest of your year` : p.view.rows[0].label,
        detail: event ? `For ${event}` : `${who.org.name}${dates}`,
        note: act.mode === "save_card" && act.startsOn ? `Nothing is charged today. ${total ? `${total.value}${act.kind === "monthly" ? " a month" : ""} is charged starting ${day(act.startsOn)}` : `Your first charge is ${day(act.startsOn)}`}.` : undefined,
        successUrl: `${origin}${doneUrl(pass, order.id)}`,
        cancelUrl: `${origin}/dashboard/order?${back}`,
      },
      taxKey,
    );
    return { go: url };
  } catch (e) {
    // No page to pay on, so nothing's open.
    await ctx.rpc("billing_order_close", { p_order: order.id, p_status: "expired" }).catch((x) => console.error("Closing an order failed", x));
    throw e;
  }
}

const rateOf = (pkg: OrderTier | null, f: Facts) => (pkg && ((f.teacher && pkg.teacher_year_cents != null) || (f.sub?.package_code === pkg.code && f.sub.rate === "teacher")) ? "teacher" : "standard");

async function eventName(admin: Admin, id: string) {
  const { data } = await admin.from("events").select("name").eq("id", id).maybeSingle();
  return (data?.name as string | undefined) ?? null;
}

/** 04b: monthly to yearly inside the window, with the card on file. Monthly is called off first (B11e). */
async function chargeSwitch(p: Placing, act: Extract<Built["act"], { do: "order" }>, order: OrderRow, customer: string): Promise<Placed> {
  const { ctx, w } = p;
  const { facts, subscription, paymentMethod } = w.loaded;
  const c = facts.lastCharge!;
  const month = day(c.covers_from);
  const lines: Line[] = [
    { cents: act.price, words: p.view.rows[0].label },
    { cents: -c.amount_cents, words: `Already paid for the month from ${month}` },
    ...(act.taxBack ? [{ cents: -act.taxBack, words: "Sales tax already paid for it" }] : []),
  ];
  if (subscription) await endMonthly(ctx, subscription);
  let paid = false;
  try {
    paid = await chargeOrder(ctx, order, { customer, paymentMethod: paymentMethod!, lines, words: p.view.rows[0].label });
  } catch (e) {
    if (subscription) await ctx.s.subscriptions.update(subscription, { cancel_at_period_end: false }).catch((x) => console.error("Turning monthly back on failed", x));
    throw e;
  }
  if (!paid) {
    if (subscription) await ctx.s.subscriptions.update(subscription, { cancel_at_period_end: false });
    return { error: "Your card didn't go through, so nothing changed. Use a different card, or try again." };
  }
  await settle(p.who.org.id);
  return { go: `${ACCOUNT}?order=${order.id}` };
}

/** 04c: a bigger monthly package, on as soon as the rest of this month is paid. */
async function placeUpgrade(p: Placing, daysLeft: number): Promise<Placed> {
  const { ctx, w, who } = p;
  if (!w.loaded.subscription) return { error: "Your monthly payment isn't set up in Stripe yet. Try again in a minute." };
  await buyer(p);
  const done = await upgradeMonthly(ctx, switchTo(w.loaded, p.ask.package!, w.loaded.facts, daysLeft)).catch((e) => {
    if (declined(e)) return false as const;
    throw e;
  });
  if (!done) return { error: "Your card didn't go through, so nothing changed. Try again, or write to us." };
  const db = billingDb(p.admin, ctx.s, ctx);
  await subscriptionNow(done.subscription.id, db);
  if (done.invoice) await monthlyCharge(done.invoice, db, true);
  await settle(who.org.id);
  return { go: `${ACCOUNT}?switched=now` };
}

/** Switches that charge nothing today: recorded first, then Stripe told. If Stripe doesn't take it, it comes back off. */
async function placeNext(p: Placing, n: { how: string; price: number; startsOn: string | null; event: string | null }): Promise<Placed> {
  const { ctx, w, who, ask } = p;
  const org = who.org.id;
  await buyer(p);
  await ctx.rpc("billing_set_next", { p_org: org, p_user: who.user.id, p_how: n.how, p_package: ask.package, p_price: n.price, p_starts_on: n.startsOn, p_event: n.event, p_reason: p.reason });
  const subscription = w.loaded.subscription;
  if (subscription) {
    try {
      if (n.how === "monthly_change") await downgradeMonthly(ctx, switchTo(w.loaded, ask.package!, w.loaded.facts, 0));
      if (n.how === "saved_card") await endMonthly(ctx, subscription);
    } catch (e) {
      await ctx.rpc("billing_next_drop", { p_org: org });
      throw e;
    }
  }
  await settle(org);
  return { go: `${ACCOUNT}?switched=later` };
}

/** Take off what's set up next. Stripe goes back first, so a failure leaves the switch in place on both sides. */
async function placeKeep(p: Placing): Promise<Placed> {
  const { ctx, w, who } = p;
  const { facts, subscription } = w.loaded;
  if (subscription && facts.sub && facts.next?.how === "monthly_change") {
    const t = facts.tiers.find((x) => x.code === facts.sub!.package_code)!;
    await downgradeMonthly(ctx, { subscription, price: { code: t.code, name: t.name, rate: facts.sub.rate, cents: facts.sub.price_cents } });
  }
  // Monthly was called off only for the year that was coming; one they canceled themselves stays canceled.
  if (subscription && facts.next?.how === "saved_card" && !w.loaded.nextOrdered) await ctx.s.subscriptions.update(subscription, { cancel_at_period_end: false });
  await ctx.rpc("billing_next_cancel", { p_org: who.org.id, p_user: who.user.id });
  if (subscription) await subscriptionNow(subscription, billingDb(p.admin, ctx.s, ctx));
  await settle(who.org.id);
  return { go: `${ACCOUNT}?switched=kept` };
}

/** 04f, now: the event that needs the bigger package comes down first, as its host, then the switch and its refund. */
async function placeDowngrade(p: Placing, act: Extract<Built["act"], { do: "downgrade_now" }>): Promise<Placed> {
  if (act.cancel) {
    const down = await changePublished(act.cancel.id, false);
    if (down.error) return { error: down.error };
  }
  let back: unknown;
  try {
    back = await p.ctx.rpc("billing_downgrade_now", { p_org: p.who.org.id, p_user: p.who.user.id, p_package: p.ask.package, p_price: act.price, p_reason: p.reason });
  } catch (e) {
    if (!act.cancel) throw e;
    console.error("Switching after unpublishing failed", e);
    return { error: `${act.cancel.name} is unpublished now, but the switch didn't go through. ${e instanceof DbError && e.code === "P0001" ? `${e.message}.` : "Try again."}` };
  }
  await settle(p.who.org.id);
  return { go: `${ACCOUNT}?switched=${Number(back) > 0 ? "back" : "now"}` };
}

export type OrderState = { status: "open" | "processing" | "done" | "expired" | "failed" };

/** Where an order is. Asks Stripe itself, so the page doesn't wait for the webhook. */
export async function orderState(who: Who, id: string): Promise<OrderState | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const admin = createAdminClient();
  const read = async () => (await admin.from("billing_orders").select("status, stripe_checkout_session_id").eq("id", id).eq("organization_id", who.org.id).maybeSingle()).data;
  const o = await read();
  if (!o) return null;
  const s = stripe();
  if (s && o.status === "open" && o.stripe_checkout_session_id) {
    try {
      const ctx = await billingCtx(admin, s);
      const status = await finishSession(ctx, o.stripe_checkout_session_id as string);
      if (status === "done") {
        const order = await ctx.order(id);
        // Monthly paid on Stripe's page: its subscription and first charge, without waiting for their events.
        if (order?.kind === "monthly" && order.mode === "checkout") await monthlyStarted(admin, s, ctx, o.stripe_checkout_session_id as string);
        await settle(who.org.id);
      }
      return { status };
    } catch (e) {
      console.error("Finishing an order failed; the webhook tries too", e);
    }
  }
  return { status: ((await read()) ?? o).status as OrderState["status"] };
}

async function monthlyStarted(admin: Admin, s: NonNullable<ReturnType<typeof stripe>>, ctx: Ctx, sessionId: string) {
  const session = await s.checkout.sessions.retrieve(sessionId, { expand: ["invoice"] });
  const db = billingDb(admin, s, ctx);
  const sub = typeof session.subscription === "string" ? session.subscription : (session.subscription?.id ?? null);
  await subscriptionNow(sub, db, session.metadata);
  if (sub) await ctx.rpc("billing_order_linked", { p_order: session.metadata?.order_id, p_stripe_subscription: sub });
  if (session.invoice && typeof session.invoice === "object" && session.invoice.status === "paid") await monthlyCharge(session.invoice, db, true);
}
