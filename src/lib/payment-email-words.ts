// What the payment emails after a receipt say (approved mock-ups 10c, 10d, and 10f to 10i, docs/design-reviews/
// 2026-12-15-stripe-mockups-v2). Facts in; which email, its details, and what we always add, out. The words an admin
// can edit are in src/lib/system-emails.ts, and src/lib/billing-emails.ts sends them. `npm test` runs this.

import { day, eachMonthOn, money, price, yearThrough, type Billing } from "./order.ts";

export type EmailKind = "charge_reminder" | "card_failed" | "card_reminder" | "moved_to_free" | "renewal" | "canceled" | "refunded" | "host_card";
export type Total = { cents: number; tax: number; /** Whether sales tax could be added on top, when we couldn't work it out. */ more: boolean };
export type EmailFacts = {
  org: string;
  package: string;
  billing: Billing;
  card: string | null;
  /** What stops when the package ends (B7). */
  ends: string[];
  /** On Free now: what they can't add to (their team is over, their leads). */
  over: string[];
  /** Last free day of a free period that's running. */
  free: string | null;
};
export type MailWords = {
  key: string;
  vars: Record<string, string>;
  rows: { title: string; detail: string }[];
  after: string[];
  /** Under the button. */
  note: string | null;
  go: "account" | "card" | "renew";
};

const parts = (t: Total) => (t.tax ? `${money(t.cents)} plus ${money(t.tax)} sales tax` : money(t.cents));
/** "$135.31", or "$125.00 plus any sales tax" when we couldn't work the tax out. */
export const totalWords = (t: Total) => (t.more ? `${money(t.cents)} plus any sales tax` : money(t.cents + t.tax));
const chargeRow = (t: Total, end: string) => ({ title: "Charge", detail: `${totalWords(t)}${t.tax && !t.more ? ` (${parts(t)})` : ""}${end}` });

export function chargeReminderWords(f: EmailFacts, o: { total: Total; date: string }): MailWords {
  const monthly = f.billing === "monthly";
  return {
    key: "payment_coming",
    vars: { charge: monthly ? "first charge" : "charge", amount: totalWords(o.total), date: day(o.date), package: f.package, organization: f.org },
    rows: [
      { title: "Package", detail: `${f.package}, ${f.billing}` },
      ...(monthly ? [] : [{ title: "Covers", detail: `${day(o.date)} through ${day(yearThrough(o.date))}` }]),
      chargeRow(o.total, f.card ? ` to ${f.card}` : ""),
      ...(monthly ? [{ title: "Then", detail: `${eachMonthOn(o.date).replace(/^the/, "The")}, until you cancel` }] : []),
    ],
    after: monthly ? [] : ["Yearly is paid once and never renews on its own."],
    note: null,
    go: "account",
  };
}

export function cardFailedWords(f: EmailFacts, o: { total: Total; charged: string; until: string; again: boolean }): MailWords {
  const what = f.billing === "monthly" ? "monthly stops" : `${f.package} stops`;
  return {
    key: o.again ? "card_failed_reminder" : "card_failed",
    vars: { package: f.package, until: day(o.until), amount: totalWords(o.total), charged_on: day(o.charged), organization: f.org },
    rows: [
      { title: "Charge", detail: `${totalWords(o.total)} on ${day(o.charged)}` },
      ...(f.card ? [{ title: "Card", detail: `${f.card}, declined by the bank` }] : []),
      { title: "Update by", detail: day(o.until) },
    ],
    after: [`If it isn't paid by ${day(o.until)}, ${what} and ${f.org} moves to Free. Nothing is owed for those days.`],
    note: "The new card is charged right away. The button works for 7 days.",
    go: "card",
  };
}

