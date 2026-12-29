import Link from "next/link";
import type { ReactNode } from "react";
import { SavedBy } from "@/components/saved-by";
import type { SaveArea } from "@/lib/event-saves";

/**
 * One setup step of a meeting or conference, in the same layout as the volunteer and band steps
 * (lesson L15): the step bar above (from the event's layout), a back link, the step's title, a
 * line about it, then its card.
 */
export function StepPage({
  eventId,
  title,
  intro,
  children,
  area = "conference",
}: {
  eventId: string;
  eventName?: string;
  title: string;
  intro: ReactNode;
  children: ReactNode;
  /** Whose "saved this" line to show (a festival's rooms: "schedule"); null for none (Sponsors). */
  area?: SaveArea | null;
}) {
  return (
    // data-required-marks: a small asterisk on each box that has to be filled in (globals.css).
    // As wide as the step bar above it, like the volunteer and band steps.
    <div className="mx-auto max-w-5xl" data-required-marks>
      {/* No "Back to" link while setting up: it would jump ahead to Publish. The step bar is the way around. */}
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">{title}</h1>
      {area && <SavedBy eventId={eventId} area={area} className="mt-2" />}
      <p className="mt-2 max-w-3xl text-muted">{intro}</p>
      {/* The cards span the step bar's width, as on the Details step, so the page doesn't sit off to the left (QA issue 351). */}
      <div className="mt-6 space-y-6">{children}</div>
    </div>
  );
}

/**
 * A parent-teacher conference's step page (spec docs/design-specs/2026-12-08-conference-setup.md): the step bar above
 * (from the event's layout) while it's a draft, or "← Spring conferences" once it's published (one way back, L24),
 * then the title, and the form with its pinned bar filling the rest of the screen.
 */
export function ConferenceStepPage({
  eventId,
  title,
  back,
  area = "conference",
  children,
}: {
  eventId: string;
  title: string;
  back?: { href: string; label: string };
  /** Whose "saved this" line to show (a visitor event's Parent registration step: "parents"). */
  area?: SaveArea;
  children: ReactNode;
}) {
  return (
    // data-sp1: the spacing standard (2026-12-09, SP1): 16 px under the header bar on phones, 12 under the step bar.
    <div className="mx-auto flex min-h-[calc(100dvh-9rem)] max-w-5xl flex-col" data-required-marks data-bar-says-missing data-sp1>
      {back && (
        <Link href={back.href} className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground">
          <span aria-hidden>←&nbsp;</span>
          {back.label}
        </Link>
      )}
      <h1 className="text-3xl font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{title}</h1>
      <SavedBy eventId={eventId} area={area} className="mt-1" />
      <div className="mt-2 flex flex-1 flex-col">{children}</div>
    </div>
  );
}
