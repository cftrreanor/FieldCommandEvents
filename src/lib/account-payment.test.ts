import assert from "node:assert/strict";
import { test } from "node:test";
import { cardBackWords, doneWords, endedWords, paidView, publishPayWords, refundLine, refundsSince, switchedWords, type PaidFacts, passNoteWords } from "./account-payment.ts";

const sub: PaidFacts["sub"] = { name: "Event Command", code: "event", billing: "yearly", status: "active", price_cents: 100000, starts_on: "2027-07-01", paid_through: "2028-06-30", next_charge_on: null, grace_until: null, ends_on: null, card: "Visa ending 4242" };
const base: PaidFacts = { today: "2026-12-15", free: "2027-06-30", sub, next: null, last: { cents: 108250, day: "2026-12-15", method: "card", covers_from: "2027-07-01", covers_through: "2028-06-30" }, taxed: true };

test("07b: paid while free says both, and never offers to cancel", () => {
  const v = paidView(base);
  assert.equal(v.badge.text, "Paid through Jun 30, 2028");
  assert.equal(v.lines[0], "Free through Jun 30, 2027, then your paid year runs Jul 1, 2027 through Jun 30, 2028.");
  assert.match(v.note!, /Renewal reminder Jun 1, 2028/);
  assert.ok(!v.actions.some((a) => a.label.startsWith("Cancel")));
});

test("09g: monthly saved for later", () => {
  const v = paidView({ ...base, last: null, taxed: false, sub: { ...sub, billing: "monthly", status: "scheduled", price_cents: 12500, paid_through: null } });
  assert.equal(v.badge.text, "Free through Jun 30, 2027");
  assert.equal(v.lines[0], "Monthly. First charge $125 on Jul 1, 2027, then the 1st of each month. Charged each month until you cancel.");
  assert.deepEqual(v.actions.map((a) => a.label), ["Change payment setup", "Update card", "Cancel payment setup"]);
});

test("09b: a yearly card saved for later", () => {
  const v = paidView({ ...base, last: null, sub: { ...sub, status: "scheduled", paid_through: null } });
  assert.deepEqual(v.rows.map((r) => [r.label, r.value]), [["Covers", "Jul 1, 2027 through Jun 30, 2028"], ["Renew by", "Jun 30, 2028"], ["Card", "Visa ending 4242"]]);
  assert.match(v.lines[0], /plus any sales tax charged Jul 1, 2027/);
});

test("09h: monthly running, and a smaller package next", () => {
  const monthly: PaidFacts = { ...base, today: "2028-04-01", free: null, last: { cents: 13531, day: "2028-04-01", method: "card", covers_from: "2028-04-01", covers_through: "2028-04-30" }, sub: { ...sub, billing: "monthly", price_cents: 12500, paid_through: "2028-04-30", next_charge_on: "2028-05-01" } };
  assert.deepEqual(paidView(monthly).rows.map((r) => r.value), ["$135.31 on Apr 1, 2028", "$135.31 on May 1, 2028", "Visa ending 4242"]);
  const v = paidView({ ...monthly, next: { how: "monthly_change", name: "Schedule Command", billing: "monthly", price_cents: 5000, starts_on: "2028-05-01", card: null } });
  assert.equal(v.next, "Switches to Schedule Command, $50 plus any sales tax a month, on May 1, 2028.");
  assert.deepEqual(v.actions, [{ label: "Keep Event Command", href: "/dashboard/order?keep=1" }, { label: "Update card", do: "card" }]);
  const window = paidView({ ...monthly, switchBy: "Apr 3, 2028 at 11:59 PM Central Time" });
  assert.equal(window.actions[0].sub, "By Apr 3, 2028 at 11:59 PM Central Time, this $135.31 counts toward it");
  assert.deepEqual(window.actions.map((a) => a.label), ["Switch to yearly", "Update card"]);
  // B11b: the last Account Host's card still pays.
  const other = paidView({ ...monthly, otherCard: "Dana Whitfield" });
  assert.match(other.lines[1], /paid with Dana Whitfield's card. We've told Dana\./);
  assert.ok(other.actions.some((a) => a.label === "Use your own card" && a.do === "card"));
});

