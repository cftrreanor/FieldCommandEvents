// The Account page's payment words (approved mock-ups 09b to 09m and 07a to 07e, docs/design-reviews/
// 2026-12-15-stripe-mockups-v2): what the account pays for, what comes next, and what just happened. Facts in, words
// out; `npm test` runs it. What canceling gives back is in cancel-words.ts.

import type { CancelView } from "./cancel-words.ts";
import { addDays, day, daysBetween, eachMonthOn, money, price, yearThrough, type Billing } from "./order.ts";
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
  /** The charge that didn't go through, tax included. */
  failed?: { cents: number; day: string } | null;
  /** They canceled in a failed charge's 14 days: the day. It stays on through grace_until, and nothing is charged. */
  leaving?: string | null;
  /** The day they canceled. */
  canceled?: string | null;
  /** What stops when the package ends (B7). */
  ends?: string[];
  /** Another person's card pays (the Account Host changed): their name (B11b). */
  otherCard?: string | null;
  /** Switching to yearly counts this month's charge until then: "Apr 3, 2028 at 11:59 PM Central Time" (B11e+). */
  switchBy?: string | null;
  /** What canceling or a refund would do, for the Account Host. */
  cancel?: CancelView | null;
  cancelNext?: CancelView | null;
  /** The last refund, while it's news. */
  refund?: RefundFact | null;
};
export type RefundFact = { cents: number; day: string; to: string; done: boolean };

export type PaidAction = { label: string; href?: string; /** Update the card, restart monthly, or open a cancel or refund question. */ do?: "card" | "restart" | CancelView; /** The card's one button; the rest are rows in its list. */ main?: boolean; /** A line under the row. */ sub?: string; /** Stops or gives back something: at the end of the list. */ last?: boolean };
export type PaidView = {
  /** The package it's paying for. */
  code: string;
  badge: { tone: "success" | "info" | "warning"; text: string };
  lines: string[];
  rows: { label: string; value: string }[];
  /** What's set up to come after this. */
  next: string | null;
  note: string | null;
  /** What stops when it ends, by name (B7). */
  ends: { title: string; lines: string[] } | null;
  refund: string | null;
  actions: PaidAction[];
};

/** The refunds given since this package started. An older package's refund would read as this one's money back. */
export const refundsSince = <T extends { created_at: string }>(rows: T[], started: string) => rows.filter((r) => new Date(r.created_at) >= new Date(started));
export const refundLine = (r: RefundFact) => (r.done ? `Refunded on ${day(r.day)}: ${money(r.cents)} went back to ${r.to}.` : `${money(r.cents)} is on its way back to ${r.to}.`);

const ORDER = "/dashboard/order";
const KEEP = `${ORDER}?keep=1`;

