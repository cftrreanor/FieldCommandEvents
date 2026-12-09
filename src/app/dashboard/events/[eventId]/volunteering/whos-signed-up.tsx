"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { confirmDialog } from "@/components/confirm-dialog";
import { EndedLine } from "@/components/ended-shift";
import { OUTLINE } from "@/components/setup-parts";
import { VolunteerTags } from "@/components/volunteer-tags";
import { newRequestId } from "@/lib/request-id";
import { loadJobRoster, releaseMinorSpot, type JobRoster, type RosterPerson, type RosterShift } from "@/app/dashboard/volunteer-options-actions";
import { setCheckedIn } from "../volunteers/actions";
import { Info } from "../volunteer-publish-parts";

// A job's Who's signed up on the published job page (spec 2026-12-08, 12b, round 3; screens 35–37, 54–56). Phones follow
// the database's rule (P2): an under-18's row calls the adult who signed them up, never the teen. On the desk's days
// (the day before through the event) it comes first with Check in on each row (P4, B22); it refreshes every 30 seconds
// and when the page comes back into view. Release spot for an under-18 who signed up before an age rule (C2, N8).

const ROWLINK = "inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground";
const SHOWN = 8;
const firstName = (name: string) => name.split(/\s+/)[0] ?? name;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "Grace Lin", "Ava and Grace Lin": the person released by first name, anyone else by full name. */
const names = (list: string[], person: string) => {
  const said = list.map((n) => (n === person ? firstName(person) : n || `${firstName(person)}'s parent or guardian`));
  return said.length > 1 ? `${said.slice(0, -1).join(", ")} and ${said[said.length - 1]}` : (said[0] ?? "");
};

