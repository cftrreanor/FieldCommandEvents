// Run with: npm test. The keyboard's cover and its Enter key (spec docs/design-specs/2026-12-07-keyboard.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import { CLOSING_MS, enterMove, enterWord, keyboardCover, keyboardState, visibleHeight, type KeyboardMemory } from "./keyboard.ts";

test("iPhone: a 300 px keyboard over an 844 px page covers 300 px", () => {
  assert.equal(keyboardCover({ pageHeight: 844, visibleHeight: 544, visibleTop: 0, scale: 1 }), 300);
});

test("iPhone: the page scrolled under the keyboard still lifts by what's covered", () => {
  // Safari scrolls the visible part down 120 px to show the box: 844 - 544 - 120.
  assert.equal(keyboardCover({ pageHeight: 844, visibleHeight: 544, visibleTop: 120, scale: 1 }), 180);
});

test("Android with resizes-content: the page shrank, so the cover is 0 (never counted twice)", () => {
  assert.equal(keyboardCover({ pageHeight: 544, visibleHeight: 544, visibleTop: 0, scale: 1 }), 0);
});

test("pinch-zoomed: nothing to lift", () => {
  assert.equal(keyboardCover({ pageHeight: 844, visibleHeight: 400, visibleTop: 200, scale: 2 }), 0);
});

const fresh: KeyboardMemory = { resting: {}, up: false, holdUntil: 0 };
const at = (m: KeyboardMemory, v: Partial<Parameters<typeof keyboardState>[1]>) =>
  keyboardState(m, { cover: 0, pageHeight: 844, width: 390, typing: false, now: 0, ...v });

test("the keyboard is up when covering, or when the page shrank while typing", () => {
  assert.equal(at(fresh, { cover: 300 }).up, true);
  const resting = at(fresh, {});
  assert.equal(at(resting, { pageHeight: 544, typing: true }).up, true);
  // The address bar sliding away is not a keyboard.
  assert.equal(at(resting, { pageHeight: 788, typing: true }).up, false);
  // A shorter window with nothing being typed in is not a keyboard.
  assert.equal(at(resting, { pageHeight: 544 }).up, false);
});

test("E1: the resting height is the latest with nothing typed, not the tallest ever", () => {
  // Split screen: the window got shorter with nothing typed in; typing there isn't "keyboard up" until it shrinks again.
  let m = at(fresh, {});
  m = at(m, { pageHeight: 420 });
  assert.equal(at(m, { pageHeight: 420, typing: true }).up, false);
  assert.equal(at(m, { pageHeight: 200, typing: true }).up, true);
  // Turned sideways: each width keeps its own.
  m = at(m, { width: 844, pageHeight: 340 });
  assert.equal(at(m, { width: 844, pageHeight: 180, typing: true }).up, true);
});

test("E1: loaded with the keyboard open, the screen's height stands in until there's a resting height", () => {
  assert.equal(at(fresh, { pageHeight: 440, typing: true, screenHeight: 844 }).up, true);
  assert.equal(at(fresh, { pageHeight: 740, typing: true, screenHeight: 844 }).up, false);
});

test("E8: while the keyboard closes after typing stops, it stays up, then lets go", () => {
  let m = at(fresh, {});
  m = at(m, { pageHeight: 544, typing: true });
  assert.equal(m.up, true);
  const closing = at(m, { pageHeight: 600, now: 1000 });
  assert.equal(closing.up, true, "still short, just after typing stopped");
  assert.equal(closing.recheckAt, 1000 + CLOSING_MS);
  // The height it had while closing is never kept as the resting height.
  assert.equal(closing.resting[390], 844);
  assert.equal(at(closing, { pageHeight: 844, now: 1200 }).up, false, "back to full height");
  assert.equal(at(closing, { pageHeight: 600, now: 1000 + CLOSING_MS }).up, false, "gives up after the wait");
});

test("E3: pinch-zoomed, the visible height counts unzoomed, never more than the page", () => {
  assert.equal(visibleHeight({ pageHeight: 844, visibleHeight: 422, scale: 2 }), 844);
  assert.equal(visibleHeight({ pageHeight: 844, visibleHeight: 272, scale: 2 }), 544);
  assert.equal(visibleHeight({ pageHeight: 844, visibleHeight: 544, scale: 1 }), 544);
});

test("Enter moves on in screen order; the last box does the main action", () => {
  assert.equal(enterMove({ index: 0, count: 2, hasAction: true }), "next");
  assert.equal(enterMove({ index: 1, count: 2, hasAction: true }), "action");
  assert.equal(enterWord("action", "go"), "go");
  assert.equal(enterWord("action", "send"), "send");
});

test("a full page's last box closes the keyboard, never leaves the page", () => {
  assert.equal(enterMove({ index: 3, count: 4, hasAction: false }), "done");
  assert.equal(enterWord("done"), "done");
});

test("C8: a number box follows the same rule as any box", () => {
  assert.equal(enterMove({ index: 2, count: 3, hasAction: true }), "action");
  assert.equal(enterMove({ index: 1, count: 3, hasAction: true }), "next");
});

test("C2: with an earlier box still empty, the last box moves there, and its key says Next", () => {
  const move = enterMove({ index: 1, count: 2, hasAction: true, missing: 0 });
  assert.equal(move, "missing");
  assert.equal(enterWord(move, "go"), "next");
  // Only this box is empty: the action runs and says what's missing (the person has had a go).
  assert.equal(enterMove({ index: 1, count: 2, hasAction: true, missing: 1 }), "action");
});
