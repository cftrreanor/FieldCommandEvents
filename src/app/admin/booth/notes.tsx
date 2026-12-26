"use client";

import type { ReactNode } from "react";
import { boothMoment, clockAt, type BoothDay } from "@/lib/booth";
import { drawStatus, lastOnline, laptopOffline, minutesLeft, type BoothFloor, type Draw } from "@/lib/booth-floor";
import { BoothRow } from "./row";
import { BOX, h2 } from "./ui";

export const Warn = ({ children }: { children: ReactNode }) => <div className="rounded-lg bg-warning-soft px-4 py-3 text-sm ring-1 ring-warning/30">{children}</div>;

/** The booth laptop hasn't checked in for a while, or still has people to send. `drawing`: on the drawing's own page. */
export function LaptopNote({ floor, now, days, drawing = false }: { floor: BoothFloor; now: Date; days: BoothDay[]; drawing?: boolean }) {
  if (laptopOffline(floor, now, boothMoment(days, now).state === "open")) {
    const at = lastOnline(floor.laptop!.last_seen_at, now);
    return (
      <Warn>
        <p className="font-semibold">The booth laptop is offline</p>
        <p>
          It was last online at {at}. {drawing ? "Anyone who spun on it since then isn't in this drawing yet. Get it back online before you spin." : "Check its Wi-Fi."}
        </p>
      </Warn>
    );
  }
  const n = floor.laptop?.waiting ?? 0;
  if (drawing && n > 0)
    return (
      <Warn>
        <p className="font-semibold">
          {n} {n === 1 ? "person is" : "people are"} still being sent from the laptop
        </p>
        <p>They aren&apos;t in this drawing yet. Give it a moment before you spin.</p>
      </Warn>
    );
  return null;
}

/** Everyone drawn who still has an answer to give: a timed winner on the way, or someone we're asking for now. */
export const waitingFor = (floor: BoothFloor, now: Date): Draw[] => floor.draws.filter((d) => drawStatus(d, now) === "waiting" && (d.until !== null || now.getTime() - new Date(d.drawn_at).getTime() < 12 * 3_600_000));

export function WaitingRows({ floor, now, title }: { floor: BoothFloor; now: Date; title?: string }) {
  const rows = waitingFor(floor, now);
  if (!rows.length) return null;
  const list = (
    <div className={title ? `mt-2 ${BOX}` : BOX}>
      {rows.map((d) => (
        <BoothRow
          key={d.id}
          href={`/admin/booth/drawing/${d.id}`}
          title={title ? d.name : d.until ? `Waiting for ${d.name}` : `Is ${d.name} here?`}
          sub={d.until ? `${minutesLeft(d.until, now)}, until ${clockAt(d.until)}` : "Drawn just now. Say if they're here"}
        />
      ))}
    </div>
  );
  return title ? (
    <section>
      <h2 className={h2}>{title}</h2>
      {list}
    </section>
  ) : (
    list
  );
}
