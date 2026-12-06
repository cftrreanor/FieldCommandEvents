"use client";

import * as Sentry from "@sentry/nextjs";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { ErrorPanel } from "@/components/error-panel";
import { DidntLoad } from "./my-events-client";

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
      <DidntLoad onRetry={retry} />
    </div>
  );
}
