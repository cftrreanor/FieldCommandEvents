"use client";

import { useRouter } from "next/navigation";
import { startTransition, useRef, useState, useTransition } from "react";
import { Callout } from "@/components/callout";
import { useCancelEvent } from "@/components/cancel-event";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { Button, Field, Textarea } from "@/components/ui";
import { DANGER_FILLED, OFF, OUTLINE } from "@/lib/button-classes";
import { eventCanceledWords } from "@/lib/cancel-event-words";
import { chosen, nowWords, toggle, type RefundRow, type RefundView } from "@/lib/cancel-words";
import { ROW, RowWords } from "./payment-actions";
import { cancelChecked, dismissRefund } from "./payment-server-actions";

const OFFLINE = "You lost your internet connection. Try again when you're back online.";

/** The card's "Cancel or get a refund" row (RL1). Nothing is checked at the start. */
export function RefundRowButton({ view }: { view: RefundView }) {
  const [open, setOpen] = useState(0);
  return (
    <>
      <button type="button" className={ROW} onClick={() => setOpen((n) => Math.abs(n) + 1)}>
        <RowWords label={view.label} />
      </button>
      {open !== 0 && <RefundWindow key={Math.abs(open)} view={view} open={open > 0} first={null} onClose={() => setOpen((n) => -Math.abs(n))} />}
    </>
  );
}

/** Above the card after they canceled an event for a refund and left before finishing (RL5), then what it says after. */
export function RefundReminder({ view }: { view: RefundView | null }) {
  const [open, setOpen] = useState(0);
  // The list as it was when it opened from here: finishing takes the reminder away, and the window closes itself.
  const [kept, setKept] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [going, start] = useTransition();
  const r = view?.reminder;
  const dismiss = () => {
    if (going || !r) return;
    setError(null);
    start(async () => {
      const res = await dismissRefund().catch(() => ({ error: OFFLINE }));
      startTransition(() => ("error" in res ? setError(res.error) : setKept(r.kept)));
    });
  };
  return (
    <>
      {r ? (
        <section aria-labelledby="refund-reminder">
          <Callout tone="info">
            <h2 id="refund-reminder" className="font-semibold">
              Your refund isn&apos;t done yet
            </h2>
            <p className="leading-6">{r.text}</p>
            {error && (
              <Callout tone="danger" alert className="mt-3">
                {error}
              </Callout>
            )}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Button type="button" onClick={() => setOpen((n) => Math.abs(n) + 1)} disabled={going}>
                Finish your refund
              </Button>
              <Button type="button" variant="secondary" onClick={dismiss} disabled={going} aria-busy={going}>
                {going ? "Canceling your refund" : "Cancel your refund"}
              </Button>
            </div>
          </Callout>
        </section>
      ) : (
        kept && (
          <div role="status">
            <Callout tone="info">
              <p className="font-semibold">Your refund is canceled</p>
              <p className="leading-6">{kept}</p>
            </Callout>
          </div>
        )
      )}
      {open !== 0 && view && <RefundWindow key={Math.abs(open)} view={view} open={open > 0} first={r?.key ?? null} onClose={() => setOpen((n) => -Math.abs(n))} />}
    </>
  );
}

