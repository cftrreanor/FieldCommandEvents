"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { refreshEnded, refreshStarted } from "@/lib/refresh-gate";

/** Don't refresh again on wake or focus if the page was just refreshed. */
const MIN_GAP_MS = 5000;
/** With `adaptive`: a refresh slower than this counts as slow, and after two slow ones in a row the page refreshes
 * every 30 seconds until one is quick again (volunteer event day, EV21). */
const SLOW_MS = 5000;
const SLOW_SECONDS = 30;

const onConnectionChange = (fn: () => void) => {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
};

/**
 * Keeps an event-day page current without anyone reloading it: re-fetches the
 * page every so often while it's on screen, and right away when a phone wakes
 * up, someone switches back to the tab, or the connection comes back. With
 * `status`, shows when it last updated, or that there's no connection.
 */
export function AutoRefresh({
  seconds = 30,
  status = false,
  className = "",
  paused = false,
  adaptive = false,
  variant = "block",
}: {
  seconds?: number;
  status?: boolean;
  className?: string;
  /** Hold refreshes (a tap is saving: the page mustn't change under it). */
  paused?: boolean;
  /** Skip a refresh while one is still running, and slow to every 30 seconds after two slow ones. */
  adaptive?: boolean;
  /** "short": the block without "Updates on its own", offline line included.
   * "line": just the dot and "Updated just now" inside a sentence; the page shows its own offline line. */
  variant?: "block" | "short" | "line";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [updatedAt, setUpdatedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const online = useSyncExternalStore(onConnectionChange, () => navigator.onLine, () => true);
  const lastRefresh = useRef(0);
  const [wasPending, setWasPending] = useState(false);
  const hold = useRef({ paused, pending });
  useEffect(() => {
    hold.current = { paused, pending };
  });
  // Slow refreshes in a row (adaptive): measured when each one finishes.
  const slow = useRef(0);
  useEffect(() => {
    if (!adaptive || pending || lastRefresh.current === 0) return;
    slow.current = Date.now() - lastRefresh.current > SLOW_MS ? slow.current + 1 : 0;
  }, [adaptive, pending]);
  // With `adaptive`, a tap waits for a refresh that's loading before its 8 seconds start (src/lib/refresh-gate.ts, M3).
  const opened = useRef(0);
  useEffect(() => {
    if (pending) return;
    for (; opened.current > 0; opened.current -= 1) refreshEnded();
  }, [pending]);
  useEffect(
    () => () => {
      for (; opened.current > 0; opened.current -= 1) refreshEnded();
    },
    [],
  );

  useEffect(() => {
    const refresh = (force: boolean) => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      if (hold.current.paused || (adaptive && hold.current.pending)) return;
      if (!force && Date.now() - lastRefresh.current < MIN_GAP_MS) return;
      if (adaptive && slow.current >= 2 && Date.now() - lastRefresh.current < Math.max(seconds, SLOW_SECONDS) * 1000 - 500) return;
      lastRefresh.current = Date.now();
      if (adaptive) {
        opened.current += 1;
        refreshStarted();
      }
      startTransition(() => router.refresh());
    };
    const id = setInterval(() => refresh(true), seconds * 1000);
    const onWake = () => refresh(false);
    lastRefresh.current = Date.now();
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    window.addEventListener("online", onWake);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("online", onWake);
    };
  }, [router, seconds, adaptive]);

  // Keep "2 min ago" current.
  useEffect(() => {
    if (!status) return;
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, [status]);

  // A refresh has finished: the page now shows what's current (to the clock's last tick).
  if (pending !== wasPending) {
    setWasPending(pending);
    if (!pending) setUpdatedAt(now);
  }

  if (!status) return null;
  if (variant === "line") {
    if (!online) return null;
    const mins = Math.floor((Math.max(now, updatedAt) - updatedAt) / 60000);
    return (
      <span className={`whitespace-nowrap ${className}`}>
        <span aria-hidden className="mr-1 inline-block size-2 rounded-full bg-success align-middle" />
        {mins < 1 ? "Updated just now" : `Updated ${mins} min ago`}
      </span>
    );
  }
  const minutes = Math.floor((Math.max(now, updatedAt) - updatedAt) / 60000);
  const at = new Date(updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return (
    <p className={`${variant === "short" ? "text-sm" : "text-xs"} print:hidden ${online ? "text-muted" : "font-semibold text-danger"} ${className}`}>
      {online ? (
        <>
          <span aria-hidden className="mr-1 inline-block size-2 rounded-full bg-success align-middle" />
          {variant === "short" ? "" : "Updates on its own · "}
          {minutes < 1 ? "Updated just now" : `Updated ${minutes} min ago`}
        </>
      ) : (
        `Offline. Showing what loaded at ${at}. This page updates again when you're back online.`
      )}
    </p>
  );
}

/**
 * Refreshes the page once, when a moment on the clock comes (sign-up's opening day starting at midnight in the
 * event's time zone), so every line about it changes together (design lesson L19). Only within the next day:
 * further off, someone reloading the page is enough.
 */
export function RefreshAt({ at }: { at: string }) {
  const router = useRouter();
  useEffect(() => {
    const wait = new Date(at).getTime() - Date.now();
    if (!(wait > 0) || wait > 24 * 60 * 60 * 1000) return;
    // A moment after, so the server's clock has passed it too.
    const t = setTimeout(() => router.refresh(), wait + 2000);
    return () => clearTimeout(t);
  }, [at, router]);
  return null;
}
