// More options while it loads (screen 23): the way back, the title, and the card's shapes under the step bar.
export default function MoreOptionsLoading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-3xl space-y-4">
      <span className="sr-only">Loading…</span>
      <div aria-hidden className="space-y-3 motion-safe:animate-pulse">
        <div className="h-5 w-32 rounded bg-border" />
        <div className="h-9 w-56 rounded bg-border" />
        <div className="h-4 w-64 rounded bg-border" />
      </div>
      <div aria-hidden className="space-y-4 rounded-lg border border-border bg-surface p-4 motion-safe:animate-pulse">
        <div className="h-4 w-52 rounded bg-border" />
        <div className="h-11 rounded bg-border" />
        <div className="h-4 w-40 rounded bg-border" />
        <div className="h-5 w-48 rounded bg-border" />
        <div className="h-11 w-24 rounded bg-border" />
      </div>
    </div>
  );
}
