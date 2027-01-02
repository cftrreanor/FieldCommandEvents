"use client";

import { useRouter } from "next/navigation";
import { startTransition, useState, useTransition, type ReactNode } from "react";
import { cancelEvent, previewCancelEvent } from "@/app/dashboard/cancel-event-actions";
import { Callout } from "@/components/callout";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { Button, Field, Textarea } from "@/components/ui";
import { CANT_CANCEL, cancelEventWords, type CancelPreview, type RefundNext } from "@/lib/cancel-event-words";
import { DANGER_FILLED, DANGER_OUTLINE } from "@/lib/button-classes";

const OFFLINE = "You lost your internet connection. Try again when you're back online.";
type Ask = { id: string; name: string; refund: RefundNext; for: { target: "package" | "pass"; pass: string | null } | null; request: string; preview: CancelPreview | null };

/**
 * "Cancel {event}?" (approved mock-ups 3a to 3c): who signed up, whether to email them, and a note. It hands back its
 * title, words, and buttons, so the refund list shows it in its own window, and Event settings in one of its own (RL8).
 */
export function useCancelEvent({ onDone, onLeave }: { onDone: (p: CancelPreview, emailed: boolean) => void; onLeave: () => void }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [email, setEmail] = useState(true);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [going, startGoing] = useTransition();
  const load = (a: Ask) =>
    startLoading(async () => {
      setError(null);
      const res = await previewCancelEvent(a.id).catch(() => ({ error: OFFLINE }));
      startTransition(() => {
        if ("error" in res) setError(res.error);
        else setAsk((now) => (now?.id === a.id ? { ...now, preview: res.preview } : now));
      });
    });
  const start = (o: Omit<Ask, "request" | "preview">) => {
    const a = { ...o, request: crypto.randomUUID(), preview: null };
    setAsk(a);
    setEmail(true);
    setNote("");
    load(a);
  };
  const leave = () => {
    if (going) return;
    setAsk(null);
    setError(null);
    onLeave();
  };
  const go = () => {
    const p = ask?.preview;
    if (going || !ask || !p) return;
    setError(null);
    startGoing(async () => {
      const res = await cancelEvent({ event: ask.id, email, note, request: ask.request, refund: ask.for }).catch(() => ({ error: OFFLINE }));
      startTransition(() => {
        if ("error" in res) return setError(res.error);
        setAsk(null);
        onDone(p, res.emailed);
      });
    });
  };
  if (!ask) return { start, active: false as const, going };
  const p = ask.preview;
  const w = p && !p.no ? cancelEventWords(p, email, ask.refund) : null;
  const problem = error && (
    <Callout tone="danger" alert>
      {error}
    </Callout>
  );
  const keep = (
    // The first focus, so Enter straight after it opens never cancels.
    <Button type="button" variant="secondary" data-autofocus onClick={leave} disabled={going}>
      {w?.stay ?? `Keep ${ask.name}`}
    </Button>
  );
  const body: ReactNode = w ? (
    <div className="space-y-3 pb-1 text-sm leading-6">
      <p>{w.what}</p>
      <p>
        <strong className="font-semibold">{w.signed}</strong> {w.rest}
      </p>
      {w.check && (
        <div>
          <label className="flex min-h-11 items-start gap-3 py-2">
            <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} disabled={going} className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" />
            <span>
              <span className="block font-semibold">{w.check.label}</span>
              {w.check.sub && <span className="block">{w.check.sub}</span>}
            </span>
          </label>
          {email && (
            <Field label="Add a note to the email (optional)" className="mt-2">
              <Textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} disabled={going} />
            </Field>
          )}
        </div>
      )}
      {w.refund && <p>{w.refund}</p>}
    </div>
  ) : (
    <p role="status" className="pb-1 text-sm leading-6">
      {p?.no ? CANT_CANCEL[p.no] : loading ? "Checking who signed up" : ""}
    </p>
  );
  const foot = (
    <DrawerFoot stack note={problem}>
      {keep}
      {w ? (
        <button type="button" className={DANGER_FILLED} onClick={go} aria-busy={going}>
          {going ? "Canceling the event" : w.go}
        </button>
      ) : (
        !p &&
        !loading && (
          <Button type="button" onClick={() => load(ask)}>
            Try again
          </Button>
        )
      )}
    </DrawerFoot>
  );
  return { start, active: true as const, going, title: w?.title ?? `Cancel ${ask.name}?`, sub: w?.day, body, foot, leave };
}

/** Event settings' "Cancel event" (RL8): the same window, without the refund lines. Then the event's page says it's canceled. */
export function CancelEventButton({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const ask = useCancelEvent({
    onDone: (_, emailed) => {
      setOpen(false);
      router.push(`/dashboard/events/${id}?canceled=${emailed ? "1" : "0"}`);
    },
    onLeave: () => setOpen(false),
  });
  return (
    <>
      <button
        type="button"
        className={DANGER_OUTLINE}
        onClick={() => {
          ask.start({ id, name, refund: null, for: null });
          setOpen(true);
        }}
      >
        Cancel event
      </button>
      <SetupDrawer open={open} shape="center" size="lg" showClose title={ask.active ? ask.title : `Cancel ${name}?`} sub={ask.active ? ask.sub : undefined} onClose={() => (ask.active ? ask.leave() : setOpen(false))} foot={ask.active ? ask.foot : undefined}>
        {ask.active && ask.body}
      </SetupDrawer>
    </>
  );
}
