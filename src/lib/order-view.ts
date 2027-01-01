// What an order page says and does, worked out in one place (approved mock-ups 01a to 04f,
// docs/design-reviews/2026-12-15-stripe-mockups-v2). The page shows it, and placing the order works it out again and
// refuses if the amount changed, so nobody pays an amount they didn't see. Tax and Stripe's part-month amount come
// from injected calls, so `npm test` runs it.

import {
  addDays,
  afterEvent,
  coveredWords,
  daysBetween,
  day,
  eachMonthOn,
  money,
  monthName,
  price,
  priceOf,
  situationFor,
  yearThrough,
  type Billing,
  type CurrentSub,
  type LastCharge,
  type OrderPackage,
  type Rate,
} from "./order.ts";
import { kindFullNoun } from "./pricing.ts";
import type { Tax } from "./order-stripe.ts";

export type OrderTier = OrderPackage & { event_types: string[]; max_team: number | null; event_staff: boolean; volunteer_history: boolean; included: string[] };
export type OrderPass = { event_type: string; name: string; price_cents: number };

export type Facts = {
  orgName: string;
  /** The account's payment day. */
  today: string;
  /** "Central Time". */
  zone: string;
  /** Last free day of a free period that's running, and what we call it ("pilot"). */
  free: { until: string; word: string } | null;
  /** The package on the account now. */
  now: { code: string; name: string };
  sub: (CurrentSub & { card: { brand: string; last4: string } | null; inStripe: boolean }) | null;
  /** Set up to come next already (billing_next). */
  next: { how: "saved_card" | "paid" | "monthly_change" | "after_event" | "offer"; name: string; billing: Billing; starts_on: string } | null;
  lastCharge: LastCharge | null;
  /** Tax already paid as a share of what was paid for the year running now, for refunds. */
  taxShare: number;
  tiers: OrderTier[];
  /** People using licenses now. */
  team: number;
  monthlyOn: boolean;
  taxOn: boolean;
  zip: string | null;
  certificate: { name: string; accepted: boolean } | null;
  /** The teacher rate is confirmed for this account. */
  teacher: boolean;
  /** The last published event still to come that the chosen package doesn't include. */
  blocking: { id: string; name: string; ends_on: string; type: string; noun: string } | null;
};

export type Input = {
  billing: Billing;
  when: string | null;
  /** "Use a different card": pay on Stripe's page instead of the card on file. */
  differentCard?: boolean;
  setup?: boolean;
};

export type Row = { label: string; value: string; quiet?: boolean; strong?: boolean };
export type Fold = { title: string; lines: string[]; list?: boolean };
export type Act =
  | { do: "order"; kind: "pass" | "yearly" | "monthly" | "upgrade" | "switch"; mode: "checkout" | "save_card" | "saved_card"; price: number; due: number; startsOn: string | null; through: string | null; counts: string | null; taxBack: number }
  | { do: "next"; how: "saved_card" | "after_event" | "offer"; price: number; startsOn: string | null; event: string | null }
  | { do: "monthly_upgrade"; price: number; daysLeft: number }
  | { do: "monthly_downgrade"; price: number; startsOn: string }
  | { do: "keep" }
  | { do: "downgrade_now"; price: number; cancel: { id: string; name: string } | null };

export type OrderView = {
  title: string;
  sub: string;
  /** Yearly and monthly, with their prices; null when there's no choice. */
  segments: { value: Billing; label: string; price: string }[] | null;
  billing: Billing;
  billingNote: string | null;
  /** Said above the choices, for a switch. */
  lead: string[];
  /** The switch window's box (04b). */
  window: { until: string; counts: string } | null;
  when: { legend: string; value: string; items: { value: string; label: string; text: string }[] } | null;
  note: string | null;
  ends: { title: string; lines: string[] } | null;
  zip: { value: string; place: string | null; error: string | null } | null;
  exempt: { certificate: string | null; locked: boolean } | null;
  rows: Row[];
  /** What's charged (or given back) today, in cents, tax included: what they agree to by tapping the button. */
  total: number;
  button: string;
  under: string | null;
  hint: string | null;
  /** The button charges the saved card right here, with no page at Stripe: said before the button. */
  chargesSaved: string | null;
  /** What to know before paying, in a box right above the button. */
  know: string | null;
  otherCard: boolean;
  askWhy: boolean;
  confirm: { title: string; text: string[]; button: string } | null;
  upsell: { title: string; text: string } | null;
  folds: Fold[];
  /** Not ready to pay yet, and why. */
  missing: string | null;
  /** Another switch is set up already, and has to come off first. */
  keepFirst: string | null;
};
export type Built = { view: OrderView; act: Act };

