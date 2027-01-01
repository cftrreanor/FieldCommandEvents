import assert from "node:assert/strict";
import { test } from "node:test";
import { canceledWords, chosen, nowWords, refundView, toggle, type Offer, type RefundFacts, type RefundItem, type RefundListData } from "./cancel-words.ts";

const offer: Offer = { kind: "monthly", rule: "monthly_unused", cents: 12500, tax: 1031, months: null, ends_on: null, not_started: false, full_through: null, method: "card", card_brand: "visa", card_last4: "4242", cards: 1 };
const used: Offer = { ...offer, rule: null, cents: 0, tax: 0, ends_on: "2028-03-31" };
const passOffer: Offer = { ...offer, kind: "pass", rule: "full", cents: 15000, tax: 1238 };
const none: RefundItem = { offer: null, best: null, cancel_first: [], blocked: null };
const carnival = { id: "c", name: "Spring Carnival", starts_on: "2028-04-15" };
const lunch = { id: "l", name: "Teacher Lunch", starts_on: "2028-04-29" };
const pass = { pass: "p1", type: "band_contest", event: "Westfield Band Invitational", starts_on: "2028-04-22", status: "draft", ...none, offer: passOffer };
const gone = { ...pass, pass: "p2", type: "volunteer", event: "Book Fair", offer: null, blocked: { name: "Book Fair", starts_on: "2028-03-18", why: "started" as const } };
const live = [{ name: "Spring Carnival", starts_on: "2028-04-15", ends_on: "2028-04-15" }];
const data: RefundListData = { today: "2028-03-20", next_how: null, package: { offer: used, best: offer, cancel_first: [carnival], blocked: null }, next: none, passes: [pass, gone], live, started: null };
const facts: RefundFacts = {
  org: "Westfield PTO",
  sub: { name: "Event Command", billing: "monthly", on: true, through: "2028-03-31" },
  nextName: null,
  ends: ["You can't add Volunteer Leads or Coordinators."],
  free: null,
  nextCharge: null,
  passName: (t) => (t === "band_contest" ? "Band contest pass" : "Volunteer event pass"),
};
const view = (d: Partial<RefundListData> = {}, f: Partial<RefundFacts> = {}) => refundView({ ...data, ...d }, { ...facts, ...f })!;

test("2a: what comes back, what's in the way, and what can't be refunded", () => {
  const v = view();
  assert.equal(v.to, "Visa ending 4242");
  assert.deepEqual(v.rows.map((r) => [r.title, r.amount, r.text]), [
    ["Event Command, monthly", "No refund", "Stays on through Mar 31, 2028, with no more charges"],
    ["Band contest pass", "$162.38 back", "Your draft of Westfield Band Invitational stays, but it needs a new pass to publish."],
  ]);
  assert.equal(v.rows[0].first?.line, "To get $135.31 back, cancel Spring Carnival (Apr 15, 2028) first.");
  assert.deepEqual(v.cannot, [{ title: "Volunteer event pass for Book Fair", text: "Book Fair started on Mar 18, 2028, so this pass was used." }]);
  assert.deepEqual([chosen(v, []).total, chosen(v, []).go, chosen(v, []).stay], ["$0.00", "Check what to cancel", "Keep everything"]);
});

