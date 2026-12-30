// The Account page's payment words (approved mock-ups 09b to 09m and 07a to 07e, docs/design-reviews/
// 2026-12-15-stripe-mockups-v2): what the account pays for, what comes next, and what just happened. Facts in, words
// out; `npm test` runs it. Receipts, updating a card, refunds, and canceling come in part 3.

import { addDays, day, eachMonthOn, money, price, yearThrough, type Billing } from "./order.ts";
import { renewalReminder } from "./receipt-words.ts";

export type PaidFacts = {
  today: string;
  /** Last free day of a free period that's running. */
  free: string | null;
  sub: {
    name: string;
    code: string;
    billing: Billing;
    status: "scheduled" | "active" | "past_due" | "canceled";
    price_cents: number;
    starts_on: string | null;
    paid_through: string | null;
    next_charge_on: string | null;
    grace_until: string | null;
    ends_on: string | null;
    card: string | null;
  };
  next: { how: "saved_card" | "paid" | "monthly_change" | "after_event" | "offer"; name: string; billing: Billing; price_cents: number; starts_on: string; card: string | null } | null;
  /** The last charge that went through, tax included. */
  last: { cents: number; day: string; method: "card" | "bank" | "check"; covers_from: string | null; covers_through: string | null } | null;
  /** Sales tax is charged, and this account isn't exempt. */
  taxed: boolean;
};

export type PaidAction = { label: string; href: string; main?: boolean };
export type PaidView = {
  /** The package it's paying for. */
  code: string;
  badge: { tone: "success" | "info" | "warning"; text: string };
  lines: string[];
  rows: { label: string; value: string }[];
  /** What's set up to come after this. */
  next: string | null;
  note: string | null;
  actions: PaidAction[];
};

const ORDER = "/dashboard/order";
const KEEP = `${ORDER}?keep=1`;

