import Link from "next/link";
import type { ReactNode } from "react";
import { LineIcon } from "@/components/line-icon";
import { eventTypeIcon, eventTypeLabel } from "@/lib/event-types";
import { TopButton } from "./my-events-client";
import { linkRow, underline } from "./my-events-styles";

export { linkRow, underline };

/**
 * My events' parts (spec docs/design-specs/2026-12-06-my-events.md). One row shape for every event at every width:
 * the event name is the link, stretched over the card so the whole card opens it, and the chevron shows at every
 * width. Anything pressable inside a card sits above that link (`relative z-10`).
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The date as a tile, so a long list scans by date down the left edge. Today's is filled; past ones are muted, with the year. */
export function DateTile({ date, look }: { date: string | null; look: "today" | "past" | "plain" }) {
  const base = `flex size-14 shrink-0 flex-col items-center justify-center rounded-lg text-center leading-none ${
    look === "today" ? "bg-brand text-brand-foreground" : look === "past" ? "border border-border bg-background text-muted" : "bg-brand-soft text-foreground"
  }`;
  if (!date)
    return (
      <span aria-hidden className={`${base} text-xs font-semibold`}>
        No
        <br />
        date
      </span>
    );
  const [y, m, d] = date.split("-").map(Number);
  return (
    <span className={base} aria-hidden>
      <span className="text-xs font-semibold uppercase tracking-wide">{MONTHS[m - 1]}</span>
      <span className={`${look === "past" ? "mt-0.5 text-lg" : "mt-1 text-xl"} font-semibold tabular-nums`}>{d}</span>
      {look === "past" && <span className="mt-0.5 text-[11px] tabular-nums">{y}</span>}
    </span>
  );
}

/** How full, as a bar under the count (the count is always said in words too). */
export function Bar({ filled, cap, amberWhenFull = false }: { filled: number; cap: number; /** Amber at 100% and over (My team's licenses). */ amberWhenFull?: boolean }) {
  const pct = cap ? Math.min(100, Math.round((filled / cap) * 100)) : 0;
  return (
    <span aria-hidden className="mt-1.5 block h-2 w-full max-w-60 overflow-hidden rounded-full border border-field-border bg-background">
      <span className={`block h-full rounded-full ${amberWhenFull && pct >= 100 ? "bg-warning" : "bg-success"}`} style={{ width: `${pct}%` }} />
    </span>
  );
}

export function Chevron() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="size-5 shrink-0 self-center text-muted" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M7.5 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** ◆ marks a line only when it blocks publishing or needs someone now, and only once per card (L9). */
export function Diamond() {
  return (
    <span aria-hidden className="text-warning">
      ◆
    </span>
  );
}

export const outlineButton =
  "relative z-10 flex min-h-11 w-full items-center justify-center rounded-md border border-field-border bg-surface px-4 text-center text-sm font-semibold hover:border-brand";

export type RowView = {
  id: string;
  name: string;
  href: string;
  kind: string | null;
  showKind: boolean;
  tile: { date: string | null; look: "today" | "past" | "plain" };
  /** The date, kept on one line ("Sat, Apr 17, 2027"). */
  when: string;
  place: string | null;
  /** On someone else's team: "Coordinator", "Volunteer Lead", or "Co-host". */
  role?: string;
  /** Hosts for more than one account: the account, named on each card. */
  account?: string;
  /** Today, another account's event: whose it is ("for Lakeview Band Boosters"). */
  forAccount?: string;
  /** Today, and already over: a thin border instead of today's ring. */
  over?: boolean;
  /** Where things stand (the middle column on a computer). */
  status: ReactNode;
  /** In Today or Coming up: the card's one button, straight under the name and date on a phone. */
  top?: { href: string; label: string; needsConnection: boolean; outline?: boolean };
  /** A list card's action (drafts' Next, past events' Duplicate), in a footer on a phone. */
  action?: ReactNode;
};

/**
 * One event. Phone: date tile, name, the date, then where things stand; a top card's button sits straight under the
 * name and date with its status below; a list card's action sits in a footer. From 1024 px every card lines up in
 * the same columns: date, name, status, action, chevron; a card with no action leaves that space blank.
 */
