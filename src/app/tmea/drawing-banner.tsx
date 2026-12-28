"use client";

// The offer page's booth strip while there are Event Day Kit drawings to come: the next one, how to win it, and the
// wheel. The page is built once a minute at most and can be older than that, so the time comes from the visitor's clock.
// Everything else on these days (no booth number, drawing off, none left) shows `fallback`, the plain booth line.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { aboutWords, boothWords, centralNow, clock, minutesToDrawing, nextDrawing, whenDay, type BoothPage } from "@/lib/booth";
import { LINK, PinIcon } from "./parts";
import { SPIN } from "./spin/parts";

export function DrawingBanner({ page, width, preview, fallback }: { page: BoothPage; width: string; preview?: boolean; fallback: ReactNode }) {
  const [now, setNow] = useState(() => new Date(page.now));
  useEffect(() => {
    if (preview) return;
    const tick = () => setNow(new Date());
    const first = setTimeout(tick);
    const t = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [preview]);

  const today = centralNow(now).date;
  const next = page.booth && page.drawing_on && page.days.some((d) => d.day === today) ? nextDrawing(page.days, now) : null;
  if (!next) return fallback;
  const isToday = next.day === today;
  return (
    <div className="border-b border-border bg-brand-soft">
      <div className={`mx-auto ${width} flex items-start gap-2 px-4 py-3 sm:px-6`}>
        <PinIcon className="mt-0.5 size-5 text-brand dark:text-foreground" />
        <div>
          <p className="font-semibold">
            {isToday ? "Event Day Kit drawing today" : `Next drawing ${whenDay(today, next.day)}`} at {clock(next.drawing)} at {boothWords(page.booth)}
          </p>
          <p className="text-sm">
            Must be present to win · {isToday ? `Starts in about ${aboutWords(minutesToDrawing(next, now))}` : "Entries carry over"}
          </p>
          <Link href={SPIN} className={`${LINK} inline-flex min-h-11 items-center`}>
            Spin and enter
          </Link>
        </div>
      </div>
    </div>
  );
}
