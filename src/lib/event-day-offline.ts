// Event day with no signal (issue 475): the Coordinator page is kept on the phone so a reload with no signal still
// shows the last good page. A small service worker (public/event-day-sw.js) keeps a copy of the page and the files it
// needs, only for event-day pages, only until event day's phone numbers close (24 hours at most), and serves it only
// when the network doesn't answer. The copy is deleted once the event is over and when someone signs out (owner,
// 2026-12-12).

import { HELD_KEY } from "./held-taps";

export const EVENT_DAY_SW = "/event-day-sw.js";
export const EVENT_DAY_SCOPE = "/dashboard/events/";
const DAY_MS = 24 * 60 * 60 * 1000;

const supported = () => typeof navigator !== "undefined" && "serviceWorker" in navigator && typeof window !== "undefined" && window.isSecureContext;

/** The app's own script and style files this page loaded, so the copy can start without a signal. */
function pageFiles(): string[] {
  const urls = new Set<string>();
  for (const e of performance.getEntriesByType("resource")) {
    const u = new URL(e.name, location.href);
    if (u.origin === location.origin && u.pathname.startsWith("/_next/static/")) urls.add(u.pathname + u.search);
  }
  document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>("script[src], link[rel=stylesheet][href], link[rel=preload][href]").forEach((el) => {
    const u = new URL("src" in el && el.src ? el.src : (el as HTMLLinkElement).href, location.href);
    if (u.origin === location.origin && u.pathname.startsWith("/_next/static/")) urls.add(u.pathname + u.search);
  });
  return [...urls];
}

/**
 * Keep this page on the phone until `until` (ms; 24 hours from now at most), or, with `until` of 0 or less, delete
 * the copy (the event is over). Quietly does nothing where service workers aren't allowed.
 */
export function keepPageOffline(until: number): (() => void) | undefined {
  if (!supported()) return;
  const url = location.pathname + location.search;
  if (until <= Date.now()) {
    void navigator.serviceWorker
      .getRegistration(EVENT_DAY_SCOPE)
      .then((reg) => reg?.active?.postMessage({ type: "forget" }))
      .catch(() => {});
    return;
  }
  const keepUntil = Math.min(until, Date.now() + DAY_MS);
  const tell = () =>
    navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: "keep", url, until: keepUntil, files: pageFiles() })).catch(() => {});
  void navigator.serviceWorker
    .register(EVENT_DAY_SW, { scope: EVENT_DAY_SCOPE })
    .then(tell)
    .catch(() => {});
  // Files the page loads a little later (a drawer's code) join the copy, and every 5 minutes the copy is fetched again,
  // so a reload with no signal shows a recent list.
  const first = setTimeout(() => void tell(), 10_000);
  const again = setInterval(() => navigator.onLine && void tell(), 5 * 60 * 1000);
  return () => {
    clearTimeout(first);
    clearInterval(again);
  };
}

/** Signing out: delete the page copy and anything held on this phone (owner, 2026-12-12). Never throws. */
export async function forgetEventDay() {
  try {
    window.localStorage.removeItem(HELD_KEY);
  } catch {
    // Nothing kept.
  }
  if (typeof caches === "undefined") return;
  try {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith("event-day-")).map((n) => caches.delete(n)));
  } catch {
    // Nothing kept.
  }
}
