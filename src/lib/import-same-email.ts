// An email address isn't a person (E15). Owner BC5's stopgap until the import cleanup: in a spreadsheet, rows for
// different people with one email (a parent and a teen) are never merged into one sign-up. The first person in the file
// with that email is imported; every row for someone else with it is skipped with the reason, to add one at a time. The
// same person on several rows (one name, several shifts) stays one person. The database refuses the same thing against
// people already signed up for the event (import_volunteer). Pure, so `npm test` covers it.

export type NamedRow = { row: number; name: string };

/** The name as it's compared and shown: trimmed, single spaces. */
export const cleanName = (name: string) => name.trim().replace(/\s+/g, " ");

export function sameEmailMessage(name: string, first: string) {
  return `${name} uses the same email as ${first}. Add them one at a time for now`;
}

/** Rows sharing one email, in file order: the first person's rows kept, everyone else's skipped with the reason. */
export function splitSharedEmail<R extends NamedRow>(rows: R[]): { keep: R[]; skipped: { rows: number[]; message: string }[] } {
  if (rows.length === 0) return { keep: [], skipped: [] };
  const first = cleanName(rows[0].name);
  const keep: R[] = [];
  const skipped: { rows: number[]; message: string }[] = [];
  for (const r of rows) {
    const name = cleanName(r.name);
    if (name.toLowerCase() === first.toLowerCase()) keep.push(r);
    else skipped.push({ rows: [r.row], message: sameEmailMessage(name, first) });
  }
  return { keep, skipped };
}
