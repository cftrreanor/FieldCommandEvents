// The QA tools' Payments section (decision #35 in docs/design-decisions/2026-12-04-stripe-payments.md; sketch
// 12a–12d in docs/design-reviews/2026-12-15-stripe-mockups-v2): the rows of "Set each one", which choices can go
// together, the ready-made situations, and the words the drawer and the QA bar show. The database side is
// qa_set_payment_situation() (20270308000000_stripe_payments.sql), which takes these picks as they are.
// Safe in client components; only relative imports, so `npm test` runs it directly.

import { dollars } from "./plan.ts";
import { formatDate } from "./time.ts";

export type Picks = {
  who: "host" | "cohost" | "payer";
  group: "pto" | "boosters" | "school" | "teacher" | "other";
  free: "none" | "pilot" | "tmea";
  package: "free" | "free_teacher" | "schedule" | "event" | "competition";
  paying: "yearly" | "monthly" | "pass";
  where: "not_set_up" | "saved" | "paid" | "failed" | "canceled" | "moved_to_free";
  invoice: "none" | "sent" | "overdue" | "check";
  teacher: "na" | "email" | "waiting" | "turned_down";
  tax: "charged" | "on_file" | "not_accepted";
};
export type Row = keyof Picks;

/** The rows, in order, with each choice's words (12b). */
export const ROWS: { key: Row; label: string; options: { value: string; label: string }[] }[] = [
  {
    key: "who",
    label: "Who you are",
    options: [
      { value: "host", label: "Account Host" },
      { value: "cohost", label: "Co-host" },
      { value: "payer", label: "Payer with a pay link" },
    ],
  },
  {
    key: "group",
    label: "Group",
    options: [
      { value: "pto", label: "PTO" },
      { value: "boosters", label: "Band boosters" },
      { value: "school", label: "School" },
      { value: "teacher", label: "Teacher" },
      { value: "other", label: "Other group" },
    ],
  },
  {
    key: "free",
    label: "Free period",
    options: [
      { value: "none", label: "None" },
      { value: "pilot", label: "School pilot" },
      { value: "tmea", label: "TMEA" },
    ],
  },
  {
    key: "package",
    label: "Package",
    options: [
      { value: "free", label: "Free" },
      { value: "free_teacher", label: "Free Teacher" },
      { value: "schedule", label: "Schedule Command" },
      { value: "event", label: "Event Command" },
      { value: "competition", label: "Competition Command" },
    ],
  },
  {
    key: "paying",
    label: "Paying",
    options: [
      { value: "yearly", label: "Yearly" },
      { value: "monthly", label: "Monthly" },
      { value: "pass", label: "Event pass" },
    ],
  },
  {
    key: "where",
    label: "Where it stands",
    options: [
      { value: "not_set_up", label: "Not set up" },
      { value: "saved", label: "Card saved, waiting" },
      { value: "paid", label: "Paid" },
      { value: "failed", label: "Card didn't go through" },
      { value: "canceled", label: "Canceled" },
      { value: "moved_to_free", label: "Moved to Free" },
    ],
  },
  {
    key: "invoice",
    label: "Invoice",
    options: [
      { value: "none", label: "None" },
      { value: "sent", label: "Sent" },
      { value: "overdue", label: "Overdue" },
      { value: "check", label: "Paid by check" },
    ],
  },
  {
    key: "teacher",
    label: "Teacher rate",
    options: [
      { value: "na", label: "Doesn't apply" },
      { value: "email", label: "Checked by school email" },
      { value: "waiting", label: "Waiting for us" },
      { value: "turned_down", label: "Turned down" },
    ],
  },
  {
    key: "tax",
    label: "Sales tax",
    options: [
      { value: "charged", label: "Charged" },
      { value: "on_file", label: "Certificate on file" },
      { value: "not_accepted", label: "Certificate not accepted" },
    ],
  },
];

const ROW_KEYS = ROWS.map((r) => r.key);
const isFree = (p: Picks) => p.package === "free" || p.package === "free_teacher";

