"use client";

import Link from "next/link";
import { startTransition, useEffect, useMemo, useOptimistic, useRef, useState } from "react";
import { toast } from "@/components/toaster";
import { Input } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { RECORDS_NOTE } from "@/lib/records";
import { CancelMeetingButton, PasteLinkButton, RescheduleButton, type DayRange, type OpenSlot } from "./meeting-dialogs";
import { ActionButton, CopyLinkButton, StartButton } from "./video-buttons";
import { copyDialog } from "@/components/confirm-dialog";
import { LineIcon } from "@/components/line-icon";

export type Outcome = "met" | "no_show" | null;

export type MeetingParent = {
  name: string;
  email: string;
  phone: string | null;
  phoneDisplay: string | null;
};

/** A booking's own video meeting, as Your meetings shows it. */
export type MeetingVideo = {
  /** Made; or not made and we've tried (or the account needs reconnecting); or not made yet. */
  status: "ready" | "needed" | "waiting";
  link: string | null;
  passcode: string | null;
  /** "Zoom" or "Google Meet". */
  provider: string;
  /** Its time is today and hasn't ended: Start (or Copy link) shows on the card. */
  today: boolean;
  /** The signed-in person's account made it (decision V4). */
  canStart: boolean;
  start: () => Promise<{ url?: string; error?: string }>;
  resend: () => Promise<ActionState>;
  paste: (prev: ActionState, formData: FormData) => Promise<ActionState>;
};

export type MeetingRow =
  | {
      kind: "meeting";
      key: string;
      time: string;
      /** Weekly hours: the meeting's day ("2026-11-03") and how it reads ("Tuesday, Nov 3"). */
      day?: string;
      dayLabel?: string;
      /** Its time has passed (on or after the day). */
      over: boolean;
      /** On the day: this meeting is happening now, is up next, or is over. */
      status: "now" | "next" | "past" | null;
      booking: {
        id: string;
        /** Null when there's no child's name (a meeting, or a conference that doesn't ask). */
        child: string | null;
        parents: MeetingParent[];
        mode: string | null;
        /** Phone calls: the number to call. */
        call: { tel: string; display: string } | null;
        note: string | null;
        cancel: (prev: ActionState, formData: FormData) => Promise<ActionState>;
        /** Move it to an open time or a typed-in one (with a note for the email). */
        reschedule: (prev: ActionState, formData: FormData) => Promise<ActionState>;
        /** When it is now, in full ("Tue, Nov 3 · 3:20 – 3:35 PM"). */
        when: string;
        /** The meeting's time has come: Met / No-show replace Cancel. */
        started: boolean;
        /** undefined until the conference outcomes database update has been run. */
        outcome: Outcome | undefined;
        setOutcome: (outcome: Outcome) => Promise<ActionState>;
        /** Its own Zoom or Google Meet meeting (video links, slice 3); null when it doesn't get one. */
        video: MeetingVideo | null;
      } | null;
    }
  | { kind: "break"; key: string; time: string; label: string; over: boolean };

const OUTCOMES: { value: "met" | "no_show"; label: string; on: string }[] = [
  { value: "met", label: "Met", on: "border-success bg-success-soft" },
  { value: "no_show", label: "No-show", on: "border-warning bg-warning-soft" },
];

const STATUS: Record<"now" | "next" | "past", string> = {
  now: "Now",
  next: "Up next",
  past: "Done",
};

