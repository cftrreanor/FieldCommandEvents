// Shown while the day's page loads (spec 2026-12-11-volunteer-event-day, item 11): the page's shape, and "Loading the
// day" for screen readers, so a slow connection on the day doesn't look like a tap that did nothing.
export default function DayLoading() {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        Loading the day
      </p>
      <div aria-hidden className="space-y-2 motion-safe:animate-pulse">
        <div className="h-4 w-40 rounded bg-border" />
        <div className="h-9 w-48 rounded bg-border" />
        <div className="h-4 w-48 rounded bg-border" />
        <div className="h-4 w-64 rounded bg-border" />
      </div>
      <div aria-hidden className="mt-4 space-y-4">
        {[0, 1, 2].map((n) => (
          <div key={n} className="h-32 rounded-lg border border-border bg-surface motion-safe:animate-pulse" />
        ))}
      </div>
    </div>
  );
}