test("09e: a year about to end asks for the renewal; one already renewed doesn't", () => {
  const v = paidView({ ...base, today: "2028-06-05", free: null });
  assert.equal(v.badge.text, "Ends Jun 30, 2028");
  assert.deepEqual(v.actions, [{ label: "Renew Event Command", href: "/dashboard/order?package=event&billing=yearly", main: true }]);
  const paid = paidView({ ...base, today: "2028-06-05", free: null, next: { how: "paid", name: "Event Command", billing: "yearly", price_cents: 100000, starts_on: "2028-07-01", card: null } });
  assert.deepEqual(paid.actions, []);
  assert.equal(paid.badge.text, "Paid through Jun 30, 2028");
  const last = paidView({ ...base, today: "2028-06-25", free: null, ends: ["You can't publish new meetings."] });
  assert.equal(last.badge.text, "Ends in 5 days");
  assert.deepEqual(last.ends, { title: "When Event Command ends on Jun 30, 2028:", lines: ["You can't publish new meetings."] });
  assert.equal(paidView({ ...base, today: "2028-06-30", free: null }).badge.text, "Ends today");
});

test("a refund says where it went, and that it's still on its way until Stripe has it", () => {
  const f = { cents: 13531, day: "2028-01-09", to: "Visa ending 4242" };
  assert.equal(refundLine({ ...f, done: true }), "Refunded on Jan 9, 2028: $135.31 went back to Visa ending 4242.");
  assert.equal(refundLine({ ...f, done: false }), "$135.31 is on its way back to Visa ending 4242.");
});

test("09f, 09n, 09q: on Free after it ended", () => {
  const f = { org: "Westfield PTO", name: "Event Command", code: "event", billing: "yearly", why: "year_ended", over: ["Your team uses 6 licenses and Free includes 2, so you can't add anyone new."], host: null } as const;
  const y = endedWords({ ...f, over: [...f.over] });
  assert.equal(y.text, "Westfield PTO is on Free now. To publish your next event or add to your team, renew Event Command.");
  assert.equal(y.action?.label, "Renew Event Command");
  const m = endedWords({ ...f, over: [], billing: "monthly", why: "refunded" });
  assert.match(m.text, /^Monthly stopped\. Westfield PTO is on Free now\..*get Event Command again\.$/);
  assert.equal(m.action?.href, "/dashboard/order?package=event&billing=monthly");
  // Their own choice: what ended, and no push to get it back (screen 5).
  const own = endedWords({ ...f, over: [], why: "refunded", ended: "Event Command and your band contest pass ended on Mar 20, 2028." });
  assert.deepEqual([own.text, own.action], ["Event Command and your band contest pass ended on Mar 20, 2028.", null]);
  const cohost = endedWords({ ...f, over: [], host: "Dana Whitfield" });
  assert.match(cohost.text, /Dana Whitfield, the Account Host, can renew it\.$/);
  assert.equal(cohost.action, null);
});

test("back from updating the card", () => {
  const c = { card: "Visa ending 4242", paid: { cents: 13531, day: "2028-04-08" }, until: "2028-04-14" };
  assert.equal(cardBackWords({ ...c, state: "paid" })?.title, "Card updated. $135.31 paid Apr 8, 2028.");
  assert.equal(cardBackWords({ ...c, state: "saved" })?.text, "Your next charge goes to Visa ending 4242.");
  assert.match(cardBackWords({ ...c, state: "declined" })!.text, /nothing switches off through Apr 14, 2028/);
  assert.equal(cardBackWords({ ...c, state: "else" }), null);
});

test("canceled in a failed charge's 14 days: on through the last one, and nothing to pay", () => {
  const v = paidView({ ...base, today: "2028-04-05", free: null, leaving: "2028-04-05", sub: { ...sub, billing: "monthly", status: "past_due", grace_until: "2028-04-14" } });
  assert.equal(v.badge.text, "Canceled, ends Apr 14, 2028");
  assert.deepEqual(v.lines, ["You canceled on Apr 5, 2028. Event Command stays on through Apr 14, 2028, with no more charges, and nothing is owed."]);
  assert.deepEqual(v.actions.map((x) => x.label), ["Keep Event Command"]);
});