export function EventRow({ row: e, filled = false }: { row: RowView; filled?: boolean }) {
  const top = e.top;
  const action = top ? (
    <TopButton href={top.href} label={top.label} name={e.name} filled={filled && !top.outline} needsConnection={top.needsConnection} />
  ) : (
    e.action
  );
  return (
    <article
      className={`relative overflow-hidden rounded-lg border bg-surface shadow-card ${
        e.over ? "border-border" : e.tile.look === "today" ? "border-brand ring-1 ring-brand" : top ? "border-brand" : "border-border"
      }`}
    >
      <div className="p-4 lg:grid lg:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,16rem)_15rem_1.25rem] lg:items-center lg:gap-4">
        <div className="flex gap-3 lg:contents">
          <DateTile date={e.tile.date} look={e.tile.look} />
          <div className="min-w-0 flex-1">
            <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold leading-6">
              <Link href={e.href} className="[overflow-wrap:anywhere] after:absolute after:inset-0 hover:underline">
                {e.name}
              </Link>
              {e.role && (
                <span className="inline-flex items-center rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-foreground ring-1 ring-brand/25">
                  {e.role}
                </span>
              )}
            </h3>
            {e.account && <p className="mt-0.5 text-sm font-medium">{e.account}</p>}
            {e.showKind && (
              <p className="mt-0.5 flex items-center gap-1 text-sm">
                <LineIcon name={eventTypeIcon(e.kind)} className="size-4" />
                {eventTypeLabel(e.kind)}
              </p>
            )}
            <p className="mt-0.5 text-sm text-muted">
              {[e.when ? <When key="when" when={e.when} /> : null, e.place, e.forAccount ? `for ${e.forAccount}` : null]
                .filter(Boolean)
                .flatMap((part, n) => (n ? [" · ", part] : [part]))}
            </p>
            {!top && <div className="mt-2 lg:hidden">{e.status}</div>}
          </div>
          {/* The chevron keeps its own column: a long date wraps before it, never under it. */}
          <span className="flex w-5 shrink-0 lg:hidden">
            <Chevron />
          </span>
        </div>
        {top && (
          <div className="mt-3 space-y-3 lg:hidden">
            {action}
            {e.status}
          </div>
        )}
        <div className="hidden lg:block">{e.status}</div>
        <div className="hidden lg:block">{action}</div>
        <span className="hidden lg:flex">
          <Chevron />
        </span>
      </div>
      {!top && e.action && <div className="border-t border-border px-4 py-1 lg:hidden">{e.action}</div>}
    </article>
  );
}

/** The date, each end kept whole: a long range ("Fri, Apr 16 – Sun, Apr 18, 2027") breaks only at the dash. */
function When({ when }: { when: string }) {
  const [a, b] = when.split(" – ");
  if (!b) return <span className="whitespace-nowrap">{when}</span>;
  return (
    <>
      <span className="whitespace-nowrap">{a} –</span> <span className="whitespace-nowrap">{b}</span>
    </>
  );
}