export function paidView(f: PaidFacts): PaidView {
  const { sub: s, next: n, today, last } = f;
  const order = (billing: Billing) => `${ORDER}?package=${s.code}&billing=${billing}`;
  const plus = (cents: number) => `${price(cents)}${f.taxed ? " plus any sales tax" : ""}`;
  const card = (c: string | null) => (c ? [{ label: "Card", value: c }] : []);
  const lastRow = last && { label: s.billing === "monthly" ? "Last charge" : "Paid", value: s.billing === "monthly" ? `${money(last.cents)} on ${day(last.day)}` : `${money(last.cents)} by ${last.method === "bank" ? "bank account" : last.method} on ${day(last.day)}` };
  const v: PaidView = { code: s.code, badge: { tone: "success", text: "" }, lines: [], rows: [], next: null, note: null, ends: null, refund: f.refund ? refundLine(f.refund) : null, actions: [] };
  const update: PaidAction = { label: f.otherCard ? "Use your own card" : "Update card", do: "card" };
  const cancel = f.cancel ? [{ label: f.cancel.link, do: f.cancel, last: true }] : [];
  const stops = (on: string) => (f.ends?.length ? { title: `When ${s.name} ends on ${day(on)}:`, lines: f.ends } : null);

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
    if (n.how === "paid" && f.cancelNext) v.actions.push({ label: f.cancelNext.link, do: f.cancelNext, last: true });
    if (n.how !== "paid") v.actions.push(n.how === "saved_card" ? { label: "Cancel this payment", href: KEEP, last: true } : { label: `Keep ${s.name}`, href: KEEP });
  }

  if (s.status === "past_due" && f.leaving && s.grace_until) {
    v.badge = { tone: "warning", text: `Canceled, ends ${day(s.grace_until)}` };
    v.lines = [`You canceled on ${day(f.leaving)}. ${s.name} stays on through ${day(s.grace_until)}, with no more charges, and nothing is owed.`];
    v.ends = stops(s.grace_until);
    v.actions.push({ label: `Keep ${s.name}`, href: order(s.billing), main: true });
    return v;
  }
  if (s.status === "past_due") {
    v.badge = { tone: "warning", text: "Charge didn't go through" };
    const by = s.grace_until ? day(s.grace_until) : null;
    v.lines = [
      `Your ${f.failed ? `${money(f.failed.cents)} charge on ${day(f.failed.day)}` : `last charge for ${s.name}`} didn't go through`,
      ...(by ? [`Update your card by ${by}. If it isn't paid by then, ${s.billing === "monthly" ? "monthly" : s.name} stops and your account moves to Free. Nothing switches off before then.`] : []),
    ];
    v.rows = card(s.card);
    v.note = `The new card is charged ${f.failed ? money(f.failed.cents) : price(s.price_cents)} right away.`;
    v.actions.unshift({ ...update, main: true });
    v.actions.push(...cancel);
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
      v.rows = [{ label: "Covers", value: `${day(start)} through ${day(through)}` }, { label: "Renew by", value: day(through) }, ...card(s.card)];
      v.note = `Yearly is paid once and never renews on its own. We email you 7 days before the charge. If you pay now, your year still covers ${day(start)} through ${day(through)}.`;
    }
    // Paying early doesn't move the year (#41).
    if (s.billing === "yearly") v.actions.push({ label: `Pay ${f.taxed ? "" : `${price(s.price_cents)} `}now`, href: `${order("yearly")}&when=today`, main: true });
    v.actions.push({ label: "Change payment setup", href: order(s.billing), sub: "Yearly or monthly, and when you pay" }, update, { label: "Cancel payment setup", href: KEEP, last: true });
    return v;
  }

  if (s.status === "canceled") {
    const end = s.ends_on ?? s.paid_through ?? today;
    const monthly = s.billing === "monthly";
    v.lines = [`${f.canceled && monthly && !n ? `You canceled monthly on ${day(f.canceled)}. ` : ""}${s.name} stays on through ${day(end)}, with no more charges${n ? " for monthly" : ""}.`];
    if (n) {
      v.badge = { tone: "success", text: `Paid through ${day(end)}` };
      return v;
    }
    v.badge = { tone: "warning", text: monthly ? `Canceled, ends ${day(end)}` : `Ends ${day(end)}` };
    v.ends = stops(end);
    v.actions.push(monthly ? { label: "Restart monthly", do: "restart", main: true } : { label: `Renew ${s.name}`, href: order("yearly"), main: true }, ...(monthly ? [{ label: "Pay yearly instead", href: order("yearly") }] : []));
    return v;
  }

  if (s.billing === "monthly") {
    v.badge = { tone: "success", text: "Monthly" };
    v.lines = ["Charged each month until you cancel."];
    // The next charge is the last one again, unless the price is changing.
    const same = last && last.cents >= s.price_cents ? money(last.cents) : plus(s.price_cents);
    v.rows = [...(lastRow ? [lastRow] : []), ...(s.next_charge_on && (!n || n.how === "offer") ? [{ label: "Next charge", value: `${same} on ${day(s.next_charge_on)}` }] : []), ...card(s.card)];
    if (f.otherCard) v.lines.push(`Monthly is paid with ${possessive(f.otherCard)} card. We've told ${f.otherCard.split(" ")[0]}. Nothing changes until one of you acts.`);
    if (!n) v.actions.push({ label: "Switch to yearly", href: order("yearly"), ...(f.switchBy && last ? { sub: `By ${f.switchBy}, this ${money(last.cents)} counts toward it` } : {}) });
    v.actions.push(update, ...cancel);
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
  // The last week says it in days (09e).
  const left = daysBetween(today, through);
  if (soon && left <= 7) v.badge.text = left < 0 ? `Ended ${day(through)}` : left < 1 ? "Ends today" : `Ends in ${left} ${left === 1 ? "day" : "days"}`;
  if (soon) v.ends = stops(through);
  if (!n || n.how === "offer") v.actions.push({ label: `Renew ${s.name}`, href: order("yearly"), main: soon });
  if (f.cancel?.line && !n) v.note = [v.note, f.cancel.line].filter(Boolean).join(" ");
  v.actions.push(...cancel);
  return v;
}

const possessive = (name: string) => (name.endsWith("s") ? `${name}'` : `${name}'s`);

