// Run with: npm test. The line after a save that could email volunteers (built check, Content 1, L11).
import assert from "node:assert/strict";
import { test } from "node:test";
import { requestFor, savedEmailLine } from "./change-email.ts";

test("says what was queued, not what was offered", () => {
  assert.equal(savedEmailLine({ offered: true, asked: true, emailed: 6 }), "Saved · Emailing 6 volunteers about the change");
  assert.equal(savedEmailLine({ offered: true, asked: true, emailed: 1 }), "Saved · Emailing 1 volunteer about the change");
  assert.equal(savedEmailLine({ offered: true, asked: false, emailed: 0 }), "Saved · No one was emailed");
  assert.equal(savedEmailLine({ offered: true, asked: true, emailed: 0 }), "Saved · No one was emailed");
  assert.equal(savedEmailLine({ offered: true, asked: true, emailed: 0, retried: true }), "Saved · The email went with your first try");
  assert.equal(savedEmailLine({ offered: false, asked: false, emailed: 0 }), null);
});

test("a lost answer retried after another edit is a new request, so the second change still emails", () => {
  let n = 0;
  const make = () => `id-${++n}`;
  const first = requestFor(null, '{"location":"Craft tent"}', make);
  assert.equal(requestFor(first, '{"location":"Craft tent"}', make).id, first.id);
  assert.notEqual(requestFor(first, '{"location":"Craft tent, by the swings"}', make).id, first.id);
});
