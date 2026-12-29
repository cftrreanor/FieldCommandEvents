import assert from "node:assert/strict";
import test from "node:test";
import { clockReady, stopInStripe } from "./stripe-stops.ts";

const refuse = (code?: string) => async () => {
  throw Object.assign(new Error("Stripe said no"), { code });
};
const is = (status: string) => async () => ({ status }) as never;

test("canceled in Stripe: confirmed", async () => {
  assert.equal(await stopInStripe({ cancel: async () => ({}), retrieve: refuse() }, "sub_1", true), true);
});

test("a refused cancel isn't confirmed while the subscription is still on", async (t) => {
  t.mock.method(console, "error", () => {});
  assert.equal(await stopInStripe({ cancel: refuse(), retrieve: is("past_due") }, "sub_1", true), false);
  assert.equal(await stopInStripe({ cancel: refuse(), retrieve: refuse() }, "sub_1", true), false);
});

test("already canceled in Stripe counts as confirmed", async () => {
  assert.equal(await stopInStripe({ cancel: refuse("resource_missing"), retrieve: is("canceled") }, "sub_1", false), true);
});

test("one that's gone counts only in test mode (its test clock was deleted)", async (t) => {
  t.mock.method(console, "error", () => {});
  const gone = { cancel: refuse("resource_missing"), retrieve: refuse("resource_missing") };
  assert.equal(await stopInStripe(gone, "sub_1", true), true);
  assert.equal(await stopInStripe(gone, "sub_1", false), false);
});

test("waits for the test clock, and gives up in the end", async () => {
  const statuses = ["advancing", "advancing", "ready"];
  let asked = 0;
  assert.equal(await clockReady({ retrieve: async () => ({ status: statuses[asked++] }) }, "clock_1", { waitMs: 1 }), true);
  assert.equal(asked, 3);
  assert.equal(await clockReady({ retrieve: async () => ({ status: "advancing" }) }, "clock_1", { tries: 2, waitMs: 1 }), false);
  assert.equal(await clockReady({ retrieve: async () => ({ status: "internal_failure" }) }, "clock_1", { waitMs: 1 }), false);
});
