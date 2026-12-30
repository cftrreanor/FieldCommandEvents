// The packages as Stripe knows them: one Stripe product per package, with a price for each rate and amount. No
// server-only imports, so `npm test` runs it with a made-up Stripe.

import type Stripe from "stripe";

type Catalog = {
  products: Pick<Stripe["products"], "retrieve" | "create" | "update">;
  prices: Pick<Stripe["prices"], "list" | "create" | "update">;
};

const codeOf = (e: unknown) => (e as { code?: string } | null)?.code;

/** The package's one Stripe product. Its id is made from the package's code, so two tries can't make two. */
async function packageProduct(s: Catalog, p: { code: string; name: string }): Promise<string> {
  const id = `fce_${p.code}`;
  let found: { name: string } | null = null;
  try {
    found = await s.products.retrieve(id);
  } catch (e) {
    if (codeOf(e) !== "resource_missing") throw e;
  }
  if (!found) {
    try {
      await s.products.create({ id, name: p.name, metadata: { package: p.code } });
    } catch (e) {
      // Someone else made it a moment ago: use theirs.
      if (codeOf(e) !== "resource_already_exists") throw e;
    }
  } else if (found.name !== p.name) {
    // Renamed in admin.
    await s.products.update(id, { name: p.name });
  }
  return id;
}

/**
 * A recurring price for a package, made the first time it's needed and found again by its lookup key (which
 * carries the amount, so a new price in admin makes a new Stripe price on the same product).
 */
export async function packagePrice(
  s: Catalog,
  p: { code: string; name: string; rate: "standard" | "teacher"; billing: "monthly" | "yearly"; cents: number },
): Promise<string> {
  const lookup = `fce_${p.code}_${p.rate}_${p.billing}_${p.cents}`;
  const find = async () => {
    const price = (await s.prices.list({ lookup_keys: [lookup], active: true, limit: 1 })).data[0];
    // Tax is added on top. A price made before we said so can be told once.
    if (price && price.tax_behavior === "unspecified") await s.prices.update(price.id, { tax_behavior: "exclusive" });
    return price?.id ?? null;
  };
  const found = await find();
  if (found) return found;
  const product = await packageProduct(s, p);
  try {
    const made = await s.prices.create({
      currency: "usd",
      unit_amount: p.cents,
      tax_behavior: "exclusive",
      lookup_key: lookup,
      recurring: { interval: p.billing === "monthly" ? "month" : "year" },
      product,
      ...(p.rate === "teacher" ? { nickname: "Teacher rate" } : {}),
      metadata: { package: p.code, rate: p.rate },
    });
    return made.id;
  } catch (e) {
    // Stripe allows a lookup key once: if someone else just made this price, use theirs.
    const theirs = await find();
    if (theirs) return theirs;
    throw e;
  }
}