/** Today and Coming up: a heading and the cards, never folded. The first card's button is the page's one filled button. */
export function TopGroup({ title, rows, filledFirst }: { title: string; rows: RowView[]; filledFirst: boolean }) {
  if (!rows.length) return null;
  const id = `h-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <section className="space-y-3" aria-labelledby={id}>
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      <ul className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.id}>
            <EventRow row={r} filled={filledFirst && i === 0} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Where you left off: the draft *you* saved last (within 14 days), with the same "Next: …" words its card shows (just
 * the name when there's nothing to name). Filled only when nothing is today or coming up.
 */
export function LeftOff({ name, next, savedOn, href, filled }: { name: string; next: string | null; savedOn: string; href: string; filled: boolean }) {
  return (
    <section aria-labelledby="left-off" className="rounded-lg border border-brand/30 bg-brand-soft p-4 lg:flex lg:items-center lg:gap-6">
      <div className="min-w-0 flex-1 text-sm">
        <h2 id="left-off" className="text-xs font-semibold uppercase tracking-wide text-brand dark:text-foreground">
          Where you left off
        </h2>
        <p className="mt-1">
          <span className="font-semibold">{name}</span>
          {next ? ` · ${next}` : ""}
        </p>
        <p className="text-muted">You saved it {savedOn}</p>
      </div>
      <Link
        href={href}
        className={`mt-3 flex min-h-11 w-full items-center justify-center rounded-md px-4 text-center text-sm font-semibold lg:mt-0 lg:w-auto ${
          filled ? "bg-brand text-brand-foreground hover:bg-brand-hover" : "border border-field-border bg-surface hover:border-brand"
        }`}
      >
        Continue {name}
      </Link>
    </section>
  );
}

/** The quiet free pilot line, under the events while nothing about it is due ("from the TMEA 2027 offer" for an offer's account). */
export function PilotLine({ word, day, from }: { word: string; day: string; from?: string }) {
  return (
    <p className="text-sm text-muted">
      {word} through <strong className="text-foreground">{day}</strong>
      {from && `, ${from}`}
    </p>
  );
}

/** A director's festival or contest: one card, a 48 px row per group, each opening its page. */
export function DirectorCard({
  name,
  date,
  when,
  place,
  kind,
  groups,
  note,
}: {
  name: string;
  date: string;
  when: string;
  place: string | null;
  kind: string | null;
  groups: { id: string; name: string; school: string; status: ReactNode }[];
  note?: string | null;
}) {
  return (
    <article className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
      <div className="flex gap-3 p-4">
        <DateTile date={date} look="plain" />
        <div className="min-w-0">
          <h3 className="font-semibold leading-6">{name}</h3>
          <p className="mt-0.5 text-sm">{eventTypeLabel(kind)}</p>
          <p className="mt-0.5 text-sm text-muted">
            <span className="whitespace-nowrap">{when}</span>
            {place ? ` · ${place}` : ""}
          </p>
          {note && <p className="mt-2 text-sm">{note}</p>}
        </div>
      </div>
      <ul className="divide-y divide-border border-t border-border">
        {groups.map((g) => (
          <li key={g.id}>
            <Link href={`/dashboard/bands/${g.id}`} className="flex min-h-12 items-center gap-3 px-4 py-2.5 hover:bg-background">
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-semibold">{g.name}</span> <span className="text-muted">· {g.school}</span>
                <span className="mt-0.5 block">{g.status}</span>
              </span>
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}

/**
 * A brand-new account: the kinds of event on the page, the most common first, each one short line and a chevron.
 * Each line shortens the kind's own card on New event, so nothing promised here is new (claims checked: "Free for
 * teachers" is in PROJECT-CONTEXT; the 30-day deletion stays on New event's card).
 */
const KINDS: [string, string, string][] = [
  ["volunteer", "Volunteers and sign-ups", "Shifts and items to bring"],
  ["fair", "School fair or fundraiser", "Booths and volunteer shifts"],
  ["conference", "Parent-teacher conferences", "Free for teachers"],
  ["meeting", "Meetings", "People book your hours"],
  ["band_contest", "Band contest", "Bands register and perform"],
  ["group_event", "Choir, orchestra, or group festival", "Groups move through rooms"],
  ["school_visit", "Visitor registration and check-in", "Parents check in at the door"],
];
export function FirstEvent({ kinds }: { kinds?: string[] }) {
  const list = kinds ? KINDS.filter(([k]) => kinds.includes(k)) : KINDS;
  return (
    <section aria-labelledby="first" className="rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6">
      <h2 id="first" className="text-xl font-semibold">
        Set up your first event
      </h2>
      <p className="mt-1 leading-7 text-muted">It stays a private draft until you publish it, so you can set it up a little at a time.</p>
      <ul className="mt-4 divide-y divide-border rounded-lg border border-border sm:grid sm:grid-cols-2 sm:gap-3 sm:divide-y-0 sm:border-0">
        {list.map(([k, label, line]) => (
          <li key={k}>
            <Link href={`/dashboard/events/new?type=${k}`} className="flex min-h-16 items-center gap-3 px-3 py-3 hover:bg-background sm:rounded-lg sm:border sm:border-border">
              <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand dark:text-foreground">
                <LineIcon name={eventTypeIcon(k)} className="size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-6">{label}</span>
                <span className="block text-sm text-muted">{line}</span>
              </span>
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
