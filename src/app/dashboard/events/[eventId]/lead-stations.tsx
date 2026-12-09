"use client";

import { useState } from "react";
import { VolunteerTags } from "@/components/volunteer-tags";
import { folderTab, folderTabNote, folderTabRow } from "@/components/folder-tabs";

export type LeadVolunteer = {
  assignmentId: string;
  name: string;
  /** An adult's own number, or for an under-18 the adult's who signed them up (never their own, B2). */
  phone: string | null;
  phoneDisplay: string | null;
  /** Whose number it is, for an under-18 ("Grace Lin, parent or guardian"). */
  phoneWhose?: string | null;
  checkedIn: boolean;
  /** Under 18. */
  minor: boolean;
  /** Who signed them up, if someone else did. */
  signedUpBy: string | null;
  /** A minor whose parent or guardian confirmed at sign-up. */
  guardianConfirmed?: boolean;
};

export type LeadShift = {
  id: string;
  title: string;
  time: string;
  capacity: number;
  /** Happening right now (event day only). */
  now: boolean;
  /** Already over (event day only). */
  over: boolean;
  volunteers: LeadVolunteer[];
};

export type LeadStation = {
  id: string;
  name: string;
  /** "Check-in stop 2 · Warm-up", if it's on the bands' path. */
  checkpoint: string | null;
  location: string | null;
  instructions: string | null;
  shifts: LeadShift[];
};

/**
 * A Coordinator's stations, one tab each, with their volunteers grouped by
 * shift. On event day, phone numbers show along with who has arrived (the
 * volunteer desk checks people in, where they get shirts and lanyards).
 */
export function LeadStations({
  stations,
  eventDay,
  unlockLabel,
  tight = false,
}: {
  stations: LeadStation[];
  /** Contact details are open (it's event day). */
  eventDay: boolean;
  /** When they unlock, e.g. "Sat, Oct 24". */
  unlockLabel: string;
  /** A volunteer event: the spacing standard (2026-12-09, SP1). Band contests keep their spacing for now. */
  tight?: boolean;
}) {
  const [tab, setTab] = useState(stations[0]?.id);
  // Card padding 16 (24 from sm), blocks 12 apart (16 from sm), headings 1.25 line height.
  const block = tight ? "mt-3 sm:mt-4" : "mt-4";
  const current = stations.find((s) => s.id === tab) ?? stations[0];
  if (!current) return null;

  const people = current.shifts.flatMap((s) => s.volunteers);
  const arrived = people.filter((v) => v.checkedIn).length;
  const open = current.shifts.reduce((n, s) => n + Math.max(0, s.capacity - s.volunteers.length), 0);

  return (
    <div>
      {stations.length > 1 && (
        <div role="group" aria-label="Your jobs" className="relative -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className={folderTabRow}>
            {stations.map((s) => {
              const n = s.shifts.reduce((k, sh) => k + sh.volunteers.length, 0);
              const active = s.id === current.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTab(s.id)}
                  className={folderTab(active)}
                >
                  <span className="whitespace-nowrap">{s.name}</span>
                  <span className={folderTabNote()}>
                    {n} {n === 1 ? "volunteer" : "volunteers"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className={`${block} rounded-xl border border-border bg-surface p-4 ${tight ? "sm:p-6" : "sm:p-5"}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className={`text-lg font-semibold${tight ? " leading-tight" : ""}`}>{current.name}</h3>
          {current.checkpoint && <span className="text-xs font-medium text-muted">{current.checkpoint}</span>}
        </div>
        {current.location && <p className="text-sm text-muted">{current.location}</p>}

        <dl className={`${block} grid grid-cols-3 gap-2 text-center`}>
          <Stat label={eventDay ? "Arrived" : "Signed up"} value={eventDay ? `${arrived}` : `${people.length}`} sub={eventDay ? `of ${people.length}` : undefined} />
          <Stat label="Shifts" value={`${current.shifts.length}`} />
          <Stat label="Open spots" value={`${open}`} />
        </dl>

        {current.instructions && (
          <details className={`${block} rounded-lg border border-border px-3 py-2`}>
            <summary className="cursor-pointer text-sm font-medium">Instructions</summary>
            <p className={`mt-2 whitespace-pre-line text-sm text-muted${tight ? "" : " leading-6"}`}>{current.instructions}</p>
          </details>
        )}

        {!eventDay && (
          <p className={`${block} rounded-lg bg-brand-soft px-3 py-2 text-sm`}>
            Phone numbers unlock on event day ({unlockLabel}).
          </p>
        )}
        {eventDay && (
          <p className={`${block} text-sm text-muted`}>Volunteers check in at the volunteer desk. This shows who has arrived.</p>
        )}

        {current.shifts.length === 0 && <p className={`${block} text-sm text-muted`}>No shifts in this sign-up yet.</p>}
        <div className={tight ? "mt-3 space-y-3 sm:mt-4 sm:space-y-4" : "mt-4 space-y-4"}>
          {current.shifts.map((s) => {
            const here = s.volunteers.filter((v) => v.checkedIn).length;
            const gaps = Math.max(0, s.capacity - s.volunteers.length);
            return (
              <section
                key={s.id}
                aria-label={`${s.title}, ${s.time}`}
                className={`overflow-hidden rounded-lg border ${s.now ? "border-brand ring-1 ring-brand" : "border-border"} ${s.over ? "opacity-70" : ""}`}
              >
                <header className="flex flex-wrap items-center justify-between gap-2 bg-background px-3 py-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <span className="truncate">{s.time}</span>
                      {s.now && <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-brand-foreground">Now</span>}
                    </p>
                    <p className="truncate text-xs text-muted">{s.title}</p>
                  </div>
                  <p className="text-sm tabular-nums text-muted">
                    {eventDay ? `${here} of ${s.volunteers.length} here` : `${s.volunteers.length} of ${s.capacity} filled`}
                  </p>
                </header>
                <ul className="divide-y divide-border">
                  {s.volunteers.map((v) => (
                    <li key={v.assignmentId} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {v.name}
                          <VolunteerTags minor={v.minor} guardianConfirmed={v.guardianConfirmed} />
                        </p>
                        {v.signedUpBy && <p className="truncate text-xs text-muted">Booked by {v.signedUpBy}</p>}
                        {v.phone && (
                          <p className="text-sm [overflow-wrap:anywhere]">
                            {v.phoneWhose && <span className="text-muted">{v.phoneWhose}: </span>}
                            <a href={`tel:${v.phone}`} className="font-medium whitespace-nowrap text-brand hover:underline">
                              {v.phoneDisplay}
                            </a>
                          </p>
                        )}
                      </div>
                      {eventDay &&
                        (v.checkedIn ? (
                          <span className="shrink-0 text-sm font-semibold text-success">✓ Arrived</span>
                        ) : (
                          <span className="shrink-0 text-sm text-muted">Not checked in</span>
                        ))}
                    </li>
                  ))}
                  {gaps > 0 && (
                    <li className="px-3 py-2 text-sm text-muted">
                      {gaps} open {gaps === 1 ? "spot" : "spots"}
                    </li>
                  )}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg bg-background px-2 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">
        {value}
        {sub && <span className="text-sm font-normal text-muted"> {sub}</span>}
      </dd>
    </div>
  );
}
