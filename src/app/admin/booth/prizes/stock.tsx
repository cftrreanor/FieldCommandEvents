"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LINK, OUTLINE, Stepper } from "@/components/setup-parts";
import type { AdminPrize } from "@/lib/booth";
import { changeKits, changeStock, currentStock, type Left } from "../actions";
import { BOX, h2 } from "../ui";

type Note = { kind: "saving" } | { kind: "saved"; by: number } | { kind: "error"; error: string } | { kind: "unknown" };
type Prize = Pick<AdminPrize, "id" | "name" | "audience" | "left">;

/**
 * One prize's − number + that saves itself a moment after the last tap. It sends the change ("2 more"), not the total,
 * so a visitor winning one at the same time still counts.
 */
function Stock({ name, left, save, reload, title, zero }: { zero?: string; name: string; left: number; save: (by: number) => Promise<Left>; reload: () => Promise<number | null>; title: ReactNode }) {
  const [shown, setShown] = useState<number | null>(left);
  const [note, setNote] = useState<Note | null>(null);
  /** What the database had last, so a change is counted from there. */
  const base = useRef(left);
  const want = useRef<number | null>(left);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const busy = useRef(false);
  const lost = useRef(false);

  // A newer number from the server (the page was opened again): only when nothing here is waiting.
  useEffect(() => {
    if (busy.current || want.current !== base.current) return;
    base.current = want.current = left;
    setShown(left);
  }, [left]);

  const push = async () => {
    if (busy.current || want.current === null) return;
    // The last answer never came, so that change may be saved already: count from what's really there.
    if (lost.current) {
      busy.current = true;
      const n = await reload().catch(() => null);
      busy.current = false;
      if (n === null) return setNote({ kind: "unknown" });
      lost.current = false;
      base.current = n;
      if (want.current === n) setNote({ kind: "saved", by: 0 });
    }
    if (want.current === null || want.current === base.current) return;
    busy.current = true;
    const sent = want.current;
    const by = sent - base.current;
    setNote({ kind: "saving" });
    try {
      const r = await save(by);
      if ("error" in r) {
        want.current = base.current;
        setShown(base.current);
        setNote({ kind: "error", error: r.error });
      } else {
        // Anything tapped while it saved is still on top of the new number.
        const extra = want.current === null ? 0 : want.current - sent;
        base.current = r.left;
        want.current = Math.max(0, r.left + extra);
        setShown(want.current);
        setNote({ kind: "saved", by: r.by });
      }
    } catch {
      lost.current = true;
      setNote({ kind: "unknown" });
      busy.current = false;
      return;
    }
    busy.current = false;
    if (want.current !== base.current) void push();
  };
  const change = (n: number | null) => {
    setShown(n);
    want.current = n;
    clearTimeout(timer.current);
    if (n !== null) timer.current = setTimeout(() => void push(), 700);
  };
  const check = async () => {
    const n = await reload().catch(() => null);
    if (n === null) return;
    lost.current = false;
    base.current = want.current = n;
    setShown(n);
    setNote(null);
  };

  return (
    <li className="flex items-center gap-3 px-4 py-2">
      <span className="min-w-0 flex-1">
        {title}
        {zero && shown === 0 && <span className="block text-sm text-muted">{zero}</span>}
        <span aria-live="polite" className="block text-sm">
          {note?.kind === "saving" && <span className="text-muted">Saving…</span>}
          {note?.kind === "saved" && (
            <span className="flex flex-wrap items-center gap-x-2">
              <span className="font-semibold text-success">✓ Saved</span>
              {note.by !== 0 && (
                <button
                  type="button"
                  className={`${LINK} min-h-11`}
                  onClick={() => {
                    if (busy.current) return;
                    clearTimeout(timer.current);
                    want.current = Math.max(0, base.current - note.by);
                    setShown(want.current);
                    void push();
                  }}
                >
                  Undo<span className="sr-only"> the change to {name}</span>
                </button>
              )}
            </span>
          )}
          {note?.kind === "error" && <span className="font-semibold text-danger">{note.error}</span>}
          {note?.kind === "unknown" && (
            <span>
              <span className="font-semibold text-danger">We lost the connection, so this may not have saved.</span>{" "}
              <button type="button" className={`${LINK} min-h-11`} onClick={() => void check()}>
                Check what&apos;s saved
              </button>
            </span>
          )}
        </span>
      </span>
      <Stepper label={name} srLabel noun={name} value={shown} min={0} max={999} onChange={change} />
    </li>
  );
}

const GROUPS = [
  ["adults", "Adults", ""],
  ["students", "Students", ""],
  ["both", "Both wheels", "Adults and students share these."],
] as const;

export function StockLists({ campaign, day, kits, drawingOn, nDays, prizes, waiting }: { campaign: string; day: string; kits: number; drawingOn: boolean; nDays: number; prizes: Prize[]; waiting: { n: number; closes: string | null } | null }) {
  return (
    <>
      <p className="text-sm">
        {prizes.length ? "Changes here save right away. Tap a prize to change who can win it or each day's amount." : "No prizes yet. Add the first one, and it goes on the wheel."}
      </p>
      {GROUPS.map(([who, title, sub]) => {
        const list = prizes.filter((p) => p.audience === who);
        if (!list.length) return null;
        return (
          <section key={who}>
            <h2 className={h2}>{title}</h2>
            {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
            <ul className={`mt-2 ${BOX}`}>
              {list.map((p) => (
                <Stock
                  key={p.id}
                  name={p.name}
                  zero="Off the wheel"
                  left={p.left}
                  save={(by) => changeStock(p.id, day, by)}
                  reload={async () => (await currentStock())?.prizes[p.id] ?? null}
                  title={
                    <Link href={`/admin/booth/prizes/${p.id}`} className={`${LINK} inline-flex min-h-11 items-center font-semibold break-words`}>
                      {p.name}
                    </Link>
                  }
                />
              ))}
            </ul>
          </section>
        );
      })}
      {waiting && waiting.n > 0 && (
        <section>
          <h2 className={h2}>Won, not picked up yet</h2>
          <p className="mt-1 text-sm">
            <span className="font-semibold">
              {waiting.n} {waiting.n === 1 ? "prize" : "prizes"}.
            </span>{" "}
            Any left when we close{waiting.closes ? ` at ${waiting.closes}` : ""} go back on the wheel.
          </p>
        </section>
      )}
      {drawingOn && (
        <section>
          <h2 className={h2}>Drawing, all {nDays} days</h2>
          <ul className={`mt-2 ${BOX}`}>
            <Stock name="Event Day Kit" left={kits} save={(by) => changeKits(campaign, by)} reload={async () => (await currentStock())?.kits ?? null} title={<span className="font-semibold">Event Day Kit</span>} />
          </ul>
        </section>
      )}
      <Link href="/admin/booth/prizes/new" className={`${OUTLINE} w-full`}>
        Add a prize
      </Link>
    </>
  );
}
