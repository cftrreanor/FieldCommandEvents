"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Card } from "@/components/ui";
import { LINK, OUTLINE } from "@/components/setup-parts";
import { plural } from "@/lib/volunteer-setup";
import { setPartClosed, setVolunteerNeeds, type Needs, type Part } from "@/app/dashboard/volunteer-needs-actions";

// A published volunteer event's Jobs and Items cards (spec 2026-12-07, screens 18–20, 27, 31): each shows only when the
// event uses it. A part that's unchecked but still has jobs or items leaves one quiet line where its card would be.
// A closed part says so on its card, with Reopen (row 29); there's no separate close switch on the cards.

export type ShortRow = { id: string; label: string; when?: string; filled: number; of: number };

function Meter({ filled, of, aria }: { filled: number; of: number; aria: string }) {
  const pct = of ? Math.round((filled / of) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="h-2.5 flex-1 overflow-hidden rounded-full border border-border bg-background" role="progressbar" aria-label={aria} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${pct >= 100 ? "bg-success" : "bg-brand"}`} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <p className="w-10 shrink-0 text-right text-sm tabular-nums text-muted">{pct}%</p>
    </div>
  );
}

function Tiles({ a, b }: { a: { label: string; value: ReactNode }; b: { label: string; value: ReactNode } }) {
  return (
    <dl className="grid grid-cols-2 gap-3">
      {[a, b].map((t) => (
        <div key={t.label} className="rounded-lg bg-background px-3 py-2">
          <dt className="text-xs text-muted">{t.label}</dt>
          <dd className="text-xl font-semibold tabular-nums">{t.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ShortList({ title, rows, more }: { title: string; rows: ShortRow[]; more?: { href: string; label: string } }) {
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-2 space-y-2">
        {rows.map((n) => (
          <li key={n.id} className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0">
              <span className="block font-medium [overflow-wrap:anywhere]">{n.label}</span>
              {n.when && <span className="block text-muted">{n.when}</span>}
            </span>
            <span className="shrink-0 tabular-nums text-muted">
              {n.filled} / {n.of}
            </span>
          </li>
        ))}
      </ul>
      {more && (
        // The card's last line: the link's own 12 px of air stands in for the card's bottom padding (spacing standard).
        <Link href={more.href} className={`${LINK} -mb-3 inline-flex min-h-11 items-center text-sm`}>
          {more.label}
        </Link>
      )}
    </div>
  );
}

/** "◆ Item sign-up is closed. Volunteers can't pick an item" with Reopen (row 29, decision 32's words). */
function Closed({ eventId, part, canChange }: { eventId: string; part: Part; canChange: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const items = part === "items";
  return (
    <div className="rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="font-medium">
          <span aria-hidden className="text-warning">
            ◆{" "}
          </span>
          {items ? "Item sign-up is closed. Volunteers can't pick an item" : "Shift sign-up is closed. Volunteers can't pick a shift"}
        </p>
        {canChange && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await setPartClosed(eventId, part, false).catch(() => ({ ok: false as const, error: "Couldn't save. Check your connection and try again." }));
              setBusy(false);
              if (r.ok) router.refresh();
              else setError(r.error);
            }}
            className={`${OUTLINE} disabled:opacity-60`}
          >
            {busy ? "Reopening…" : items ? "Reopen item sign-up" : "Reopen shift sign-up"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1 font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function JobsCard({
  eventId,
  jobs,
  filled,
  spots,
  volunteers,
  checkedIn,
  needs,
  openShifts,
  closed,
  canChange,
  warning,
}: {
  eventId: string;
  jobs: number;
  filled: number;
  spots: number;
  volunteers: number;
  checkedIn: { done: number; of: number } | null;
  needs: ShortRow[];
  openShifts: number;
  closed: boolean;
  canChange: boolean;
  /** Jobs not on the sign-up page yet, with their fix. */
  warning?: ReactNode;
}) {
  return (
    <Card className="space-y-3 sm:space-y-4">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between [&>*:last-child]:shrink-0">
        <p className="text-lg font-semibold tabular-nums">
          {plural(jobs, "job")} · {filled} of {spots} spots filled
        </p>
        <Link href={`/dashboard/events/${eventId}/volunteering`} className={OUTLINE}>
          Edit jobs and shifts
        </Link>
      </div>
      {closed && <Closed eventId={eventId} part="shifts" canChange={canChange} />}
      {warning}
      <Meter filled={filled} of={spots} aria="Volunteer spots filled" />
      <Tiles
        a={{ label: "Volunteers signed up", value: volunteers }}
        b={checkedIn ? { label: "Checked in today", value: `${checkedIn.done} of ${checkedIn.of}` } : { label: "Open spots", value: Math.max(spots - filled, 0) }}
      />
      {needs.length > 0 && (
        <ShortList
          title="Needs people"
          rows={needs}
          more={openShifts > needs.length ? { href: `/dashboard/events/${eventId}/volunteering`, label: `See all ${openShifts} shifts that need people` } : undefined}
        />
      )}
    </Card>
  );
}

export function ItemsCard({
  eventId,
  items,
  claimed,
  needed,
  people,
  still,
  rows,
  closed,
  canChange,
}: {
  eventId: string;
  items: number;
  claimed: number;
  needed: number;
  people: number;
  /** Items with fewer sign-ups than they need. */
  still: number;
  /** The emptiest of those, up to 3. */
  rows: ShortRow[];
  closed: boolean;
  canChange: boolean;
}) {
  return (
    <Card className="space-y-3 sm:space-y-4">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-lg font-semibold tabular-nums">
          {plural(items, "item")} · {claimed} of {needed} spots filled
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/dashboard/events/${eventId}/things/bringing`} className={OUTLINE}>
            See who&apos;s bringing what
          </Link>
          {canChange && (
            <Link href={`/dashboard/events/${eventId}/things`} className={OUTLINE}>
              Edit items to bring
            </Link>
          )}
        </div>
      </div>
      {closed && <Closed eventId={eventId} part="items" canChange={canChange} />}
      <Meter filled={claimed} of={needed} aria="Item spots filled" />
      <Tiles a={{ label: "People bringing items", value: people }} b={{ label: "Items that still need someone", value: still }} />
      {rows.length > 0 && (
        <ShortList
          title={`${plural(still, "item still needs", "items still need")} someone`}
          rows={rows}
          more={still > rows.length ? { href: `/dashboard/events/${eventId}/things/bringing`, label: `See all ${still}` } : undefined}
        />
      )}
    </Card>
  );
}

/** "4 items are hidden, not deleted · Show them again", where the card would be (screen 27). Hosts only. */
export function HiddenLine({ eventId, part, count, needs }: { eventId: string; part: Part; count: number; needs: Needs }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-6 text-sm sm:mt-8">
      <p>
        <span className="text-muted">
          {part === "items" ? plural(count, "item is", "items are") : plural(count, "job is", "jobs are")} hidden, not deleted ·{" "}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await setVolunteerNeeds(eventId, { ...needs, [part]: true }).catch(() => ({ ok: false as const, error: "Couldn't save. Check your connection and try again." }));
            setBusy(false);
            if (r.ok) router.refresh();
            else setError(r.error);
          }}
          // In a sentence: a 44 px tap area that doesn't stretch the line (its -12 px margins give back the air).
          className={`${LINK} -my-3 inline-flex min-h-11 items-center disabled:opacity-60`}
        >
          {busy ? "Showing them…" : "Show them again"}
        </button>
      </p>
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
