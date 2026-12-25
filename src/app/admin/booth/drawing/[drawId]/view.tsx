"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FILLED, LINK, OUTLINE } from "@/components/setup-parts";
import { Card } from "@/components/ui";
import { boothRoleLabel, centralNow, clock, clockAt, firstName, nextDrawing, shortDay, type BoothDay } from "@/lib/booth";
import { drawStatus, drawWords, minutesLeft, type BoothFloor, type Draw, type DrawStatus } from "@/lib/booth-floor";
import { decideDraw } from "../../floor-actions";
import { BOX, h2 } from "../../ui";
import { useFloor } from "../../use-floor";

const DRAWING = "/admin/booth/drawing";
/** A tap this soon after their time ran out still counts (admin_decide_booth_draw allows the same). */
const GRACE_MS = 60_000;

export function DrawView({ id, start, days }: { id: string; start: BoothFloor; days: BoothDay[] }) {
  const router = useRouter();
  const { floor, now, stale, refresh } = useFloor(start);
  // What this tap did, until the page has the booth's own word for it.
  const [mine, setMine] = useState<DrawStatus | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const d = floor.draws.find((x) => x.id === id) ?? start.draws.find((x) => x.id === id)!;
  const status = mine ?? drawStatus(d, now);
  const first = firstName(d.name);
  const { date } = centralNow(now);
  const isToday = d.day === date;
  const next = nextDrawing(days, now);
  const moreDays = days.some((x) => x.day > d.day);
  const stillIn = moreDays ? `${first} is still in ${isToday ? "tomorrow" : "the next day"}'s drawing.` : "That was the last day of drawings.";
  const nKits = `${floor.kits_left} ${floor.kits_left === 1 ? "kit" : "kits"} left`;

  const decide = async (what: "won" | "not_here" | "undo") => {
    if (busy) return;
    setBusy(what);
    setError(null);
    const res = await decideDraw(id, what).catch(() => ({ error: "We lost the connection, so this may not have saved. Tap again to be sure." }));
    if (res.error) {
      setBusy(null);
      setError(res.error);
      return void refresh();
    }
    if (what === "not_here") return router.push(DRAWING);
    setMine(what === "won" ? "won" : "waiting");
    setBusy(null);
    if (await refresh()) setMine(null);
  };
  const here = (label: string, cls = `${FILLED} w-full text-base`) => (
    <button type="button" aria-disabled={busy ? true : undefined} onClick={() => void decide("won")} className={cls}>
      {busy === "won" ? "Saving…" : label}
    </button>
  );
  const another = (more?: string, filled = false) => (
    <div>
      <Link href={DRAWING} className={`${filled ? `${FILLED} text-base` : OUTLINE} w-full`}>
        Draw another winner
      </Link>
      {more && <p className="mt-1 text-sm">{more}</p>}
    </div>
  );
  const undo = isToday && (
    <button type="button" aria-disabled={busy ? true : undefined} onClick={() => void decide("undo")} className={`${LINK} mt-1 min-h-11 text-sm`}>
      {busy === "undo" ? "Saving…" : "Undo"}
    </button>
  );
  const facts = (
    <Card>
      <dl className="space-y-2 text-sm">
        {[
          ["Role", boothRoleLabel(d.role, d.role_other)],
          ["Entries", String(d.entries)],
        ].map(([a, b]) => (
          <div key={a} className="flex justify-between gap-4">
            <dt className="text-muted">{a}</dt>
            <dd className="min-w-0 break-words text-right font-semibold">{b}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
  const names = <NamesToday draws={floor.draws.filter((x) => x.day === d.day)} now={now} current={id} title={isToday ? "Names drawn today" : `Names drawn ${shortDay(d.day)}`} />;

  let title = d.name;
  let sub: string = d.school;
  let body;
  if (status === "won") {
    title = `${d.name} won`;
    sub = `${shortDay(d.day)} at ${clockAt(d.decided_at ?? now.toISOString())}`;
    body = (
      <>
        <Card>
          <h2 className={h2}>
            <span aria-hidden className="text-success">
              ✓{" "}
            </span>
            Marked as won
          </h2>
          <p className="mt-1 text-sm">Hand over the Event Day Kit. Their prize page now says they won.</p>
          {undo}
        </Card>
        {isToday && another(nKits)}
        {next && (
          <p>
            <span className="font-semibold">Next drawing:</span> {shortDay(next.day)} at {clock(next.drawing)}
          </p>
        )}
        {names}
      </>
    );
  } else if (status === "not_here")
    body = (
      <>
        <Card>
          <h2 className={h2}>Marked as not here</h2>
          <p className="mt-1 text-sm">{stillIn}</p>
          {undo}
        </Card>
        {isToday && another(nKits)}
        {names}
      </>
    );
  else if (status === "late") {
    title = `${first}'s time is up`;
    sub = `They had until ${clockAt(d.until!)}`;
    body = (
      <>
        <Card>
          <p className="font-semibold">Their kit is back in the drawing</p>
          <p className="mt-1 text-sm">{nKits}</p>
        </Card>
        {isToday && another(undefined, true)}
        {now.getTime() < new Date(d.until!).getTime() + GRACE_MS && here("They just got here: mark as won", `${OUTLINE} w-full`)}
        <p className="text-sm">{moreDays ? `${first} is in tomorrow's drawing with the same entries. Their prize page says so too.` : "That was the last day of drawings."}</p>
      </>
    );
  } else if (d.until)
    body = (
      <>
        <Card>
          <p className="text-3xl font-semibold tabular-nums">{minutesLeft(d.until, now)}</p>
          <p>They have until {clockAt(d.until)} to reach the booth.</p>
          <p className="mt-2 text-sm text-muted">
            {d.email_failed ? "We couldn't email them, but their prize page shows it." : d.emailed ? "We emailed them, and their prize page shows it too." : "We're emailing them now. Their prize page shows it too."}
          </p>
        </Card>
        {facts}
        {here("They're here: mark as won")}
        {another(`${first} still has until ${clockAt(d.until)}, and we'll save them a kit.`)}
        <p className="text-sm">
          If {first} doesn&apos;t make it by {clockAt(d.until)}, their kit goes back to the drawing.
        </p>
      </>
    );
  else
    body = (
      <>
        {facts}
        {here("They're here: mark as won")}
        <button type="button" aria-disabled={busy ? true : undefined} onClick={() => void decide("not_here")} className={`${OUTLINE} w-full`}>
          {busy === "not_here" ? "Saving…" : "Not here"}
        </button>
        <p className="text-sm text-muted">Not here takes you back to pick the kind and spin again. {stillIn}</p>
      </>
    );

  return (
    <div className="mx-auto w-full max-w-2xl lg:mx-0">
      <Link href="/admin/booth" className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground">
        ← Booth
      </Link>
      <h1 className="break-words text-3xl font-medium leading-tight tracking-tight">{title}</h1>
      <p className="mt-1 break-words text-muted">{sub}</p>
      <div className="mt-4 space-y-4">
        {stale && <p className="text-sm font-semibold">You&apos;re offline. This may be out of date.</p>}
        {error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        {body}
      </div>
    </div>
  );
}

/** Everyone drawn that day, newest first; today's open their own page, where a mistake can be undone. */
export function NamesToday({ draws, now, current, title }: { draws: Draw[]; now: Date; current?: string; title: string }) {
  return (
    <section>
      <h2 className={h2}>{title}</h2>
      <ul className={`mt-2 ${BOX} text-sm`}>
        {draws.map((d) => {
          const inner = (
            <>
              <span className="min-w-0 break-words font-semibold">{d.name}</span>
              <span className="shrink-0">{drawWords(d, now)}</span>
            </>
          );
          const row = "flex min-h-12 items-center justify-between gap-3 px-4 py-2";
          return (
            <li key={d.id}>
              {d.id === current ? (
                <p className={row}>{inner}</p>
              ) : (
                <Link href={`${DRAWING}/${d.id}`} className={`${row} hover:bg-brand-soft`}>
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
