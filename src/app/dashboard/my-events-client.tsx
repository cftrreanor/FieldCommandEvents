"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Component, startTransition, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { LineIcon } from "@/components/line-icon";
import { linkRow, underline } from "./my-events-styles";
import { FOLD_COOKIE, NOT_NOW_COOKIE, NOT_NOW_DAYS, readFolds, writeFolds, type FoldKey } from "@/lib/my-events";

/** Reads one cookie in the browser. */
function cookie(name: string) {
  return document.cookie.split("; ").find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
}
function setCookie(name: string, value: string, days: number) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/dashboard; max-age=${days * 86_400}; samesite=lax`;
}

/**
 * A section the person can fold away (spec 1.7). The heading is a real heading, outside the control; "Hide" or
 * "Show" is its own 44 px button, announced as expanded or collapsed. The heading row looks the same open or folded.
 * Folded, one line says what's inside. Remembered on this device only (a cookie, so the page arrives already folded).
 * With `href` (accounts with 50 or more events), opening Past loads it from the server instead.
 */
export function FoldSection({
  id,
  title,
  count,
  foldKey,
  initialOpen,
  canFold,
  folded,
  loadHref,
  children,
}: {
  id: string;
  title: string;
  count: number;
  foldKey: FoldKey;
  initialOpen: boolean;
  canFold: boolean;
  folded?: ReactNode;
  /** Opening it loads it (Past on a big account): a link, not a toggle. */
  loadHref?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(initialOpen);
  const shown = open || !canFold;
  const listId = `${id}-list`;
  const toggle = () => {
    const next = !open;
    setOpen(next);
    let folds = readFolds(undefined);
    try {
      folds = readFolds(decodeURIComponent(cookie(FOLD_COOKIE) ?? ""));
    } catch {
      // A cookie we can't read: start from the defaults.
    }
    folds[foldKey] = next;
    setCookie(FOLD_COOKIE, writeFolds(folds), 365);
  };
  const chevron = (
    <svg aria-hidden viewBox="0 0 20 20" className={`size-5 ${shown ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M5 7.5l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  const button = "-mr-2 flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-medium text-brand dark:text-foreground";
  return (
    <section aria-labelledby={`${id}-h`} id={id} className="scroll-mt-6">
      <div className="flex min-h-12 items-center justify-between gap-3 border-b border-border">
        <h2 id={`${id}-h`} className="text-lg font-semibold">
          {title}
          <span className="font-normal text-muted"> · {count}</span>
        </h2>
        {canFold &&
          (loadHref && !shown ? (
            <Link href={loadHref} scroll={false} className={`${button} no-underline`}>
              Show<span className="sr-only"> {title}</span>
              {chevron}
            </Link>
          ) : (
            <button type="button" aria-expanded={shown} aria-controls={listId} onClick={toggle} className={button}>
              {shown ? "Hide" : "Show"}
              <span className="sr-only"> {title}</span>
              {chevron}
            </button>
          ))}
      </div>
      {!shown && folded && <p className="mt-2 text-sm">{folded}</p>}
      <ul id={listId} hidden={!shown} className="mt-3 space-y-3">
        {shown && children}
      </ul>
    </section>
  );
}

const onConnectionChange = (fn: () => void) => {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
};
/** Online, as far as the browser knows (always true on the server: the page can't load from scratch offline). */
export function useOnline() {
  return useSyncExternalStore(onConnectionChange, () => navigator.onLine, () => true);
}

const filledBtn =
  "relative z-10 flex min-h-12 w-full items-center justify-center rounded-md bg-brand px-4 text-center text-sm font-semibold text-brand-foreground hover:bg-brand-hover";
const outlineBtn =
  "relative z-10 flex min-h-11 w-full items-center justify-center rounded-md border border-field-border bg-surface px-4 text-center text-sm font-semibold hover:border-brand";
/** Not available right now (offline): the button keeps its shape with a solid muted fill, and stays focusable (L7, L33). */
const waitBtn = "relative z-10 flex min-h-12 w-full cursor-not-allowed items-center justify-center rounded-md bg-border px-4 text-center text-sm font-semibold text-foreground";

/**
 * A Today or Coming up card's one button. With `needsConnection` (check-in), while the phone is offline it keeps
 * its shape with a muted fill, stays focusable (aria-disabled), and says why right under it (decision 20). The page
 * only shows this if it was already open when the connection dropped.
 */
