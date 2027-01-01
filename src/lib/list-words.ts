/** "A", "A and B", or "A, B, and C" (Oxford comma). On its own, so files `npm test` runs can use it. */
export const listAnd = (items: string[]) => (items.length > 2 ? `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}` : items.join(" and "));
