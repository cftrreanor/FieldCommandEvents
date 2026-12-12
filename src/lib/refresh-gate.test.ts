// Run with: npm test. The tap's 8-second limit counts from when the tap is sent, after a background refresh (M3).
import assert from "node:assert/strict";
import { test, mock } from "node:test";
import { limitAfter, refreshEnded, refreshStarted, whenNoRefresh } from "./refresh-gate.ts";

const flush = () => new Promise<void>((r) => setImmediate(r));

test("no refresh loading: the limit counts from the tap", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let late = false;
  limitAfter(whenNoRefresh(), 8_000, () => (late = true));
  await flush();
  mock.timers.tick(7_999);
  assert.equal(late, false);
  mock.timers.tick(1);
  assert.equal(late, true);
  mock.timers.reset();
});

test("a slow refresh loading: the limit starts when it ends, not at the tap", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let late = false;
  refreshStarted();
  limitAfter(whenNoRefresh(), 8_000, () => (late = true));
  await flush();
  mock.timers.tick(6_000); // the refresh takes 6 seconds on weak signal
  assert.equal(late, false);
  refreshEnded();
  await flush();
  mock.timers.tick(7_000); // 13 seconds after the tap, 7 after it was sent
  assert.equal(late, false, "not failed 13 seconds after the tap: it was sent 7 seconds ago");
  mock.timers.tick(1_000);
  assert.equal(late, true);
  mock.timers.reset();
});

test("the answer comes back in time: never late", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let late = false;
  const cancel = limitAfter(whenNoRefresh(), 8_000, () => (late = true));
  await flush();
  mock.timers.tick(3_000);
  cancel();
  mock.timers.tick(10_000);
  assert.equal(late, false);
  mock.timers.reset();
});

test("a refresh that never reports back holds the limit at most 15 seconds", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let late = false;
  refreshStarted();
  limitAfter(whenNoRefresh(), 8_000, () => (late = true));
  await flush();
  mock.timers.tick(15_000);
  await flush();
  mock.timers.tick(8_000);
  assert.equal(late, true);
  refreshEnded();
  mock.timers.reset();
});
