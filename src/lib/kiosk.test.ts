// Run with: npm test (node's built-in test runner; Node strips the types).
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { kioskLocks, lockedWords, maskEmail, parseKioskCookie, validPin } from "./kiosk-rules.ts";

test("a PIN is exactly four digits", () => {
  assert.equal(validPin("0427"), true);
  assert.equal(validPin("427"), false);
  assert.equal(validPin("04271"), false);
  assert.equal(validPin("04a7"), false);
  assert.equal(validPin(427), false);
});

test("the email on Signed up shows only its first letter and domain", () => {
  assert.equal(maskEmail("dana@gmail.com"), "d•••@gmail.com");
  assert.equal(maskEmail("  dana@gmail.com "), "d•••@gmail.com");
  assert.equal(maskEmail("not-an-email"), "your email");
});

test("the kiosk cookie is a run and a long secret", () => {
  const run = "6f1d6c2a-3b4e-4f5a-8b9c-0d1e2f3a4b5c";
  const secret = "a".repeat(43);
  assert.deepEqual(parseKioskCookie(`${run}.${secret}`), { run, secret });
  assert.equal(parseKioskCookie(`${run}.short`), null);
  assert.equal(parseKioskCookie("nonsense"), null);
  assert.equal(parseKioskCookie(undefined), null);
});

test("a kiosk device can't open the organizer's pages or the device pass", () => {
  for (const path of ["/dashboard", "/dashboard/events/x", "/account-host", "/admin/emails", "/my", "/pass", "/welcome"]) {
    assert.equal(kioskLocks(path), true, path);
  }
  for (const path of ["/kiosk", "/e/spring/volunteer", "/login", "/dashboards", "/files/abc"]) {
    assert.equal(kioskLocks(path), false, path);
  }
});

test("the PIN lock says how many minutes are left", () => {
  const now = new Date("2026-12-13T19:00:00Z");
  assert.equal(lockedWords(new Date("2026-12-13T19:00:20Z"), now), "Too many tries. Try again in 1 minute.");
  assert.equal(lockedWords(new Date("2026-12-13T19:04:30Z"), now), "Too many tries. Try again in 5 minutes.");
});

// The kiosk never remembers anyone on the device (spec 2026-12-13): no device pass cookie, no remembered people,
// no More ways to help, no Confirm step.
test("the kiosk's code never touches the device pass", () => {
  const root = join(import.meta.dirname, "..");
  const files: string[] = [];
  const walk = (p: string) => {
    if (statSync(p).isDirectory()) for (const f of readdirSync(p)) walk(join(p, f));
    else if (/\.tsx?$/.test(p)) files.push(p);
  };
  walk(join(root, "app/kiosk"));
  files.push(
    join(root, "lib/kiosk.ts"),
    join(root, "lib/kiosk-rules.ts"),
    join(root, "components/kiosk-mode.tsx"),
    join(root, "app/e/[slug]/volunteer/save-signup.ts"),
  );
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    for (const banned of ["volunteer-pass", "fc_pass", "loadRemembered", "MoreWays", "ConfirmStep", "addToPass"]) {
      assert.equal(text.includes(banned), false, `${f} mentions ${banned}`);
    }
  }
});
