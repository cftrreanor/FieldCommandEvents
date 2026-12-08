// What a save that could email volunteers says on screen afterward (built check, Content 1, L11): the count is what the
// database queued, never what the page offered. Pure, for the pages and the tests.

/**
 * `offered`: the email box was on screen for this save. `asked`: it was checked. `emailed`: addresses queued.
 * `retried`: the same save sent again after a lost answer, and the database found nothing left to change (the first
 * try saved it, and queued its email then).
 */
export function savedEmailLine(o: { offered: boolean; asked: boolean; emailed: number; retried?: boolean }): string | null {
  if (!o.offered) return null;
  if (o.asked && o.emailed > 0) return `Saved · Emailing ${o.emailed} ${o.emailed === 1 ? "volunteer" : "volunteers"} about the change`;
  if (o.asked && o.retried) return "Saved · The email went with your first try";
  return "Saved · No one was emailed";
}

/** One request id per exact save: the same change retried keeps its id (sends once); a different change gets a new one. */
export function requestFor(current: { key: string; id: string } | null, key: string, make: () => string) {
  return current && current.key === key ? current : { key, id: make() };
}
