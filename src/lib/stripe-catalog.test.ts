import assert from "node:assert/strict";
import test from "node:test";
import { packagePrice } from "./stripe-catalog.ts";

// A made-up Stripe that keeps products and prices the way Stripe does: ids and lookup keys are used once.
function fakeStripe() {
  const products = new Map<string, { id: string; name: string }>();
  const prices: { id: string; lookup_key: string; product: string }[] = [];
  const fail = (code: string) => Object.assign(new Error(code), { code });
  const s = {
    products: {
      retrieve: async (id: string) => products.get(id) ?? Promise.reject(fail("resource_missing")),
      create: async (p: { id: string; name: string }) => {
        if (products.has(p.id)) throw fail("resource_already_exists");
        products.set(p.id, { id: p.id, name: p.name });
        return products.get(p.id);
      },
      update: async (id: string, p: { name: string }) => Object.assign(products.get(id)!, p),
    },
    prices: {
      list: async (q: { lookup_keys: string[] }) => ({ data: prices.filter((p) => q.lookup_keys.includes(p.lookup_key)) }),
      create: async (p: { lookup_key: string; product: string }) => {
        if (prices.some((x) => x.lookup_key === p.lookup_key)) throw fail("invalid_request");
        const made = { id: `price_${prices.length + 1}`, lookup_key: p.lookup_key, product: p.product };
        prices.push(made);
        return made;
      },
    },
  };
  return { s: s as unknown as Parameters<typeof packagePrice>[0], products, prices };
}

const EVENT = { code: "event", name: "Event", rate: "standard", billing: "monthly", cents: 12500 } as const;

test("a package has one Stripe product, whatever its rates and prices", async () => {
  const { s, products, prices } = fakeStripe();
  const first = await packagePrice(s, EVENT);
  assert.equal(await packagePrice(s, EVENT), first, "found again, not made again");
  await packagePrice(s, { ...EVENT, cents: 13000 });
  await packagePrice(s, { ...EVENT, rate: "teacher", cents: 10000 });
  assert.equal(products.size, 1);
  assert.equal(prices.length, 3);
  assert.ok(prices.every((p) => p.product === "fce_event"));
});

test("a package renamed in admin keeps its product, with the new name", async () => {
  const { s, products } = fakeStripe();
  await packagePrice(s, EVENT);
  await packagePrice(s, { ...EVENT, name: "Event Plus", cents: 13000 });
  assert.deepEqual([...products.values()], [{ id: "fce_event", name: "Event Plus" }]);
});

test("two people needing the same price at once end up with one", async () => {
  const { s, products, prices } = fakeStripe();
  const [a, b] = await Promise.all([packagePrice(s, EVENT), packagePrice(s, EVENT)]);
  assert.equal(a, b);
  assert.equal(products.size, 1);
  assert.equal(prices.length, 1);
});

test("a Stripe failure isn't mistaken for a missing product", async () => {
  const { s } = fakeStripe();
  s.products.retrieve = (async () => Promise.reject(Object.assign(new Error("down"), { code: "api_error" }))) as unknown as typeof s.products.retrieve;
  await assert.rejects(packagePrice(s, EVENT), /down/);
});
