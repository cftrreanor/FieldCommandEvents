"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useState, useTransition, type ReactNode } from "react";
import { Callout } from "@/components/callout";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { Button, Field, Textarea } from "@/components/ui";
import type { PaidAction } from "@/lib/account-payment";
import { DANGER_FILLED, FILLED_WIDE, LINK } from "@/lib/button-classes";
import type { CancelView } from "@/lib/cancel-words";
import { cancelPlan, restartPlan, updateCard } from "./payment-server-actions";

const OFFLINE = "You lost your internet connection. Try again when you're back online.";
export const ROW = "flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-sm";

/** A row of the card's "Manage your package" list: every row looks and works the same. */
export function RowWords({ label, sub }: { label: string; sub?: string }) {
  return (
    <>
      <span className="min-w-0">
        <span className="block leading-6 font-medium text-brand dark:text-foreground">{label}</span>
        {sub && <span className="block leading-5 text-muted">{sub}</span>}
      </span>
      <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m9 6 6 6-6 6" />
      </svg>
    </>
  );
}

const QUIET = `${LINK} inline-flex min-h-11 items-center text-left text-sm`;

/**
 * One thing to do on the package card: its main button, a row of its list (`row`), or a link beside a pass. It opens a
 * page, a new card, restarting monthly, or a cancel or refund question.
 */
export function PaymentAction({ action: a, row = false }: { action: PaidAction & { pass?: string }; row?: boolean }) {
  const look = row ? ROW : a.main ? `${FILLED_WIDE} mt-4` : QUIET;
  const words = row ? <RowWords label={a.label} sub={a.sub} /> : a.label;
  if (a.href)
    return (
      <Link href={a.href} className={look}>
        {words}
      </Link>
    );
  if (typeof a.do === "object") return <CancelQuestion view={a.do} pass={a.pass ?? null} look={look} words={words} />;
  const [run, busy] = a.do === "restart" ? ([restartPlan, "Restarting monthly"] as const) : ([updateCard, "Opening Stripe's secure page"] as const);
  return <GoButton words={words} look={look} run={run} busy={row ? <RowWords label={busy} /> : busy} />;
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
function GoButton({ words, look, run, busy }: { words: ReactNode; look: string; run: () => Promise<{ go: string } | { error: string }>; busy: ReactNode }) {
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
        {going || left ? busy : words}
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
function CancelQuestion({ view: v, pass, look, words }: { view: CancelView; pass: string | null; look: string; words: ReactNode }) {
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
        className={look}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {words}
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