export function paidView(f: PaidFacts): PaidView {
  const { sub: s, next: n, today, last } = f;
  const order = (billing: Billing) => `${ORDER}?package=${s.code}&billing=${billing}`;
  const plus = (cents: number) => `${price(cents)}${f.taxed ? " plus any sales tax" : ""}`;
  const card = (c: string | null) => (c ? [{ label: "Card", value: c }] : []);
  const lastRow = last && { label: s.billing === "monthly" ? "Last charge" : "Paid", value: s.billing === "monthly" ? `${money(last.cents)} on ${day(last.day)}` : `${money(last.cents)} by ${last.method === "bank" ? "bank account" : last.method} on ${day(last.day)}` };
  const v: PaidView = { code: s.code, badge: { tone: "success", text: "" }, lines: [], rows: [], next: null, note: null, actions: [] };

  if (n) {
    v.next =
      n.how === "paid"
        ? `Your next year is paid: ${n.name}, ${day(n.starts_on)} through ${day(yearThrough(n.starts_on))}.`
        : n.how === "saved_card"
          ? `Then ${n.name}, ${n.billing}: ${plus(n.price_cents)}${n.billing === "monthly" ? " a month" : ""} charged ${day(n.starts_on)}${n.card ? ` to ${n.card}` : ""}.`
          : n.how === "monthly_change"
            ? `Switches to ${n.name}, ${plus(n.price_cents)} a month, on ${day(n.starts_on)}.`
            : n.how === "after_event"
              ? `Switches to ${n.name} on ${day(n.starts_on)}, and we refund the difference for the months left.`
              : `Your renewal on ${day(n.starts_on)} offers ${n.name}.`;
    if (n.how !== "paid") v.actions.push({ label: n.how === "saved_card" ? "Cancel this payment" : `Keep ${s.name}`, href: KEEP });
  }

  if (s.status === "past_due") {
    v.badge = { tone: "warning", text: "Charge didn't go through" };
    v.lines = [`Your last charge for ${s.name} didn't go through. ${s.grace_until ? `If it isn't paid by ${day(s.grace_until)}, your account moves to Free. Nothing switches off before then.` : ""}`.trim()];
    v.rows = card(s.card);
    // A yearly charge can be paid again on the order page. A monthly one is tried again by Stripe (part 3: Update card).
    if (s.billing === "yearly") v.actions.unshift({ label: "Pay now", href: order("yearly"), main: true });
    else v.note = "We try the card again over the next few days.";
    return v;
  }

  if (s.status === "scheduled") {
    const start = s.starts_on!;
    if (start <= today) {
      v.badge = { tone: "info", text: "First charge today" };
      v.lines = [`Your first charge for ${s.name} is on its way. We email your receipt when it goes through.`];
      v.rows = card(s.card);
      return v;
    }
    v.badge = { tone: "info", text: `Free through ${day(f.free ?? addDays(start, -1))}` };
    if (s.billing === "monthly") {
      v.lines = [`Monthly. First charge ${plus(s.price_cents)} on ${day(start)}, then ${eachMonthOn(start)}. Charged each month until you cancel.`];
      v.rows = card(s.card);
      v.note = "We email you 7 days before the first charge. Nothing has been charged.";
    } else {
      const through = yearThrough(start);
      v.lines = [`Then ${s.name}, ${plus(s.price_cents)} charged ${day(start)}.`];
      v.rows = [{ label: "Covers", value: `${day(start)} through ${day(through)}` }, { label: "Next renewal", value: day(addDays(through, 1)) }, ...card(s.card)];
      v.note = "Yearly is paid once and never renews on its own. We email you 7 days before the charge.";
    }
    v.actions.push({ label: "Change payment setup", href: order(s.billing) }, { label: "Cancel payment setup", href: KEEP });
    return v;
  }

  if (s.status === "canceled") {
    const end = s.ends_on ?? s.paid_through ?? today;
    v.badge = { tone: "warning", text: `Canceled, ends ${day(end)}` };
    v.lines = [`${s.name} stays on through ${day(end)}, with no more charges${n ? " for monthly" : ""}.`];
    if (n) v.badge = { tone: "success", text: `Paid through ${day(end)}` };
    else v.actions.push({ label: s.billing === "monthly" ? "Restart monthly" : `Renew ${s.name}`, href: order(s.billing), main: true }, ...(s.billing === "monthly" ? [{ label: "Pay yearly instead", href: order("yearly") }] : []));
    return v;
  }

  if (s.billing === "monthly") {
    v.badge = { tone: "success", text: "Monthly" };
    v.lines = ["Charged each month until you cancel."];
    // The next charge is the last one again, unless the price is changing.
    const same = last && last.cents >= s.price_cents ? money(last.cents) : plus(s.price_cents);
    v.rows = [...(lastRow ? [lastRow] : []), ...(s.next_charge_on && (!n || n.how === "offer") ? [{ label: "Next charge", value: `${same} on ${day(s.next_charge_on)}` }] : []), ...card(s.card)];
    if (!n) v.actions.push({ label: "Switch to yearly", href: order("yearly") });
    return v;
  }

  const through = s.paid_through ?? today;
  const remind = renewalReminder(through);
  const soon = today >= remind && !n;
  v.badge = soon ? { tone: "warning", text: `Ends ${day(through)}` } : { tone: "success", text: `Paid through ${day(through)}` };
  v.lines = [
    s.starts_on && s.starts_on > today
      ? `Free through ${day(f.free ?? addDays(s.starts_on, -1))}, then your paid year runs ${day(s.starts_on)} through ${day(through)}.`
      : soon
        ? `Yearly doesn't renew on its own. To keep ${s.name}, renew by ${day(through)}.`
        : `Your paid year runs ${s.starts_on ? `${day(s.starts_on)} ` : ""}through ${day(through)}.`,
  ];
  v.rows = lastRow ? [lastRow] : [];
  if (!n && !soon) v.note = `Yearly doesn't renew on its own. Renewal reminder ${day(remind)}.`;
  if (!n || n.how === "offer") v.actions.push({ label: `Renew ${s.name}`, href: order("yearly"), main: soon });
  return v;
}

// Back from paying -------------------------------------------------------------------------------------------------
export type DoneFacts = {
  kind: "pass" | "yearly" | "monthly" | "upgrade" | "switch";
  mode: "checkout" | "save_card" | "saved_card";
  status: "open" | "processing" | "done" | "expired" | "failed";
  /** "Event Command", or "Band contest pass". */
  name: string;
  starts_on: string | null;
  today: string;
  /** Another package or year is still running first. */
  follows: boolean;
  payment: { cents: number; day: string } | null;
};
export type DoneWords = { tone: "success" | "warning" | "danger"; title: string; text: string; wait: boolean };

export function doneWords(o: DoneFacts): DoneWords {
  if (o.status === "failed") return { tone: "danger", title: "The payment didn't go through", text: "Nothing changed. You can try again with another card or bank account.", wait: false };
  if (o.status === "expired") return { tone: "warning", title: "No payment made. Nothing changed.", text: "You can start again whenever you're ready.", wait: false };
  if (o.status === "processing")
    return { tone: "success", title: "Your bank payment is on its way", text: `Banks can take up to 5 business days. We'll email you when ${o.name} is on, and you won't be charged again.`, wait: false };
  if (o.status === "open") return { tone: "success", title: "Payment received", text: "Setting it up", wait: true };
  const monthly = o.kind === "monthly" ? " monthly" : "";
  if (o.mode === "save_card") {
    const on = o.follows ? `${o.name} is set up to come next.` : `${o.name} is on${monthly}.`;
    return { tone: "success", title: `Card saved. ${on}`, text: "Nothing was charged today.", wait: false };
  }
  const paid = o.payment ? `Paid ${money(o.payment.cents)} on ${day(o.payment.day)}. ` : "";
  if (o.kind === "pass") return { tone: "success", title: `${o.name} added`, text: `${paid}The pass is for this event and can't be moved.`, wait: false };
  return { tone: "success", title: o.follows ? `Your next year of ${o.name} is paid` : `${o.name} is on${monthly}`, text: `${paid}We emailed your receipt.`, wait: false };
}

export const switchedWords = (s: string | undefined): { title: string; text: string } | null =>
  s === "now"
    ? { title: "You've switched packages", text: "What you have now is below." }
    : s === "back"
      ? { title: "You've switched packages", text: "We're refunding the difference to how you paid. Banks usually take 5 to 10 days to show it." }
    : s === "later"
      ? { title: "Your switch is set up", text: "Nothing was charged today. The dates are below, and you can take it off before then." }
      : s === "kept"
        ? { title: "It's taken off", text: "Nothing was charged. What you have now is below." }
        : null;

// Publish, when the package doesn't cover the event (08a) ------------------------------------------------------------
export type PublishPay = {
  /** "band contest pass", when there's one to buy for this event. */
  pass: string | null;
  /** The packages that let it publish, smallest first. */
  packages: string[];
  /** Only the Account Host pays; everyone else sees who to ask. */
  isHost: boolean;
  hostName: string | null;
};

export function publishPayWords(p: PublishPay, o: { event: string; types: string; now: string; included: boolean }) {
  const up = p.packages[0] ? p.packages[0] : null;
  return {
    title: o.included ? "Can't publish yet" : `${o.types[0].toUpperCase()}${o.types.slice(1)} aren't in ${o.now}`,
    text: `To publish ${o.event}, ${p.pass ? `get a ${p.pass} for this event${up ? `, or ${up}` : ""}` : `get ${up}`}.`,
  };
}
