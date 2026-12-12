// Event day with no signal (issue 475; src/lib/event-day-offline.ts). Registered by the Coordinator's Event day page
// with the scope /dashboard/events/. It keeps a copy of that page and the app files it loaded, and serves the copy
// only when the network doesn't answer, so a reload with no signal still shows the last good page. Everything else
// goes to the network untouched. The copy is kept only until the time the page gives (when event day's phone
// numbers close, 24 hours at most), and is deleted once the event is over, on sign-out, or when the page answers that
// the person isn't signed in.

const PAGES = "event-day-pages-v1";
const FILES = "event-day-files-v1";
const UNTIL = "x-event-day-until";
const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a reload waits for the network before showing the copy. */
const WAIT_MS = 6000;
const PAGE = /^\/dashboard\/events\/[^/]+\/contest-day\/?$/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.type === "keep" && typeof d.url === "string" && typeof d.until === "number") {
    event.waitUntil(keep(d.url, Math.min(d.until, Date.now() + DAY_MS), Array.isArray(d.files) ? d.files : []));
  } else if (d.type === "forget") {
    event.waitUntil(Promise.all([caches.delete(PAGES), caches.delete(FILES)]));
  }
});

/** A copy of a response with the time it may be kept until. */
async function stamped(res, until) {
  const headers = new Headers(res.headers);
  headers.set(UNTIL, String(until));
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers });
}

function isPage(url) {
  return url.origin === self.location.origin && PAGE.test(url.pathname);
}

async function keep(path, until, files) {
  const url = new URL(path, self.location.origin);
  if (!isPage(url)) return;
  const pages = await caches.open(PAGES);
  const have = await pages.match(url.href);
  if (have) {
    await pages.put(url.href, await stamped(have, until));
  } else {
    // The first visit, before this worker was looking after the page: fetch a copy now.
    try {
      const res = await fetch(url.href, { credentials: "same-origin", redirect: "manual" });
      if (res.ok && res.type === "basic") await pages.put(url.href, await stamped(res, until));
    } catch {
      // No signal: the next visit keeps it.
    }
  }
  const store = await caches.open(FILES);
  await Promise.all(
    files
      .filter((f) => typeof f === "string" && f.startsWith("/_next/static/"))
      .map(async (f) => {
        if (await store.match(f)) return;
        try {
          const res = await fetch(f);
          if (res.ok) await store.put(f, res);
        } catch {
          // Next time.
        }
      }),
  );
}

/** The kept copy of a page, if it's still in date. */
async function copyOf(href) {
  const pages = await caches.open(PAGES);
  const res = await pages.match(href);
  if (!res) return null;
  if (Number(res.headers.get(UNTIL) || 0) <= Date.now()) {
    await pages.delete(href);
    return null;
  }
  return res;
}

async function page(request, event) {
  const href = request.url;
  const fresh = fetch(request).then((res) => {
    const copy = res.clone();
    event.waitUntil(
      (async () => {
        const pages = await caches.open(PAGES);
        if (copy.ok && !copy.redirected && copy.type === "basic") {
          const old = await pages.match(href);
          const until = old ? Number(old.headers.get(UNTIL) || 0) : Date.now() + DAY_MS;
          if (until > Date.now()) await pages.put(href, await stamped(copy, until));
        } else if (copy.redirected || (copy.status >= 300 && copy.status < 500)) {
          // Signed out, or no longer allowed: the copy goes.
          await pages.delete(href);
        }
      })().catch(() => {}),
    );
    return res;
  });
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), WAIT_MS));
  const first = await Promise.race([fresh.catch(() => null), timeout]);
  if (first) return first;
  const copy = await copyOf(href);
  if (copy) return copy;
  return fresh;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate" && isPage(url)) {
    event.respondWith(page(request, event));
    return;
  }
  // The app's own files never change at the same address: the kept one first, else the network.
  if (url.origin === self.location.origin && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches
        .open(FILES)
        .then((store) => store.match(url.pathname + url.search))
        .then((hit) => hit || fetch(request)),
    );
  }
});
