// Run with: npm test (node's built-in test runner; Node strips the types).
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ErrorEvent } from "@sentry/nextjs";
import { scrubEvent, scrubText } from "./sentry-options.ts";

test("a database error's quoted row is removed, so names never reach Sentry", () => {
  const msg =
    'new row for relation "volunteers" violates check constraint "volunteers_age_check" Failing row contains (5b1c, Emma R., null, t, 4).';
  assert.equal(scrubText(msg), 'new row for relation "volunteers" violates check constraint "volunteers_age_check" Failing row contains [removed]');
  assert.equal(scrubText("Key (event_id, email)=(5b1c, ava@example.com) already exists."), "Key [removed]");
  // A key built on an expression has brackets inside its column list: the values still go.
  assert.equal(scrubText("Key (event_id, lower(full_name))=(5b1c, emma r.) already exists."), "Key [removed]");
  assert.equal(scrubText('duplicate key value violates unique constraint "x"\nKey (lower((name)::text))=(Ben Ortiz) exists'),
    'duplicate key value violates unique constraint "x"\nKey [removed]');
  assert.equal(scrubText('invalid input syntax for type uuid: "Ava Lopez"'), "invalid input syntax for type uuid: [removed]");
});

test("emails and phone numbers are blanked; times and counts stay", () => {
  assert.equal(scrubText("Sent to ava@example.com and (512) 555-0103 at 10:30, 12 rows"), "Sent to [email] and [phone] at 10:30, 12 rows");
});

test("a Supabase error's details and hint are dropped wherever they appear", () => {
  const event = {
    message: "sign_up_group failed",
    extra: { error: { code: "23514", message: "violates check constraint", details: "Failing row contains (Emma R.)", hint: "Ben Ortiz" } },
    breadcrumbs: [{ category: "console", message: 'sign_up_group failed {"details":"Failing row contains (Emma R., 9)"}' }],
    user: { email: "ava@example.com" },
  } as unknown as ErrorEvent;
  const out = scrubEvent(event)!;
  const text = JSON.stringify(out);
  assert.ok(!text.includes("Emma"), text);
  assert.ok(!text.includes("Ben Ortiz"), text);
  assert.ok(!text.includes("ava@"), text);
  assert.equal((out.extra as { error: { details: string; code: string } }).error.details, "[removed]");
  assert.equal((out.extra as { error: { code: string } }).error.code, "23514");
});