export function movedToFreeWords(f: EmailFacts, o: { why: "card_failed"; charged: string; until: string } | { why: "year_ended"; ended: string }): MailWords {
  const base = { rows: [], after: f.over, go: "renew" as const };
  return o.why === "card_failed"
    ? { ...base, key: "moved_to_free", vars: { organization: f.org, package: f.package, charged_on: day(o.charged), until: day(o.until) }, note: "Yearly or monthly, on the next page. Monthly restarts with a charge that day." }
    : { ...base, key: "year_ended", vars: { organization: f.org, package: f.package, ended_on: day(o.ended) }, note: "Yearly or monthly, on the next page. A new year starts the day you pay." };
}

const endsRow = (f: EmailFacts, on: string) => (f.ends.length ? [{ title: `When ${f.package} ends on ${day(on)}`, detail: f.ends.join("\n") }] : []);

export const renewalWords = (f: EmailFacts, through: string): MailWords => ({
  key: "year_ending",
  vars: { organization: f.org, package: f.package, ends_on: day(through) },
  rows: endsRow(f, through),
  after: [],
  note: "Yearly or monthly, on the next page.",
  go: "renew",
});

export const canceledWords = (f: EmailFacts, o: { on: string; ends: string | null; /** Its charge was never paid, so there's no month to restart. */ again?: boolean }): MailWords => ({
  key: "monthly_canceled",
  vars: {
    date: day(o.on),
    stays: o.ends ? `There are no more charges, and ${f.package} stays on through ${day(o.ends)}.` : `There are no more charges, nothing is owed, and ${f.org} is on Free now.`,
    package: f.package,
    organization: f.org,
  },
  rows: o.ends ? endsRow(f, o.ends) : [],
  after: o.ends ? [o.again ? `Nothing is owed. Want to keep it? Get ${f.package} again from your Account page.` : "Want to keep it? Restart monthly or pay yearly from your Account page."] : f.over,
  note: null,
  go: "account",
});

export type RefundNow =
  | { now: "free" } // the package ended today
  | { now: "stays"; through: string } // it stays on for the months that weren't refunded
  | { now: "pass"; event: string | null }
  | { now: "next" } // a year paid ahead
  | { now: "smaller" } // the difference after a switch
  | { now: "late" } // charged after it had ended, or twice
  | { now: "same" }; // given by us; nothing else changed

export function refundedWords(f: EmailFacts, o: { total: Total; on: string; to: string; item: string } & RefundNow): MailWords {
  const again = `To publish your next event or add to your team, get ${f.package} again.`;
  const after =
    o.now === "free"
      ? f.free
        ? [`${f.package} won't start. ${f.org}'s free period carries on through ${day(f.free)}.`]
        : [`${f.billing === "monthly" ? "Monthly" : f.package} stopped, and ${f.org} is on Free now. ${again}`, ...f.over]
      : o.now === "stays"
        ? [`${f.package} stays on through ${day(o.through)}, with no more charges.`]
        : o.now === "pass"
          ? [`The pass is removed. To publish ${o.event ?? "that event"} later, you'd need a new pass.`]
          : o.now === "next"
            ? ["Your next year is off. What you have now stays the same."]
            : o.now === "smaller"
              ? [`It's the difference for the months left, after your switch to ${f.package}.`]
              : o.now === "late"
                ? ["This charge went through after it was no longer needed, so all of it came back."]
                : ["Your package stays the same."];
  return {
    key: "payment_refunded",
    vars: { amount: money(o.total.cents + o.total.tax), date: day(o.on), parts: o.total.tax ? parts(o.total) : "no sales tax", card: o.to, organization: f.org },
    rows: [{ title: "For", detail: o.item }],
    after,
    note: null,
    go: "account",
  };
}

export const hostCardWords = (f: EmailFacts, o: { host: string; price: number; next: string | null }): MailWords => ({
  key: "host_changed_card",
  vars: { organization: f.org, new_host: o.host, package: f.package, card: f.card ?? "card" },
  rows: o.next ? [{ title: "Next charge", detail: `${price(o.price)} plus any sales tax on ${day(o.next)}` }] : [],
  after: [],
  note: null,
  go: "account",
});
