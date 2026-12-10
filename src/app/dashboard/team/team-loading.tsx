"use client";

// My team while it loads, and when it doesn't (as My events, docs/design-specs/2026-12-06-my-events.md §1.9; My team
// round 4 screens 53 and 54). The switch to "Still loading" after about 8 seconds is CSS (.me-wait in globals.css),
// so it works while the page is still streaming in.

import * as Sentry from "@sentry/nextjs";
import { useRouter } from "next/navigation";
import { Component, startTransition, type ReactNode } from "react";
import { TryAgain, useOnline } from "../my-events-client";

const Heading = () => <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">My team</h1>;

export function TeamLoading() {
  return (
    // data-sp1: My team follows the spacing standard (2026-12-09, SP1): 16 px under the header bar on phones; the
    // heading 8 (12 from sm) from what it introduces, and placeholder rows shaped like the real ones.
    <div className="space-y-2 sm:space-y-3" data-sp1>
      <Heading />
      <section aria-busy="true" className="space-y-3">
        <div role="status" className="me-wait text-sm">
          <span className="me-wait-now flex min-h-11 items-center text-muted">Loading your team…</span>
          <span className="me-wait-later flex flex-wrap items-center gap-x-4 gap-y-3">
            <span className="flex min-h-11 items-center">Still loading. The signal may be weak.</span>
            <a href="/dashboard/team" className="inline-flex min-h-11 items-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand">
              Try again
            </a>
          </span>
        </div>
        <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
          <ul className="divide-y divide-border">
            {[0, 1, 2].map((i) => (
              <li key={i} aria-hidden className="flex min-h-11 items-center gap-3 px-4 py-2">
                <span className="size-10 shrink-0 rounded-full bg-border" />
                <span className="min-w-0 flex-1 space-y-2">
                  <span className="block h-3.5 w-2/5 rounded bg-border" />
                  <span className="block h-3 w-3/5 rounded bg-border/70" />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

/** "Your team didn't load": blames the signal only when the phone is offline (My events' built check). */
function DidntLoad({ onRetry }: { onRetry: () => void }) {
  const online = useOnline();
  return (
    <div className="space-y-2 sm:space-y-3" data-sp1>
      <Heading />
      <section role="alert" className="space-y-3 rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6">
        {/* 4 px from the heading to its line (its mb-1 wins over space-y, which has no weight), 12 to Try again. */}
        <h2 className="mb-1 text-lg leading-tight font-semibold">Your team didn&apos;t load</h2>
        {/* The owner's words when online (2026-12-08); the signal only when the phone is offline. */}
        <p className="text-sm">{online ? "We couldn't load your team. Tap Try again." : "The signal may have dropped. Nothing you saved is lost."}</p>
        <TryAgain onRetry={onRetry} />
      </section>
    </div>
  );
}

/** Around the page: if it fails to load, says so, and Try again asks the server again. Next's own signals pass through. */
export function TeamBoundary({ children }: { children: ReactNode }) {
  const router = useRouter();
  return <Boundary onRetry={() => startTransition(() => router.refresh())}>{children}</Boundary>;
}

class Boundary extends Component<{ children: ReactNode; onRetry: () => void }, { failed: (Error & { digest?: string }) | null }> {
  state: { failed: (Error & { digest?: string }) | null } = { failed: null };
  static getDerivedStateFromError(error: Error) {
    return { failed: error };
  }
  componentDidCatch(error: Error & { digest?: string }) {
    if (!String(error?.digest ?? "").startsWith("NEXT_")) Sentry.captureException(error);
  }
  render() {
    const failed = this.state.failed;
    if (!failed) return this.props.children;
    if (String(failed.digest ?? "").startsWith("NEXT_")) throw failed;
    return (
      <DidntLoad
        onRetry={() => {
          this.setState({ failed: null });
          this.props.onRetry();
        }}
      />
    );
  }
}
