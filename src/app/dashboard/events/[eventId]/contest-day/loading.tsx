// Shown while the day's page loads (spec 2026-12-11-volunteer-event-day, item 11): the page's shape, and "Loading the
// day" for screen readers, so a slow connection on the day doesn't look like a tap that did nothing.
export default function DayLoading() {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        Loading the day
      </p>
      {/* The back link's place, then the page title, which is known before the data (D8). No skeleton bottom bar:
          the owner accepted that (EV31). */}
      <div aria-hidden className="flex min-h-11 items-center motion-safe:animate-pulse">
        <div className="h-4 w-44 rounded bg-border" />
      </div>
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Event day</h1>
      <div aria-hidden className="mt-2 space-y-2 motion-safe:animate-pulse">
        <div className="h-4 w-44 rounded bg-border" />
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
