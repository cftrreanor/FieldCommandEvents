"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { DateField } from "@/components/date-field";
import { FILLED, SetupBar, useOnline } from "@/components/setup-parts";
import { TimeField } from "@/components/time-field";
import { Field } from "@/components/ui";
import { publishVolunteer } from "@/app/dashboard/volunteer-steps-actions";

export type CopyPerson = { id: string; name: string; jobs: string[] };

const andList = (xs: string[]) =>
  xs.length <= 1 ? (xs[0] ?? "") : xs.length === 2 ? `${xs[0]} and ${xs[1]}` : `${xs.slice(0, -1).join(", ")}, and ${xs.at(-1)}`;

/**
 * The Publish step's choices and its pinned button (finding 10): "Sign-up opens" when you publish or on a day (and
 * time) you pick, a copy's "Is Colin Reyes still coordinating?" checks, and the button named for what it does. Publishing
 * goes to the moment right after (?published=1), which says who was emailed.
 */
export function VolunteerPublishForm({
  eventId,
  ready,
  readyWords,
  blockedWords,
  blockedAction,
  people,
  firstDay,
  lastDay,
  today,
  zone,
  children,
  preview,
  after,
  itemsOnly = false,
}: {
  eventId: string;
  /** False when something blocks publishing (the bar says so, and the button is off). */
  ready: boolean;
  readyWords?: string;
  blockedWords?: { head: string; sub: string; warn: boolean };
  /** The bar's button when publishing is blocked: the first thing to do. */
  blockedAction?: { href: string; label: string };
  /** A copy's Coordinators not emailed yet, checked to start. */
  people: CopyPerson[];
  firstDay: string;
  lastDay: string;
  today: string;
  /** "Central Time": said beside the time. */
  zone: string;
  /** The page's content above the choice (counts, the amber box, When you publish). */
  children?: ReactNode;
  /** The card's last row (Preview the sign-up page). */
  preview?: ReactNode;
  /** Below the card (Event settings), so the bar stays pinned over the whole page. */
  after?: ReactNode;
  /** An items-only event: people pick an item, not a shift (spec 2026-12-07, screen 11). */
  itemsOnly?: boolean;
}) {
  const router = useRouter();
  const online = useOnline();
  const [when, setWhen] = useState<"now" | "day">("now");
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [checked, setChecked] = useState(people.map((p) => p.id));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [dayProblem, setDayProblem] = useState<string | null>(null);
  const going = people.filter((p) => checked.includes(p.id));
  const label = going.length
    ? `Publish and email ${going.length === 1 ? going[0].name.split(" ")[0] : `${going.length} people`}`
    : when === "now"
      ? "Publish and open sign-up"
      : "Publish event";
  const publish = async () => {
    if (busy || !ready) return;
    setProblem(null);
    setDayProblem(null);
    if (when === "day" && !day) {
      // Under the Day field, with focus moved there.
      setDayProblem("Pick the day sign-up opens");
      document.getElementById("publish-opens-on")?.focus();
      return;
    }
    setBusy(true);
    let r: Awaited<ReturnType<typeof publishVolunteer>>;
    try {
      r = await publishVolunteer(eventId, { when, day, time, send: checked });
    } catch {
      r = {
        ok: false,
        error: "Couldn't publish. Check your connection and try again.",
      };
    }
    if (!r.ok) {
      setBusy(false);
      // A problem with the day goes under the Day field; anything else under the card.
      if (when === "day" && /^(Pick the day|Pick a day|Sign-up can open)/.test(r.error)) {
        setDayProblem(r.error);
        document.getElementById("publish-opens-on")?.focus();
        return;
      }
      return setProblem(r.error);
    }
    const q = new URLSearchParams({ published: "1" });
    router.push(`/dashboard/events/${eventId}?${q}`);
  };
  return (
    <>
      <div className="mt-2 rounded-lg border border-border bg-surface p-4 shadow-card sm:mt-3 sm:p-6">
        {children}
        {ready && people.length > 0 && (
          <fieldset className="mt-4">
            <legend className="text-sm font-semibold">
              {people.length === 1 ? `Is ${people[0].name} still coordinating?` : "Are these Coordinators still coordinating?"}
            </legend>
            <p className="text-sm text-muted">Checked people get an invitation email when you publish</p>
            <div className="mt-2 space-y-2">
              {people.map((p) => (
                <label key={p.id} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-field-border px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={checked.includes(p.id)}
                    onChange={(e) => setChecked(e.target.checked ? [...checked, p.id] : checked.filter((id) => id !== p.id))}
                    className="size-5 shrink-0 accent-[var(--color-brand)]"
                  />
                  <span>
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block text-muted">Coordinator · {andList(p.jobs)}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {ready && (
          <div className="mt-4">
            <fieldset>
              <legend className="text-sm font-semibold">Sign-up opens</legend>
              <div className="mt-2 space-y-2">
                {[
                  {
                    v: "now" as const,
                    t: "When you publish",
                    s: itemsOnly ? "Volunteers can pick an item right away" : "Volunteers can sign up right away",
                  },
                  {
                    v: "day" as const,
                    t: "On a day you pick",
                    s: itemsOnly ? "Until then, volunteers can see the items but can't pick one" : "Until then, volunteers can see the shifts but can't sign up",
                  },
                ].map((o) => (
                  <label
                    key={o.v}
                    className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${when === o.v ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-field-border"}`}
                  >
                    <input
                      type="radio"
                      name="when"
                      checked={when === o.v}
                      onChange={() => setWhen(o.v)}
                      className="size-5 shrink-0 accent-[var(--color-brand)]"
                    />
                    <span className="text-sm">
                      <span className="block font-semibold">{o.t}</span>
                      <span className="block text-muted">{o.s}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {when === "day" && (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:max-w-md">
                <Field label="Day" error={dayProblem ?? undefined} errorId="publish-opens-on-error">
                  <DateField
                    id="publish-opens-on"
                    name="opensOn"
                    value={day}
                    min={today}
                    max={lastDay < firstDay ? firstDay : lastDay}
                    aria-invalid={dayProblem ? true : undefined}
                    aria-describedby={dayProblem ? "publish-opens-on-error" : undefined}
                    onChange={(e) => {
                      setDay(e.target.value);
                      setDayProblem(null);
                    }}
                  />
                </Field>
                <Field label="Time (optional)" hint={time ? zone : `Blank opens at the start of the day, ${zone}`}>
                  <TimeField name="opensAt" value={time} onChange={(e) => setTime(e.target.value)} />
                </Field>
              </div>
            )}
          </div>
        )}
        {problem && (
          <p role="alert" className="mt-3 text-sm font-semibold text-danger">
            <span aria-hidden>▲ </span>
            {problem}
          </p>
        )}
        {preview}
      </div>
      {after}
      <SetupBar
        status={
          !online
            ? { kind: "offline" }
            : ready
              ? { kind: "ready", line: readyWords ?? "Ready to publish" }
              : {
                  kind: "held",
                  head: blockedWords?.head ?? "Can't publish yet",
                  sub: blockedWords?.sub ?? "Your draft is saved",
                  warn: blockedWords?.warn,
                }
        }
        // Pinned in the bar on every state that can publish, so it's always on the first screen.
        action={
          ready ? (
            <button type="button" onClick={() => void publish()} aria-disabled={busy || undefined} className={`${FILLED} shrink-0`}>
              {busy ? "Publishing…" : label}
            </button>
          ) : blockedAction ? (
            <Link href={blockedAction.href} className={`${FILLED} shrink-0`}>
              {blockedAction.label}
            </Link>
          ) : (
            <span />
          )
        }
      />
    </>
  );
}
