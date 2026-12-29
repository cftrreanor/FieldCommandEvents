// What a receipt says (approved mock-ups 10a and 10e, docs/design-reviews/2026-12-15-stripe-mockups-v2). Facts in,
// words out: src/lib/billing-emails.ts reads the payment and sends it. `npm test` runs it.

import { addDays, addMonths, day, money, monthName } from "./order.ts";

export type Receipt = {
  item: "yearly" | "monthly" | "pass" | "upgrade" | "switch";
  /** "Event Command", or "Band contest pass". */
  name: string;
  teacher: boolean;
  org: string;
  amount_cents: number;
  tax_cents: number;
  method: "card" | "bank";
  card: string | null;
  /** The account's day it was charged. */
  paid_on: string;
  covers_from: string | null;
  covers_through: string | null;
  /** Last free day, when a free period is still running. */
  free_until: string | null;
  /** The pass's event. */
  event: string | null;
  /** The month's charge that counted toward this year: what was paid, and which month. */
  counted: { cents: number; month: string } | null;
  /** The next monthly charge, tax included. */
  next: { day: string; cents: number } | null;
  /** Switching to yearly by this day counts this charge: "Apr 3, 2028 at 11:59 PM Central Time". */
  switchBy: string | null;
};
export type ReceiptRow = { title: string; detail: string };
export type ReceiptWords = { key: "payment_receipt" | "monthly_receipt"; subject: string; heading: string; paragraphs: string[]; vars: Record<string, string>; rows: ReceiptRow[]; after: string[] };

/** The day we email that a year is ending: a month before it does. */
export const renewalReminder = (through: string) => addMonths(addDays(through, 1), -1);

export function receiptWords(r: Receipt): ReceiptWords {
  const total = r.amount_cents + r.tax_cents;
  const parts = r.tax_cents ? ` (${money(r.amount_cents)} plus ${money(r.tax_cents)} sales tax)` : "";
  const paid = { title: "Paid", detail: `${money(total)} by ${r.method === "bank" ? "bank account" : "card"} on ${day(r.paid_on)}${parts}` };
  const card = r.card && r.method === "card" ? [{ title: "Card", detail: r.card }] : [];
  const rate = r.teacher ? ", teacher rate" : "";

  if (r.item === "monthly") {
    const from = r.covers_from!;
    const through = r.covers_through!;
    // A month that starts on the 1st is said by name; any other says its days.
    const covers = from.endsWith("-01") ? monthName(from) : `${day(from)} through ${day(through)}`;
    const vars = { amount: money(total), covers, organization: r.org, package: r.name };
    return {
      key: "monthly_receipt",
      subject: `${vars.amount} charged for ${covers}`,
      heading: `${vars.amount} charged for ${covers}`,
      paragraphs: [`We charged ${vars.amount}${r.card ? ` to ${r.card}` : ""} for ${r.org}: ${r.name}, ${day(from)} through ${day(through)}.`],
      vars: { ...vars, dates: `${day(from)} through ${day(through)}`, card: r.card ?? "your card" },
      rows: [
        { title: `${r.name}, monthly${rate}`, detail: money(r.amount_cents) },
        ...(r.tax_cents ? [{ title: "Sales tax", detail: money(r.tax_cents) }] : []),
        { title: "Total", detail: money(total) },
        ...(r.next ? [{ title: "Next charge", detail: `${money(r.next.cents)} on ${day(r.next.day)}` }] : []),
      ],
      after: [
        ...(r.switchBy ? [`Switch to yearly by ${r.switchBy} and this ${money(total)} counts toward it.`] : []),
        r.next ? "Charged each month until you cancel. Change or cancel on your Account page." : "Change or cancel on your Account page.",
      ],
    };
  }

  const started = !r.covers_from || r.covers_from <= r.paid_on;
  const waits = r.free_until && !started;
  const headline = r.item === "pass" ? `Your ${r.name[0].toLowerCase()}${r.name.slice(1)} is ready` : started || waits ? `${r.name} is on` : `Your next year of ${r.name} is paid`;
  const what =
    r.item === "pass"
      ? `The pass is for ${r.event ?? "your event"} only.`
      : waits
        ? `${r.org} keeps everything the free period includes through ${day(r.free_until!)}, then your paid year of ${r.name} starts.`
        : started
          ? `${r.org} has ${r.name} now.`
          : `It starts ${day(r.covers_from!)}, when the time ${r.org} has now ends.`;
  const year = r.covers_from && r.covers_through && r.item !== "pass";
  return {
    key: "payment_receipt",
    subject: `Your receipt: ${headline}`,
    heading: headline,
    paragraphs: [`Thanks for paying. This email is your receipt. ${what}`],
    vars: { headline, what, organization: r.org, package: r.name, amount: money(total) },
    rows: [
      r.item === "pass"
        ? { title: "Pass", detail: `${r.name}${r.event ? ` for ${r.event}` : ""}` }
        : { title: "Package", detail: r.item === "upgrade" ? `${r.name}, for the rest of what you've paid for${rate}` : `${r.name}, yearly${rate}` },
      ...(year ? [{ title: "Your dates", detail: `${waits ? `Free through ${day(r.free_until!)}, then ` : ""}${day(r.covers_from!)} through ${day(r.covers_through!)}` }] : []),
      ...(r.counted ? [{ title: `Already paid for ${r.counted.month}`, detail: `${money(r.counted.cents)}, counted toward your year` }] : []),
      paid,
      ...card,
      ...(year && r.next === null ? [{ title: "Next", detail: `Paid through ${day(r.covers_through!)} · Renewal reminder ${day(renewalReminder(r.covers_through!))}` }] : []),
      ...(r.next ? [{ title: "Next charge", detail: `${money(r.next.cents)} on ${day(r.next.day)}` }] : []),
    ],
    after: year && r.next === null ? ["Yearly is paid once and never renews on its own."] : [],
  };
}
