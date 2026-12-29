import assert from "node:assert/strict";
import test from "node:test";
import {
  READY_MADE,
  ROWS,
  START,
  allowed,
  moveTargets,
  parsePicks,
  pick,
  picksOk,
  qaBarLine,
  readyWords,
  situationLabel,
  type Picks,
  type QaPaymentState,
} from "./qa-payments.ts";

test("every ready-made situation is a mix that goes together, with its own name", () => {
  for (const r of READY_MADE) {
    assert.ok(picksOk(r.picks), r.title);
    assert.equal(situationLabel(r.picks), r.title);
  }
  assert.equal(new Set(READY_MADE.map((r) => r.id)).size, READY_MADE.length);
});

test("12b: a PTO on the school pilot, Event Command monthly, card didn't go through", () => {
  let p: Picks = START;
  p = pick(p, "paying", "monthly");
  p = pick(p, "where", "failed");
  assert.deepEqual(p, { ...START, paying: "monthly", where: "failed" });
  // Grayed out as drawn.
  assert.equal(allowed(p, "free", "tmea"), false, "TMEA is for band programs");
  assert.equal(allowed(p, "package", "free_teacher"), false, "Free Teacher is for teachers");
  for (const v of ["sent", "overdue", "check"]) assert.equal(allowed(p, "invoice", v), false, `invoice ${v}: monthly is card only`);
  for (const v of ["email", "waiting", "turned_down"]) assert.equal(allowed(p, "teacher", v), false, `teacher ${v}`);
  // Open as drawn.
  for (const v of ["not_set_up", "saved", "paid", "failed", "canceled", "moved_to_free"]) assert.ok(allowed(p, "where", v), v);
  for (const v of ["charged", "on_file", "not_accepted"]) assert.ok(allowed(p, "tax", v), v);
  for (const v of ["host", "cohost", "payer"]) assert.ok(allowed(p, "who", v), v);
});

test("picking a choice moves rows below it, never the rows above", () => {
  const p = pick({ ...START, paying: "monthly", where: "failed" }, "paying", "yearly");
  assert.equal(p.where, "not_set_up", "a failed card is monthly only, so it moves to the first choice that fits");
  assert.equal(p.free, "pilot");
  const teacher = pick(START, "group", "teacher");
  assert.equal(teacher.free, "pilot");
  assert.ok(picksOk(teacher));
  // A grayed-out choice changes nothing.
  assert.deepEqual(pick(START, "free", "tmea"), START);
});

test("every open choice, from every ready-made situation, leads to picks that go together", () => {
  for (const r of READY_MADE) {
    for (const row of ROWS) {
      for (const o of row.options) {
        if (!allowed(r.picks, row.key, o.value)) continue;
        const next = pick(r.picks, row.key, o.value);
        assert.equal(next[row.key], o.value, `${r.id}: ${row.key}=${o.value}`);
        assert.ok(picksOk(next), `${r.id}: ${row.key}=${o.value}`);
      }
    }
  }
});

test("each row has an open choice whatever is picked above it", () => {
  for (const r of READY_MADE) for (const row of ROWS) assert.ok(row.options.some((o) => allowed(r.picks, row.key, o.value)), `${r.id}: ${row.key}`);
});

test("the server only takes picks from the rows", () => {
  assert.deepEqual(parsePicks({ ...START }), START);
  assert.equal(parsePicks({ ...START, where: "lost" }), null);
  assert.equal(parsePicks({ ...START, tax: undefined }), null);
  assert.equal(parsePicks("x"), null);
});

const failed: QaPaymentState = {
  now: "2028-04-08T14:00:00Z",
  set_at: "2026-12-16T15:00:00Z",
  today: "2028-04-08",
  timezone: "America/Chicago",
  label: "Monthly, card didn't go through",
  picks: { ...START, free: "none", paying: "monthly", where: "failed" },
  stripe_test_clock: null,
  stripe_customer: null,
  organization: "Westfield PTO (test)",
  free_until: null,
  subscription: {
    status: "past_due",
    billing: "monthly",
    package: "Event Command",
    price_cents: 12500,
    starts_on: "2028-03-01",
    paid_through: "2028-03-31",
    next_charge_on: "2028-04-01",
    grace_until: "2028-04-14",
    ends_on: null,
    end_reason: null,
    card_last4: "4242",
    stripe_subscription: null,
  },
  failed_charge: { total_cents: 13531, on: "2028-04-01" },
  invoice: null,
};

test("12c and 12d words", () => {
  assert.deepEqual(readyWords(failed), {
    title: "Ready: monthly, card didn't go through",
    body: "Westfield PTO (test), Event Command monthly. The $135.31 charge on Apr 1, 2028 failed. You're the Account Host.",
  });
  assert.deepEqual(moveTargets(failed), [
    { label: "To the card deadline, Apr 14", to: "2028-04-14" },
    { label: "To the next charge, May 1", to: "2028-05-01" },
  ]);
  assert.equal(qaBarLine(failed), "QA date: Apr 8, 2028 · Monthly, card didn't go through");
});

test("move-ahead buttons only offer dates after the QA date", () => {
  assert.deepEqual(moveTargets({ ...failed, today: "2028-04-20" }), [{ label: "To the next charge, May 1", to: "2028-05-01" }]);
  const invoice: QaPaymentState = {
    ...failed,
    subscription: { ...failed.subscription!, status: "active", billing: "yearly", grace_until: null },
    invoice: { status: "open", sent_on: "2028-02-23", due_on: "2028-03-24", total_cents: 108250 },
  };
  assert.deepEqual(moveTargets(invoice), []);
  assert.deepEqual(moveTargets({ ...invoice, today: "2028-03-01" }), [
    { label: "To the due date, Mar 24", to: "2028-03-24" },
    { label: "To day 45, Apr 8", to: "2028-04-08" },
  ]);
});