export function WhosSignedUp({ eventId, jobId, jobName, first }: { eventId: string; jobId: string; jobName: string; first: boolean }) {
  const [roster, setRoster] = useState<JobRoster | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [all, setAll] = useState<Record<string, boolean>>({});
  // Ended shifts opened by a tap (owner BC7): the rest stay folded to one line.
  const [openEnded, setOpenEnded] = useState<Record<string, boolean>>({});
  // Check-ins sent but not back yet: the row shows what was tapped (optimistic, as the desk).
  const [here, setHere] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const focusNext = useRef<string | null>(null);
  // One request id per row until its release goes through (E2): a retry after a lost answer is the same release.
  const requests = useRef<Record<string, string>>({});

  const load = useCallback(async () => {
    const r = await loadJobRoster(eventId, jobId).catch(() => ({ ok: false as const, error: "Couldn't load who's signed up. Check your connection" }));
    if (r.ok) {
      setRoster(r.roster);
      setProblem(null);
    } else setProblem(r.error);
  }, [eventId, jobId]);

  useEffect(() => {
    let live = true;
    const tick = () => {
      if (live && document.visibilityState === "visible") void load();
    };
    tick();
    const timer = setInterval(tick, 30_000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);

  // "See who" from More options lands here once the list is in.
  const loaded = roster !== null;
  useEffect(() => {
    if (loaded && window.location.hash === "#whos-signed-up") document.getElementById("whos-signed-up")?.scrollIntoView({ block: "start" });
  }, [loaded]);

  // Focus follows the row's button after Check in or Undo (C7).
  useEffect(() => {
    const id = focusNext.current;
    if (!id) return;
    focusNext.current = null;
    document.getElementById(id)?.focus();
  });

  const checkIn = async (p: RosterPerson, on: boolean) => {
    if (busy[p.assignmentId]) return;
    setBusy((b) => ({ ...b, [p.assignmentId]: true }));
    setHere((h) => ({ ...h, [p.assignmentId]: on }));
    focusNext.current = `${on ? "undo" : "checkin"}-${p.assignmentId}`;
    const r = await setCheckedIn(eventId, p.assignmentId, on).catch(() => ({ error: "Couldn't save. Check your connection" }));
    setBusy((b) => ({ ...b, [p.assignmentId]: false }));
    if ("error" in r && r.error) {
      setHere((h) => {
        const copy = { ...h };
        delete copy[p.assignmentId];
        return copy;
      });
      setSaid(`${p.name} not ${on ? "checked in" : "changed"}. ${r.error}`);
      setProblem(r.error);
      return;
    }
    setSaid(on ? `${p.name} checked in` : `${p.name}'s check-in undone`);
    await load();
    setHere((h) => {
      const copy = { ...h };
      delete copy[p.assignmentId];
      return copy;
    });
  };

  const release = async (p: RosterPerson) => {
    if (busy[p.assignmentId]) return;
    // Who's emailed comes from the database's rule, the same rows the release sends to (L11).
    const to = p.releaseTo ?? [];
    const first = firstName(p.name);
    const onlyThem = to.length === 1 && to[0] === p.name;
    const ok = await confirmDialog({
      title: `Release ${p.name}'s spot?`,
      message: !to.length
        ? `No email on file for ${first}, so no one will be emailed. Tell them yourself`
        : onlyThem
          ? `We'll email ${first} that they aren't on this shift anymore`
          : `We'll email ${names(to, p.name)} that ${first} isn't on this shift anymore`,
      confirmLabel: "Release spot",
      cancelLabel: `Keep ${first}`,
      danger: true,
    });
    if (!ok) return;
    setBusy((b) => ({ ...b, [p.assignmentId]: true }));
    const request = (requests.current[p.assignmentId] ??= newRequestId());
    const r = await releaseMinorSpot(eventId, p.assignmentId, request).catch(() => ({ ok: false as const, error: "Couldn't save. Check your connection" }));
    setBusy((b) => ({ ...b, [p.assignmentId]: false }));
    if (!r.ok) {
      setProblem(r.error);
      setSaid(r.error);
      return;
    }
    delete requests.current[p.assignmentId];
    // What was actually queued, from the function's answer.
    const words = r.emailed.length
      ? `Spot released · ${names(r.emailed, p.name)} ${r.emailed.length > 1 ? "were" : "was"} emailed`
      : `Spot released · No email on file for ${first}, so no one was emailed`;
    setDone(words);
    setSaid(words);
    setProblem(null);
    await load();
  };

  const total = roster?.shifts.reduce((n, s) => n + s.list.length, 0) ?? 0;
  const kept = roster?.shifts.flatMap((s) => s.list).filter((p) => p.beforeRule) ?? [];
  const day = Boolean(roster?.deskOpen && roster.manage);
  const now = roster ? Date.parse(roster.now) : 0;
  const isHere = (p: RosterPerson) => here[p.assignmentId] ?? p.checkedIn;
  // Today is one of the event's days, in the event's own time zone (owner BC7: the Find someone link).
  const dayOf = (iso: string | number) => (roster ? new Date(iso).toLocaleDateString("en-CA", { timeZone: roster.timezone }) : "");
  const eventDay = Boolean(roster && day && roster.shifts.some((s) => dayOf(s.startsAt) === dayOf(roster.now)));
  const clock = roster ? new Date(roster.now).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: roster.timezone }) : "";

  const adultLine = (s: RosterShift) => {
    if (!s.adultsNeeded) return null;
    const adults = s.list.filter((p) => !p.minor && isHere(p)).length;
    const started = now >= Date.parse(s.startsAt);
    if (!started) return <p className="text-sm text-muted">Starts later · {plural(s.adultsNeeded, "adult")} needed</p>;
    if (adults >= s.adultsNeeded) {
      const shownAdults = Math.min(adults, s.adultsNeeded);
      return (
        <p className="text-sm text-muted">
          <span aria-hidden className="text-success">
            ✓{" "}
          </span>
          {`${shownAdults} of ${s.adultsNeeded} ${s.adultsNeeded === 1 ? "adult" : "adults"} here`}
        </p>
      );
    }
    return (
      <p className="text-sm font-medium text-warning">
        <span aria-hidden>◆ </span>
        {adults === 0 ? "No adult here yet" : `${plural(adults, "adult")} here`} · {s.adultsNeeded - adults} needed
      </p>
    );
  };

  const row = (p: RosterPerson) => {
    const on = isHere(p);
    return (
      <li key={p.assignmentId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold [overflow-wrap:anywhere]">
            {p.name}
            <VolunteerTags minor={p.minor} />
          </p>
          {p.adultLine && <p className="text-sm text-muted">{p.adultLine}</p>}
          {p.beforeRule && <p className="text-sm text-muted">{p.beforeRule === "adults_only" ? "Signed up before Adults only" : "Signed up before Adults needed per shift"}</p>}
          {roster?.phones && p.phone && p.tel && (
            <a href={`tel:${p.tel}`} className={`${ROWLINK} whitespace-nowrap`}>
              Call {p.minor && p.callName ? `${p.callName} ` : ""}
              {p.phone}
            </a>
          )}
        </div>
        {day ? (
          on ? (
            <span className="flex shrink-0 items-center gap-3 text-sm">
              <span className="font-semibold text-success">✓ Checked in</span>
              <button
                id={`undo-${p.assignmentId}`}
                type="button"
                onClick={() => void checkIn(p, false)}
                aria-label={`Undo check-in for ${p.name}`}
                className={ROWLINK}
              >
                Undo
              </button>
            </span>
          ) : (
            <span className="flex shrink-0 items-center gap-3 text-sm">
              <span className="text-muted">Not here yet</span>
              <button
                id={`checkin-${p.assignmentId}`}
                type="button"
                onClick={() => void checkIn(p, true)}
                aria-label={`Check in ${p.name}`}
                className={OUTLINE}
              >
                Check in
              </button>
            </span>
          )
        ) : p.beforeRule && roster?.manage ? (
          <button
            type="button"
            onClick={() => void release(p)}
            aria-disabled={busy[p.assignmentId] || undefined}
            aria-label={`Release spot for ${p.name}`}
            className={`${ROWLINK} shrink-0 text-danger!`}
          >
            Release spot
          </button>
        ) : null}
      </li>
    );
  };

  return (
    <section id="whos-signed-up" aria-labelledby={`who-${jobId}`} className={`scroll-mt-4 rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6 ${first ? "mb-3 sm:mb-4" : "mt-3 sm:mt-4"}`}>
      <h2 id={`who-${jobId}`} className="text-lg leading-tight font-semibold">
        Who&apos;s signed up{roster && total ? ` · ${total}` : ""}
      </h2>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      {!roster ? (
        <p className="mt-1 text-sm text-muted">{problem ?? "Loading…"}</p>
      ) : total === 0 ? (
        <p className="mt-1 text-sm text-muted">No one has signed up yet. People who sign up show here</p>
      ) : (
        <>
          {eventDay && (
            // To the check-in desk with its search box focused; only for people who can use the desk (owner BC7).
            <Link href={`/dashboard/events/${eventId}/volunteers#find`} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4 hover:text-brand-hover">
              Find someone by name or phone
            </Link>
          )}
          {day ? (
            <p className="mt-1 text-sm text-muted">{`Today · ${clock}. Tap Check in as people arrive`}</p>
          ) : roster.phones ? (
            // One short line; the whole rule behind the ⓘ, opened in place (L37, built check).
            <Info name="Who sees phone numbers" line={<span className="text-muted">Who sees phone numbers</span>} className="mt-1">
              <p>
                Hosts and Volunteer Leads see phone numbers any day, Coordinators on event day ({roster.firstDay}). For under-18s, you see their
                adult&apos;s number
              </p>
            </Info>
          ) : (
            <p className="mt-1 text-sm text-muted">Coordinators see phone numbers on event day ({roster.firstDay})</p>
          )}
          {problem && (
            <p role="alert" className="mt-2 text-sm font-semibold text-danger">
              <span aria-hidden>▲ </span>
              {problem}
            </p>
          )}
          {done && (
            <p role="status" className="mt-3 rounded-md bg-brand-soft px-3 py-2 text-sm">
              {done}
            </p>
          )}
          {kept.length > 0 && !day && (
            <p className="mt-3 rounded-md bg-brand-soft px-3 py-2 text-sm">
              <span className="font-semibold">
                {kept.length} under 18 signed up before {kept.some((p) => p.beforeRule === "adults_only") ? "Adults only" : "Adults needed per shift"}.
              </span>{" "}
              They keep their spots unless you release them
            </p>
          )}
          {roster.shifts
            .filter((s) => s.list.length)
            .map((s) => {
              const shown = all[s.id] ? s.list : s.list.slice(0, SHOWN);
              const hereCount = s.list.filter(isHere).length;
              const ended = Date.parse(s.endsAt) <= now;
              if (ended && !openEnded[s.id])
                return (
                  <div key={s.id} className="mt-4">
                    <EndedLine
                      time={s.time}
                      checkedIn={hereCount}
                      total={s.list.length}
                      label={`${jobName}, ${s.time}`}
                      onOpen={() => setOpenEnded((o) => ({ ...o, [s.id]: true }))}
                    />
                  </div>
                );
              return (
                <div key={s.id} className="mt-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold tabular-nums">
                      {s.time} · {ended ? "Ended · " : ""}
                      {day || ended ? `${hereCount} of ${s.list.length} ${ended ? "checked in" : "here"}` : `${s.list.length} of ${s.people}`}
                    </h3>
                    {ended && (
                      <button type="button" aria-expanded onClick={() => setOpenEnded((o) => ({ ...o, [s.id]: false }))} className="inline-flex min-h-11 items-center text-sm text-brand underline underline-offset-4">
                        Hide
                      </button>
                    )}
                  </div>
                  {day && adultLine(s)}
                  <ul className="mt-1 divide-y divide-border rounded-lg border border-border" aria-label={`${jobName}, ${s.time}`}>
                    {shown.map(row)}
                  </ul>
                  {s.list.length > SHOWN && !all[s.id] && (
                    <button type="button" onClick={() => setAll((a) => ({ ...a, [s.id]: true }))} className={`${OUTLINE} mt-2`}>
                      Show all {s.list.length}
                    </button>
                  )}
                </div>
              );
            })}
          <p className="mt-3 text-sm text-muted sm:mt-4">Volunteers&apos; details are deleted 10 days after the event</p>
        </>
      )}
    </section>
  );
}
