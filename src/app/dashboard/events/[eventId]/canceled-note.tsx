"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Callout } from "@/components/callout";

/** On every other page of a canceled event (its own page says more): why nothing here can be changed. */
export function CanceledNote({ eventId, name }: { eventId: string; name: string }) {
  const home = `/dashboard/events/${eventId}`;
  if (usePathname() === home) return null;
  return (
    <Callout tone="info" className="mx-auto mb-4 w-full max-w-5xl print:hidden">
      <p className="leading-6">
        <strong className="font-semibold">{name} is canceled</strong>, so nothing here can be changed.{" "}
        <Link href={home} className="font-semibold underline underline-offset-4">
          Back to the event
        </Link>
      </p>
    </Callout>
  );
}
