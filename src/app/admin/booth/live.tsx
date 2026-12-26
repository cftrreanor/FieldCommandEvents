"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { FILLED } from "@/components/setup-parts";
import { centralNow, clock, nextDrawing, shortDay, type BoothDay } from "@/lib/booth";
import type { BoothFloor } from "@/lib/booth-floor";
import { LaptopNote, waitingFor, WaitingRows } from "./notes";
import { BoothRow } from "./row";
import { BOX } from "./ui";
import { useFloor } from "./use-floor";

/** The part of the Booth page that changes by the minute: who we're waiting for, the laptop, and the drawing. */
export function BoothLive({ start, days, drawingOn, counts, prizes }: { start: BoothFloor; days: BoothDay[]; drawingOn: boolean; counts: ReactNode; prizes: ReactNode }) {
  const { floor, now } = useFloor(start);
  const n = waitingFor(floor, now).filter((d) => d.until).length;
  const next = nextDrawing(days, now);
  const today = centralNow(now).date;
  return (
    <>
      <WaitingRows floor={floor} now={now} />
      <LaptopNote floor={floor} now={now} days={days} />
      {counts}
      <Link href="/admin/booth/scan" className={`${FILLED} w-full text-base`}>
        Scan a claim code
      </Link>
      <div className={BOX}>
        {prizes}
        <BoothRow
          href="/admin/booth/drawing"
          title="Drawing"
          sub={
            n
              ? `${n} ${n === 1 ? "winner" : "winners"} on the way`
              : !drawingOn
                ? "Off"
                : `${next ? `${next.day === today ? "" : `${shortDay(next.day)}, `}${clock(next.drawing)}` : "No more times set"} · ${floor.people} ${floor.people === 1 ? "person" : "people"} in it`
          }
        />
      </div>
    </>
  );
}
