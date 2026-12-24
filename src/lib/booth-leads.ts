/**
 * People who only spun the wheel at our booth have a pipeline card too, but they haven't asked for anything. Everything
 * that counts or looks up requests leaves them out: `run(true)` adds `.eq("booth_only", false)`. Before the database
 * has that column (20270312000000_tmea_spin.sql), it runs again without it.
 */
export async function withoutBoothLeads<T extends { error: unknown }>(run: (skip: boolean) => PromiseLike<T>): Promise<T> {
  const r = await run(true);
  // Any error, not only "no such column": a count-only query's error comes back without its code.
  if (!r.error) return r;
  console.error("Leaving out booth leads failed; counted without it", r.error);
  return run(false);
}