/**
 * What can't go together. Each rule names the rows it reads; a pick is grayed out when it would break one with
 * the other rows' picks as they are.
 */
const RULES: { rows: Row[]; ok: (p: Picks) => boolean }[] = [
  // TMEA's offer is for band programs (band boosters and schools), on its paid packages.
  { rows: ["free", "group"], ok: (p) => p.free !== "tmea" || p.group === "boosters" || p.group === "school" },
  { rows: ["free", "package"], ok: (p) => p.free !== "tmea" || p.package === "event" || p.package === "competition" },
  // A free period is on a paid package.
  { rows: ["free", "package"], ok: (p) => p.free === "none" || !isFree(p) },
  // Free Teacher is for teachers, and teachers start there rather than on Free.
  { rows: ["package", "group"], ok: (p) => p.package !== "free_teacher" || p.group === "teacher" },
  { rows: ["package", "group"], ok: (p) => p.package !== "free" || p.group !== "teacher" },
  // Yearly and monthly are for a paid package (or the Schedule Command a teacher waiting for us asked for).
  { rows: ["paying", "package", "teacher"], ok: (p) => p.paying === "pass" || !isFree(p) || p.teacher === "waiting" || p.teacher === "turned_down" },
  // A pass is for a kind the package doesn't include: Event Command and Competition Command include them all.
  { rows: ["paying", "package"], ok: (p) => p.paying !== "pass" || p.package === "free" || p.package === "free_teacher" || p.package === "schedule" },
  // Card saved and waiting: a free period to wait out, or a teacher waiting for us (#27).
  { rows: ["where", "free", "teacher"], ok: (p) => p.where !== "saved" || p.free !== "none" || p.teacher === "waiting" },
  { rows: ["where", "paying"], ok: (p) => p.where !== "saved" || p.paying !== "pass" },
  // A failed card is a monthly charge (#19).
  { rows: ["where", "paying"], ok: (p) => p.where !== "failed" || p.paying === "monthly" },
  { rows: ["where", "paying"], ok: (p) => (p.where !== "canceled" && p.where !== "moved_to_free") || p.paying !== "pass" },
  // A year that ended and moved to Free isn't inside a free period.
  { rows: ["where", "paying", "free"], ok: (p) => !(p.where === "moved_to_free" && p.paying === "yearly" && p.free !== "none") },
  // Invoices are yearly or a pass; monthly is card only (#29). Sent or overdue: nothing paid yet. Paid by check: paid.
  { rows: ["invoice", "paying"], ok: (p) => p.invoice === "none" || p.paying !== "monthly" },
  { rows: ["invoice", "where"], ok: (p) => p.invoice === "none" || (p.invoice === "check" ? p.where === "paid" : p.where === "not_set_up") },
  // Teacher rate: teachers only. Checked by email unlocks Schedule Command's teacher rate (B9); waiting for us is on
  // Free Teacher with a card saved (#27); turned down is on Free Teacher with nothing set up.
  { rows: ["teacher", "group"], ok: (p) => p.teacher === "na" || p.group === "teacher" },
  { rows: ["teacher", "package"], ok: (p) => p.teacher !== "email" || p.package === "schedule" },
  { rows: ["teacher", "package"], ok: (p) => (p.teacher !== "waiting" && p.teacher !== "turned_down") || p.package === "free_teacher" },
  { rows: ["teacher", "where"], ok: (p) => p.teacher !== "waiting" || p.where === "saved" },
  { rows: ["teacher", "where"], ok: (p) => p.teacher !== "turned_down" || p.where === "not_set_up" },
  { rows: ["teacher", "paying"], ok: (p) => (p.teacher !== "waiting" && p.teacher !== "turned_down") || p.paying !== "pass" },
  // A teacher pays for their own classes: no tax-exempt box (#33).
  { rows: ["tax", "group"], ok: (p) => p.tax === "charged" || p.group !== "teacher" },
  // A pay link is open, or paid by the payer.
  { rows: ["who", "where"], ok: (p) => p.who !== "payer" || p.where === "not_set_up" || p.where === "paid" },
  { rows: ["who", "invoice"], ok: (p) => p.who !== "payer" || p.invoice === "none" },
  { rows: ["who", "teacher"], ok: (p) => p.who !== "payer" || p.teacher === "na" || p.teacher === "email" },
];