type Calls = {
  tax: (cents: number) => Promise<Tax | "zip">;
  /** Stripe's amount for the rest of this month on a bigger package. */
  upgrade: (daysLeft: number) => Promise<{ subtotal: number; tax: number; total: number }>;
};

const per = (cents: number, billing: Billing) => `${price(cents)} a ${billing === "yearly" ? "year" : "month"}`;
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : xs.length === 2 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")}, and ${xs.at(-1)}`);
const orList = (xs: string[]) => list(xs).replace(/ and ([^ ]+( [^ ]+)*)$/, " or $1");
const shortDay = (d: string) => day(d).replace(/, \d{4}$/, "");

/** What stops when a package gives way to a smaller one, from the real package and team (B7). */
type Limits = Pick<OrderTier, "name" | "event_types" | "max_team" | "event_staff">;
export function endsLines(from: Limits, to: Limits, team: number, words: (t: string) => string): string[] {
  const lost = from.event_types.filter((t) => !to.event_types.includes(t));
  return [
    ...(lost.length ? [`You can't publish new ${orList(lost.map(words))}.`] : []),
    ...(to.max_team !== null && team > to.max_team ? [`Your team uses ${team} licenses and ${to.name} includes ${to.max_team}, so you won't be able to add anyone new.`] : []),
    ...(from.event_staff && !to.event_staff ? ["You can't add Volunteer Leads or Coordinators."] : []),
  ];
}

/** Already on the smaller package: what the team can't do now (09f, 10g). */
export const overLines = (from: Pick<OrderTier, "event_staff"> | null, now: Limits, team: number): string[] => [
  ...(now.max_team !== null && team > now.max_team ? [`Your team uses ${team} licenses and ${now.name} includes ${now.max_team}, so you can't add anyone new.`] : []),
  ...(from?.event_staff && !now.event_staff ? ["You can't add Volunteer Leads or Coordinators."] : []),
];

/** The tax row, the place beside the ZIP, and the total for an amount. */
async function taxed(f: Facts, cents: number, calls: Calls) {
  if (!f.taxOn) return { cents: 0, row: null as Row | null, place: null as string | null, zipError: null as string | null, missing: null as string | null };
  const label = f.certificate ? `Sales tax (${f.certificate.accepted ? "tax-exempt, certificate on file" : "tax-exempt"})` : "Sales tax";
  if (!f.zip) return { cents: 0, row: { label, value: f.certificate ? money(0) : "Needs your ZIP" }, place: null, zipError: null, missing: "Enter your billing ZIP" };
  const t = await calls.tax(cents);
  if (t === "zip") return { cents: 0, row: { label, value: "Needs your ZIP" }, place: null, zipError: "We don't know that ZIP. Check it, then try again.", missing: "Check your billing ZIP" };
  const where = [t.place, t.percent && `${t.percent}%`].filter(Boolean).join(" ");
  return { cents: t.cents, row: { label: !f.certificate && where ? `Sales tax (${where})` : label, value: money(t.cents) }, place: t.place, zipError: null, missing: null };
}

const REFUND_HOW = "Refunds go back to the card that paid. Get one from your Account page.";
const PAY_PAGE = "Card or bank account, on Stripe's secure page";
const savedCharge = (cents: number, card: string) => `Your ${card} is charged ${money(cents)} as soon as you pay. You don't go to Stripe's page this time.`;
const NEVER_SEE = "We never see your card number.";

function base(f: Facts, billing: Billing): OrderView {
  return {
    title: "",
    sub: "",
    segments: null,
    billing,
    billingNote: null,
    lead: [],
    window: null,
    when: null,
    note: null,
    ends: null,
    zip: null,
    exempt: null,
    rows: [],
    total: 0,
    button: "",
    under: null,
    hint: null,
    chargesSaved: null, know: null, otherCard: false,
    askWhy: false,
    confirm: null,
    upsell: null,
    folds: [],
    missing: null,
    keepFirst: null,
  };
}

/** The ZIP and tax-exempt boxes: not asked again once we have them (01e, 04). A teacher pays for their own classes, so no tax-exempt box (#33). */
function taxBoxes(f: Facts, v: OrderView, t: { place: string | null; zipError: string | null }, again: boolean, rate: Rate = "standard") {
  if (!f.taxOn) return;
  if (!(f.zip && !t.zipError && (again || f.certificate?.accepted))) v.zip = { value: f.zip ?? "", place: t.place, error: t.zipError };
  if (rate !== "teacher" && !f.certificate?.accepted) v.exempt = { certificate: f.certificate?.name ?? null, locked: false };
}

