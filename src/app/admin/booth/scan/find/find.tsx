"use client";

import { useEffect, useRef, useState } from "react";
import { Field, Input } from "@/components/ui";
import { centralNow, clockAt, shortDay } from "@/lib/booth";
import type { Found, SpinCard } from "@/lib/booth-floor";
import { findPeople } from "../../floor-actions";
import { BoothRow } from "../../row";
import { BOX } from "../../ui";

const where = (c: SpinCard) => {
  if (c.status === "good") return `${c.prize}, not picked up`;
  if (c.status === "late") return `${c.prize}, went back on the wheel ${shortDay(c.day)}`;
  const { date } = centralNow(new Date(c.picked_up_at!));
  return `${c.prize}, picked up ${date === centralNow(new Date()).date ? "" : `${shortDay(date)} `}at ${clockAt(c.picked_up_at!)}`;
};

/** People by part of their name or email, as it's typed. */
export function FindPeople({ campaign }: { campaign: string }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; people: Found[]; error?: string } | null>(null);
  const [round, setRound] = useState(0);
  const newest = useRef(0);
  const ask = q.trim();
  useEffect(() => {
    if (ask.length < 2) return;
    const n = ++newest.current;
    const t = setTimeout(async () => {
      const res = await findPeople(campaign, ask).catch(() => ({ error: "We couldn't look. Check your connection." }));
      // Only the newest answer counts.
      if (n === newest.current) setFound({ q: ask, people: "people" in res ? res.people : [], error: "error" in res ? res.error : undefined });
    }, 300);
    return () => clearTimeout(t);
  }, [ask, campaign, round]);
  const shown = ask.length < 2 ? null : found;
  return (
    <div className="mt-4 space-y-4">
      <Field label="Name or email">
        <Input value={q} onChange={(e) => setQ(e.target.value)} type="search" autoComplete="off" autoCorrect="off" spellCheck={false} autoFocus enterKeyHint="search" maxLength={100} />
      </Field>
      <div role="status">
        {shown?.error ? (
          <p className="text-sm font-semibold text-danger">
            {shown.error}{" "}
            <button type="button" onClick={() => setRound(round + 1)} className="min-h-11 underline underline-offset-4">
              Try again
            </button>
          </p>
        ) : shown && !shown.people.length ? (
          <p>Nobody by &quot;{shown.q}&quot; has spun with a name or email like that.</p>
        ) : null}
      </div>
      {shown && shown.people.length > 0 && (
        <div className={BOX}>
          {shown.people.map((p) =>
            p.card ? (
              <BoothRow
                key={p.id}
                href={`/admin/booth/scan/${p.card.code}`}
                title={p.name}
                sub={
                  <>
                    {p.school}
                    <br />
                    {where(p.card)}
                  </>
                }
              />
            ) : (
              <div key={p.id} className="px-4 py-3 text-sm">
                <p className="text-base font-semibold">{p.name}</p>
                <p className="text-muted">
                  {p.school}
                  <br />
                  No prize. The wheel was empty when they spun
                </p>
              </div>
            ),
          )}
        </div>
      )}
      {shown?.people.length === 20 && <p className="text-sm text-muted">These are the first 20. Type more of the name.</p>}
    </div>
  );
}
