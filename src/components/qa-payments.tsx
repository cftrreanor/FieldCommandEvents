"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { clearQaPayments, moveQaDateAhead, setPaymentSituation } from "@/app/qa/payment-actions";
import { confirmDialog } from "@/components/confirm-dialog";
import { Button, FormMessage } from "@/components/ui";
import { READY_MADE, ROWS, START, allowed, dayWords, moveTargets, pick, readyWords, type Picks, type QaPaymentState } from "@/lib/qa-payments";

/** What the QA bar loads for the Payments section (src/components/qa-bar.tsx). */
export type QaPaymentsData = {
  state: QaPaymentState | null;
  /** They've placed an order themselves, so there's something to clear without a situation. */
  ordered: boolean;
  /** The real date today, in the account's time zone ("2026-12-16"), for "(really Dec 16, 2026)". */
  realToday: string;
  stripeOn: boolean;
  outboxCount: number;
  links: { account: string; order: string | null; publish: string | null; pricing: string; admin: string | null; stripe: string | null };
};

const sectionTitle = "text-xs font-semibold uppercase tracking-wide text-muted";
const pill = "inline-flex min-h-11 items-center rounded-full border px-4 text-left text-base";
const pillOn = "border-brand bg-brand font-semibold text-brand-foreground";
const pillOpen = "border-field-border bg-surface hover:border-brand";
// Greyed out: solid and muted, not dashed (dashed means optional; docs/decided.md).
const pillOff = "cursor-not-allowed border-border bg-background text-disabled";
const tile = "flex min-h-11 items-center rounded-lg border border-border bg-surface px-3 text-base font-semibold";

/**
 * The QA tools' Payments section (decision #35; sketch 12a and 12c): ready-made payment situations, or one pick per
 * row; once one is set, the pages to open, the QA date and its move-ahead buttons, Stripe's test cards, and Clear.
 */
export function QaPayments({ data, onSetEach }: { data: QaPaymentsData; onSetEach: () => void }) {
  const s = data.state;
  return (
    <section aria-labelledby="qa-payments-title">
      <h3 id="qa-payments-title" className={sectionTitle}>
        Payments
      </h3>
      {s ? <Ready data={data} state={s} onSetEach={onSetEach} /> : <Pick data={data} onSetEach={onSetEach} />}
    </section>
  );
}

/** 12a: the ready-made situations, and "Or set each one". */
function Pick({ data, onSetEach, compact = false }: { data: QaPaymentsData; onSetEach: () => void; compact?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      {!compact && (
        <p className="mt-2 text-sm">
          Puts your test account in a payment situation, then shows the pages to open. Stripe runs in test mode here, so no real money moves.
          {!data.stripeOn && " Stripe's test keys aren't added yet, so situations are in the database only."}
        </p>
      )}
      <ul className="mt-3 space-y-2">
        {READY_MADE.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setPicked(r.id);
                setError(null);
                start(async () => {
                  const done = await setPaymentSituation(r.picks);
                  if (done.error) return setError(done.error);
                  router.refresh();
                });
              }}
              className="w-full rounded-lg border border-border bg-surface p-3 text-left transition hover:border-brand disabled:cursor-wait"
            >
              <span className="block font-semibold">{pending && picked === r.id ? "Setting it up…" : r.title}</span>
              <span className="block text-sm text-muted">{r.hint}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && <FormMessage error={error} />}
      <Button variant="secondary" className="mt-4 w-full" disabled={pending} onClick={onSetEach}>
        Or set each one
      </Button>
      {!compact && data.ordered && (
        // An order they placed themselves, with no situation set.
        <div className="mt-2">
          <Clear
            pending={pending}
            onClear={() => {
              setError(null);
              start(async () => {
                const done = await clearQaPayments();
                if (done.error) return setError(done.error);
                router.refresh();
              });
            }}
          />
        </div>
      )}
    </>
  );
}

