// What an order page offers, worked out from the account's payment now (docs/design-decisions/2026-12-04-stripe-payments.md).
// The page shows it and the server action works it out again before anything is charged, so both follow one set of
// rules. No server-only imports and no clock: "today" is the account's payment day. `npm test` runs it.

export type OrderPackage = {
  code: string;
  name: string;
  price_year_cents: number | null;
  price_month_cents: number | null;
  teacher_year_cents: number | null;
  teacher_month_cents: number | null;
};
export type Rate = "standard" | "teacher";
export type Billing = "yearly" | "monthly";

/** The account's payment that isn't over (billing_subscriptions). */
export type CurrentSub = {
  package_code: string;
  rate: Rate;
  billing: Billing;
  status: "scheduled" | "active" | "past_due" | "canceled";
  price_cents: number;
  starts_on: string | null;
  paid_through: string | null;
  next_charge_on: string | null;
  ends_on: string | null;
};
/** The last monthly charge that went through. */
export type LastCharge = { id: string; day: string; covers_from: string; amount_cents: number; tax_cents: number };

// Days -------------------------------------------------------------------------------------------------------------
const at = (d: string) => new Date(`${d}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => {
  const d = at(day);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};
/** The same day some months on, or the month's last day when it has no such day (as Postgres and Stripe count). */
export const addMonths = (day: string, n: number) => {
  const d = at(day);
  const date = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(date, last));
  return iso(d);
};
/** A year's last day. */
export const yearThrough = (start: string) => addDays(addMonths(start, 12), -1);
export const daysBetween = (a: string, b: string) => Math.round((at(b).getTime() - at(a).getTime()) / 86400_000);
/** Whole months from one day to another, rounded down. */
export const wholeMonths = (from: string, to: string) => {
  if (to < from) return 0;
  let n = (at(to).getUTCFullYear() - at(from).getUTCFullYear()) * 12 + at(to).getUTCMonth() - at(from).getUTCMonth();
  while (n > 0 && addMonths(from, n) > to) n--;
  return n;
};
/** Whole months left of a year paid through a day (billing_months_left): counted from its last day + 1, at most 12. */
export const monthsLeft = (from: string, through: string) => Math.min(12, wholeMonths(from, addDays(through, 1)));

/** "Jul 1, 2027" */
export const day = (d: string) => at(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
/** "April" */
export const monthName = (d: string) => at(d).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
/** "the 1st of each month"; a day some months don't have says so. */
export function eachMonthOn(d: string) {
  const n = at(d).getUTCDate();
  const suffix = n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th";
  return `the ${n}${suffix} of each month${n > 28 ? " (the last day in shorter months)" : ""}`;
}
/** "$1,082.50": payment screens always show cents in totals. */
export const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
/** "$1,000", with cents only when there are some. */
export const price = (cents: number) => (cents % 100 ? money(cents) : `$${(cents / 100).toLocaleString("en-US")}`);

/** "16 months covered" or "more than 18 months covered" from today through a day (B11d+). */
export function coveredWords(today: string, through: string) {
  const end = addDays(through, 1);
  const n = wholeMonths(today, end);
  return `${addMonths(today, n) === end ? "" : "more than "}${n} months`;
}

// Prices -----------------------------------------------------------------------------------------------------------
export function priceOf(p: OrderPackage, rate: Rate, billing: Billing): number | null {
  if (rate === "teacher") {
    const t = billing === "yearly" ? p.teacher_year_cents : p.teacher_month_cents;
    if (t != null) return t;
  }
  return billing === "yearly" ? p.price_year_cents : p.price_month_cents;
}

// What this order is ------------------------------------------------------------------------------------------------
/**
 *   order             a year, or the start of monthly; `later` when it can be charged on a later day
 *   to_yearly         monthly to yearly: the year starts when the paid month ends (04a)
 *   to_yearly_window  the same within two days of a charge: that charge counts (04b)
 *   monthly_upgrade / monthly_downgrade / yearly_upgrade / yearly_downgrade   another package (04c to 04f)
 *   same              what they have already; none: this package can't be ordered this way
 */
export type Situation =
  | { kind: "order"; start: string; later: "free" | "renew" | "follow" | null; setup: boolean }
  | { kind: "to_yearly"; start: string }
  | { kind: "to_yearly_window"; start: string; lastDay: string; counts: LastCharge }
  | { kind: "monthly_upgrade" }
  | { kind: "monthly_downgrade"; start: string }
  | { kind: "yearly_upgrade" | "yearly_downgrade"; months: number; differenceCents: number; through: string }
  | { kind: "same" }
  | { kind: "none" };

export function situationFor(o: {
  pkg: OrderPackage;
  rate: Rate;
  billing: Billing;
  sub: CurrentSub | null;
  freeUntil: string | null;
  today: string;
  lastCharge: LastCharge | null;
}): Situation {
  const cents = priceOf(o.pkg, o.rate, o.billing);
  if (cents == null) return { kind: "none" };
  const { sub, today } = o;
  const free = o.freeUntil && o.freeUntil >= today ? o.freeUntil : null;
  // Nothing running: a card saved for later just gets a new setup, and after a failed card the year starts today (B11e).
  if (!sub || sub.status === "scheduled" || sub.status === "past_due") {
    if (free && sub?.status !== "past_due") return { kind: "order", start: addDays(free, 1), later: "free", setup: sub?.status === "scheduled" };
    // Its charge is on the way right now.
    if (sub?.status === "scheduled" && sub.starts_on && sub.starts_on <= today) return { kind: "same" };
    return { kind: "order", start: today, later: null, setup: false };
  }
  const same = sub.package_code === o.pkg.code;
  if (sub.status === "canceled") return { kind: "order", start: addDays(sub.ends_on ?? today, 1), later: "follow", setup: false };
  if (sub.billing === "monthly") {
    if (o.billing === "yearly") {
      const c = o.lastCharge;
      if (same && c && today <= addDays(c.day, 2) && c.day <= today) return { kind: "to_yearly_window", start: c.covers_from, lastDay: addDays(c.day, 2), counts: c };
      return { kind: "to_yearly", start: sub.next_charge_on ?? addDays(sub.paid_through ?? today, 1) };
    }
    if (same) return { kind: "same" };
    return cents > sub.price_cents ? { kind: "monthly_upgrade" } : { kind: "monthly_downgrade", start: sub.next_charge_on ?? addDays(sub.paid_through ?? today, 1) };
  }
  const through = sub.paid_through ?? today;
  if (same) return { kind: "order", start: addDays(through, 1), later: "renew", setup: false };
  const yearly = priceOf(o.pkg, o.rate, "yearly");
  if (yearly == null) return { kind: "none" };
  const months = monthsLeft(sub.starts_on && sub.starts_on > today ? sub.starts_on : today, through);
  const difference = Math.round((Math.abs(yearly - sub.price_cents) * months) / 12);
  return { kind: yearly > sub.price_cents ? "yearly_upgrade" : "yearly_downgrade", months, differenceCents: difference, through };
}

/** The refund for switching the day after an event, and the months it covers ("May, June, and July"). */
export function afterEvent(o: { fromCents: number; toCents: number; eventEnds: string; through: string }) {
  const start = addDays(o.eventEnds, 1);
  const months = monthsLeft(start, o.through);
  const end = addDays(o.through, 1);
  const names = Array.from({ length: months }, (_, i) => monthName(addMonths(end, i - months)));
  return { start, months, cents: Math.round(((o.fromCents - o.toCents) * months) / 12), names };
}

/**
 * The day monthly's switch math counts from, as a Unix time for Stripe: whole days left, today included, up to the
 * next charge ("Mar 16 through Mar 31": 16 of 31), and never later than now.
 */
export function prorationTime(periodEnd: number, daysLeft: number, now: number) {
  return Math.min(now, periodEnd - daysLeft * 86400);
}

/** Free and personal email services: not proof of a teaching job (B9). */
const PERSONAL = new Set(
  "gmail.com googlemail.com yahoo.com ymail.com rocketmail.com outlook.com hotmail.com live.com msn.com aol.com icloud.com me.com mac.com proton.me protonmail.com pm.me gmx.com mail.com zoho.com comcast.net verizon.net att.net sbcglobal.net bellsouth.net cox.net charter.net spectrum.net earthlink.net fastmail.com hey.com duck.com".split(" "),
);
export function schoolEmailProblem(email: string): string | null {
  const m = /^[^@\s]+@([^@\s]+\.[^@\s]+)$/.exec(email.trim().toLowerCase());
  if (!m) return "Enter your school email address";
  return PERSONAL.has(m[1]) ? "Use your school email address. We can't confirm a teacher rate with a personal email." : null;
}
