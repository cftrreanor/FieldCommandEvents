// "Cancel or get a refund" (approved mock-ups, docs/design-reviews/2026-12-31-refund-list): one list of what the account
// pays for, what each gives back, and what's in the way. The amounts and dates come from the database
// (billing_refund_list), which works them out again when it does it. `npm test` runs this.

import { listAnd } from "./list-words.ts";
import { day, money } from "./order.ts";

export type Target = "package" | "next" | "pass";
export type Offer = {
  kind: "monthly" | "yearly" | "next" | "pass" | "unpaid";
  rule: "full" | "monthly_unused" | "prorated" | null;
  cents: number;
  tax: number;
  months: number | null;
  ends_on: string | null;
  not_started: boolean;
  full_through: string | null;
  method: "card" | "bank" | "check" | null;
  card_brand: string | null;
  card_last4: string | null;
  /** How many different cards or bank accounts it goes back to. */
  cards: number;
};
/** One thing paid for, from the database: what it gives now, and what more if these events are canceled first. */
export type RefundItem = {
  offer: Offer | null;
  best: Offer | null;
  cancel_first: { id: string; name: string; starts_on: string }[] | null;
  blocked: { name: string | null; starts_on: string | null; why: "started" | "deleted" } | null;
};
export type RefundListData = {
  today: string;
  next_how: string | null;
  package: RefundItem;
  next: RefundItem;
  passes: (RefundItem & { pass: string; type: string; event: string | null; starts_on: string | null; status: string | null })[];
  live: { name: string; starts_on: string; ends_on: string }[];
  started: { target: "package" | "pass"; pass: string | null; event: string } | null;
};
export type RefundFacts = {
  org: string;
  /** What's on now, or null when only passes are left. */
  sub: { name: string; billing: "yearly" | "monthly"; on: boolean; through: string | null } | null;
  nextName: string | null;
  /** What stops on Free (B7). */
  ends: string[];
  /** Last free day, when a free period carries on. */
  free: string | null;
  /** The next monthly charge, tax included. */
  nextCharge: { cents: number; day: string } | null;
  /** "Band contest pass" for each kind of pass. */
  passName: (type: string) => string;
};

/** What they agreed to: refused if it changed since. */
export type Seen = { cents: number; tax: number; ends_on: string | null };
export type RefundRow = {
  key: string;
  target: Target;
  pass: string | null;
  /** "Event Command, monthly", and as a sentence says it: "Event Command", "your band contest pass". */
  title: string;
  says: string;
  /** "for this month", "for your band contest pass". */
  for: string;
  /** Tax included. 0: it cancels with nothing back. */
  total: number;
  amount: string;
  text: string;
  /** Null: it can't be checked until the events below are canceled. */
  seen: Seen | null;
  /** More comes back after canceling these. */
  first: { line: string; total: number; events: { id: string; name: string; day: string }[] } | null;
  blocked: string | null;
};
export type RefundView = {
  /** What stays up after the package ends. */
  stays: string[];
  /** "Visa ending 4242", when everything goes back to one place. */
  to: string | null;
  rows: RefundRow[];
  cannot: { title: string; text: string }[];
  /** Canceling the package: when it ends, and what stops. */
  after: { title: string; lines: string[]; stays: string[] } | null;
  /** They canceled an event for a refund and haven't finished it (RL5). */
  reminder: { key: string; text: string; /** What it says once they choose not to finish (4c). */ kept: string } | null;
  /** A year's full refund window, said on the card. */
  line: string | null;
  /** The row's words on the card: only passes are left to give back once the package is canceled. */
  label: string;
};

export type PaidBy = { method: string | null; card_brand: string | null; card_last4: string | null; cards?: number | null };
export const paidBy = (o: PaidBy) =>
  (o.cards ?? 1) > 1 ? "the cards that paid" : o.method === "bank" ? "your bank account" : o.card_last4 ? `${o.card_brand ? o.card_brand[0].toUpperCase() + o.card_brand.slice(1) : "Card"} ending ${o.card_last4}` : "the card that paid";
/** "Spring Carnival stays live for Apr 15.", for up to three published events. */
export function staysLive(live: RefundListData["live"], today: string): string[] {
  const more = live.length - 3;
  return [
    ...live.slice(0, 3).map((e) => `${e.name} stays live ${e.starts_on <= today ? `through ${shortDay(e.ends_on)}` : `for ${shortDay(e.starts_on)}`}.`),
    ...(more > 0 ? [`${more} more published ${more === 1 ? "event stays" : "events stay"} live.`] : []),
  ];
}
const back = (o: Offer | null) => (o ? o.cents + o.tax : 0);
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const shortDay = (d: string) => day(d).replace(/, \d{4}$/, "");
const whole = (n: number | null) => (n === 1 ? "1 whole month" : `${n} whole months`);