test("2b and 2c: two events in the way, or one that can't be undone", () => {
  assert.equal(view({ package: { offer: used, best: offer, cancel_first: [carnival, lunch], blocked: null } }).rows[0].first?.line, "To get $135.31 back, cancel both of these first:");
  const blocked = (b: RefundItem["blocked"]) => view({ package: { offer: used, best: null, cancel_first: [], blocked: b } }).rows[0].blocked;
  assert.equal(blocked({ name: "Book Fair", starts_on: "2028-03-18", why: "started" }), "Book Fair started on Mar 18, 2028, so this month can't be refunded.");
  assert.match(blocked({ name: null, starts_on: null, why: "deleted" })!, /was deleted, so this month can't be refunded/);
});

test("4a: the event is canceled, both checked", () => {
  const v = view({ package: { ...none, offer }, live: [] });
  assert.equal(nowWords(v, "package", 0), "Your refund isn't done yet. You can now get an additional $135.31 back for this month.");
  assert.equal(nowWords(view({ package: { ...none, offer }, passes: [] }), "package", 0), "Your refund isn't done yet. You can now get $135.31 back for this month.");
  assert.equal(nowWords(view({ package: { offer: used, best: offer, cancel_first: [lunch], blocked: null } }), "package", 0), "Your refund isn't done yet. To get $135.31 back, cancel Teacher Lunch (Apr 29, 2028) too.");
  const c = chosen(v, ["package", "p1"]);
  assert.deepEqual([c.total, c.go, c.stay, c.after?.title], ["$297.69", "Cancel both and get $297.69 back", "Keep my package and pass", "Westfield PTO moves to Free today:"]);
});

test("4b and 4c: the reminder, and choosing not to finish", () => {
  const v = view({ package: { ...none, offer }, started: { target: "package", pass: null, event: "Spring Carnival" } }, { nextCharge: { cents: 13531, day: "2028-04-01" } });
  assert.equal(v.reminder?.text, "Spring Carnival is canceled, but Event Command is still on. You can get $135.31 back for this month.");
  assert.equal(v.reminder?.kept, "Event Command stays on, and your next charge is $135.31 on Apr 1, 2028. Spring Carnival is still canceled.");
  const p = view({ passes: [{ ...pass, status: "canceled" }], started: { target: "pass", pass: "p1", event: "Hill Country Classic" } });
  assert.equal(p.reminder?.text, "Hill Country Classic is canceled, but you still have your band contest pass. You can get $162.38 back for your band contest pass.");
  // Nothing to get back anymore: no reminder.
  assert.equal(view({ package: { ...none, offer: used }, started: { target: "package", pass: null, event: "Spring Carnival" } }).reminder, null);
});

test("5 and 6: what it says after", () => {
  const item = { target: "package" as const, kind: "monthly" as const, cents: 12500, tax: 1031, ends_on: null, method: "card", card_brand: "visa", card_last4: "4242", name: "Event Command" };
  const back = canceledWords([item, { ...item, target: "pass", kind: "pass", cents: 15000, tax: 1238, name: "Band contest pass" }]);
  assert.deepEqual(back, { title: "Your refund is on its way", text: "$297.69 is going back to Visa ending 4242. Banks usually take 5 to 10 business days to show it. You won't be charged again." });
  assert.deepEqual(canceledWords([{ ...item, cents: 0, tax: 0, ends_on: "2028-03-31" }]), { title: "Event Command is canceled", text: "It stays on through Mar 31, 2028. You won't be charged again." });
  const c = chosen(view(), ["package"]);
  assert.deepEqual([c.go, c.after?.title, c.after?.stays], ["Cancel Event Command", "Westfield PTO moves to Free after Mar 31, 2028:", ["Spring Carnival stays live for Apr 15."]]);
  assert.equal(view({ package: none }, { sub: { ...facts.sub!, on: false } }).label, "Get a refund");
});

test("7: a year gives some now, and more if the event is canceled", () => {
  const y = { ...offer, kind: "yearly" as const, rule: "prorated" as const, months: 2, cents: 16667, tax: 1375, ends_on: "2028-04-30" };
  const v = view({ package: { offer: y, best: { ...y, months: 3, cents: 25000, tax: 2063, ends_on: null }, cancel_first: [carnival], blocked: null } }, { sub: { ...facts.sub!, billing: "yearly" } });
  assert.equal(v.rows[0].text, "Stays on through Apr 30, 2028. You get back the 2 whole months after that.");
  assert.equal(v.rows[0].first?.line, "To get $270.63 back instead, cancel Spring Carnival (Apr 15, 2028) first.");
  assert.equal(chosen(v, ["package"]).go, "Cancel and get $180.42 back");
});

test("a year paid ahead comes off with the package, never without it", () => {
  const v = view({ next: { ...none, offer: { ...offer, kind: "next", rule: "full", cents: 120000, tax: 0, not_started: true } } }, { nextName: "Event Command" });
  assert.deepEqual(toggle(v, [], "package"), ["package", "next"]);
  assert.deepEqual(toggle(v, ["package", "next"], "next"), []);
  assert.deepEqual(toggle(v, [], "next"), ["next"]);
});

test("a charge that never went through owes nothing; a saved payment after it comes first; two cards aren't called one", () => {
  const u = view({ package: { ...none, offer: { ...used, kind: "unpaid", ends_on: "2028-04-14", method: null, card_last4: null } }, passes: [] });
  assert.equal(u.rows[0].text, "Stays on through Apr 14, 2028. Your last charge didn't go through, so nothing is owed.");
  assert.equal(u.to, null);
  assert.match(view({ package: none, next_how: "saved_card" }).cannot[0].text, /Cancel that payment first/);
  assert.equal(view({ package: { ...none, offer: { ...offer, cards: 2 } }, passes: [] }).to, "the cards that paid");
  assert.equal(view({ package: none, passes: [] }, { sub: null }), null);
});