/** An event's one-time pass (01c). */
export async function passView(f: Facts, pass: OrderPass, event: { name: string; starts_on: string }, always: OrderTier | null, calls: Calls): Promise<Built> {
  const t = await taxed(f, pass.price_cents, calls);
  const v = base(f, "yearly");
  const team = f.tiers.find((x) => x.code === f.now.code)?.max_team ?? null;
  const name = pass.name[0].toLowerCase() + pass.name.slice(1);
  v.title = `Get a ${name}`;
  v.sub = `For ${event.name}, ${day(event.starts_on)}.`;
  v.lead = [`Publishes ${event.name}.${team === null ? "" : ` Your team stays at ${team} ${team === 1 ? "license" : "licenses"}.`}`];
  v.billingNote = `One payment of ${price(pass.price_cents)}. The pass is for this event only.`;
  taxBoxes(f, v, t, false);
  v.total = pass.price_cents + t.cents;
  v.rows = [{ label: pass.name, value: money(pass.price_cents) }, ...(t.row ? [t.row] : []), { label: "Due today", value: money(v.total), strong: true }];
  v.hint = "After paying, you come back to Publish.";
  v.know = "You can get a refund until you publish the event. After that, you'd have to cancel the event first.";
  v.button = `Pay ${money(v.total)} now`;
  v.under = PAY_PAGE;
  v.missing = t.missing;
  if (always?.price_year_cents != null) {
    const month = f.monthlyOn && always.price_month_cents != null ? ` or ${per(always.price_month_cents, "monthly")}` : "";
    v.upsell = { title: `Running ${kindFullNoun(pass.event_type)} every year?`, text: `${pass.event_type === "school_visit" ? "It comes" : "They come"} with ${always.name}, ${per(always.price_year_cents, "yearly")}${month}.` };
  }
  v.folds = [{ title: "Refunds", lines: ["Not used yet? You get a full refund, and the pass comes off the event.", "Once you publish the event, the pass is used. To get a refund then, cancel the event before its first day.", REFUND_HOW] }];
  return { view: v, act: { do: "order", kind: "pass", mode: "checkout", price: pass.price_cents, due: pass.price_cents, startsOn: null, through: null, counts: null, taxBack: 0 } };
}

