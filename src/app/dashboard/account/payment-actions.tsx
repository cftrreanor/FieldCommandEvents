"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useState, useTransition } from "react";
import { Callout } from "@/components/callout";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { Button, Field, Textarea } from "@/components/ui";
import type { PaidAction } from "@/lib/account-payment";
import { DANGER_FILLED, FILLED_WIDE, LINK } from "@/lib/button-classes";
import type { CancelView } from "@/lib/cancel-words";
import { cancelPlan, restartPlan, updateCard } from "./payment-server-actions";

const OFFLINE = "You lost your internet connection. Try again when you're back online.";
const QUIET = `${LINK} inline-flex min-h-11 items-center text-left text-sm`;

/** One of the package card's buttons or links: a page, a new card, restarting monthly, or a cancel or refund question. */
export function PaymentAction({ action: a }: { action: PaidAction & { pass?: string } }) {
  const look = a.main ? `${FILLED_WIDE} mt-3` : QUIET;
  if (a.href)
    return (
      <Link href={a.href} className={look}>
        {a.label}
      </Link>
    );
  if (typeof a.do === "object") return <CancelQuestion view={a.do} pass={a.pass ?? null} />;
  return a.do === "restart" ? <GoButton label={a.label} look={look} run={restartPlan} busy="Restarting monthly" /> : <GoButton label={a.label} look={look} run={updateCard} busy="Opening Stripe's secure page" />;
}

export function EndsList({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="mt-3 text-sm leading-6">
      <p>{title}</p>
      {lines.length > 0 && (
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Does it right away, and goes where it says. */
function GoButton({ label, look, run, busy }: { label: string; look: string; run: () => Promise<{ go: string } | { error: string }>; busy: string }) {
  const [error, setError] = useState<string | null>(null);
  const [going, start] = useTransition();
  const [left, setLeft] = useState(false);
  const router = useRouter();
  const go = () => {
    if (going || left) return;
    setError(null);
    start(async () => {
      try {
        const res = await run();
        if ("error" in res) return startTransition(() => setError(res.error));
        if (res.go.startsWith("https://")) {
          setLeft(true);
          window.location.assign(res.go);
        } else router.push(res.go, { scroll: true });
      } catch {
        startTransition(() => setError(OFFLINE));
      }
    });
  };
  return (
    <>
      <button type="button" className={look} onClick={go} aria-busy={going || left}>
        {going || left ? busy : label}
      </button>
      {error && (
        <Callout tone="danger" alert className="mt-2 w-full">
          {error}
        </Callout>
      )}
    </>
  );
}

/** What canceling or a refund does, with every amount, before they agree (09j, 09k, 09o). */
function CancelQuestion({ view: v, pass }: { view: CancelView; pass: string | null }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [going, start] = useTransition();
  const router = useRouter();
  const go = () => {
    if (going) return;
    setError(null);
    start(async () => {
      try {
        const res = await cancelPlan({ target: v.target, pass, seen: v.seen, reason });
        startTransition(() => {
          if ("error" in res) {
            setError(res.error);
            // The question shows the new amount.
            router.refresh();
          } else {
            setOpen(false);
            router.push(res.go, { scroll: true });
          }
        });
      } catch {
        startTransition(() => setError(OFFLINE));
      }
    });
  };
  return (
    <>
      <button
        type="button"
        className={QUIET}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {v.link}
      </button>
      <SetupDrawer
        open={open}
        shape="center"
        title={v.title}
        onClose={() => !going && setOpen(false)}
        guard={false}
        foot={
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
            <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={going}>
              {v.stay}
            </Button>
            <button type="button" className={DANGER_FILLED} onClick={go} aria-busy={going}>
              {going ? "Working on it" : v.go}
            </button>
          </DrawerFoot>
        }
      >
        <div className="space-y-3 pb-1 text-sm leading-6">
          {v.text.map((t) => (
            <p key={t}>{t}</p>
          ))}
          {v.ends && <EndsList {...v.ends} />}
          {v.rows.length > 0 && (
            <dl className="divide-y divide-border border-y border-border">
              {v.rows.map((r) => (
                <div key={r.label} className={`flex justify-between gap-4 py-2 ${r.strong ? "font-semibold" : ""}`}>
                  <dt>{r.label}</dt>
                  <dd className="tabular-nums">{r.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <Field label="What made you change your mind? (optional)">
            <Textarea rows={2} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>
      </SetupDrawer>
    </>
  );
}
