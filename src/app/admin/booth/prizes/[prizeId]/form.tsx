"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { confirmDialog } from "@/components/confirm-dialog";
import { Segments, Stepper } from "@/components/setup-parts";
import { Field, Input } from "@/components/ui";
import { aPrize, shortDay, type AdminPrize } from "@/lib/booth";
import { removePrize, savePrize } from "../../actions";
import { SaveBar, useUnsaved } from "../../save-bar";
import { BOX, h2 } from "../../ui";

const AUDIENCES = [
  { value: "adults", label: "Adults" },
  { value: "students", label: "Students" },
  { value: "both", label: "Both" },
];

export function PrizeForm({ campaign, prize, days }: { campaign: string; prize: AdminPrize | null; days: string[] }) {
  const router = useRouter();
  const [name, setName] = useState(prize?.name ?? "");
  const [audience, setAudience] = useState<string | null>(prize?.audience ?? null);
  const had = Object.fromEntries(days.map((d) => [d, prize?.days[d]?.amount ?? 0]));
  const [amounts, setAmounts] = useState<Record<string, number | null>>(had);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const typed = name.replace(/\s+/g, " ").trim();
  const changed = typed !== (prize?.name ?? "") || audience !== (prize?.audience ?? null) || days.some((d) => amounts[d] !== had[d]);
  const leave = useUnsaved(changed);

  const save = () => {
    const problem =
      typed.length < 2 || typed.length > 24
        ? "Keep the prize name to 2 to 24 characters, so it fits on the wheel"
        : !audience
          ? "Pick who can win it"
          : days.some((d) => amounts[d] === null)
            ? "Enter how many for each day"
            : null;
    setError(problem);
    if (problem) return;
    start(async () => {
      try {
        // Only the days that changed, so a tap on the Prizes page meanwhile isn't undone.
        const res = await savePrize(campaign, prize?.id ?? null, { name: typed, audience: audience!, amounts: Object.fromEntries(days.filter((d) => amounts[d] !== had[d]).map((d) => [d, amounts[d]!])) });
        if (res.error) return setError(res.error);
        leave();
        router.push("/admin/booth/prizes");
      } catch {
        setError("We couldn't save that. Check your connection, then try again.");
      }
    });
  };
  const remove = async () => {
    const ok = await confirmDialog({
      title: `Remove ${prize!.name}?`,
      message: "It comes off the wheel now. Anyone who already won one keeps it.",
      confirmLabel: "Remove prize",
      cancelLabel: "Keep it",
      danger: true,
    });
    if (!ok) return;
    start(async () => {
      try {
        const res = await removePrize(prize!.id);
        if (res.error) return setError(res.error);
        leave();
        router.push("/admin/booth/prizes");
      } catch {
        setError("We couldn't remove it. Check your connection, then try again.");
      }
    });
  };

  return (
    <>
      <div className="mt-4 space-y-6">
        <div>
          <Field label="Prize name">
            <Input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
          </Field>
          <p className="mt-2 text-sm">{typed ? `Visitors see: You won ${aPrize(typed)}` : "Name one of them, like Tote bag"}</p>
        </div>
        <div>
          <Segments label="Who can win it" items={AUDIENCES} value={audience} onChange={setAudience} />
          <p className="mt-2 text-sm">Pick Both to put it on both wheels. They share one supply.</p>
        </div>
        <section>
          <h2 className={h2}>How many each day</h2>
          <ul className={`mt-2 ${BOX}`}>
            {days.map((d) => {
              const now = prize?.days[d];
              return (
                <li key={d} className="flex items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{shortDay(d)}</span>
                    {now && now.won > 0 && (
                      <span className="block text-sm text-muted">
                        {now.won} won, {now.left} left{now.back > 0 ? `, with ${now.back} from the day before` : ""}
                      </span>
                    )}
                  </span>
                  <Stepper label={shortDay(d)} srLabel noun={`for ${shortDay(d)}`} value={amounts[d]} min={0} max={999} onChange={(n) => setAmounts({ ...amounts, [d]: n })} />
                </li>
              );
            })}
          </ul>
        </section>
        {prize && (
          <button type="button" onClick={() => void remove()} disabled={busy} className="min-h-11 text-sm font-semibold text-danger underline underline-offset-4">
            Remove this prize
          </button>
        )}
      </div>
      <SaveBar busy={busy} error={error} onSave={save} />
    </>
  );
}