test("09l and 09m: canceled, and a failed charge", () => {
  const c = paidView({ ...base, today: "2028-03-20", free: null, sub: { ...sub, billing: "monthly", status: "canceled", ends_on: "2028-03-31" } });
  assert.equal(c.badge.text, "Ends Mar 31, 2028");
  assert.deepEqual(c.actions.map((a) => a.label), ["Restart monthly", "Pay yearly instead"]);
  const p = paidView({ ...base, today: "2028-04-02", free: null, sub: { ...sub, status: "past_due", grace_until: "2028-04-14" } });
  assert.match(p.lines[1], /isn't paid by then, Event Command stops and your account moves to Free. Nothing switches off before then/);
  assert.deepEqual([p.actions[0].label, p.actions[0].main], ["Update card", true]);
  const m = paidView({ ...base, today: "2028-04-02", free: null, failed: { cents: 13531, day: "2028-04-01" }, sub: { ...sub, billing: "monthly", status: "past_due", grace_until: "2028-04-14" } });
  assert.equal(m.lines[0], "Your $135.31 charge on Apr 1, 2028 didn't go through");
  assert.equal(m.note, "The new card is charged $135.31 right away.");
});

test("back from paying", () => {
  const o = { kind: "yearly", mode: "checkout", status: "done", name: "Event Command", starts_on: "2027-07-01", today: "2026-12-15", follows: false, payment: { cents: 108250, day: "2026-12-15" } } as const;
  assert.deepEqual([doneWords(o).title, doneWords(o).text], ["Event Command is on", "Paid $1,082.50 on Dec 15, 2026. We emailed your receipt."]);
  assert.equal(doneWords({ ...o, kind: "monthly", mode: "save_card", payment: null }).title, "Card saved. Event Command is on monthly.");
  assert.equal(doneWords({ ...o, kind: "pass", name: "Band contest pass" }).title, "Band contest pass added");
  assert.equal(doneWords({ ...o, status: "open" }).wait, true);
  assert.match(switchedWords("back")!.text, /refunding the difference/);
  assert.equal(switchedWords("else"), null);
  assert.deepEqual(["restarted", "now"].map((w) => switchedWords(w)!.tone), ["success", "success"]);
});

test("a new package never shows an older package's refund", () => {
  const old = { created_at: "2026-12-31T09:00:00.5+00:00" };
  const own = { created_at: "2026-12-31T11:00:00+00:00" };
  assert.deepEqual(refundsSince([own, old], "2026-12-31T10:00:00+00:00"), [own]);
  assert.deepEqual(refundsSince([own], own.created_at), [own]);
});

test("08a: a pass or a package at Publish", () => {
  const p = { pass: "band contest pass", packages: ["Competition Command"], isHost: true, hostName: "Dana Whitfield" };
  assert.deepEqual(publishPayWords(p, { event: "Westfield Band Invitational", types: "band contests", now: "Free", included: false }), {
    title: "Band contests aren't in Free",
    text: "To publish Westfield Band Invitational, get a band contest pass for this event, or Competition Command.",
  });
  assert.equal(publishPayWords({ ...p, pass: null }, { event: "X", types: "meetings", now: "Free", included: true }).text, "To publish X, get Competition Command.");
});

test("a paid pass says a refund after publishing means canceling the event", () => {
  const host = passNoteWords("Volunteers and sign-ups pass", true);
  assert.equal(host.title, "After you publish, a refund means canceling the event");
  assert.equal(host.text, "You bought a volunteers and sign-ups pass for this event. Until you publish, you can get a refund. After that, the event has to be canceled first, before its first day. Unpublishing isn't enough.");
  assert.match(passNoteWords("Band contest pass", false).text, /^This event has a band contest pass\. /);
});