/** 12c: the situation is ready. */
function Ready({ data, state, onSetEach }: { data: QaPaymentsData; state: QaPaymentState; onSetEach: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const words = readyWords(state);
  const run = (fn: () => Promise<{ error?: string; note?: string }>) => {
    setError(null);
    setNote(null);
    start(async () => {
      const done = await fn();
      if (done.error) return setError(done.error);
      setNote(done.note ?? null);
      router.refresh();
    });
  };
  const moves: { label: string; by: { days: number } | { to: string } }[] = [
    { label: "1 day ahead", by: { days: 1 } },
    { label: "7 days ahead", by: { days: 7 } },
    { label: "30 days ahead", by: { days: 30 } },
    ...moveTargets(state).map((t) => ({ label: t.label, by: { to: t.to } })),
  ];

  return (
    <>
      <div role="status" className="mt-2 rounded-lg border border-success/40 bg-success-soft p-3">
        <p className="font-semibold">{words.title}</p>
        <p className="mt-1 text-sm">{words.body}</p>
        {!data.stripeOn && <p className="mt-1 text-sm">Stripe&apos;s test keys aren&apos;t added yet, so this is in the database only. Charges happen when you move the QA date.</p>}
        {data.stripeOn && !state.stripe_customer && (
          <p className="mt-1 text-sm">Stripe didn&apos;t take this one, so it&apos;s in the database only. Set it up again to try Stripe once more.</p>
        )}
      </div>

      <div className="mt-6">
        <p className="font-semibold">Open</p>
        <ul className="mt-2 grid grid-cols-2 gap-2">
          <OpenLink href={data.links.account}>Account</OpenLink>
          {data.links.order ? <OpenLink href={data.links.order}>Order page</OpenLink> : <Later note="Card payment is off">Order page</Later>}
          {state.subscription?.billing === "monthly" && <Later>Update card</Later>}
          {data.links.publish && <OpenLink href={data.links.publish}>Publish</OpenLink>}
          {state.picks?.who === "payer" && <Later>Payer&apos;s page</Later>}
          <OpenLink href={data.links.pricing}>Pricing page</OpenLink>
          <OpenLink href="/qa/outbox">
            Outbox<span className="ml-1 font-normal text-muted">{data.outboxCount}</span>
          </OpenLink>
          {data.links.admin && <OpenLink href={data.links.admin}>Admin: account</OpenLink>}
          {data.links.stripe ? (
            <OpenLink href={data.links.stripe} external>
              Stripe test view
            </OpenLink>
          ) : (
            <Later note="Needs Stripe's test keys">Stripe test view</Later>
          )}
        </ul>
      </div>

      <div className="mt-6">
        <p className="font-semibold">QA date</p>
        <p className="mt-1">
          <span className="font-semibold">{dayWords(state.today)}</span>{" "}
          <span className="text-sm text-muted">{state.today === data.realToday ? "(today)" : `(really ${dayWords(data.realToday)})`}</span>
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {moves.map((m) => (
            <button key={m.label} type="button" disabled={pending} onClick={() => run(() => moveQaDateAhead(m.by))} className={`${pill} ${pillOpen} disabled:cursor-wait`}>
              {m.label}
            </button>
          ))}
        </div>
        {pending && (
          <p role="status" className="mt-2 text-sm">
            Working on it…
          </p>
        )}
        <p className="mt-2 text-sm text-muted">
          Time only moves ahead, as on Stripe&apos;s test clock. Reminders and charges due along the way run, and their emails land in the Outbox. To go back, set up the
          situation again.
        </p>
        {note && (
          <p role="status" className="mt-2 text-sm font-semibold">
            {note}
          </p>
        )}
        {error && <FormMessage error={error} />}
      </div>

      <details open className="mt-6 border-t border-border pt-2">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Test cards</summary>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">Pays</dt>
          <dd className="font-mono">4242 4242 4242 4242</dd>
          <dt className="text-muted">Declines</dt>
          <dd className="font-mono">4000 0000 0000 0002</dd>
          <dt className="text-muted">Bank account</dt>
          <dd>Use the test bank Stripe offers</dd>
        </dl>
        <p className="mt-2 text-sm text-muted">Any date in the future, any 3 digits, any ZIP.</p>
      </details>

      <details className="mt-4 border-t border-border pt-2">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Set up another situation</summary>
        <Pick data={data} onSetEach={onSetEach} compact />
      </details>

      <div className="mt-4 border-t border-border pt-4">
        <Clear pending={pending} onClear={() => run(clearQaPayments)} />
      </div>
    </>
  );
}

function Clear({ pending, onClear }: { pending: boolean; onClear: () => void }) {
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        const ok = await confirmDialog({
          title: "Clear payments on your test account?",
          message: "This takes off its payments, orders, and any payment situation and QA date, and puts your account's package back as it was. Your test events stay.",
          confirmLabel: "Clear payments",
          cancelLabel: "Keep them",
          danger: true,
        });
        if (ok) onClear();
      }}
      className="inline-flex min-h-11 items-center font-semibold text-danger underline underline-offset-4"
    >
      Clear payments on my test account
    </button>
  );
}

function OpenLink({ href, external = false, children }: { href: string; external?: boolean; children: React.ReactNode }) {
  return (
    <li>
      {external ? (
        <a href={href} target="_blank" rel="noreferrer" className={`${tile} text-brand hover:border-brand`}>
          {children}
        </a>
      ) : (
        <Link href={href} className={`${tile} text-brand hover:border-brand`}>
          {children}
        </Link>
      )}
    </li>
  );
}

/** A page that comes with a later update: shown, not a link. */
function Later({ children, note = "Coming in a later update" }: { children: React.ReactNode; note?: string }) {
  return (
    <li className={`${tile} flex-col items-start justify-center bg-background py-2 text-disabled`}>
      <span>{children}</span>
      <span className="text-sm font-normal">{note}</span>
    </li>
  );
}

/** 12b: one pick per row; choices that can't go with the rows above are grayed out. */
export function QaPaymentsSetEach({ data, onDone }: { data: QaPaymentsData; onDone: () => void }) {
  const router = useRouter();
  const [picks, setPicks] = useState<Picks>(data.state?.picks ?? START);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="px-5 py-5">
      <p className="text-sm">Pick one in each row. Choices that can&apos;t go with what&apos;s picked are grayed out.</p>
      {ROWS.map((row) => (
        <div key={row.key} className="mt-4">
          <p id={`qa-pay-${row.key}`} className="font-semibold">
            {row.label}
          </p>
          <div role="radiogroup" aria-labelledby={`qa-pay-${row.key}`} className="mt-2 flex flex-wrap gap-2">
            {row.options.map((o) => {
              const on = picks[row.key] === o.value;
              const open = on || allowed(picks, row.key, o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={!open || pending}
                  onClick={() => setPicks(pick(picks, row.key, o.value))}
                  className={`${pill} ${on ? pillOn : open ? pillOpen : pillOff}`}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
          {row.key === "invoice" && picks.paying === "monthly" && <p className="mt-1 text-sm text-muted">Monthly is card only.</p>}
        </div>
      ))}
      <Button
        className="mt-6 w-full"
        disabled={pending}
        onClick={() => {
          setError(null);
          start(async () => {
            const done = await setPaymentSituation(picks);
            if (done.error) return setError(done.error);
            onDone();
            router.refresh();
          });
        }}
      >
        {pending ? "Setting it up…" : "Set up this situation"}
      </Button>
      {error && <FormMessage error={error} />}
      <p className="mt-2 text-sm text-muted">Replaces the payment details on your test account. Your test events stay.</p>
    </div>
  );
}
