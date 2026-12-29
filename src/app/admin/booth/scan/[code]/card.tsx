"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FILLED, LINK, OUTLINE } from "@/components/setup-parts";
import { centralNow, clock, clockAt, codeWords, itThem, shortDay } from "@/lib/booth";
import type { SpinCard } from "@/lib/booth-floor";
import { pickUp } from "../../run-booth";

export function ClaimCard({ start, closes }: { start: SpinCard; closes: string | null }) {
  const router = useRouter();
  const [card, setCard] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // When a tap's answer was lost: the next answer says "used" if that tap did save.
  const lost = useRef(0);
  const good = card.status === "good";
  const used = card.status === "used";
  const picked = card.picked_up_at;
  const day = picked && centralNow(new Date(picked)).date;

  const mark = async (undo: boolean) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const tapped = Date.now();
    const res = await pickUp(card.spin, undo).catch(() => {
      lost.current ||= tapped;
      return { error: "We lost the connection, so this may not have saved. Tap again to be sure." };
    });
    if ("error" in res) {
      setBusy(false);
      return setError(res.error);
    }
    // Compared by our server's clock, so the phone's own time doesn't matter.
    const mine = lost.current > 0 && res.card.picked_up_at && new Date(res.now).getTime() - new Date(res.card.picked_up_at).getTime() <= Date.now() - lost.current + 2000;
    if (!undo && (res.done || mine)) return router.replace(`/admin/booth/scan?handed=${card.code}`);
    // Someone else marked it first, or it was undone: say how it stands now.
    setBusy(false);
    setCard(res.card);
  };

  return (
    <div className="mx-auto w-full max-w-2xl lg:mx-0">
      <Link href="/admin/booth/scan" className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground">
        ← Scan a claim code
      </Link>
      <h1 className="text-3xl font-medium leading-tight tracking-tight">{good ? "Good code" : used ? "Already picked up" : "This prize went back on the wheel"}</h1>
      <div className="mt-4 space-y-4">
        <div role="status" className={`overflow-hidden rounded-lg border ${good ? "border-success" : "border-danger"}`}>
          <p className={`px-4 py-4 text-xl font-semibold ${good ? "bg-success-soft text-foreground" : "bg-danger text-danger-foreground"}`}>
            {good ? "✓ Hand over this prize" : used ? "✕ Don't hand out another" : `✕ Don't hand ${itThem(card.prize)} out`}
          </p>
          <div className="bg-surface p-4">
            <p className={`break-words ${good ? "text-3xl font-semibold leading-tight" : "text-lg text-muted"}`}>
              {card.prize}
              {used && `, picked up ${day === card.day ? "" : `${shortDay(day!)} `}at ${clockAt(picked!)}`}
              {card.status === "late" && `, held until ${closes ? `${clock(closes)} ` : "closing "}${shortDay(card.day)}`}
            </p>
            <p className="mt-3 break-words font-semibold">{card.name}</p>
            <p className="break-words">{card.school}</p>
            <p className="mt-2 font-mono text-sm">{codeWords(card.code)}</p>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        {good ? (
          <>
            <button type="button" aria-disabled={busy || undefined} onClick={() => void mark(false)} className={`${FILLED} w-full text-base`}>
              {busy ? "Saving…" : "Mark as picked up"}
            </button>
            <Link href="/admin/booth/scan" className={`${OUTLINE} w-full`}>
              Cancel
            </Link>
          </>
        ) : (
          <>
            {card.status === "late" && <p>They can spin again on any day they haven&apos;t yet.</p>}
            <Link href="/admin/booth/scan" className={`${OUTLINE} w-full`}>
              Scan another code
            </Link>
            {used && (
              <button type="button" aria-disabled={busy || undefined} onClick={() => void mark(true)} className={`${LINK} min-h-11 text-sm`}>
                {busy ? "Saving…" : "That was a mistake: mark as not picked up"}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
