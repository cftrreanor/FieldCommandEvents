// Run with: npm test. The keyboard's cover and its Enter key (spec docs/design-specs/2026-12-07-keyboard.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import { enterMove, keyboardCover, keyboardUp } from "./keyboard.ts";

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

test("the keyboard is up when covering, or when the page shrank while typing", () => {
  assert.equal(keyboardUp({ cover: 300, pageHeight: 844, tallest: 844, typing: false }), true);
  assert.equal(keyboardUp({ cover: 0, pageHeight: 544, tallest: 844, typing: true }), true);
  // The address bar sliding away is not a keyboard.
  assert.equal(keyboardUp({ cover: 0, pageHeight: 788, tallest: 844, typing: true }), false);
  // A shorter window with nothing being typed in is not a keyboard.
  assert.equal(keyboardUp({ cover: 0, pageHeight: 544, tallest: 844, typing: false }), false);
});

test("Enter moves on in screen order; the last box does the main action", () => {
  assert.equal(enterMove({ index: 0, count: 2, hasAction: true, numeric: false }), "next");
  assert.equal(enterMove({ index: 1, count: 2, hasAction: true, numeric: false }), "action");
});

test("a full page's last box closes the keyboard, never leaves the page", () => {
  assert.equal(enterMove({ index: 3, count: 4, hasAction: false, numeric: false }), "done");
});

test("a number box as the last box takes the number and closes the keyboard", () => {
  assert.equal(enterMove({ index: 2, count: 3, hasAction: true, numeric: true }), "done");
  // Not the last: it moves on like any box.
  assert.equal(enterMove({ index: 1, count: 3, hasAction: true, numeric: true }), "next");
});
