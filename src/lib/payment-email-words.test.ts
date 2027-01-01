import assert from "node:assert/strict";
import { test } from "node:test";
import { canceledWords, cardFailedWords, chargeReminderWords, hostCardWords, movedToFreeWords, refundedWords, renewalWords, type EmailFacts, type MailWords } from "./payment-email-words.ts";
import { systemEmail, systemEmailWords } from "./system-emails.ts";

const f: EmailFacts = { org: "Westfield PTO", package: "Event Command", billing: "monthly", card: "Visa ending 4242", ends: ["You can't publish new meetings."], over: ["Your team uses 6 licenses and Free includes 2, so you can't add anyone new."], free: null };
const total = { cents: 12500, tax: 1031, more: false };

/** The email as sent, with the starting words: every field the words use is one we fill in. */
function mail(w: MailWords) {
  const email = systemEmail(w.key);
  assert.ok(email, `${w.key} is on the list`);
  for (const x of email.fields) assert.ok(x.key in w.vars, `${w.key} fills in ${x.key}`);
  const t = systemEmailWords(email, email.starting, { brand: "Us", ...w.vars });
  assert.doesNotMatch(JSON.stringify(t), /\{\{|undefined|null null/);
  return { ...t, all: [t.subject, ...t.paragraphs, ...w.rows.flatMap((r) => [r.title, r.detail]), ...w.after].join("\n") };
}

test("10c: seven days before a charge", () => {
  const m = mail(chargeReminderWords(f, { total, date: "2027-07-01" }));
  assert.equal(m.subject, "Your first charge is on Jul 1, 2027");
  assert.match(m.all, /\$135\.31 \(\$125\.00 plus \$10\.31 sales tax\) to Visa ending 4242/);
  assert.match(m.all, /The 1st of each month, until you cancel/);
  const y = mail(chargeReminderWords({ ...f, billing: "yearly" }, { total: { cents: 250000, tax: 0, more: true }, date: "2027-08-01" }));
  assert.equal(y.subject, "Your charge is on Aug 1, 2027");
  assert.match(y.all, /\$2,500\.00 plus any sales tax/);
  assert.match(y.all, /Aug 1, 2027 through Jul 31, 2028/);
});

test("10f: a failed card, then a week later", () => {
  const o = { total, charged: "2028-04-01", until: "2028-04-14" };
  assert.match(mail(cardFailedWords(f, { ...o, again: false })).all, /If it isn't paid by Apr 14, 2028, monthly stops and Westfield PTO moves to Free\. Nothing is owed/);
  const again = mail(cardFailedWords({ ...f, billing: "yearly" }, { ...o, again: true }));
  assert.equal(again.subject, "Update your card by Apr 14, 2028");
  assert.match(again.all, /Event Command stops/);
});

test("10d, 10g, 10h: ending, on Free, and canceled", () => {
  assert.match(mail(renewalWords(f, "2028-06-30")).all, /When Event Command ends on Jun 30, 2028\nYou can't publish new meetings/);
  assert.match(mail(movedToFreeWords(f, { why: "card_failed", charged: "2028-04-01", until: "2028-04-14" })).all, /Your Apr 1, 2028 charge wasn't paid by Apr 14, 2028, so Event Command stopped/);
  assert.equal(mail(movedToFreeWords(f, { why: "year_ended", ended: "2028-06-30" })).button, "Renew Event Command");
  assert.match(mail(canceledWords(f, { on: "2028-03-20", ends: "2028-03-31" })).all, /stays on through Mar 31, 2028.*\n.*When/);
  assert.match(mail(canceledWords(f, { on: "2028-04-05", ends: null })).all, /nothing is owed, and Westfield PTO is on Free now/);
  assert.match(mail(hostCardWords(f, { host: "Marcus Lee", price: 12500, next: "2028-05-01" })).all, /still paid with your Visa ending 4242/);
});

test("10i: a refund says what they have now", () => {
  const o = { total, on: "2028-01-09", to: "Visa ending 4242", item: "Event Command, monthly" };
  const m = mail(refundedWords(f, { ...o, now: "free" }));
  assert.equal(m.subject, "Refunded on Jan 9, 2028");
  assert.match(m.all, /\$135\.31 \(\$125\.00 plus \$10\.31 sales tax\) went back to Visa ending 4242/);
  const pass = mail(refundedWords(f, { ...o, total: { cents: 7500, tax: 0, more: false }, now: "pass", event: "Spring Carnival" })).all;
  assert.match(pass, /\$75\.00 \(no sales tax\) went back/);
  assert.match(pass, /To publish Spring Carnival later/);
  assert.match(m.all, /Monthly stopped, and Westfield PTO is on Free now/);
  assert.match(mail(refundedWords({ ...f, free: "2027-07-31" }, { ...o, now: "free" })).all, /free period carries on through Jul 31, 2027/);
  assert.match(mail(refundedWords(f, { ...o, now: "stays", through: "2027-11-30" })).all, /stays on through Nov 30, 2027/);
  for (const now of ["next", "smaller", "late", "same"] as const) assert.doesNotMatch(mail(refundedWords(f, { ...o, now })).all, /on Free now/);
});
