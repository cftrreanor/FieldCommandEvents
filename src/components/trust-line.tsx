import { BYLINE, DIRECTOR_PROMISE, PROMISE } from "@/lib/trust";

/**
 * Under the event name on every public sign-up and registration page: the group running it, "sign-ups by" us in
 * smaller words on its own line, then the promise (trust signals, 2026-12-17). `promise` false: a later step, which
 * shows the name and byline only.
 */
export function TrustLine({ organizer, director = false, promise = true }: { organizer: string; director?: boolean; promise?: boolean }) {
  return (
    <div className="mt-2">
      <p className="text-base font-medium">{organizer}</p>
      <p className="text-sm text-muted">{BYLINE}</p>
      {promise && <p className="mt-2 text-muted">{director ? DIRECTOR_PROMISE : PROMISE}</p>}
    </div>
  );
}