const broken = (p: Picks) => RULES.filter((r) => !r.ok(p));
export const picksOk = (p: Picks) => broken(p).length === 0;

/**
 * The first way to fill in the rows not in `fixed` so every rule holds, trying each row's pick in `prefer` first
 * (so rows keep their picks when they can). Null when there's none. Rules are checked once all their rows are in.
 */
function complete(fixed: Partial<Picks>, prefer: Picks): Picks | null {
  const free = ROW_KEYS.filter((k) => !(k in fixed));
  const fits = (p: Partial<Picks>) => RULES.every((r) => r.rows.some((k) => !(k in p)) || r.ok(p as Picks));
  if (!fits(fixed)) return null;
  const walk = (i: number, p: Partial<Picks>): Picks | null => {
    if (i === free.length) return p as Picks;
    const k = free[i];
    const values = [prefer[k], ...ROWS.find((r) => r.key === k)!.options.map((o) => o.value).filter((v) => v !== prefer[k])];
    for (const v of values) {
      const next = { ...p, [k]: v };
      if (fits(next)) {
        const done = walk(i + 1, next);
        if (done) return done;
      }
    }
    return null;
  };
  return walk(0, fixed);
}

/** The picks in the rows above this one (they come first: a row's choices depend on the rows above it). */
const above = (p: Picks, row: Row): Partial<Picks> =>
  Object.fromEntries(ROW_KEYS.slice(0, ROW_KEYS.indexOf(row)).map((k) => [k, p[k]])) as Partial<Picks>;

/**
 * Whether this choice can go with the rows above it (otherwise it's grayed out). Rows below it follow along when
 * it's picked, so a choice is open as long as some picks below can go with it.
 */
export const allowed = (p: Picks, row: Row, value: string) => complete({ ...above(p, row), [row]: value } as Partial<Picks>, p) !== null;

/**
 * Pick a choice. Rows below it keep their picks when they still go together, or move to the first choice that
 * does. Returns the picks unchanged when the choice is grayed out.
 */
export function pick(p: Picks, row: Row, value: string): Picks {
  return complete({ ...above(p, row), [row]: value } as Partial<Picks>, p) ?? p;
}

/** Where "Set each one" starts: the pilot account as most reviewers have it. */
export const START: Picks = {
  who: "host",
  group: "pto",
  free: "pilot",
  package: "event",
  paying: "yearly",
  where: "not_set_up",
  invoice: "none",
  teacher: "na",
  tax: "charged",
};

/** The ready-made situations (12a). */
export const READY_MADE: { id: string; title: string; hint: string; picks: Picks }[] = [
  {
    id: "pilot",
    title: "School pilot, nothing paid yet",
    hint: "Account Host of a PTO, free through Jun 30, 2027",
    picks: START,
  },
  {
    id: "tmea",
    title: "TMEA offer, first sign-in",
    hint: "Band boosters, sees Payment setup",
    picks: { ...START, group: "boosters", free: "tmea", package: "competition" },
  },
  {
    id: "teacher-waiting",
    title: "Teacher, waiting for us to check",
    hint: "Asked by hand, card saved, nothing charged",
    picks: { ...START, group: "teacher", free: "none", package: "free_teacher", paying: "yearly", where: "saved", teacher: "waiting" },
  },
  {
    id: "monthly-paid",
    title: "Monthly, paid and running",
    hint: "Event Command, Visa ending 4242",
    picks: { ...START, free: "none", paying: "monthly", where: "paid" },
  },
  {
    id: "monthly-failed",
    title: "Monthly, card didn't go through",
    hint: "7 days after the failed charge",
    picks: { ...START, free: "none", paying: "monthly", where: "failed" },
  },
  {
    id: "invoice-overdue",
    title: "Yearly, invoice overdue",
    hint: "45 days after the invoice was sent",
    picks: { ...START, free: "none", paying: "yearly", invoice: "overdue" },
  },
  {
    id: "pass-publish",
    title: "Event pass from Publish",
    hint: "On Free, one event ready to publish",
    picks: { ...START, free: "none", package: "free", paying: "pass" },
  },
  {
    id: "cohost",
    title: "Co-host, can't pay",
    hint: "Someone else is the Account Host",
    picks: { ...START, who: "cohost", free: "none", package: "free", paying: "pass" },
  },
];

