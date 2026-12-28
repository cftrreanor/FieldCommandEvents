"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { TimeField } from "@/components/time-field";
import { toast } from "@/components/toaster";
import { Card, Field, Input } from "@/components/ui";
import { shortDay, type AdminBooth } from "@/lib/booth";
import { saveHours } from "../actions";
import { SaveBar, useUnsaved } from "../save-bar";
import { BoothRow } from "../row";
import { BOX, h2 } from "../ui";

export function HoursForm({ campaign, booth, drawingOn, days }: { campaign: string; booth: string; drawingOn: boolean; days: AdminBooth["days"] }) {
  const router = useRouter();
  const start = { on: drawingOn, booth, days: days.map((d) => ({ day: d.day, opens: d.opens ?? "", closes: d.closes ?? "", drawing: d.drawing ?? "" })) };
  const [v, setV] = useState(start);
  const [error, setError] = useState<string | null>(null);
  const [busy, go] = useTransition();
  const leave = useUnsaved(JSON.stringify(v) !== JSON.stringify(start));
  const set = (day: string, patch: Partial<(typeof start.days)[number]>) => setV((o) => ({ ...o, days: o.days.map((d) => (d.day === day ? { ...d, ...patch } : d)) }));

  const save = () => {
    const used = v.days.filter((d) => d.opens || d.closes || d.drawing);
    const problem = used
      .map((d) =>
        !d.opens || !d.closes || !d.drawing
          ? `Fill in every time for ${shortDay(d.day)}, or empty all three if we're closed`
          : d.closes <= d.opens
            ? `Spins have to close after they open on ${shortDay(d.day)}`
            : d.drawing < d.opens || d.drawing > d.closes
              ? `The drawing has to be while the wheel is open on ${shortDay(d.day)}`
              : null,
      )
      .find(Boolean);
    setError(problem ?? null);
    if (problem) return;
    go(async () => {
      try {
        const res = await saveHours(campaign, v.on, v.booth, v.days);
        if (res.error) return setError(res.error);
        leave();
        toast("Hours saved");
        router.push("/admin/booth");
      } catch {
        setError("We couldn't save that. Check your connection, then try again.");
      }
    });
  };

  return (
    <>
      <div className="mt-4 space-y-4">
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-field-border px-3 text-sm">
          <input type="checkbox" className="size-5" checked={v.on} onChange={(e) => setV({ ...v, on: e.target.checked })} />
          <span className="font-semibold">Run the daily drawing</span>
        </label>
        <p className="text-sm">Leave a day empty if we&apos;re closed. If you change a drawing time, tell people at the booth: if they already added it to their calendar, it won&apos;t update there.</p>
        <Field label="Booth number">
          <Input value={v.booth} maxLength={10} onChange={(e) => setV({ ...v, booth: e.target.value })} />
        </Field>
        <div className={BOX}>
          <BoothRow href="/admin/booth/pin" title="Booth PIN" sub="To leave booth mode on the laptop. Set a new one if you forget it" />
        </div>
        {v.days.map((d) => (
          <Card key={d.day}>
            <h2 className={h2}>{shortDay(d.day)}</h2>
            <div className="mt-3 space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Spins open">
                  <TimeField value={d.opens} onChange={(e) => set(d.day, { opens: e.target.value })} aria-label={`Spins open, ${shortDay(d.day)}`} />
                </Field>
                <Field label="Spins close">
                  <TimeField value={d.closes} after={d.opens || undefined} onChange={(e) => set(d.day, { closes: e.target.value })} aria-label={`Spins close, ${shortDay(d.day)}`} />
                </Field>
                <Field label="Drawing">
                  <TimeField value={d.drawing} after={d.opens || undefined} onChange={(e) => set(d.day, { drawing: e.target.value })} aria-label={`Drawing, ${shortDay(d.day)}`} />
                </Field>
              </div>
            </div>
          </Card>
        ))}
      </div>
      <SaveBar busy={busy} error={error} onSave={save} />
    </>
  );
}