function packageText(o: Offer, f: RefundFacts): string {
  const end = o.ends_on ? `Stays on through ${day(o.ends_on)}` : "Ends today";
  if (o.kind === "unpaid") return `${end}. Your last charge didn't go through, so nothing is owed.`;
  if (o.kind === "monthly") return `${end}, with no more charges`;
  if (o.rule === "full") return o.not_started ? (f.free ? `It won't start. Your free period carries on through ${day(f.free)}.` : "It hasn't started, so all of it comes back.") : "Ends today. All of it comes back.";
  return o.ends_on ? `${end}. You get back the ${whole(o.months)} after that.` : `Ends today. You get back the ${whole(o.months)} left.`;
}

function row(i: RefundItem, r: Pick<RefundRow, "key" | "target" | "pass" | "title" | "says" | "for" | "text">, blocked: string | null): RefundRow {
  const total = back(i.offer);
  const events = (i.cancel_first ?? []).map((e) => ({ id: e.id, name: e.name, day: day(e.starts_on) }));
  const get = `To get ${money(back(i.best))} back${total ? " instead" : ""}, cancel `;
  return {
    ...r,
    total,
    amount: total ? `${money(total)} back` : "No refund",
    seen: i.offer && { cents: i.offer.cents, tax: i.offer.tax, ends_on: i.offer.ends_on },
    first: events.length && back(i.best) > total ? { total: back(i.best), events, line: events.length === 1 ? `${get}${events[0].name} (${events[0].day}) first.` : `${get}${events.length === 2 ? "both" : `all ${events.length}`} of these first:` } : null,
    blocked,
  };
}

export function refundView(d: RefundListData, f: RefundFacts): RefundView | null {
  const rows: RefundRow[] = [];
  const cannot: RefundView["cannot"] = [];
  const s = f.sub?.on ? f.sub : null;
  if (s) {
    const title = `${s.name}, ${s.billing}`;
    const i = d.package;
    const b = i.blocked;
    if (i.offer || i.best) {
      const why = !b || back(i.offer) ? null : b.why === "deleted" || !b.name ? "An event you published this month was deleted, so this month can't be refunded." : `${b.name}${b.starts_on && b.starts_on <= d.today ? ` started on ${day(b.starts_on)}` : " was published this month"}, so this month can't be refunded.`;
      rows.push(row(i, { key: "package", target: "package", pass: null, title, says: s.name, for: s.billing === "monthly" ? "for this month" : "for your year", text: i.offer ? packageText(i.offer, f) : `Stays on through ${s.through ? day(s.through) : "its last day"}` }, why));
    } else if (d.next_how === "saved_card") cannot.push({ title, text: "Another payment is set up to follow it. Cancel that payment first, under Manage your package." });
    else cannot.push({ title, text: "There's no whole month left to give back. It ends on its own, with no more charges." });
  }
  if (d.next.offer && f.nextName)
    rows.push(row(d.next, { key: "next", target: "next", pass: null, title: `${f.nextName}, next year`, says: "your next year", for: "for your next year", text: `It hasn't started, so all of it comes back.${s?.through ? ` ${s.name} stays on through ${day(s.through)}.` : ""}` }, null));
  for (const p of d.passes) {
    const name = f.passName(p.type);
    if (!p.offer && !p.best) {
      const b = p.blocked;
      cannot.push({ title: p.event ? `${name} for ${p.event}` : name, text: b?.why === "started" && b.name && b.starts_on ? `${b.name} started on ${day(b.starts_on)}, so this pass was used.` : "It was used for an event that's been deleted." });
      continue;
    }
    const text = !p.event ? "It isn't used yet, so all of it comes back." : p.status === "canceled" ? `${p.event} is canceled, so all of it comes back.` : p.offer ? `Your draft of ${p.event} stays, but it needs a new pass to publish.` : `It's used for ${p.event}.`;
    rows.push(row(p, { key: p.pass, target: "pass", pass: p.pass, title: name, says: `your ${lower(name)}`, for: `for your ${lower(name)}`, text }, null));
  }
  if (!rows.length && !cannot.length) return null;
  const offers = [d.package, d.next, ...d.passes].map((i) => (back(i.offer) ? i.offer : i.best)).filter((o): o is Offer => back(o) > 0);
  const places = [...new Set(offers.map(paidBy))];
  const pkg = d.package.offer;
  const st = d.started;
  const begun = st && rows.find((r) => (st.target === "pass" ? r.key === st.pass : r.key === "package"));
  return {
    stays: staysLive(d.live, d.today),
    to: places.length === 1 ? places[0] : null,
    rows,
    cannot,
    after: s && pkg && !(pkg.not_started && f.free)
      ? {
          title: `${f.org} moves to Free ${pkg.ends_on ? `after ${day(pkg.ends_on)}` : "today"}:`,
          lines: f.ends,
          stays: staysLive(d.live, d.today),
        }
      : null,
    reminder:
      st && begun && (begun.total || begun.first)
        ? {
            key: begun.key,
            text: `${st.event} is canceled, but ${begun.target === "pass" ? `you still have ${begun.says}` : `${begun.says} is still on`}. ${begun.total ? `You can get ${money(begun.total)} back ${begun.for}.` : begun.first!.line}`,
            kept: `${begun.target === "pass" ? `You still have ${begun.says}` : `${begun.says} stays on${f.nextCharge ? `, and your next charge is ${money(f.nextCharge.cents)} on ${day(f.nextCharge.day)}` : ""}`}. ${st.event} is still canceled.`,
          }
        : null,
    line: s && pkg?.full_through ? `Full refund through ${day(pkg.full_through)}, if you don't publish an event under ${s.name}.` : null,
    label: s ? "Cancel or get a refund" : "Get a refund",
  };
}