/** A package: an order, a renewal, or a switch, whichever fits what the account has. Null when there's nothing to order. */
export async function packageView(f: Facts, pkg: OrderTier, input: Input, words: (t: string) => string, calls: Calls): Promise<Built | null> {
  const rate: Rate = f.teacher && pkg.teacher_year_cents != null ? "teacher" : (f.sub?.package_code === pkg.code ? f.sub.rate : "standard");
  const yearly = priceOf(pkg, rate, "yearly");
  const monthly = f.monthlyOn || f.sub?.billing === "monthly" ? priceOf(pkg, rate, "monthly") : null;
  let billing: Billing = (input.billing === "monthly" ? monthly : yearly) != null ? input.billing : yearly != null ? "yearly" : "monthly";
  const at = (b: Billing) => situationFor({ pkg, rate, billing: b, sub: f.sub, freeUntil: f.free?.until ?? null, today: f.today, lastCharge: f.lastCharge });
  let s = at(billing);
  // Their next year is paid already: nothing more to buy until it starts.
  if (f.next?.how === "paid") return null;
  // A paid year switches as a year.
  if (s.kind.startsWith("yearly_") && billing === "monthly") {
    billing = "yearly";
    s = at(billing);
  }
  if (s.kind === "same" && billing === "monthly" && yearly != null) {
    billing = "yearly";
    s = at(billing);
  }
  if (s.kind === "same" || s.kind === "none") return null;
  const cents = (billing === "yearly" ? yearly : monthly)!;
  const v = base(f, billing);
  const card = f.sub?.card ? `${f.sub.card.brand} ending ${f.sub.card.last4}` : null;
  const from = f.tiers.find((t) => t.code === f.sub?.package_code) ?? null;
  const line = `${pkg.name}, ${billing}${rate === "teacher" ? ", teacher rate" : ""}`;
  const included: Fold = { title: "What's included", lines: pkg.included, list: true };

  if (s.kind === "order") {
    const renew = s.later === "renew";
    const start = s.start;
    const through = yearThrough(start);
    const next = `Renew by ${day(through)}.`;
    const both = yearly != null && monthly != null;
    v.title = input.setup ? "Set up payment" : renew ? `Renew ${pkg.name}` : `Get ${pkg.name}`;
    v.sub = input.setup
      ? `You're piloting ${f.now.name} free through ${day(f.free!.until)}. Set up payment now so it keeps going on ${day(start)}.${billing === "monthly" ? " Nothing is charged today." : ""}`
      : renew
        ? `For ${f.orgName}. Paid through ${day(f.sub!.paid_through!)}.`
        : `For ${f.orgName}. You're the Account Host, so you choose and pay.${f.free ? ` Your ${f.free.word} is free through ${day(f.free.until)}.` : ""}`;
    if (both) v.segments = [{ value: "yearly", label: "Yearly", price: per(yearly, "yearly") }, { value: "monthly", label: "Monthly", price: per(monthly, "monthly") }];
    const saves = both ? monthly * 12 - yearly : 0;
    v.billingNote =
      billing === "monthly"
        ? "Monthly is charged each month until you cancel."
        : `Yearly is paid once and never renews on its own.${!renew && saves > 0 && rate === "standard" ? ` It costs ${price(saves)} less than 12 months of monthly.` : ""}`;
    const t = await taxed(f, cents, calls);
    const total = cents + t.cents;
    // Already chosen "pay today", or nothing to wait for.
    const later = s.later && (billing === "monthly" || input.when !== "today");
    if (s.later) {
      const first = s.later === "free" ? "When your free period ends. " : s.later === "follow" ? `When your paid month ends. ` : "";
      v.when = {
        legend: renew ? "When should you pay?" : "When do you want to pay?",
        value: later ? "later" : "today",
        items: [
          {
            value: "later",
            label: `Pay on ${day(start)}`,
            text: `${first}Nothing is charged today. ${billing === "monthly" ? `Then ${eachMonthOn(start)}.` : `Covers ${day(start)} through ${day(through)}. ${next}`}`,
          },
          ...(billing === "yearly"
            ? [
                {
                  value: "today",
                  label: "Pay today",
                  text:
                    s.later === "free"
                      ? `Charged ${money(total)} today. You stay free through ${day(f.free!.until)}, then your paid year runs to ${day(through)}. That's ${coveredWords(f.today, through)} covered for one payment. ${next}`
                      : `Charged ${money(total)} today. Your ${renew ? "next year still" : "year"} covers ${day(start)} through ${day(through)}. ${next}`,
                },
              ]
            : []),
        ],
      };
    } else if (billing === "yearly") v.billingNote += ` Covers ${day(start)} through ${day(through)}. ${next}`;
    taxBoxes(f, v, t, false, rate);
    v.missing = t.missing;
    v.rows = [{ label: line, value: money(cents) }, ...(t.row ? [t.row] : [])];
    if (later) {
      v.rows.push({ label: billing === "monthly" ? `Each month, from ${day(start)}` : `Total, charged ${day(start)}`, value: money(total) }, { label: "Due today", value: money(0), strong: true });
      v.button = "Save card";
      const charge = `the ${billing === "monthly" ? "first " : ""}payment goes through`;
      v.under = input.setup
        ? `Save your card today, and we'll remind you 7 days before the payment goes through on ${day(start)}. Change or cancel any time before then.`
        : `Save your card today, and we'll remind you 7 days before ${charge}.`;
    } else {
      v.total = total;
      v.rows.push({ label: "Due today", value: money(total), strong: true });
      v.hint = NEVER_SEE;
      v.button = `Pay ${money(total)} now`;
      v.under = PAY_PAGE;
    }
    v.folds = [
      included,
      ...(billing === "monthly"
        ? [
            {
              title: "Canceling and refunds",
              lines: [
                `Cancel any time from your Account page. ${pkg.name} stays on through the month you've paid for.`,
                "A month you haven't used is refunded: nothing published that month, and no published event still to come. An event you cancel before its first day doesn't count.",
                "Refunds go back to the card that paid.",
              ],
            },
          ]
        : [
            { title: "Renewing", lines: ["Yearly never renews on its own. We'll email you a month before it ends, and you choose whether to renew."] },
            {
              title: "Refunds",
              lines: [
                ...(s.later ? [`Until your paid year starts on ${day(start)}, a refund is always full${s.later === "free" ? ", and your free period carries on" : ""}.`] : []),
                `${s.later ? "After that, a" : "A"} full refund within 30 days if you haven't published an event under ${pkg.name}. An event you cancel before its first day doesn't count. Later, you get back the whole months left.`,
                REFUND_HOW,
              ],
            },
          ]),
      ...(rate === "teacher" ? [{ title: "About the teacher rate", lines: ["It's for a classroom teacher using this for their own classes. We check each school email afterward. If we can't confirm one, this payment stays as it is, and the next is at the regular price."] }] : []),
    ];
    return {
      view: v,
      act: { do: "order", kind: billing, mode: later ? "save_card" : "checkout", price: cents, due: cents, startsOn: start, through: billing === "yearly" ? through : null, counts: null, taxBack: 0 },
    };
  }

  const sub = f.sub!;
  if (s.kind === "to_yearly" || s.kind === "to_yearly_window") {
    const same = sub.package_code === pkg.code;
    const start = s.start;
    const through = yearThrough(start);
    const next = `Renew by ${day(through)}.`;
    v.title = same ? `Switch ${pkg.name} to yearly` : `Switch to ${pkg.name}, yearly`;
    v.sub = `${f.orgName} pays ${from?.name ?? "its package"} monthly. ${s.kind === "to_yearly_window" ? `You paid for ${monthName(s.counts.covers_from)} on ${day(s.counts.day)}.` : `Your paid month ends ${day(addDays(start, -1))}.`}`;
    if (s.kind === "to_yearly_window") {
      const c = s.counts;
      const month = monthName(c.covers_from);
      const paid = c.amount_cents + c.tax_cents;
      // With a certificate on file now, the tax they paid that month comes back too.
      const taxBack = f.certificate ? c.tax_cents : 0;
      const due = cents - c.amount_cents - taxBack;
      const t = await taxed(f, cents - c.amount_cents, calls);
      const total = due + t.cents;
      // The whole year's tax is the difference's tax plus the tax already paid.
      const fullTax = f.certificate ? 0 : t.cents + c.tax_cents;
      v.window = { until: `Switch by ${day(s.lastDay)} at 11:59 PM ${f.zone}`, counts: `and this ${money(paid)} counts toward it.` };
      v.lead = [
        `Your year starts ${start.endsWith("-01") ? `at the start of ${month}` : day(start)} and covers ${day(start)} through ${day(through)}. ${next}`,
        `Yearly is paid once and never renews on its own. Monthly stops: there's no ${day(sub.next_charge_on ?? addDays(start, 30))} charge.`,
      ];
      taxBoxes(f, v, t, true, rate);
      v.missing = t.missing;
      v.total = total;
      v.rows = [
        { label: line, value: money(cents) },
        ...(t.row ? [{ ...t.row, value: t.missing ? t.row.value : money(fullTax) }, { label: "Total for the year", value: money(cents + fullTax) }] : []),
        { label: `Already paid for ${month}${c.tax_cents ? ` (${money(c.amount_cents)} plus ${money(c.tax_cents)} tax)` : ""}`, value: `− ${money(paid)}` },
        { label: "Due today", value: money(total), strong: true },
      ];
      const saved = card && sub.inStripe && !input.differentCard;
      v.button = saved ? `Pay ${money(total)} with ${card}` : `Pay ${money(total)} now`;
      v.under = saved ? null : PAY_PAGE;
      v.otherCard = Boolean(saved);
      v.chargesSaved = saved && !v.missing ? savedCharge(total, card!) : null;
      return { view: v, act: { do: "order", kind: "switch", mode: saved ? "saved_card" : "checkout", price: cents, due, startsOn: start, through, counts: c.id, taxBack } };
    }
    const t = await taxed(f, cents, calls);
    const total = cents + t.cents;
    const today = input.when === "today" || !card || !sub.inStripe;
    v.lead = [
      `Your year starts ${day(start)}, when your paid month ends, and covers ${day(start)} through ${day(through)}. ${next}`,
      `Yearly is paid once and never renews on its own. Monthly stops: there's no ${day(start)} monthly charge.`,
    ];
    v.when = {
      legend: "When should you pay?",
      value: today ? "today" : "later",
      items: [
        ...(card && sub.inStripe ? [{ value: "later", label: `Charge ${money(total)} on ${day(start)}`, text: `To ${card}. Nothing is charged today.` }] : []),
        { value: "today", label: `Pay ${money(total)} today`, text: `Your year still starts ${day(start)}.` },
      ],
    };
    taxBoxes(f, v, t, true, rate);
    v.missing = t.missing;
    v.total = today ? total : 0;
    v.rows = [
      { label: line, value: money(cents) },
      ...(t.row ? [t.row] : []),
      ...(today ? [] : [{ label: `Total, charged ${day(start)}`, value: money(total) }]),
      { label: "Due today", value: money(v.total), strong: true },
    ];
    v.button = today ? `Pay ${money(total)} now` : "Switch to yearly";
    v.under = today ? PAY_PAGE : null;
    return {
      view: v,
      act: today
        ? { do: "order", kind: "yearly", mode: "checkout", price: cents, due: cents, startsOn: start, through, counts: null, taxBack: 0 }
        : { do: "next", how: "saved_card", price: cents, startsOn: start, event: null },
    };
  }

  v.title = `Switch to ${pkg.name}`;
  const adds = from ? pkg.event_types.filter((t) => !from.event_types.includes(t)) : [];
  const addsFold: Fold = {
    title: `What ${pkg.name} adds`,
    list: true,
    lines: [
      ...adds.map((t) => words(t).replace(/^./, (c) => c.toUpperCase())),
      ...(from && from.max_team !== null && (pkg.max_team === null || pkg.max_team > from.max_team) ? [pkg.max_team === null ? "Unlimited licenses" : `${pkg.max_team} licenses, up from ${from.max_team}`] : []),
      ...(from && !from.event_staff && pkg.event_staff ? ["Volunteer Leads and Coordinators"] : []),
      ...(from && !from.volunteer_history && pkg.volunteer_history ? ["Volunteer tracking across your events"] : []),
    ],
  };

  if (s.kind === "monthly_upgrade") {
    const end = sub.next_charge_on ?? addDays(f.today, 30);
    const left = Math.max(1, daysBetween(f.today, end));
    const month = await taxed(f, cents, calls);
    // Stripe has the smaller package's price already, so the difference would come out wrong.
    const pending = f.next?.how === "monthly_change" ? f.next : null;
    const nowPart = month.missing || pending ? null : await calls.upgrade(left);
    const whole = daysBetween(sub.paid_through ? addMonthsBack(end) : f.today, end);
    const diff = cents - sub.price_cents;
    // The sum is shown only when it's exactly what Stripe charges.
    const sum = nowPart && Math.round((diff * left) / whole) === nowPart.subtotal ? ` (${price(diff)} × ${left}/${whole})` : "";
    const monthTotal = cents + month.cents;
    v.sub = `${f.orgName} pays ${from?.name ?? "its package"} monthly, ${per(sub.price_cents, "monthly")}.`;
    v.lead = nowPart
      ? [`${pkg.name} starts as soon as it's paid. You pay ${money(nowPart.total)} today for the rest of this month, then ${money(monthTotal)} on ${eachMonthOn(end).replace(/ of each month.*/, "")}.`]
      : [`${pkg.name} starts as soon as it's paid. You pay today for the rest of this month.`];
    taxBoxes(f, v, month, true, rate);
    v.missing = month.missing;
    if (pending) {
      v.lead = [`You're set to switch to ${pending.name} on ${day(pending.starts_on)}. Keep ${from?.name ?? "your package"} first, then come back to switch to ${pkg.name}.`];
      v.keepFirst = `Keep ${from?.name ?? "your package"}`;
      v.missing = v.keepFirst;
    }
    v.total = nowPart?.total ?? 0;
    v.rows = nowPart
      ? [
          { label: `Rest of ${monthName(f.today)}: ${shortDay(f.today)} through ${day(addDays(end, -1))}${sum}`, value: money(nowPart.subtotal) },
          ...(month.row ? [{ label: month.row.label, value: money(nowPart.tax) }] : []),
          { label: "Due today", value: money(nowPart.total), strong: true },
          { label: `Then each month from ${day(end)}${f.taxOn && month.cents ? ` (${price(cents)} plus tax)` : ""}`, value: money(monthTotal) },
        ]
      : [];
    v.billingNote = "Monthly is charged each month until you cancel.";
    v.button = `Pay ${money(v.total)} with ${card ?? "your card"}`;
    v.chargesSaved = v.missing || !v.total ? null : savedCharge(v.total, card ?? "saved card");
    v.folds = [addsFold];
    return { view: v, act: { do: "monthly_upgrade", price: cents, daysLeft: left } };
  }

  if (s.kind === "monthly_downgrade") {
    const t = await taxed(f, cents, calls);
    const until = addDays(s.start, -1);
    v.sub = `${f.orgName} pays ${from?.name ?? "its package"} monthly, ${per(sub.price_cents, "monthly")}.`;
    v.lead = [
      `${pkg.name} starts ${day(s.start)}, at your next charge: ${t.cents ? `${money(cents + t.cents)} a month (${price(cents)} plus sales tax)` : per(cents, "monthly")}. ${from?.name ?? "Your package"} stays on through ${day(until)}. Nothing is refunded.`,
    ];
    const lines = from ? endsLines(from, pkg, f.team, words) : [];
    if (lines.length) v.ends = { title: `When ${from!.name} ends on ${day(until)}`, lines };
    v.rows = [{ label: "Due today", value: money(0), strong: true }];
    v.button = `Switch on ${day(s.start)}`;
    return { view: v, act: { do: "monthly_downgrade", price: cents, startsOn: s.start } };
  }

  const old = sub.price_cents;
  const n = s.months;
  const whole = `${n} ${n === 1 ? "month" : "months"}`;
  v.sub = `${f.orgName} has ${from?.name ?? "a package"}, paid through ${day(s.through)}.`;
  if (s.kind === "yearly_upgrade") {
    const t = await taxed(f, s.differenceCents, calls);
    v.lead = [
      `You pay the difference for the ${n === 1 ? "whole month" : `${n} whole months`} left. ${pkg.name} switches on when it's paid, and your year still ends ${day(s.through)}, so renew by then.`,
    ];
    taxBoxes(f, v, t, true, rate);
    v.missing = t.missing;
    v.total = s.differenceCents + t.cents;
    const big = Math.round((cents * n) / 12);
    v.rows = [
      { label: `${pkg.name} for ${whole} (${price(cents)} × ${n}/12)`, value: money(big) },
      { label: `${from?.name ?? "Your package"} for ${whole}, already paid (${price(old)} × ${n}/12)`, value: `− ${money(big - s.differenceCents)}` },
      { label: "Difference", value: money(s.differenceCents) },
      ...(t.row ? [t.row] : []),
      { label: "Due today", value: money(v.total), strong: true },
    ];
    v.button = `Pay ${money(v.total)} now`;
    v.under = PAY_PAGE;
    v.folds = [addsFold];
    // Less than a whole month left: there's no difference to pay, so there's nothing to charge for.
    if (s.differenceCents === 0) v.missing = `Your year ends ${day(s.through)}. Renew with ${pkg.name} instead`;
    return { view: v, act: { do: "order", kind: "upgrade", mode: "checkout", price: cents, due: s.differenceCents, startsOn: f.today, through: s.through, counts: null, taxBack: 0 } };
  }

  // Yearly to a smaller package (04f).
  const b = f.blocking && f.blocking.ends_on <= s.through ? f.blocking : null;
  const renewal = addDays(s.through, 1);
  const after = b ? afterEvent({ fromCents: old, toCents: cents, eventEnds: b.ends_on, through: s.through }) : null;
  const withTax = (c: number) => c + Math.round(c * f.taxShare);
  const values = [...(after ? ["after_event"] : []), "now", "renewal"];
  const when = input.when && values.includes(input.when) ? input.when : values[0];
  const back = when === "now" ? s.differenceCents : when === "after_event" ? after!.cents : 0;
  const fromName = from?.name ?? "Your package";
  const forMonths = after?.names.length ? ` for ${list(after.names)}` : "";
  v.when = {
    legend: "When should it switch?",
    value: when,
    items: [
      ...(after && b
        ? [
            {
              value: "after_event",
              label: `After ${b.name}, on ${day(after.start)}`,
              text: `${fromName} stays on through your ${shortDay(b.ends_on)} ${b.noun}. ${pkg.name} starts ${shortDay(after.start)}${after.cents ? `, and we refund ${money(withTax(after.cents))} that day${forMonths}` : ", with less than a month left to refund"}.`,
            },
          ]
        : []),
      {
        value: "now",
        label: b ? `Now, and cancel ${b.name}` : "Now",
        text: `${pkg.name} starts today.${b ? ` ${b.name} is canceled, and you get` : " You get"} back ${b ? "the full " : ""}${money(withTax(s.differenceCents))} today for the ${whole} left.`,
      },
      { value: "renewal", label: `At renewal on ${day(renewal)}`, text: `${fromName} stays on through ${day(s.through)}. Your renewal offers ${pkg.name} at ${price(cents)}. Nothing is refunded.` },
    ],
  };
  if (after && b) {
    v.note = `You have ${b.name} on ${day(b.ends_on)}, which ${pkg.name} doesn't include. Keep it and switch after${after.cents ? `, with ${money(withTax(after.cents))} back${forMonths}` : ""}, or switch now and it's canceled, with the full ${money(withTax(s.differenceCents))} back.`;
  }
  const on = when === "now" ? f.today : when === "renewal" ? renewal : after!.start;
  const lines = from ? endsLines(from, pkg, f.team, words) : [];
  if (lines.length) v.ends = { title: `When ${fromName} ends on ${day(when === "renewal" ? s.through : on)}`, lines };
  if (when !== "renewal") {
    const full: Row = { label: `Full difference, ${whole} ((${price(old)} − ${price(cents)}) × ${n}/12)`, value: money(s.differenceCents), quiet: when === "after_event" };
    const taxBack = withTax(back) - back;
    v.rows = [
      full,
      ...(when === "after_event" ? [{ label: `After ${b!.name}: ${list(after!.names)} (${price(old - cents)} × ${after!.months}/12)`, value: money(back) }] : []),
      ...(taxBack || f.taxOn ? [{ label: taxBack ? "Sales tax you paid on it" : f.certificate ? "Sales tax (tax-exempt)" : "Sales tax", value: money(taxBack) }] : []),
      { label: `Back to ${card ?? "the card that paid"} ${when === "now" ? "today" : `on ${day(on)}`}`, value: money(back + taxBack), strong: true },
    ];
    v.total = back + taxBack;
  } else v.rows = [{ label: "Due today", value: money(0), strong: true }];
  v.askWhy = true;
  v.button = when === "now" ? "Switch today" : when === "renewal" ? `Switch at renewal` : `Switch on ${day(on)}`;
  if (when === "after_event") v.under = `If ${b!.name} moves, the switch moves with it.`;
  if (when === "now" && b) {
    v.confirm = {
      title: `Cancel ${b.name} and switch?`,
      text: [`${b.name}'s public page comes down, and sign-up and registration close. It becomes a draft, with everything in it kept.`, "Nobody is emailed about it, so tell the people coming before you switch.", `${pkg.name} doesn't include ${words(b.type)}, so you can't publish it again without a pass.`],
      button: "Cancel it and switch",
    };
  }
  return {
    view: v,
    act:
      when === "now"
        ? { do: "downgrade_now", price: cents, cancel: b ? { id: b.id, name: b.name } : null }
        : { do: "next", how: when === "renewal" ? "offer" : "after_event", price: cents, startsOn: null, event: b?.id ?? null },
  };
}

