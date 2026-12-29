"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { InfoNote } from "@/app/tmea/parts";
import { Callout } from "@/components/callout";
import { SetupDrawer } from "@/components/setup-drawer";
import { FILLED, LINK } from "@/components/setup-parts";

const STEPS = [
  { title: "Name it and pick the date", text: "Once you add both, your work saves by itself." },
  { title: "Add jobs and shifts", text: "Say what each job is, when, and how many people you need." },
  { title: "Preview the sign-up page", text: "See what volunteers will see." },
  { title: "Publish and share the link", text: "Volunteers sign up on their phones." },
];

/** The first screen in an account someone just created (approved mock-ups, 2026-12-29): pick a kind, with a short guide. */
export function FirstEvent({
  packageName,
  drawing,
  volunteers,
  children,
}: {
  packageName: string;
  /** Their first event still earns 3 entries in our booth's drawings. */
  drawing: boolean;
  /** The package includes volunteer events, which the guide is about. */
  volunteers: boolean;
  /** The kinds of event. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mx-auto max-w-2xl" data-sp1>
      <h1 className="text-3xl leading-tight font-medium tracking-tight">Set up your first event</h1>
      <p className="mt-1 text-muted">It takes about 3 minutes to start. Nothing is public until you publish.</p>
      <Callout tone="success" className="mt-4">
        Your account is open. You&apos;re on a pilot of the {packageName} package.
      </Callout>
      {drawing && (
        <InfoNote className="mt-4 text-sm">
          <p className="font-semibold">Earn 3 more drawing entries</p>
          <p>Name your first event and pick a date. You don&apos;t have to publish it.</p>
        </InfoNote>
      )}
      <h2 className="mt-4 text-lg leading-tight font-semibold">What kind of event is it?</h2>
      {volunteers && (
        <button type="button" onClick={() => setOpen(true)} className={`${LINK} min-h-11 text-sm`}>
          See the setup guide
        </button>
      )}
      <div className="mt-2">{children}</div>
      <SetupDrawer
        open={open}
        title="How to set up a volunteer event"
        sub="About 3 minutes to start, and you can stop anytime"
        onClose={() => setOpen(false)}
        guard={false}
        foot={
          <Link href="/dashboard/events/new?type=volunteer" className={`${FILLED} w-full`}>
            Start a volunteer event
          </Link>
        }
      >
        <ol className="space-y-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand dark:text-foreground">
                {i + 1}
              </span>
              <span>
                <span className="block font-semibold">{s.title}</span>
                <span className="block text-sm text-muted">{s.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </SetupDrawer>
    </div>
  );
}