/** The window's foot for what's checked: the total, the button, and the way out. */
export function chosen(v: RefundView, keys: string[]) {
  const on = v.rows.filter((r) => r.seen && keys.includes(r.key));
  const cents = on.reduce((n, r) => n + r.total, 0);
  const which = on.length === 1 ? "Cancel" : on.length === 2 ? "Cancel both" : `Cancel all ${on.length}`;
  const pair = on.length === 2 && on.some((r) => r.target === "package") && on.some((r) => r.target === "pass");
  return {
    rows: on,
    total: money(cents),
    go: !on.length ? "Check what to cancel" : cents ? `${which} and get ${money(cents)} back` : on.length === 1 ? `Cancel ${on[0].says}` : which,
    stay: pair ? "Keep my package and pass" : "Keep everything",
    after: on.some((r) => r.target === "package") ? v.after : null,
  };
}

/** A year paid ahead can't outlast the package before it: canceling the package takes it too. */
export function toggle(v: RefundView, keys: string[], key: string): string[] {
  const has = (k: string) => v.rows.some((r) => r.key === k && r.seen);
  if (keys.includes(key)) return keys.filter((k) => k !== key && !(key === "next" && k === "package"));
  return [...keys, key, ...(key === "package" && has("next") && !keys.includes("next") ? ["next"] : [])];
}

/** Back on the list after canceling an event: what's next (RL4). Only what it added is said. */
export function nowWords(v: RefundView, key: string, before: number): string {
  const r = v.rows.find((x) => x.key === key);
  const extra = r ? r.total - before : 0;
  if (!r) return "";
  if (extra > 0) return `Your refund isn't done yet. You can now get ${before > 0 || v.rows.some((x) => x !== r && x.total > 0) ? "an additional " : ""}${money(extra)} back ${r.for}.`;
  return r.first ? `Your refund isn't done yet. ${r.first.line.replace(/ first\.$/, " too.").replace(/ first:$/, " too:")}` : "";
}

/** What was canceled, from the database's record of it (billing_cancel_requests). */
export type CanceledItem = PaidBy & { target: Target; kind: Offer["kind"]; cents: number; tax: number; ends_on: string | null; name: string };
export function canceledWords(items: CanceledItem[]): { title: string; text: string } {
  const cents = items.reduce((n, i) => n + i.cents + i.tax, 0);
  const pkg = items.find((i) => i.target === "package");
  const stays = pkg?.ends_on ? `${cents ? pkg.name : "It"} stays on through ${day(pkg.ends_on)}. ` : "";
  if (!cents) return { title: `${pkg?.name ?? "Your payment"} is canceled`, text: `${stays}${pkg?.kind === "unpaid" ? "Nothing is owed, and you" : "You"} won't be charged again.` };
  const to = [...new Set(items.filter((i) => i.cents).map(paidBy))];
  return { title: "Your refund is on its way", text: `${money(cents)} is going back to ${listAnd(to)}. Banks usually take 5 to 10 business days to show it. ${stays}${pkg ? "You won't be charged again." : ""}`.trim() };
}
