// Run with: npm test (node's built-in test runner; Node strips the types).
// The organizer header stays one row at every width (spec docs/design-specs/2026-12-06-my-events.md, section 2a).
import assert from "node:assert/strict";
import { test } from "node:test";
import { barLinks, barWidth, headerInner, menuName, menuShows, type NavKey } from "./header-nav.ts";

const WIDTHS = [320, 360, 390, 640, 768, 820, 1023, 1024, 1280, 1440];
const SEVEN: NavKey[] = ["events", "tracking", "org", "team", "volunteering", "account", "signout"];
const PEOPLE: [string, NavKey[]][] = [
  ["Account Host (six links)", ["events", "tracking", "org", "team", "account", "signout"]],
  ["seven links, with My volunteering", SEVEN],
  ["Volunteer Lead", ["events", "tracking", "team", "account", "signout"]],
  ["Coordinator", ["events", "team", "account", "signout"]],
  ["brand-new account", ["events", "org", "account", "signout"]],
];

test("header: one row at every width, for every kind of person, with a two-digit review count", () => {
  for (const [who, links] of PEOPLE)
    for (const review of [0, 1, 12])
      for (const w of WIDTHS)
        assert.ok(barWidth(links, w, review) <= headerInner(w), `${who}, ${review} to review, at ${w}: ${Math.round(barWidth(links, w, review))} > ${headerInner(w)}`);
});

test("header: a three-digit count moves Sign out into the menu between 1024 and 1279 rather than wrap", () => {
  assert.ok(!barLinks(SEVEN, 1024, 120).includes("signout"));
  assert.ok(menuShows(SEVEN, 1024, 120));
  assert.ok(barLinks(SEVEN, 1280, 120).includes("signout"));
  for (const w of WIDTHS) assert.ok(barWidth(SEVEN, w, 120) <= headerInner(w), `120 to review at ${w}`);
});

test("header: links show by priority as the width allows", () => {
  assert.deepEqual(barLinks(SEVEN, 390), ["events"]);
  assert.deepEqual(barLinks(SEVEN, 640), ["events", "tracking"]);
  assert.deepEqual(barLinks(SEVEN, 820), ["events", "tracking", "org"]);
  assert.deepEqual(barLinks(SEVEN, 1024), SEVEN);
  assert.ok(menuShows(SEVEN, 1023) && !menuShows(SEVEN, 1024));
  // A link that doesn't apply never shows (a Coordinator has no Volunteer tracking).
  assert.deepEqual(barLinks(["events", "team", "account", "signout"], 820), ["events"]);
});

test("header: the menu's name says why its dot is there, only while the Organization page is inside it", () => {
  assert.equal(menuName(1, true), "Menu, 1 event to review");
  assert.equal(menuName(1, false), "Menu");
  assert.equal(menuName(0, true), "Menu");
});
