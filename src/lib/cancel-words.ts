// What canceling and refunds say before anyone agrees to them (approved mock-ups 09j, 09k, and 09o, docs/design-reviews/
// 2026-12-15-stripe-mockups-v2). The amounts and dates come from the database (billing_refund_offer), which works them
// out again when it does it. `npm test` runs this.

import { day, money } from "./order.ts";

export type Offer = {
  kind: "monthly" | "yearly" | "next" | "pass" | "unpaid";
  rule: "full" | "monthly_unused" | "prorated" | null;
  cents: number;
  tax: number;
  months: number | null;
  ends_on: string | null;
  published: { name: string | null; day: string } | null;
  to_come: { name: string; day: string } | null;
  month_from: string | null;
  not_started: boolean;
  full_through: string | null;
  method: "card" | "bank" | "check" | null;
  card_brand: string | null;
  card_last4: string | null;
  /** How many different cards or bank accounts it goes back to. */
  cards: number;
};
export type CancelView = {
  /** The link that opens it, and a line to say beside it on the card. */
  link: string;
  line: string | null;
  title: string;
  text: string[];
  ends: { title: string; lines: string[] } | null;
  rows: { label: string; value: string; strong?: boolean }[];
  stay: string;
  go: string;
  target: "package" | "next" | "pass";
  /** What they agreed to: refused if it changed since. */
  seen: { cents: number; tax: number; ends_on: string | null };
};
export type CancelFacts = {
  org: string;
  /** "Event Command", or "Band contest pass". */
  name: string;
  billing: "yearly" | "monthly";
  /** What stops when it ends (B7). */
  ends: string[];
  /** Last free day, when a free period carries on. */
  free: string | null;
  /** The month's charge that wouldn't come back, tax included. */
  charge: number | null;
  exempt: boolean;
  /** What stays on while a year paid ahead comes off: its last day. */
  through?: string | null;
  /** The pass's event. */
  event?: string | null;
};

export function cancelView(o: Offer, f: CancelFacts): CancelView {
  const total = money(o.cents + o.tax);
  const to = o.cards > 1 ? "the cards that paid" : o.method === "bank" ? "your bank account" : o.card_last4 ? `${o.card_brand ? o.card_brand[0].toUpperCase() + o.card_brand.slice(1) : "Card"} ending ${o.card_last4}` : "the card that paid";
  const taxRow = o.tax ? [{ label: "Sales tax", value: money(o.tax) }] : f.exempt ? [{ label: "Sales tax (tax-exempt)", value: money(0) }] : [];
  const rows = (label: string) => [{ label, value: money(o.cents) }, ...taxRow, { label: `Back to ${to}`, value: total, strong: true }];
  const today = f.free
    ? { title: `${f.name} won't start. ${f.org}'s free period carries on through ${day(f.free)}.`, lines: [] }
    : { title: `${f.name} ends today, and ${f.org} moves to Free:`, lines: f.ends };
  const seen = { cents: o.cents, tax: o.tax, ends_on: o.ends_on };
  const base = { line: null, text: [], ends: null, rows: [], seen, target: "package" as const };

  if (o.kind === "pass") {
    return {
      ...base,
      target: "pass",
      link: "Refund this pass",
      title: "Refund this pass?",
      text: [`The pass is removed. To publish ${f.event ?? "that event"} later, you'd need a new pass.`],
      rows: rows(f.name),
      stay: "Keep the pass",
      go: "Refund this pass",
    };
  }
  if (o.kind === "next") {
    return {
      ...base,
      target: "next",
      link: "Refund your next year",
      title: "Refund your next year?",
      text: [`It hasn't started, so all of it comes back.${f.through ? ` What you have now stays on through ${day(f.through)}.` : ""}`],
      rows: rows(`${f.name}, yearly`),
      stay: "Keep your next year",
      go: `Get ${total} back`,
    };
  }
  if (o.kind === "unpaid") {
    return {
      ...base,
      link: f.billing === "monthly" ? "Cancel monthly" : `Cancel ${f.name}`,
      title: f.billing === "monthly" ? "Cancel monthly?" : `Cancel ${f.name}?`,
      text: ["Your last charge didn't go through, so there's nothing to refund, and nothing is owed."],
      ends: { title: o.ends_on ? `${f.name} stays on through ${day(o.ends_on)}, with no more charges.${f.ends.length ? " After that:" : ""}` : `${f.name} ends today, and ${f.org} moves to Free:`, lines: f.ends },
      stay: `Keep ${f.name}`,
      go: f.billing === "monthly" ? "Cancel monthly" : `Cancel ${f.name}`,
    };
  }
  if (o.kind === "monthly") {
    if (o.rule) {
      return {
        ...base,
        link: "Cancel monthly",
        title: "Cancel monthly?",
        text: [`You haven't published anything this month and have no published events still to come, so this month's charge comes back to ${to}.`],
        ends: today,
        rows: rows(`${f.name}, this month`),
        stay: "Keep monthly",
        go: `Cancel and get ${total} back`,
      };
    }
    const kept = f.charge ? `, so this month's ${money(f.charge)} isn't refunded.` : ", so this month isn't refunded.";
    const why = o.published
      ? [`You published ${o.published.name ?? "an event"} on ${day(o.published.day)}${kept}`]
      : o.to_come
        ? [`${o.to_come.name} on ${day(o.to_come.day)} is still to come${kept}`]
        : [];
    return {
      ...base,
      link: "Cancel monthly",
      title: "Cancel monthly?",
      text: why,
      ends: { title: `${f.name} stays on through ${day(o.ends_on!)}, with no more charges.${f.ends.length ? " After that:" : ""}`, lines: f.ends },
      stay: "Keep monthly",
      go: "Cancel monthly",
    };
  }
  const months = o.months === 1 ? "1 whole month" : `${o.months} whole months`;
  if (o.rule === "full") {
    return {
      ...base,
      link: "Get a full refund",
      line: o.full_through ? `Full refund through ${day(o.full_through)}, if you don't publish an event under ${f.name}.` : o.not_started ? "Full refund any time before your year starts." : null,
      title: "Get a full refund?",
      text: [],
      ends: today,
      rows: rows(`${f.name}, yearly`),
      stay: `Keep ${f.name}`,
      go: "Get a full refund",
    };
  }
  const stays = o.ends_on && o.to_come;
  return {
    ...base,
    link: "Get a refund",
    title: "Get a refund?",
    text: [stays ? `${o.to_come!.name} on ${day(o.to_come!.day)} needs ${f.name}, so you get back the ${months} left after it.` : `You get back the ${months} left in your year.`],
    ends: stays ? { title: `${f.name} stays on through ${day(o.ends_on!)}.${f.ends.length ? " After that:" : ""}`, lines: f.ends } : { title: `${f.name} ends today, and ${f.org} moves to Free:`, lines: f.ends },
    rows: rows(`${f.name}, ${o.months === 1 ? "1 month" : `${o.months} months`} left`),
    stay: `Keep ${f.name}`,
    go: `Get ${total} back`,
  };
}