// After it ended (09f, 09n, 09q) -----------------------------------------------------------------------------------
export type EndedFacts = {
  org: string;
  name: string;
  code: string;
  billing: Billing;
  why: "card_failed" | "year_ended" | "canceled" | "refunded" | "invoice_unpaid" | "closed";
  /** What the team can't add on Free. */
  over: string[];
  /** The Account Host's name, for a Co-host reading it. */
  host: string | null;
};
export function endedWords(f: EndedFacts): { text: string; over: string[]; action: PaidAction | null } {
  const renew = f.why === "year_ended";
  const why = f.why === "card_failed" ? `Your last charge wasn't paid in time, so ${f.name} stopped. Nothing is owed. ` : f.why === "refunded" && f.billing === "monthly" ? "Monthly stopped. " : "";
  const get = renew ? `renew ${f.name}` : `get ${f.name} again`;
  return {
    text: `${why}${f.org} is on Free now. To publish your next event or add to your team, ${get}.${f.host ? ` ${f.host}, the Account Host, can ${renew ? "renew" : "get"} it.` : ""}`,
    over: f.over,
    action: f.host ? null : { label: renew ? `Renew ${f.name}` : `Get ${f.name} again`, href: `${ORDER}?package=${f.code}&billing=${renew ? "yearly" : f.billing}`, main: true },
  };
}

// Back from updating the card (#26) -------------------------------------------------------------------------------
export type CardBack = { state: string | undefined; card: string | null; paid: { cents: number; day: string } | null; until: string | null };
export function cardBackWords(c: CardBack): { tone: "success" | "warning" | "danger"; title: string; text: string } | null {
  switch (c.state) {
    case "paid":
      return { tone: "success", title: `Card updated.${c.paid ? ` ${money(c.paid.cents)} paid ${day(c.paid.day)}.` : " Your charge went through."}`, text: "Everything stays on. We emailed your receipt." };
    case "saved":
      return { tone: "success", title: "Card updated", text: `Your next charge goes to ${c.card ?? "the new card"}.` };
    case "declined":
      return { tone: "danger", title: "That card didn't go through", text: `Nothing was charged${c.until ? `, and nothing switches off through ${day(c.until)}` : ""}. Try another card.` };
    case "nothing":
      return { tone: "warning", title: "There's nothing to charge", text: "Your account isn't paying by card right now, so the card isn't used." };
    case "wait":
      return { tone: "warning", title: "We're still checking your new card", text: "Reload this page in a minute. You won't be charged twice." };
    default:
      return null;
  }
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

/** The message after a switch, a cancel, or a refund: good news is green, canceling and refunds are blue (RL4, RL6). */
export const switchedWords = (s: string | undefined): { tone: "success" | "info"; title: string; text: string } | null =>
  s === "now"
    ? { tone: "success", title: "You've switched packages", text: "What you have now is below." }
    : s === "back"
      ? { tone: "success", title: "You've switched packages", text: "We're refunding the difference to how you paid. Banks usually take 5 to 10 days to show it." }
    : s === "later"
      ? { tone: "success", title: "Your switch is set up", text: "Nothing was charged today. The dates are below, and you can take it off before then." }
      : s === "kept"
        ? { tone: "success", title: "It's taken off", text: "Nothing was charged. What you have now is below." }
        : s === "canceled"
          ? { tone: "info", title: "Monthly is canceled", text: "There are no more charges. We emailed you the details." }
          : s === "stopped"
            ? { tone: "info", title: "It's canceled", text: "There are no more charges, and nothing is owed." }
            : s === "refunded"
              ? { tone: "info", title: "Your refund is on its way", text: "We email you the details. Banks usually show it within 5 to 10 business days." }
              : s === "restarted"
                ? { tone: "success", title: "Monthly is on again", text: "Your next charge is below." }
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

/** Beside Publish, while the event's paid pass can still be refunded (owner, 2027-01-01). */
export const passNoteWords = (pass: string, isHost: boolean) => ({
  title: isHost ? "You can get a refund only before you publish" : "The pass can be refunded only before you publish",
  text: `${isHost ? "You bought" : "This event has"} a ${pass[0].toLowerCase()}${pass.slice(1)}${isHost ? " for this event" : ""}. Publishing uses it, and then it can't be refunded, even if you unpublish.`,
});

export function publishPayWords(p: PublishPay, o: { event: string; types: string; now: string; included: boolean }) {
  const up = p.packages[0] ? p.packages[0] : null;
  return {
    title: o.included ? "Can't publish yet" : `${o.types[0].toUpperCase()}${o.types.slice(1)} aren't in ${o.now}`,
    text: `To publish ${o.event}, ${p.pass ? `get a ${p.pass} for this event${up ? `, or ${up}` : ""}` : `get ${up}`}.`,
  };
}
