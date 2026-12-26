"use client";

// The drawing on a visitor's prize page: their entries, a call to book for more, the drawings for their calendar, and
// the window that opens 15 minutes before a drawing.
import { useState } from "react";
import { SetupDrawer } from "@/components/setup-drawer";
import { OUTLINE } from "@/components/setup-parts";
import { Button, Card } from "@/components/ui";
import { boothWords, CALL_ENTRIES, callWhen, clock, drawingEvents, entryWords, minutesToDrawing, mostEntries, nextDrawing, REMIND_MINUTES, whenDay, aboutWords, type BoothPage, type PrizePage } from "@/lib/booth";
import { googleCalendarUrl } from "@/lib/ics";
import { h2, KitCard } from "../../spin/parts";
import { readReminded, saveReminded } from "../../spin/store";

export function Drawing({ token, p, page, now, today }: { token: string | null; p: PrizePage; page: BoothPage; now: Date; today: string }) {
  if (!page.drawing_on) return null;
  const next = nextDrawing(page.days, now);
  // Drawn today and not at the booth in time: they're out until tomorrow, so nothing calls them back today.
  const out = p.draw?.day === today;
  const [soonest] = drawingEvents(page, now);
  return (
    <>
      <KitCard entries={p.entries} most={mostEntries({ calls: page.calls || Boolean(p.call_at) })} days={page.days} booth={page.booth} at={now} today={today} />
      {next && (page.calls || p.call_at) && <MoreEntries token={token} callAt={p.call_at ?? null} />}
      {next && soonest && (
        <Card>
          <h2 className={h2}>Don&apos;t miss a drawing</h2>
          <p className="mt-1 text-sm">Add the drawings to your calendar</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href={googleCalendarUrl(soonest)} target="_blank" rel="noreferrer" className={OUTLINE}>
              Google<span className="sr-only"> (opens in a new tab)</span>
            </a>
            <a href="/tmea/drawings.ics" className={OUTLINE}>
              Apple / Outlook
            </a>
          </div>
          {!next.last && <p className="mt-2 text-sm text-muted">Google adds just the next drawing. Apple and Outlook add all that are left.</p>}
        </Card>
      )}
      {next?.day === today && !out && <Soon key={next.day} token={token} p={p} page={page} drawing={next} minutes={minutesToDrawing(next, now)} today={today} />}
    </>
  );
}

/** A call to book for more entries, or when theirs is. The token goes in the form, so it's never in an address. */
function MoreEntries({ token, callAt }: { token: string | null; callAt: string | null }) {
  const words = (sub: string) => (
    <span className="flex-1">
      <span className="block text-base font-semibold">Book a 15-minute call</span>
      <span className="block text-muted">{sub}</span>
    </span>
  );
  const row = "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-sm";
  return (
    <section>
      <h2 className={h2}>Earn more entries</h2>
      <div className="mt-2 overflow-hidden rounded-lg border border-border bg-surface">
        {callAt ? (
          <p className={row}>
            {words(`Booked for ${callWhen(callAt).replace(/ (?=[AP]M$)/, "\u00a0")}`)}
            <span className="font-semibold text-success">✓ +{CALL_ENTRIES} added</span>
          </p>
        ) : (
          <form method="post" action="/api/booth-call">
            {token && <input type="hidden" name="token" value={token} />}
            <button type={token ? "submit" : "button"} className={`${row} hover:bg-background`}>
              {words("Pick a time that works for you")}
              <span className="rounded-full bg-brand-soft px-3 py-0.5 text-xs font-semibold ring-1 ring-brand/25">
                +{CALL_ENTRIES}
                <span className="sr-only"> entries</span>
              </span>
              <span aria-hidden className="text-xl text-muted">
                ›
              </span>
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

/** Opens by itself 15 minutes before today's drawing while their page is open, once a day on this phone. */
function Soon({ token, p, page, drawing, minutes, today }: { token: string | null; p: PrizePage; page: BoothPage; drawing: { day: string; drawing: string }; minutes: number; today: string }) {
  const [closed, setClosed] = useState(false);
  const due = minutes > 0 && minutes <= REMIND_MINUTES;
  const open = due && !closed && (!token || readReminded(page.key) !== today);
  const close = () => {
    setClosed(true);
    if (token) saveReminded(page.key, today);
  };
  const later = page.days.find((d) => d.day > today);
  return (
    <SetupDrawer
      open={open}
      title={`The Event Day Kit drawing starts in ${aboutWords(minutes)}`}
      onClose={close}
      shape="center"
      showClose
      guard={false}
      foot={
        <div className="flex gap-3">
          <Button type="button" variant="secondary" className="flex-1" onClick={close}>
            Not today
          </Button>
          <Button type="button" className="flex-1" onClick={close}>
            I&apos;m on my way
          </Button>
        </div>
      }
    >
      <p className="text-lg font-semibold">
        {clock(drawing.drawing)} at {boothWords(page.booth)}
      </p>
      <p className="mt-3">You have {entryWords(p.entries)}. You must be present to win.</p>
      {later && <p className="mt-3 text-sm text-muted">Not here today? Your entries carry to {whenDay(today, later.day)}&apos;s drawing.</p>}
    </SetupDrawer>
  );
}
