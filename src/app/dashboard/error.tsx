"use client";

import * as Sentry from "@sentry/nextjs";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { ErrorPanel } from "@/components/error-panel";
import { TryAgain } from "./my-events-client";

// Any organizer page that breaks: the header stays, so people can move on.
export default function DashboardError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const pathname = usePathname();
  if (pathname === "/dashboard") return <EventsDidntLoad error={error} retry={retry} />;
  return <ErrorPanel error={error} retry={retry} back={{ href: "/dashboard", label: "My events" }} />;
}

/** My events couldn't load (spec 1.9): the title stays, one line, and Try again. */
function EventsDidntLoad({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">My events</h1>
      <div role="alert" className="space-y-3 rounded-lg border border-border bg-surface p-5 shadow-card">
        <h2 className="text-lg font-semibold">Your events didn&apos;t load</h2>
        <p className="text-sm leading-6">The signal may have dropped. Nothing you saved is lost.</p>
        <TryAgain onRetry={retry} />
      </div>
    </div>
  );
}