/** Take off what's set up to come next, before its day (no mock-up of its own: the switch screens' look). Null when nothing is. */
export function keepView(f: Facts): Built | null {
  const v = base(f, f.sub?.billing ?? "yearly");
  const name = f.tiers.find((t) => t.code === f.sub?.package_code)?.name ?? "your package";
  const n = f.next;
  v.rows = [{ label: "Due today", value: money(0), strong: true }];
  if (n && n.how !== "paid") {
    const renewal = n.how === "saved_card" && f.sub?.billing === "yearly";
    const follows = n.how === "saved_card" && f.sub?.status === "canceled" && f.sub.billing === "monthly" && n.billing === "monthly";
    v.title = renewal || follows ? `Cancel the ${day(n.starts_on)} payment` : `Keep ${name}`;
    v.sub = n.how === "offer" ? `Your renewal on ${day(n.starts_on)} offers ${n.name}.` : renewal || follows ? `${n.name}, ${n.billing}, is set to be charged on ${day(n.starts_on)}.` : `You're set to switch to ${n.name}, ${n.billing}, on ${day(n.starts_on)}.`;
    v.lead = [
      renewal || follows
        ? `Nothing is charged on ${day(n.starts_on)}, and ${name} runs through ${day(addDays(n.starts_on, -1))}.`
        : `${name} carries on as it is${f.sub?.billing === "monthly" ? `, and your next charge is ${price(f.sub.price_cents)}${f.taxOn && !f.certificate ? " plus any sales tax" : ""} on ${day(n.starts_on)}` : ""}.`,
    ];
    v.button = renewal || follows ? "Cancel this payment" : `Keep ${name}`;
    return { view: v, act: { do: "keep" } };
  }
  if (f.sub?.status === "scheduled" && f.sub.starts_on && f.sub.starts_on > f.today) {
    v.title = `Cancel ${name}`;
    v.sub = `Your first payment is set for ${day(f.sub.starts_on)}.`;
    v.lead = [`Nothing has been charged, and nothing will be.${f.free ? ` You stay free through ${day(f.free.until)}.` : ""} You can set up payment again any time.`];
    v.button = "Cancel this payment";
    return { view: v, act: { do: "keep" } };
  }
  return null;
}

const addMonthsBack = (end: string) => {
  const d = new Date(`${end}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 10);
};
