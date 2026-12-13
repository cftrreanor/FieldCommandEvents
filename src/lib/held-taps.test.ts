// Run with: npm test. Event day offline (issue 475): taps held on the phone, and what happens when an answer comes back.
import assert from "node:assert/strict";
import { test } from "node:test";
import { HELD_MAX_AGE_MS, heldStatus, holdTap, markSent, readHeld, settleTap, type HeldTap } from "./held-taps.ts";

const tap = (over: Partial<HeldTap> = {}): HeldTap => ({
  id: "a1",
  eventId: "ev",
  userId: "u1",
  assignmentId: "sam",
  name: "Sam Ortiz",
  to: "here",
  expect: "waiting",
  expectAt: null,
  base: null,
  kind: "here",
  t: 1_000,
  ...over,
});
const AT = "2026-12-12T19:20:00Z";

test("a tap is held once per person, keeping what the page showed first", () => {
  const list = holdTap([], tap());
  assert.equal(list.length, 1);
  const again = holdTap(list, tap({ id: "a2", to: "no_show", kind: "no_show" }));
  assert.equal(again.length, 1);
  assert.equal(again[0].to, "no_show");
  assert.equal(again[0].id, "a2");
  // Someone else's change made meanwhile is still caught.
  assert.equal(again[0].expect, "waiting");
});

test("Undo on a held tap that was never sent drops it: nothing to send", () => {
  assert.deepEqual(holdTap([tap()], tap({ id: "a2", to: "waiting", kind: "undo" })), []);
});

test("a tap to what's already shown holds nothing", () => {
  assert.deepEqual(holdTap([], tap({ to: "waiting" })), []);
});

test("Undo after the tap was sent with no answer: the sent tap stays, and the way back waits for its answer", () => {
  const list = markSent([tap()], "a1");
  const undone = holdTap(list, tap({ id: "a2", to: "waiting", kind: "undo" }));
  assert.equal(undone.length, 1);
  assert.equal(undone[0].id, "a1");
  assert.equal(undone[0].to, "here");
  assert.deepEqual(undone[0].then, { to: "waiting", kind: "undo" });
  assert.equal(heldStatus(undone[0]), "waiting");
  // The answer comes: the way back is held, expecting what was saved, and sends next.
  const r = settleTap(undone, undone[0], { ok: true, status: "here", at: AT }, 5_000);
  assert.equal(r.settle.do, "next");
  assert.equal(r.list[0].to, "waiting");
  assert.equal(r.list[0].expect, "here");
  assert.equal(r.list[0].expectAt, AT);
  assert.equal(r.list[0].sent, undefined);
  assert.equal(r.list[0].then, undefined);
});

test("changing it back to where the sent tap goes clears the waiting change", () => {
  const list = holdTap(markSent([tap()], "a1"), tap({ id: "a2", to: "no_show", kind: "no_show" }));
  const back = holdTap(list, tap({ id: "a3", to: "here", kind: "to_here" }));
  assert.equal(back[0].then, undefined);
});

test("sent and saved: dropped", () => {
  const list = [tap()];
  const r = settleTap(list, list[0], { ok: true, status: "here", at: AT });
  assert.equal(r.settle.do, "done");
  assert.deepEqual(r.list, []);
});

test("no answer, or a passing error: it stays held", () => {
  const list = [tap()];
  assert.equal(settleTap(list, list[0], null).settle.do, "keep");
  assert.equal(settleTap(list, list[0], { ok: false, final: false }).settle.do, "keep");
  assert.equal(settleTap(list, list[0], null).list.length, 1);
});

test("refused for good (someone changed it, or event day ended): dropped, and the row says why", () => {
  const list = [tap()];
  const r = settleTap(list, list[0], { ok: false, final: true });
  assert.equal(r.settle.do, "refused");
  assert.deepEqual(r.list, []);
});

test("two tabs: an answer for a tap that's no longer held does nothing (never sends the way back)", () => {
  const sent = tap();
  assert.equal(settleTap([], sent, { ok: true, status: "here", at: AT }).settle.do, "nothing");
  assert.equal(settleTap([tap({ id: "other" })], sent, { ok: true, status: "here", at: AT }).settle.do, "nothing");
});

test("storage: unreadable, old, or unowned taps are dropped", () => {
  assert.deepEqual(readHeld(null), []);
  assert.deepEqual(readHeld("not json"), []);
  assert.deepEqual(readHeld("{}"), []);
  const fresh = tap({ t: 10_000 });
  const old = tap({ assignmentId: "lee", t: 10_000 - HELD_MAX_AGE_MS });
  const noUser: Partial<HeldTap> = tap({ assignmentId: "kim", t: 10_000 });
  delete noUser.userId;
  assert.deepEqual(readHeld(JSON.stringify([fresh, old, noUser, { nope: 1 }]), 10_000), [fresh]);
});
