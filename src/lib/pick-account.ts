/** Whose events someone sees first: their own open account, then an open one they help with, then a closed one of theirs. `all`: oldest first. */
export function pickAccount(all: readonly { id: string; closed_at: string | null }[], owned: ReadonlySet<string>): string | null {
  const open = all.filter((o) => !o.closed_at);
  return (open.find((o) => owned.has(o.id)) ?? open[0] ?? all.find((o) => owned.has(o.id)) ?? all[0])?.id ?? null;
}
