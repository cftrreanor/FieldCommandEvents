// Run with: npm test (node's built-in test runner; Node strips the types).
// "Edit" beside a name (spec docs/design-specs/2026-12-08-volunteer-fixes.md, 1a and B3; light check C2): every way out
// of the page runs the same helper, which saves an open name (or asks first on a published event), and stays put when
// it can't be saved. The bar says the same words on every page.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { hasOpenNames, leaveOpenNames, nameNextWords, openNames } from "../components/open-names.ts";

const src = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the bar's words for an open name", () => {
  assert.equal(nameNextWords("open", false), "Next saves it");
  assert.equal(nameNextWords("open", true), "Going back asks first");
  assert.equal(nameNextWords("fix", false), "Fix the name first");
  assert.equal(nameNextWords("fix", true), "Fix the name first");
  assert.equal(nameNextWords("retry", false), "Try again above");
});

test("leaving saves every open name, and stays when one can't be saved", async () => {
  const saved: string[] = [];
  openNames.add("a", "Item name", async () => {
    saved.push("a");
    openNames.remove("a");
    return true;
  });
  openNames.add("b", "Item name", async () => false);
  assert.ok(hasOpenNames());
  assert.equal(await leaveOpenNames(), false, "a name that can't be saved keeps the page");
  assert.deepEqual(saved, ["a"]);
  openNames.remove("b");
  assert.equal(hasOpenNames(), false);
  assert.equal(await leaveOpenNames(), true, "nothing open: the page can be left");
});

test("every way out runs the helper", () => {
  const guard = src("components/pending-edits.ts");
  assert.match(guard, /if \(names && !\(await leaveOpenNames\(\)\)\)/, "links: the step bar, See all steps, Next links, back links, More options");
  const things = src("app/dashboard/events/[eventId]/things/things-step.tsx");
  assert.match(things, /const saveAllThenGo = async \(\) => \{\n\s+if \(!\(await leaveOpenNames\(\)\)\) return;/, "Items to bring: Next and Back to event");
  const jobs = src("app/dashboard/events/[eventId]/volunteering/jobs-step.tsx");
  assert.match(jobs, /const openJob = async \(id: string \| null\) => \{\n\s+if \(!\(await leaveOpenNames\(\)\)\) return;/, "a job: another job in the list");
  assert.match(jobs, /onBack=\{async \(\) => \{[\s\S]{0,200}if \(!\(await leaveOpenNames\(\)\)\) return;/, "a job: ← All jobs");
  assert.match(jobs, /if \(hasOpenNames\(\)\) \{[\s\S]{0,400}leaveOpenNames\(\)\.then/, "a job: the phone's Back");
});
