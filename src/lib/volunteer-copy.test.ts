// Run with: npm test (node's built-in test runner; Node strips the types).
// Copy feedback is for volunteer events only (owner VF4): a band contest's Copy link still shows the toast, and a
// volunteer event's shows "✓ Copied" on the button.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { COPIED_MS, COPIED_WORDS, COPY_SIGNUP_LABEL, copyStyle } from "./volunteer-copy.ts";

const src = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("a volunteer event's copy says it copied on the button; other kinds keep the toast", () => {
  assert.equal(copyStyle("volunteer"), "button");
  for (const kind of ["band_contest", "fair", "group_event", "festival", "conference", null, undefined]) assert.equal(copyStyle(kind), "toast", String(kind));
});

test("✓ Copied shows for at least 3 seconds, with one label", () => {
  assert.ok(COPIED_MS >= 3000);
  assert.equal(COPIED_WORDS, "✓ Copied");
  assert.equal(COPY_SIGNUP_LABEL, "Copy sign-up link");
  const button = src("components/volunteer-copy-button.tsx");
  assert.match(button, /COPIED_WORDS/);
  assert.doesNotMatch(button, /toast\(/, "the volunteer button never toasts");
});

test("CopyLink (every other kind) still toasts", () => {
  assert.match(src("components/copy-link.tsx"), /toast\("Link copied\."\)/);
});

test("the event page picks the button by kind, and a band contest's Get the word out keeps CopyLink", () => {
  const page = src("app/dashboard/events/[eventId]/page.tsx");
  assert.match(page, /volunteerCopy: copyStyle\(event\.event_type\) === "button" \? SIGNUP_COPY : undefined/);
  // The Everyone row on the same card says it copied too (built check B8).
  assert.match(page, /who: "Everyone",\n\s+what: "Event page: date, place, and maps",[\s\S]{0,300}\{ label: "Copy link", spoken: "Copy event page link", said: "Event page link copied", box: "Event page link" \}/);
  const share = page.slice(page.indexOf("function GetTheWordOut"), page.indexOf("function ShareLinks"));
  assert.ok(share.length > 0);
  assert.doesNotMatch(share, /VolunteerCopyButton/);
  assert.match(share, /<CopyLink /);
});

test("the blocked box selects the whole link on iPhones too (B13)", () => {
  const button = src("components/volunteer-copy-button.tsx");
  assert.match(button, /setSelectionRange\(0, el\.value\.length\)/);
});

test("both Links to share rows read Copy link, and each is named for its link (re-check R7)", () => {
  const page = src("app/dashboard/events/[eventId]/page.tsx");
  assert.match(page, /const SIGNUP_COPY = \{ label: "Copy link", spoken: COPY_SIGNUP_LABEL, said: "Sign-up link copied", box: "Sign-up link" \};/);
  assert.match(src("components/volunteer-copy-button.tsx"), /aria-label=\{spoken \?\? label\}/);
});
