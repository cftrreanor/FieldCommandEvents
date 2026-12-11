"use client";

// The client pieces of a published conference or meetings event's page (spec 2026-12-10 setup shared fixes, section 2
// as round 3 overrides it): the Today card, the QR code made only when opened, and the published note.
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import type { TodayCard, TodaySlot } from "@/lib/today-card";

const FILLED = "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover";
const OUTLINE =
  "inline-flex min-h-11 items-center justify-center rounded-md border-[1.5px] border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";
const CARD_TITLE = "text-lg leading-tight font-semibold";

const onConnectionChange = (fn: () => void) => {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
};

/** R12: time and who on line 1, how they meet on line 2. */
function SlotLines({ s, dim = false }: { s: TodaySlot; dim?: boolean }) {
  return (
    <>
      <span className={`block ${dim ? "text-muted" : ""}`}>
        {s.time} · {s.who}
      </span>
      {s.how && <span className="block text-sm font-normal text-muted">{s.how}</span>}
    </>
  );
}

/** What changed, for the live region: Now, else Next, else the count (spec section 8: only a change is announced). */
const said = (c: TodayCard) => (c.now ? `Now: ${c.now.time} · ${c.now.who}${c.now.mark ? ` · ${c.now.mark}` : ""}` : c.next ? `Next: ${c.next.time} · ${c.next.who}` : c.count);

/**
 * The Today card: re-reads every 30 seconds (AutoRefresh), says it updates on its own and in which time zone, and
 * when offline, what time it last read (round 3 polish). Only a change is announced.
 */
export function TodayCardView({ card, zone, readAt, timeZone, meetingsHref }: { card: TodayCard; zone: string; readAt: string; timeZone: string; meetingsHref: string }) {
  const online = useSyncExternalStore(onConnectionChange, () => navigator.onLine, () => true);
  const summary = said(card);
  const [last, setLast] = useState(summary);
  const [announce, setAnnounce] = useState("");
  if (summary !== last) {
    setLast(summary);
    setAnnounce(summary);
  }
  const readTime = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(readAt));
  return (
    // The event page's one way into the day while it shows: the tab bar and rail step aside (data-today-card, globals.css).
    <section data-today-card aria-labelledby="today-heading" className="rounded-lg border-2 border-brand bg-surface px-4 py-3 shadow-card sm:p-6">
      <AutoRefresh seconds={30} />
      <h2 id="today-heading" className={CARD_TITLE}>
        Today
      </h2>
      {online ? (
        <p className="mt-1 text-xs text-muted">
          <span aria-hidden className="mr-1.5 inline-block size-2 rounded-full bg-success align-middle" />
          Updates on its own · {zone}
        </p>
      ) : (
        <p className="mt-1 text-xs text-warning">
          <span aria-hidden>◆ </span>
          Offline · Showing what was true at {readTime} · {zone}
        </p>
      )}
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
      {(card.now || card.next) && (
        <dl className="mt-2 space-y-2">
          {card.now && (
            <div className="flex gap-2">
              <dt className="w-12 shrink-0 font-semibold">Now</dt>
              <dd className="min-w-0 font-semibold tabular-nums">
                {/* R13: the Now line dims once marked; the mark is a status in words, not a button. */}
                <SlotLines s={card.now} dim={Boolean(card.now.mark)} />
                {card.now.mark && (
                  <span className={`block text-sm font-semibold ${card.now.mark === "Met" ? "text-success" : "text-muted"}`}>
                    {card.now.mark === "Met" ? "✓ Met" : "No-show"}
                  </span>
                )}
              </dd>
            </div>
          )}
          {card.next && (
            <div className="flex gap-2 text-sm">
              <dt className="w-12 shrink-0 font-medium text-muted">Next</dt>
              <dd className="min-w-0 tabular-nums">
                <SlotLines s={card.next} />
              </dd>
            </div>
          )}
        </dl>
      )}
      <p className="mt-2 text-sm text-muted tabular-nums">{card.count}</p>
      {card.main === "see" ? (
        <Link href={meetingsHref} className={`${OUTLINE} mt-3 w-full sm:mt-4 sm:w-auto`}>
          See today&apos;s meetings
        </Link>
      ) : card.main === "unmarked" ? (
        // Owner S9: with every meeting past, ask in plain words whether they came (the same page as Run).
        <>
          <p className="mt-2 font-semibold">{card.ask}</p>
          <Link href={meetingsHref} className={`${FILLED} mt-2 w-full sm:w-auto`}>
            Log who came
          </Link>
        </>
      ) : (
        <>
          {/* R3: nobody booked today, so sharing is the job: Copy is filled and Run is an outline. */}
          <Link href={meetingsHref} className={`${card.main === "quiet" ? OUTLINE : FILLED} mt-3 w-full sm:mt-4 sm:w-auto`}>
            Run today&apos;s meetings
          </Link>
          <p className="mt-1 text-sm text-muted">Mark each one met or a no-show</p>
        </>
      )}
    </section>
  );
}

/** "QR code": the image is made only when it's opened (finding 17), with Download QR code as today. */
export function BookingQr({ url, slug }: { url: string; slug: string }) {
  const [qr, setQr] = useState<{ svg: string; png: string } | null>(null);
  const make = async () => {
    if (qr) return;
    const QRCode = (await import("qrcode")).default;
    const [svg, png] = await Promise.all([QRCode.toString(url, { type: "svg", margin: 1, width: 160 }), QRCode.toDataURL(url, { margin: 2, width: 1024 })]);
    setQr({ svg, png });
  };
  return (
    <details className="group" onToggle={(e) => e.currentTarget.open && void make()}>
      <summary className={`${OUTLINE} w-full cursor-pointer list-none sm:w-auto`}>QR code</summary>
      {qr && (
        <div className="mt-2 flex flex-col items-start gap-2">
          <div className="rounded-lg border border-border bg-white p-2" aria-label="QR code for the booking link" role="img" dangerouslySetInnerHTML={{ __html: qr.svg }} />
          <a href={qr.png} download={`${slug}-booking-qr.png`} className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4 dark:text-foreground">
            Download QR code
          </a>
        </div>
      )}
    </details>
  );
}

/**
 * Right after publishing: one note, added after the page loads so it's announced, then ?published=1 comes off the
 * address so a reload doesn't bring it back (finding 16). Rendered on every visit, so the Today card's refresh (which no
 * longer sees ?published=1) keeps the note until the page is left. R14: green. L50: nothing about email.
 */
export function PublishedArrival({ arrival, bookers }: { arrival: boolean; bookers: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!arrival) return;
    const t = setTimeout(() => setShown(true), 0);
    const url = new URL(window.location.href);
    if (url.searchParams.has("published")) {
      url.searchParams.delete("published");
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
    return () => clearTimeout(t);
    // Only on arrival: a later refresh passes arrival false and the note stays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!shown) return null;
  return (
    <div role="status" className="rounded-lg border border-success/40 bg-success-soft px-4 py-3 text-sm">
      <p className="font-semibold">
        <span aria-hidden className="text-success">
          ✓{" "}
        </span>
        Published · {bookers} can book now
      </p>
      <p>Share your link when you&apos;re ready</p>
    </div>
  );
}