export function TopButton({ href, label, name, filled, needsConnection = false }: { href: string; label: string; name: string; filled: boolean; needsConnection?: boolean }) {
  const online = useOnline();
  const why = useId();
  if (needsConnection && !online)
    return (
      <div className="space-y-1.5">
        <a
          role="link"
          aria-disabled="true"
          aria-describedby={why}
          tabIndex={0}
          className={waitBtn}
          onClick={(e) => e.preventDefault()}
        >
          {label}
          <span className="sr-only">, {name}</span>
        </a>
        <p id={why} className="text-sm">
          Check-in opens when you&apos;re back online
        </p>
      </div>
    );
  return (
    <Link href={href} className={filled ? filledBtn : outlineBtn}>
      {label}
      <span className="sr-only">, {name}</span>
    </Link>
  );
}

/**
 * Under Today's numbers, always: "Updated 1:35 PM" (built check finding 2), or, offline, "Offline · numbers are from
 * 1:35 PM" in the warning color (decision 20). `at` is the time the server read them, in the event's time zone. The
 * numbers reload every minute and when the page comes back to the front (AutoRefresh), so the time moves with them.
 */
export function UpdatedLine({ at }: { at: string }) {
  const online = useOnline();
  return online ? (
    <p className="mt-1.5 text-sm text-muted">Updated {at}</p>
  ) : (
    <p className="mt-1.5 text-sm font-medium text-warning">Offline · numbers are from {at}</p>
  );
}

/**
 * The page's one status area for screen readers (built check finding 4): always in the page, so going offline is
 * announced ("Offline. Numbers are from 1:35 PM") and coming back is too. Empty while online on arrival.
 */
export function ConnectionStatus({ at }: { at: string }) {
  const online = useOnline();
  const [wentOffline, setWentOffline] = useState(false);
  if (!online && !wentOffline) setWentOffline(true);
  return (
    <p role="status" className="sr-only">
      {!online ? `Offline. Numbers are from ${at}. Check-in opens when you're back online.` : wentOffline ? "Back online" : ""}
    </p>
  );
}


/**
 * A link that needs a connection ("◆ 8 shifts short of people right now"): while offline it shows as plain text, so
 * nothing on the page looks live that isn't (built check finding 5).
 */
export function OnlineLink({ href, className = "", children }: { href: string; className?: string; children: ReactNode }) {
  const online = useOnline();
  const diamond = (
    <span aria-hidden className="text-warning">
      ◆
    </span>
  );
  if (!online)
    return (
      <p className={`flex min-h-11 items-center gap-1.5 text-sm font-medium ${className}`}>
        {diamond}
        <span>{children}</span>
      </p>
    );
  return (
    <Link href={href} className={`${linkRow} ${className}`}>
      {diamond}
      <span className={underline}>{children}</span>
    </Link>
  );
}

/**
 * "Run your own event" for helpers and directors (spec 1.8): always outlined (the page's filled button belongs to
 * their events), "Ask for an invitation" (it matches "by invitation"), and "Not now", which folds it to one line on
 * this device for 30 days (decision 19). The line opens it again.
 */
export function RunYourOwn({
  initiallyFolded,
  text,
  ask,
}: {
  initiallyFolded: boolean;
  text: string;
  ask: { href: string; label: string };
}) {
  const [folded, setFolded] = useState(initiallyFolded);
  const icon = <LineIcon name="stadium" inline />;
  if (folded)
    return (
      <p className="text-sm">
        <button
          type="button"
          aria-expanded="false"
          onClick={() => {
            setFolded(false);
            setCookie(NOT_NOW_COOKIE, "", 0);
          }}
          className="inline-flex min-h-11 items-center gap-1.5 font-medium text-brand underline underline-offset-4 dark:text-foreground"
        >
          {icon}Run your own event
        </button>
      </p>
    );
  return (
    <section aria-labelledby="run-own" className="rounded-lg border border-brand/25 bg-brand-soft p-5">
      <h2 id="run-own" className="text-lg font-semibold">
        {icon}Run your own event
      </h2>
      <p className="mt-1 leading-7 text-muted">{text}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href={ask.href} className="inline-flex min-h-11 items-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand">
          {ask.label}
        </Link>
        <button
          type="button"
          onClick={() => {
            setCookie(NOT_NOW_COOKIE, "1", NOT_NOW_DAYS);
            setFolded(true);
          }}
          className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-brand underline underline-offset-4 dark:text-foreground"
        >
          Not now
        </button>
      </div>
    </section>
  );
}

