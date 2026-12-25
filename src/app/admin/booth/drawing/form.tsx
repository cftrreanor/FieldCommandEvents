"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ChoiceRows, OUTLINE } from "@/components/setup-parts";
import { Button, Card } from "@/components/ui";
import { centralNow, clock, entryWords, firstName, nextDrawing, shortDay, type BoothDay } from "@/lib/booth";
import type { BoothFloor, DrawKind } from "@/lib/booth-floor";
import { armDrawing, drawName } from "../floor-actions";
import { LaptopNote, waitingFor, WaitingRows } from "../notes";
import { BoothRow } from "../row";
import { BOX } from "../ui";
import { useFloor } from "../use-floor";

const kits = (n: number) => `${n} ${n === 1 ? "kit" : "kits"} left`;

export function DrawingForm({ campaign, on, days, start }: { campaign: string; on: boolean; days: BoothDay[]; start: BoothFloor }) {
  const router = useRouter();
  const { floor, now, stale, refresh } = useFloor(start);
  const [kind, setKind] = useState<DrawKind | null>(start.armed);
  const [told, setTold] = useState<"yes" | "no" | "saving">(start.armed ? "yes" : "saving");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // This draw's id: the same one until a name comes back, so tapping again never draws a second name.
  const id = useRef<string | null>(null);
  const picks = useRef(0);
  const { date, time } = centralNow(now);
  const today = days.find((d) => d.day === date);
  const next = nextDrawing(days, now);
  const open = Boolean(on && today && time >= today.opens);
  const held = waitingFor(floor, now).filter((d) => d.day === date);
  const drawnToday = floor.draws.filter((d) => d.day === date).length;

  const pick = async (k: DrawKind) => {
    const n = ++picks.current;
    setKind(k);
    setError(null);
    setTold("saving");
    const res = await armDrawing(campaign, k).catch(() => ({ error: "offline" }));
    if (n === picks.current) setTold(res.error ? "no" : "yes");
  };
  const spin = async () => {
    if (busy) return;
    if (!kind) return setError("Pick a kind of winner first.");
    setBusy(true);
    setError(null);
    id.current ??= crypto.randomUUID();
    const res = await drawName(campaign, id.current, kind).catch(() => null);
    if (res && !res.error) {
      router.push(`/admin/booth/drawing/${id.current}`);
      return;
    }
    setBusy(false);
    setError(res?.error ?? "We lost the connection. Tap Spin again: it won't draw a second name.");
    void refresh();
  };

  if (!open)
    return (
      <div className="mt-4 space-y-4">
        <p>
          {!on
            ? "The daily drawing is off. Turn it on under Hours and drawing times."
            : today
              ? `You can draw once the booth opens at ${clock(today.opens)}.`
              : next
                ? `The next drawing is ${shortDay(next.day)} at ${clock(next.drawing)}.`
                : "The drawings are done."}
        </p>
        <Link href="/admin/booth/hours" className={`${OUTLINE} w-full`}>
          Hours and drawing times
        </Link>
        <div className={BOX}>
          <BoothRow href="/admin/booth/drawing/names" title="Names drawn" sub={floor.draws.length ? `${floor.draws.length} so far` : "None yet"} />
        </div>
      </div>
    );
  return (
    <>
      <div className="mt-4 space-y-4">
        <LaptopNote floor={floor} now={now} days={days} drawing />
        {stale && <p className="text-sm font-semibold">You&apos;re offline. These numbers may be out of date.</p>}
        <WaitingRows floor={floor} now={now} title="Waiting for" />
        <Card>
          <p className="text-3xl font-semibold tabular-nums">
            {floor.people} {floor.people === 1 ? "person" : "people"}
          </p>
          <p>{entryWords(floor.entries)}</p>
          <p className="mt-2 text-sm font-semibold">
            {kits(floor.kits_left)}
            {held.length > 0 && `, plus ${held.length} held for ${held.length === 1 ? firstName(held[0].name) : "people on the way"}`}
          </p>
          <p className="mt-2 text-sm text-muted">Students, past winners, and anyone already drawn today are left out.</p>
        </Card>
        <ChoiceRows
          name="kind"
          legend={drawnToday ? "Draw another winner" : "What kind of winner?"}
          items={[
            { value: "now" as DrawKind, label: "Immediate winner", sub: "For a big crowd. They must be at the booth now." },
            { value: "timed" as DrawKind, label: "Timed winner", sub: "For a small crowd. They get 10 minutes to reach the booth, and we email them." },
          ]}
          value={kind}
          onChange={(k) => void pick(k)}
        />
        <p aria-live="polite" className="text-sm">
          {!kind ? (
            "Picking one doesn't draw a name. Spin does."
          ) : told === "no" ? (
            "We couldn't change the booth screen. You can still spin."
          ) : (
            <>
              <span className="font-semibold">The booth screen now says: {kind === "timed" ? "You get 10 minutes to get here." : "Be here now to win."}</span> No name shows until you tap Spin.
            </>
          )}
        </p>
        <div className={BOX}>
          <BoothRow href="/admin/booth/drawing/names" title="Names drawn" sub={drawnToday ? `${drawnToday} today` : "None today"} />
        </div>
      </div>
      <div className="sticky bottom-0 z-10 mt-6 -mx-4 border-t-2 border-border bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div aria-live="polite">{error && <p className="mb-2 text-sm font-semibold text-danger">{error}</p>}</div>
        <Button type="button" className="w-full text-base" aria-disabled={busy || undefined} onClick={() => void spin()}>
          {busy ? "Drawing a name…" : "Spin"}
        </Button>
      </div>
    </>
  );
}
