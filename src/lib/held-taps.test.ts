// Run with: npm test. Event day offline (issue 475): taps held on the phone, and what happens when an answer comes back.
import assert from "node:assert/strict";
import { test } from "node:test";
import { HELD_MAX_AGE_MS, holdTap, readHeld, settleTap, type HeldTap } from "./held-taps.ts";

const tap = (over: Partial<HeldTap> = {}): HeldTap => ({
  id: "a1",
  eventId: "ev",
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

test("a tap is held once per person", () => {
  const list = holdTap([], tap());
  assert.equal(list.length, 1);
  const again = holdTap(list, tap({ id: "a2", to: "no_show", kind: "no_show" }));
  assert.equal(again.length, 1);
  assert.equal(again[0].to, "no_show");
  assert.equal(again[0].id, "a2");
  // What the page showed first is kept, so someone else's change made meanwhile is still caught.
  assert.equal(again[0].expect, "waiting");
});

test("Undo on a held tap drops it: nothing to send", () => {
  const list = holdTap([], tap());
  assert.deepEqual(holdTap(list, tap({ id: "a2", to: "waiting", kind: "undo" })), []);
});

test("a tap to what's already shown holds nothing", () => {
  assert.deepEqual(holdTap([], tap({ to: "waiting" })), []);
});

test("sent and saved: dropped", () => {
  const list = [tap()];
  const r = settleTap(list, list[0], { ok: true, status: "here", at: "2026-12-12T19:20:00Z" });
  assert.equal(r.settle.do, "done");
  assert.deepEqual(r.list, []);
});

test("no answer (no signal): it stays held", () => {
  const list = [tap()];
  const r = settleTap(list, list[0], null);
  assert.equal(r.settle.do, "keep");
  assert.equal(r.list.length, 1);
});

test("refused (someone changed it, or event day ended): dropped, and the row says why", () => {
  const list = [tap()];
  const r = settleTap(list, list[0], { ok: false });
  assert.equal(r.settle.do, "refused");
  assert.deepEqual(r.list, []);
});

test("saved, but changed again while it was on its way: the later tap now expects what was saved", () => {
  const sent = tap();
  const list = holdTap([sent], tap({ id: "a2", to: "no_show", kind: "no_show" }));
  const r = settleTap(list, sent, { ok: true, status: "here", at: "2026-12-12T19:20:00Z" });
  assert.equal(r.settle.do, "rebase");
  assert.equal(r.list[0].to, "no_show");
  assert.equal(r.list[0].expect, "here");
  assert.equal(r.list[0].expectAt, "2026-12-12T19:20:00Z");
});

test("saved, but undone while it was on its way: the way back is sent", () => {
  const sent = tap();
  const r = settleTap([], sent, { ok: true, status: "here", at: "2026-12-12T19:20:00Z" }, 5_000);
  assert.equal(r.settle.do, "reverse");
  assert.equal(r.list.length, 1);
  assert.equal(r.list[0].to, "waiting");
  assert.equal(r.list[0].expect, "here");
  assert.equal(r.list[0].expectAt, "2026-12-12T19:20:00Z");
});

test("refused after it was undone: nothing to do", () => {
  assert.equal(settleTap([], tap(), { ok: false }).settle.do, "nothing");
});

test("storage: unreadable or old taps are dropped", () => {
  assert.deepEqual(readHeld(null), []);
  assert.deepEqual(readHeld("not json"), []);
  assert.deepEqual(readHeld("{}"), []);
  const fresh = tap({ t: 10_000 });
  const old = tap({ assignmentId: "lee", t: 10_000 - HELD_MAX_AGE_MS });
  assert.deepEqual(readHeld(JSON.stringify([fresh, old, { nope: 1 }]), 10_000), [fresh]);
});
