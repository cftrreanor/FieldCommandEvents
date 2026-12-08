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
  assert.equal(nameNextWords("saving", false), "", "while saving the bar says Saving… on its own (B4)");
});

test("the bar shows the most pressing hint, and saving shows as saving", () => {
  openNames.add("x", "Item name", async () => true);
  openNames.hint("x", "saving");
  const things = src("app/dashboard/events/[eventId]/things/things-step.tsx");
  const jobs = src("app/dashboard/events/[eventId]/volunteering/jobs-step.tsx");
  assert.match(things, /busy \|\| names\?\.hint === "saving"\n\s+\? \{ kind: "saving" \}/);
  assert.match(jobs, /busy \|\| openNames\?\.hint === "saving"\n\s+\? \{ kind: "saving" \}/);
  openNames.remove("x");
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
  // Next with pasted job names waiting saves the open name first (B3).
  assert.match(jobs, /onNext=\{\n\s+names\.length && next\n\s+\? async \(\) => \{\n(\s+\/\/.*\n)?\s+if \(!\(await leaveOpenNames\(\)\)\) return;\n\s+await addPasted\(next\.href\);/, "a job: Next with pasted names");
  // Items to bring: the phone's Back is held while a name is open (B2), and Next goes on in the held entry's place.
  assert.match(things, /useBackHold\(Boolean\(names\)\)/, "Items to bring: the phone's Back");
  assert.match(things, /if \(leavingHold\(\)\) router\.replace\(to\);/);
  const hold = src("components/open-names.ts");
  assert.match(hold, /if \(hasOpenNames\(\)\) \{\n\s+leaving = true;\n\s+window\.history\.pushState\(\{ \[HOLD\]: true \}[\s\S]{0,200}leaveOpenNames\(\)\n\s+\.then/);
  // A second Back while one leave runs is held again and ignored, so the page never goes back twice (re-check R1).
  assert.match(hold, /if \(leaving\) \{\n\s+window\.history\.pushState\(\{ \[HOLD\]: true \}, "", window\.location\.href\);\n\s+return;/);
  assert.match(hold, /\.finally\(\(\) => \{\n\s+leaving = false;/);
});

test("a leave question always offers Keep editing, and Escape keeps editing (B6)", () => {
  const edit = src("components/name-edit.tsx");
  assert.match(edit, /Keep editing\n\s+<\/button>/);
  assert.match(edit, /if \(e\.key === "Escape"\) \{\n\s+e\.preventDefault\(\);\n\s+keepEditing\(\);/);
  assert.match(edit, /if \(asking\) keepEditing\(\);/);
});

test("the older editors and the list namer use the database's rename rules (B14, B15)", () => {
  const actions = src("app/dashboard/actions.ts");
  const station = actions.slice(actions.indexOf("export async function updateStation"));
  assert.match(station.slice(0, 4000), /if \(renamed\) \{\n\s+const \{ error: nameError \} = await supabase\.rpc\("rename_job"/, "the older job editor renames a volunteer job through rename_job");
  assert.match(station.slice(0, 5000), /\.\.\.\(volunteerJob \? \{\} : \{ name: v\.name \}\)/, "and never saves a volunteer job's name directly");
  const item = actions.slice(actions.indexOf("export async function updateItem"));
  assert.match(item.slice(0, 2000), /supabase\.rpc\("rename_thing"/, "the older items editor renames through rename_thing");
  const steps = src("app/dashboard/volunteer-steps-actions.ts");
  const list = steps.slice(steps.indexOf("export async function renameThingList"));
  assert.match(list.slice(0, 1200), /\.eq\("signup_kind", "items"\)/, "naming a list can't rename a job");
  assert.match(steps, /rename\("rename_job", eventId, jobId, name, JOB_NAME_MAX\)/, "a job's rename allows what adding allows (VB5)");
});

test("Cancel and Escape wait while a name saves (re-check R3)", () => {
  const edit = src("components/name-edit.tsx");
  assert.match(edit, /const cancel = \(\) => \{\n(\s+\/\/.*\n)?\s+if \(saving\) return;/);
  assert.match(edit, /onClick=\{cancel\} aria-disabled=\{saving \|\| undefined\}/);
});