/**
 * While the page loads (spec 1.9): three placeholder rows the shape of real rows, at every width, with "Loading
 * your events…". After about 8 seconds: "Still loading. The signal may be weak." with Try again.
 *
 * The switch is CSS (globals.css, .me-wait), not a timer: React doesn't hydrate a placeholder while the page is still
 * streaming in, so a timer here would never run on the slow connection it's for. Try again is a plain link for the
 * same reason (it loads the page afresh).
 */
export function LoadingRows() {
  const row = (k: number) => (
    <div key={k} aria-hidden className="rounded-lg border border-border bg-surface p-4 lg:grid lg:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,16rem)_15rem_1.25rem] lg:items-center lg:gap-4">
      <div className="flex gap-3 lg:contents">
        <span className="size-14 shrink-0 rounded-lg bg-brand-soft" />
        <span className="flex-1 space-y-2 pt-1">
          <span className="block h-4 w-2/3 rounded bg-border" />
          <span className="block h-3 w-1/2 rounded bg-border" />
          <span className="block h-3 w-1/3 rounded bg-border lg:hidden" />
        </span>
      </div>
      <span className="hidden space-y-2 lg:block">
        <span className="block h-3 w-3/4 rounded bg-border" />
        <span className="block h-2 w-full rounded bg-border" />
      </span>
      <span className="hidden h-11 rounded-md bg-border lg:block" />
      <span />
    </div>
  );
  return (
    <div aria-busy="true" className="space-y-3">
      <div role="status" className="me-wait text-sm">
        <span className="me-wait-now flex min-h-11 items-center">Loading your events…</span>
        <span className="me-wait-later flex flex-wrap items-center gap-x-4 gap-y-3">
          <span className="flex min-h-11 items-center">Still loading. The signal may be weak.</span>
          <a href="/dashboard" className={tryAgainClass}>
            Try again
          </a>
        </span>
      </div>
      {[0, 1, 2].map(row)}
    </div>
  );
}

const tryAgainClass = "inline-flex min-h-11 items-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";

/** Try again: reloads the page (the request that's stuck is abandoned). */
export function TryAgain({ onRetry }: { onRetry?: () => void }) {
  return (
    <button
      type="button"
      onClick={() => (onRetry ? onRetry() : window.location.reload())}
      className={tryAgainClass}
    >
      Try again
    </button>
  );
}

/**
 * "Your events didn't load" (spec 1.9): one line and Try again, under the title (which stays). It blames the signal
 * only when the phone is offline; otherwise it doesn't guess (built check, Engineer).
 */
export function DidntLoad({ onRetry }: { onRetry?: () => void }) {
  const online = useOnline();
  return (
    <div role="alert" className="space-y-3 rounded-lg border border-border bg-surface p-5 shadow-card">
      <h2 className="text-lg font-semibold">Your events didn&apos;t load</h2>
      <p className="text-sm leading-6">
        {online ? "Something went wrong while loading them." : "The signal may have dropped."} Nothing you saved is lost.
      </p>
      <TryAgain onRetry={onRetry} />
    </div>
  );
}

/**
 * Around the events (not the title, subtitle, or New event): if they fail to load, only this part says so, and
 * Try again asks the server for them again. Errors above it fall to dashboard/error.tsx.
 */
export function EventsBoundary({ children }: { children: ReactNode }) {
  const router = useRouter();
  return <Boundary onRetry={() => startTransition(() => router.refresh())}>{children}</Boundary>;
}

class Boundary extends Component<{ children: ReactNode; onRetry: () => void }, { failed: (Error & { digest?: string }) | null }> {
  state: { failed: (Error & { digest?: string }) | null } = { failed: null };
  static getDerivedStateFromError(error: Error) {
    return { failed: error };
  }
  componentDidCatch(error: Error & { digest?: string }) {
    if (!String(error?.digest ?? "").startsWith("NEXT_")) Sentry.captureException(error);
  }
  render() {
    const failed = this.state.failed;
    if (!failed) return this.props.children;
    // Next's own redirects and not-found signals pass through to Next.
    if (String(failed.digest ?? "").startsWith("NEXT_")) throw failed;
    return (
      <DidntLoad
        onRetry={() => {
          this.setState({ failed: null });
          this.props.onRetry();
        }}
      />
    );
  }
}