/** The teacher's meetings in time order, like the parent check-in list: a count, a search box, one card per family. */
export function MeetingList({
  rows,
  booked,
  total,
  summaryHref,
  today,
  meeting = false,
  slots,
  days,
  outside = new Set<string>(),
}: {
  /** Open times a meeting can be rescheduled to. */
  slots: OpenSlot[];
  /** The days a typed-in time can be on. */
  days: DayRange;
  /** Weekly hours: today's date, to list Today, Needs marking, and Upcoming by day. */
  today?: string;
  rows: MeetingRow[];
  booked: number;
  /** Meeting times in all (a conference day), or null for weekly hours (booked meetings only). */
  total: number | null;
  /** The one-page summary to print or save as a PDF. */
  summaryHref: string;
  /** Meetings: people, not families, and no child. */
  meeting?: boolean;
  /** Bookings the hours no longer cover (the page's own list): their cards say so. */
  outside?: Set<string>;
}) {
  // Who each booking is: the child, or with no child's name, the first parent.
  const nameOf = (b: { child: string | null; parents: MeetingParent[] }) => b.child ?? b.parents[0]?.name ?? "";
  // "Ava Lopez's family", or with no child's name, the parent themself.
  const whoOf = (b: { child: string | null; parents: MeetingParent[] }) => (b.child ? `${b.child}'s family` : nameOf(b));
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Taps show at once, like parent check-in; the page catches up when the save lands.
  const [outcomes, setOptimistic] = useOptimistic(
    Object.fromEntries(rows.flatMap((r) => (r.kind === "meeting" && r.booking ? [[r.key, r.booking.outcome]] : []))) as Record<
      string,
      Outcome | undefined
    >,
    (state, change: { key: string; outcome: Outcome }) => ({ ...state, [change.key]: change.outcome }),
  );
  const marked = Object.values(outcomes);
  const met = marked.filter((o) => o === "met").length;
  const noShows = marked.filter((o) => o === "no_show").length;

  function mark(key: string, current: Outcome | undefined, value: "met" | "no_show", save: (o: Outcome) => Promise<ActionState>) {
    const next = current === value ? null : value;
    setError(null);
    startTransition(async () => {
      setOptimistic({ key, outcome: next });
      try {
        const result = await save(next);
        if (result.error) setError(result.error);
      } catch {
        setError("That didn't go through. Check your signal and tap again.");
      }
    });
  }
  const [openTimes, setOpenTimes] = useState(true);
  // "Print or copy" closes on a click anywhere else, or Escape (a tester's next click landed on the checkbox below it).
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const el = menu.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      rows.filter((r) => {
        if (r.kind === "break") return !q && openTimes;
        if (!r.booking) return !q && openTimes;
        return (
          !q ||
          [r.booking.child ?? "", ...r.booking.parents.flatMap((p) => [p.name, p.email, p.phone ?? ""])].some((x) => x.toLowerCase().includes(q))
        );
      }),
    [rows, q, openTimes],
  );
  const emails = [...new Set(rows.flatMap((r) => (r.kind === "meeting" && r.booking ? r.booking.parents.map((p) => p.email) : [])))];

  // Marked meetings drop to Past meetings, so the next one is always at the top.
  // On the day, open times and breaks that are over drop out too.
  const isDone = (r: MeetingRow) => r.kind === "meeting" && Boolean(r.booking) && Boolean(outcomes[r.key]);
  const upcoming = shown.filter((r) => !isDone(r) && !(r.over && (r.kind === "break" || !r.booking)));
  const finished = shown.filter(isDone);
  // Weekly hours: today's meetings first, then earlier ones still to mark, then later days.
  const dayOf = (r: MeetingRow) => (r.kind === "meeting" ? (r.day ?? "") : "");
  const todays = today ? upcoming.filter((r) => dayOf(r) === today) : [];
  const toMark = today ? upcoming.filter((r) => dayOf(r) < today) : [];
  const later = today ? upcoming.filter((r) => dayOf(r) > today) : [];
  const laterDays = [...new Map(later.map((r) => [dayOf(r), r.kind === "meeting" ? (r.dayLabel ?? "") : ""]))];

  // A contact link on its own line: 44 px to tap, with no margin of its own (spacing standard: links count their own air).
  const contact = "inline-flex min-h-11 items-center text-brand underline-offset-4 hover:underline [overflow-wrap:anywhere] dark:text-foreground print:min-h-0";

  const row = (r: MeetingRow) =>
    r.kind === "break" ? (
      // A break reads like an open time's row, quieter, at 44 px.
      <li key={r.key} className="flex min-h-11 items-center gap-3 px-3 text-sm text-muted">
        <span className="shrink-0 whitespace-nowrap tabular-nums">{r.time}</span>
        <span>{r.label}</span>
      </li>
    ) : r.booking ? (
      <li
        key={r.key}
        // The teacher's emails and calendar invite link straight here ("Mark Met or No-show").
        id={`meeting-${r.booking.id}`}
        className={`scroll-mt-40 break-inside-avoid rounded-xl border shadow-card target:ring-2 target:ring-brand print:shadow-none ${
          r.status === "now" ? "border-brand ring-2 ring-brand" : "border-border"
        } ${r.status === "past" ? "bg-background shadow-none" : "bg-surface"}`}
      >
        <div className="space-y-1 px-4 pb-1 pt-3">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="font-semibold tabular-nums">{r.time}</span>
            {r.status && (
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  r.status === "now" ? "bg-brand text-brand-foreground" : "bg-background text-muted ring-1 ring-border"
                }`}
              >
                {STATUS[r.status]}
              </span>
            )}
            {r.booking.mode && <span className="text-muted">· {r.booking.mode}</span>}
            {r.booking.video?.status === "ready" && !r.over && (
              <span className="rounded-full border border-success/50 bg-success-soft px-2 py-0.5 text-xs font-semibold text-foreground">Link ready</span>
            )}
            {r.booking.video?.status === "needed" && !r.over && (
              <span className="rounded-full border border-warning/50 bg-warning-soft px-2 py-0.5 text-xs font-semibold text-foreground">
                <span aria-hidden>◆ </span>Link needed
              </span>
            )}
            {/* The card says what the warning at the top says about it, in the same words (the page's own list). */}
            {outside.has(r.booking.id) && (
              <span className="rounded-full border border-warning/50 bg-warning-soft px-2 py-0.5 text-xs font-semibold text-foreground">
                Outside your hours now
              </span>
            )}
            {outcomes[r.key] && (
              <span className="hidden font-semibold print:inline">· {outcomes[r.key] === "met" ? "Met" : "No-show"}</span>
            )}
          </p>
          <p className="text-lg font-semibold leading-tight">{nameOf(r.booking)}</p>
          {r.booking.call && (
            <a
              href={`tel:${r.booking.call.tel}`}
              className="!my-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-brand px-3 text-sm font-semibold text-brand hover:bg-brand-soft dark:text-foreground print:min-h-0 print:border-0 print:px-0 sm:inline-flex sm:w-auto"
            >
              <LineIcon name="phone" inline />Call {r.booking.call.display}
            </a>
          )}
          {/* Each person on one line where it fits (name, email, phone); the 44 px links stand in for the card's bottom padding. */}
          <ul className="text-sm">
            {r.booking.parents.map((p, i) => (
              <li key={p.email} className="flex flex-wrap items-center gap-x-4">
                {/* With no child's name, the first person is already the heading above. */}
                {(r.booking!.child || i > 0) && <span className="font-medium">{p.name}</span>}
                <a href={`mailto:${p.email}`} className={contact}>
                  {p.email}
                </a>
                {p.phone && (
                  <a href={`tel:${p.phone}`} className={contact}>
                    {p.phoneDisplay}
                  </a>
                )}
              </li>
            ))}
          </ul>
          {r.booking.note && (
            <p className="!mb-3 !mt-1 rounded-md bg-background px-3 py-2 text-sm">
              <span className="font-medium">Note: </span>
              {r.booking.note}
            </p>
          )}
        </div>
        {/* Event day (screen 13): Start for the organizer whose account made it, Copy link for everyone else. */}
        {r.booking.video?.today && r.booking.video.link && !r.over && (
          <div className="border-t border-border px-4 py-2 print:hidden">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
              {r.booking.video.canStart ? (
                <StartButton
                  provider={r.booking.video.provider}
                  action={r.booking.video.start}
                  primary={r.status === "next" || r.status === "now"}
                  label={`Start the ${r.booking.video.provider} meeting with ${whoOf(r.booking)}`}
                />
              ) : (
                <CopyLinkButton link={r.booking.video.link} passcode={r.booking.video.passcode} />
              )}
            </div>
            {r.booking.video.canStart && (r.status === "next" || r.status === "now") && (
              <p className="mt-1 text-sm text-muted">
                Opens {r.booking.child ? "this family's" : "their"} meeting as host. End it when you&apos;re done, then come back here for the next.
              </p>
            )}
          </div>
        )}
        {/* The card's actions sit in its foot: two equal 44 px buttons (Met and No-show once it has started), at the right on desktop. */}
        {r.booking.started && r.booking.outcome !== undefined ? (
          <div
            className="grid grid-cols-2 gap-2 border-t border-border px-4 py-2 print:hidden sm:flex sm:justify-end"
            role="group"
            aria-label={`How the meeting with ${whoOf(r.booking)} went`}
          >
            {OUTCOMES.map((o) => {
              const on = outcomes[r.key] === o.value;
              const booking = r.booking!;
              return (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => mark(r.key, outcomes[r.key], o.value, booking.setOutcome)}
                  className={`min-h-11 min-w-24 rounded-md border px-3 text-sm font-semibold transition ${
                    on ? `${o.on} text-foreground` : "border-field-border bg-surface hover:border-brand"
                  }`}
                >
                  {on && <span aria-hidden>✓ </span>}
                  {o.label}
                </button>
              );
            })}
          </div>
        ) : (
          !r.booking.started && (
            <div className="grid grid-cols-2 gap-2 border-t border-border px-4 py-2 print:hidden sm:flex sm:justify-end [&>button]:sm:w-auto">
              <RescheduleButton
                who={whoOf(r.booking)}
                current={r.booking.when}
                slots={slots}
                days={days}
                action={r.booking.reschedule}
              />
              <CancelMeetingButton who={whoOf(r.booking)} them={r.booking.child ? "the family" : "them"} action={r.booking.cancel} />
              {/* Their own link (screen 12): copy or send it again, or paste one when it couldn't be made. */}
              {r.booking.video?.link && !r.booking.video.today && <CopyLinkButton link={r.booking.video.link} passcode={r.booking.video.passcode} />}
              {r.booking.video?.link && <ActionButton label="Resend link" pendingLabel="Sending…" action={r.booking.video.resend} />}
              {r.booking.video?.status === "needed" && (
                <PasteLinkButton who={whoOf(r.booking)} them={r.booking.child ? "the family" : "them"} action={r.booking.video.paste} />
              )}
            </div>
          )
        )}
      </li>
    ) : (
      // An open time reads as open in both modes: a dashed edge you can see, and an "Open" tag (dark mode's muted text is
      // white). 44 px tall, with the time at its own width so "Open" sits beside it.
      <li key={r.key} className="flex min-h-11 items-center gap-3 rounded-xl border border-dashed border-field-border px-3 text-sm">
        <span className="shrink-0 whitespace-nowrap tabular-nums">{r.time}</span>
        <span className="rounded-full border border-field-border px-2 py-0.5 text-xs font-semibold">Open</span>
      </li>
    );

  const sectionHead = "text-lg font-semibold leading-tight";
  return (
    <div>
      {/* Only the count and the search stay pinned at the top while scrolling (about 128 px on a phone). */}
      <div className="sticky top-0 z-10 -mx-4 border-b border-border bg-background/95 px-4 py-3 backdrop-blur print:static print:border-0 print:p-0 sm:mx-0 sm:rounded-lg sm:border">
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
          <p className="text-sm font-medium">
            <span className="text-2xl font-semibold tabular-nums">{booked}</span>
            <span className="text-muted">
              {/* "Open" never reads as a negative number (display only; the booked-of-total count is today's). */}
              {total === null ? ` ${booked === 1 ? "meeting" : "meetings"} booked` : ` / ${total} times booked · ${Math.max(0, total - booked)} open`}
              {met + noShows > 0 && ` · ${met} met · ${noShows} ${noShows === 1 ? "no-show" : "no-shows"}`}
            </span>
          </p>
          <label className="flex w-full flex-col gap-1 text-sm font-semibold sm:w-auto sm:max-w-xs print:hidden">
            Find a meeting
            <Input
              type="search"
              placeholder={meeting ? "Search by name or email" : "Search by child, parent, or email"}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="font-normal"
            />
          </label>
        </div>
        {error && (
          <p className="mt-2 text-sm text-danger" role="alert">
            {error}
          </p>
        )}
      </div>
      {/* Under the pinned part, scrolling away with the page: the same controls, default, and menu. */}
      <div className="flex flex-wrap items-center justify-between gap-x-5 text-sm print:hidden">
        {total === null ? (
          // Weekly hours list booked meetings only.
          <span />
        ) : (
          <label className="inline-flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={openTimes} onChange={(e) => setOpenTimes(e.target.checked)} className="h-4 w-4" />
            Show open times and breaks
          </label>
        )}
        <details ref={menu} className="group relative">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 font-medium text-brand hover:underline dark:text-foreground">
            Print or copy
            <span aria-hidden className="text-xs transition group-open:rotate-180">
              ▾
            </span>
          </summary>
          <div className="absolute right-0 z-20 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-surface p-2 shadow-lg">
            <ul>
              <li>
                <Link href={summaryHref} className="flex min-h-11 items-center rounded-md px-3 font-medium hover:bg-background">
                  Print summary
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center rounded-md px-3 text-left font-medium hover:bg-background"
                  onClick={() => window.print()}
                >
                  Print full list
                </button>
              </li>
              {emails.length > 0 && (
                <li>
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center rounded-md px-3 text-left font-medium hover:bg-background"
                    onClick={async () => {
                      const list = emails.join(", ");
                      try {
                        await navigator.clipboard.writeText(list);
                        toast(`Copied ${emails.length} ${meeting ? "" : "parent "}${emails.length === 1 ? "email" : "emails"}`);
                      } catch {
                        await copyDialog("Copy these emails", list);
                      }
                    }}
                  >
                    {meeting ? "Copy all emails" : "Copy all parent emails"}
                  </button>
                </li>
              )}
            </ul>
            <p className="mt-1 border-t border-border px-3 pt-2 text-xs text-muted">{RECORDS_NOTE}</p>
          </div>
        </details>
      </div>

      {total !== null && !openTimes && !q && (
        <p className="mt-1 flex flex-wrap items-center gap-x-2 rounded-md bg-background px-3 text-sm text-muted print:hidden">
          Open times and breaks are hidden.
          <button type="button" onClick={() => setOpenTimes(true)} className="inline-flex min-h-11 items-center font-medium text-brand underline dark:text-foreground">
            Show them
          </button>
        </p>
      )}
      {shown.length === 0 ? (
        <p className="mt-3 text-muted">{q ? (meeting ? "No one matches that." : "No family matches that.") : "No meetings booked yet."}</p>
      ) : (
        <>
          {today ? (
            <>
              <section className="mt-3" aria-labelledby="today-meetings">
                <h2 id="today-meetings" className={sectionHead}>
                  Today
                </h2>
                {todays.length > 0 ? (
                  <ol className="mt-2 space-y-3 sm:mt-3">{todays.map(row)}</ol>
                ) : (
                  <p className="mt-1 text-muted">{q ? (meeting ? "No one matches that today." : "No family matches that today.") : "No meetings today."}</p>
                )}
              </section>
              {toMark.length > 0 && (
                <section className="mt-6 sm:mt-8 print:mt-6" aria-labelledby="needs-marking">
                  <h2 id="needs-marking" className={sectionHead}>
                    Needs marking <span className="font-normal text-muted">({toMark.length})</span>
                  </h2>
                  <p className="mt-1 text-sm text-muted print:hidden">Earlier meetings. Mark each one Met or No-show.</p>
                  <ol className="mt-2 space-y-3 sm:mt-3">{toMark.map(row)}</ol>
                </section>
              )}
              {later.length > 0 && (
                <section className="mt-6 sm:mt-8 print:mt-6" aria-labelledby="upcoming-meetings">
                  <h2 id="upcoming-meetings" className={sectionHead}>
                    Upcoming <span className="font-normal text-muted">({later.length})</span>
                  </h2>
                  {laterDays.map(([d, label]) => (
                    <div key={d} className="mt-4">
                      <h3 className="text-sm font-semibold text-muted">{label}</h3>
                      <ol className="mt-2 space-y-3">{later.filter((r) => dayOf(r) === d).map(row)}</ol>
                    </div>
                  ))}
                </section>
              )}
            </>
          ) : upcoming.length > 0 ? (
            <ol className="mt-3 space-y-3">{upcoming.map(row)}</ol>
          ) : (
            <p className="mt-3 text-muted">{finished.length ? "Every meeting is marked." : "No meetings left."}</p>
          )}
          {finished.length > 0 && (
            <section className="mt-6 sm:mt-8 print:mt-6" aria-labelledby="past-meetings">
              <h2 id="past-meetings" className={sectionHead}>
                Past meetings <span className="font-normal text-muted">({finished.length})</span>
              </h2>
              <p className="mt-1 text-sm text-muted print:hidden">Marked Met or No-show. Tap again to undo.</p>
              <ol className="mt-2 space-y-3 sm:mt-3">{finished.map(row)}</ol>
            </section>
          )}
        </>
      )}
    </div>
  );
}