/** One window: the list, and "Cancel {event}?" in the same place, then the list again (approved mock-ups 2a to 7). */
function RefundWindow({ view: v, open, first, onClose }: { view: RefundView; open: boolean; first: string | null; onClose: () => void }) {
  const [keys, setKeys] = useState<string[]>(() => (first && v.rows.some((r) => r.key === first && r.seen) ? toggle(v, [], first) : []));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<{ title: string; text: string; key: string; before: number } | null>(null);
  const [going, start] = useTransition();
  const router = useRouter();
  const request = useRef<{ for: string; id: string } | null>(null);
  const was = useRef<{ key: string; before: number } | null>(null);
  const ask = useCancelEvent({
    onDone: (p, emailed) => {
      const from = was.current;
      if (!from) return;
      setSaid({ ...eventCanceledWords(p, emailed), ...from });
      // What they came for is checked, with anything they'd checked already.
      setKeys((k) => (k.includes(from.key) ? k : [...k, from.key]));
      router.refresh();
    },
    onLeave: () => {},
  });
  const c = chosen(v, keys);
  const back = (r: RefundRow, id: string) => {
    const e = r.first!.events.find((x) => x.id === id)!;
    was.current = { key: r.key, before: r.total };
    setError(null);
    setSaid(null);
    ask.start({
      id: e.id,
      name: e.name,
      refund: { target: r.target, says: r.says, total: r.first!.total, others: r.first!.events.filter((x) => x.id !== id).map((x) => x.name) },
      for: { target: r.target === "pass" ? "pass" : "package", pass: r.pass },
    });
  };
  const go = () => {
    if (going) return;
    if (!c.rows.length) return setError("Check what you want to cancel");
    setError(null);
    const items = c.rows.map((r) => ({ target: r.target, pass: r.pass, seen: r.seen! }));
    // The same list sent twice (a lost connection) happens once; a changed list is a new request.
    const sig = JSON.stringify(items);
    if (request.current?.for !== sig) request.current = { for: sig, id: crypto.randomUUID() };
    const id = request.current.id;
    start(async () => {
      const res = await cancelChecked({ items, reason, request: id }).catch(() => ({ error: OFFLINE }));
      startTransition(() => {
        if ("error" in res) return setError(res.error);
        onClose();
        router.push(res.go, { scroll: true });
      });
    });
  };
  if (ask.active)
    return (
      <SetupDrawer open={open} shape="center" size="lg" showClose guard={false} title={ask.title} sub={ask.sub} onClose={ask.leave} foot={ask.foot}>
        {ask.body}
      </SetupDrawer>
    );
  const now = said && nowWords(v, said.key, said.before);
  return (
    <SetupDrawer
      open={open}
      shape="center"
      size="lg"
      showClose
      guard={false}
      title={v.label}
      onClose={() => !going && onClose()}
      foot={
        // Out of the way while the phone's keyboard is up for the reason.
        <div className="kb-hide space-y-3">
          <p className="flex justify-between gap-4 text-lg leading-7 font-semibold" aria-live="polite">
            <span>You get back</span>
            <span className="tabular-nums">{c.total}</span>
          </p>
          <DrawerFoot
            stack
            note={
              error && (
                <Callout tone="danger" alert>
                  {error}
                </Callout>
              )
            }
          >
            <Button type="button" variant="secondary" onClick={onClose} disabled={going}>
              {c.stay}
            </Button>
            <button type="button" className={c.rows.length ? DANGER_FILLED : OFF} onClick={go} aria-busy={going} aria-disabled={!c.rows.length}>
              {going ? "Working on it" : c.go}
            </button>
          </DrawerFoot>
        </div>
      }
    >
      <div className="space-y-4 pb-1 text-sm leading-6">
        {said && (
          <div role="status">
            <Callout tone="info">
              <p className="text-base leading-6 font-semibold">{said.title}</p>
              {said.text && <p className="mt-1 leading-6">{said.text}</p>}
              {now && <p className="mt-2 leading-6">{now}</p>}
            </Callout>
          </div>
        )}
        <p>
          {v.rows.length > 0 ? "Check what you want to cancel." : "Nothing can be canceled or refunded now."}
          {v.to && ` Refunds go back to ${v.to}.`}
        </p>
        {v.rows.length > 0 && (
          <ul className="space-y-2">
            {v.rows.map((r) => (
              <Pick key={r.key} row={r} on={keys.includes(r.key)} busy={going} onToggle={() => (setError(null), setKeys((k) => toggle(v, k, r.key)))} onCancel={(id) => back(r, id)} />
            ))}
          </ul>
        )}
        {c.after && (c.after.stays.length > 0 || c.after.lines.length > 0) && (
          <div>
            <p>{c.after.title}</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {c.after.stays.map((l) => (
                <li key={l} className="font-semibold">
                  {l}
                </li>
              ))}
              {c.after.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        )}
        {v.cannot.length > 0 && (
          <details className="group border-t border-border">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2 text-base leading-6 font-semibold [&::-webkit-details-marker]:hidden">
              Can&apos;t be refunded ({v.cannot.length})
              <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <ul className="space-y-2 pb-2">
              {v.cannot.map((x, i) => (
                <li key={i}>
                  <p className="font-semibold [overflow-wrap:anywhere]">{x.title}</p>
                  <p>{x.text}</p>
                </li>
              ))}
            </ul>
          </details>
        )}
        {c.rows.length > 0 && (
          <Field label="Why are you canceling? (optional)">
            <Textarea rows={2} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} disabled={going} />
          </Field>
        )}
      </div>
    </SetupDrawer>
  );
}

/** One thing they pay for. The whole top is the checkbox's label; what's in the way, with its button, is under it. */
function Pick({ row: r, on, busy, onToggle, onCancel }: { row: RefundRow; on: boolean; busy: boolean; onToggle: () => void; onCancel: (event: string) => void }) {
  const head = (
    <span className="min-w-0 flex-1">
      <span className="flex justify-between gap-3 text-base leading-6 font-semibold">
        <span className="min-w-0 [overflow-wrap:anywhere]">{r.title}</span>
        <span className="shrink-0 tabular-nums">{r.amount}</span>
      </span>
      <span className="block [overflow-wrap:anywhere]">{r.text}</span>
    </span>
  );
  return (
    <li className={`rounded-xl px-4 py-3 ${on ? "bg-brand-soft ring-2 ring-brand" : "ring-1 ring-field-border"}`}>
      {r.seen ? (
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={on} onChange={onToggle} disabled={busy} className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" />
          {head}
        </label>
      ) : (
        <div className="flex items-start gap-3 pl-8">{head}</div>
      )}
      {(r.first || r.blocked) && (
        <div className="mt-3 ml-8 border-t border-border pt-3">
          <p className="[overflow-wrap:anywhere]">{r.blocked ?? r.first!.line}</p>
          {!r.blocked &&
            (r.first!.events.length === 1 ? (
              <button type="button" className={`${OUTLINE} mt-2 w-full`} onClick={() => onCancel(r.first!.events[0].id)} disabled={busy}>
                Cancel {r.first!.events[0].name}
              </button>
            ) : (
              <ul className="mt-2 divide-y divide-border border-t border-border">
                {r.first!.events.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block font-medium [overflow-wrap:anywhere]">{e.name}</span>
                      <span className="block">{e.day}</span>
                    </span>
                    <button type="button" className={`${OUTLINE} shrink-0`} onClick={() => onCancel(e.id)} disabled={busy} aria-label={`Cancel ${e.name}`}>
                      Cancel event
                    </button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      )}
    </li>
  );
}