const optionLabel = (row: Row, value: string) => ROWS.find((r) => r.key === row)?.options.find((o) => o.value === value)?.label ?? value;

/** The situation's name for the QA bar and the Ready note: a ready-made one's title, or made from the picks. */
export function situationLabel(p: Picks): string {
  const ready = READY_MADE.find((r) => ROW_KEYS.every((k) => r.picks[k] === p[k]));
  if (ready) return ready.title;
  const paying = p.paying === "pass" ? "Event pass" : optionLabel("paying", p.paying);
  const where =
    p.invoice !== "none"
      ? `invoice ${optionLabel("invoice", p.invoice).toLowerCase()}`
      : p.teacher === "waiting"
        ? "waiting for us to check"
        : p.where === "not_set_up"
          ? "nothing paid yet"
          : optionLabel("where", p.where).replace("Card saved, waiting", "card saved").replace("Card didn't", "card didn't").replace("Paid", "paid").replace("Canceled", "canceled");
  return `${paying}, ${where}${p.who === "cohost" ? " (Co-host)" : p.who === "payer" ? " (payer)" : ""}`;
}

/** Every pick is one of its row's choices (the server checks what the browser sends). */
export function parsePicks(raw: unknown): Picks | null {
  if (!raw || typeof raw !== "object") return null;
  const out: Record<string, string> = {};
  for (const r of ROWS) {
    const v = (raw as Record<string, unknown>)[r.key];
    if (typeof v !== "string" || !r.options.some((o) => o.value === v)) return null;
    out[r.key] = v;
  }
  return out as Picks;
}

// ---------------------------------------------------------------------------------------------------------------
// What qa_payment_state() returns, and the words the drawer and the QA bar show
// ---------------------------------------------------------------------------------------------------------------

export type QaPaymentState = {
  now: string;
  set_at: string;
  today: string;
  timezone: string;
  label: string | null;
  picks: Picks | null;
  stripe_test_clock: string | null;
  stripe_customer: string | null;
  organization: string;
  free_until: string | null;
  subscription: {
    status: "scheduled" | "active" | "past_due" | "canceled" | "ended";
    billing: "yearly" | "monthly";
    package: string;
    price_cents: number;
    starts_on: string | null;
    paid_through: string | null;
    next_charge_on: string | null;
    grace_until: string | null;
    ends_on: string | null;
    end_reason: string | null;
    card_last4: string | null;
    stripe_subscription: string | null;
  } | null;
  failed_charge: { total_cents: number; on: string } | null;
  invoice: { status: "open" | "paid" | "void"; sent_on: string; due_on: string; total_cents: number } | null;
};

/** "Apr 8, 2028" */
export const dayWords = (day: string) => formatDate(day, { weekday: undefined });
/** "Apr 14" */
const shortDay = (day: string) => formatDate(day, { weekday: undefined, year: undefined });

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** A calendar day in a time zone ("2026-12-16"). */
export const dayIn = (iso: string, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));

/** The QA bar's line (12d): "QA date: Apr 8, 2028 · Monthly, card didn't go through". */
export const qaBarLine = (s: Pick<QaPaymentState, "today" | "label">) => `QA date: ${dayWords(s.today)}${s.label ? ` · ${s.label}` : ""}`;

/** The Ready note's heading and sentence (12c). */
export function readyWords(s: QaPaymentState): { title: string; body: string } {
  const p = s.picks;
  const title = `Ready: ${(s.label ?? "payments").replace(/^./, (c) => c.toLowerCase())}`;
  const sub = s.subscription;
  const parts: string[] = [];
  const what = sub ? `${sub.package} ${sub.billing}` : null;
  parts.push(what ? `${s.organization}, ${what}.` : `${s.organization}.`);
  if (s.invoice) {
    if (s.invoice.status === "paid") parts.push(`The ${dollars(s.invoice.total_cents)} invoice was paid by check.`);
    else parts.push(`The ${dollars(s.invoice.total_cents)} invoice was sent ${dayWords(s.invoice.sent_on)}, due ${dayWords(s.invoice.due_on)}.`);
  } else if (sub?.status === "past_due" && s.failed_charge) {
    parts.push(`The ${dollars(s.failed_charge.total_cents)} charge on ${dayWords(s.failed_charge.on)} failed.`);
  } else if (sub?.status === "scheduled") {
    parts.push(sub.starts_on ? `Card saved. The first charge is ${dayWords(sub.starts_on)}.` : "Card saved. Nothing is charged until we approve.");
  } else if (sub?.status === "active" && sub.billing === "monthly" && sub.next_charge_on) {
    parts.push(`Next charge ${dayWords(sub.next_charge_on)}.`);
  } else if (sub?.status === "active" && sub.paid_through) {
    parts.push(`Paid through ${dayWords(sub.paid_through)}.`);
  } else if (sub?.status === "canceled" && sub.ends_on) {
    parts.push(`Canceled. It stays on through ${dayWords(sub.ends_on)}.`);
  } else if (sub?.status === "ended") {
    parts.push(sub.end_reason === "refunded" ? "Refunded in full." : "Moved to Free.");
  } else if (s.free_until && s.free_until >= s.today) {
    parts.push(`Free through ${dayWords(s.free_until)}, nothing paid yet.`);
  } else if (p?.paying === "pass") {
    parts.push(p.where === "paid" ? "A pass is paid and ready to use." : "One event is ready to publish and needs a pass.");
  }
  parts.push(p?.who === "cohost" ? "You're a Co-host; a made-up person is the Account Host." : p?.who === "payer" ? "You're the Account Host, and Priya Natarajan (made-up) has the pay link." : "You're the Account Host.");
  return { title, body: parts.join(" ") };
}

export type MoveTarget = { label: string; to: string };

/** The "To the …" buttons: the next dates something happens, after the QA date (12c). */
export function moveTargets(s: QaPaymentState): MoveTarget[] {
  const out: MoveTarget[] = [];
  const add = (words: string, day: string | null | undefined) => {
    if (day && day > s.today && !out.some((t) => t.to === day)) out.push({ label: `To ${words}, ${shortDay(day)}`, to: day });
  };
  const sub = s.subscription;
  if (sub?.status === "past_due") {
    add("the card deadline", sub.grace_until);
    if (sub.next_charge_on) add("the next charge", addMonth(sub.next_charge_on));
  }
  if (sub?.status === "active" && sub.billing === "monthly") add("the next charge", sub.next_charge_on);
  if (sub?.status === "scheduled") add("the first charge", sub.starts_on);
  if (sub?.status === "canceled") add("the last paid day", sub.ends_on);
  if (sub?.status === "active" && sub.billing === "yearly" && !s.invoice) add("the year's end", sub.paid_through);
  if (s.invoice?.status === "open") {
    add("the due date", s.invoice.due_on);
    add("day 45", addDays(s.invoice.sent_on, 45));
  }
  if (s.free_until && !sub) add("the free period's end", s.free_until);
  return out.slice(0, 3);
}

const addMonth = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  const next = new Date(Date.UTC(y, m, d));
  // Like Postgres: Jan 31 + 1 month is Feb 28.
  if (next.getUTCDate() !== d) next.setUTCDate(0);
  return next.toISOString().slice(0, 10);
};

export { addDays as qaAddDays };
