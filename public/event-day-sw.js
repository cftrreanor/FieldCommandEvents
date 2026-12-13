// Event day with no signal (issue 475; src/lib/event-day-offline.ts). Registered by the Coordinator's Event day page
// with the scope /dashboard/events/. It keeps a copy of that page and the app files it loaded, and serves the copy
// only when the network doesn't answer, so a reload with no signal still shows the last good page. Everything else
// goes to the network untouched.
//
// Only the page itself asks for a copy ("keep", with the time it may be kept until: when event day's phone numbers
// close, 24 hours at most). The copy is refreshed every few minutes while the page is open, deleted once out of date,
// once the event is over ("forget"), on sign-out, and when the page answers that the person isn't signed in or allowed.

const PAGES = "event-day-pages-v1";
const FILES = "event-day-files-v1";
const UNTIL = "x-event-day-until";
const SAVED = "x-event-day-saved";
const DAY_MS = 24 * 60 * 60 * 1000;
/** A kept copy older than this is fetched again when the page says "keep". */
const FRESH_MS = 5 * 60 * 1000;
/** How long a reload waits for the network before showing the copy. */
const WAIT_MS = 6000;
const PAGE = /^\/dashboard\/events\/[^/]+\/contest-day\/?$/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(purge().then(() => self.clients.claim())));

self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.type === "keep" && typeof d.url === "string" && typeof d.until === "number") {
    event.waitUntil(keep(d.url, Math.min(d.until, Date.now() + DAY_MS), Array.isArray(d.files) ? d.files : []));
  } else if (d.type === "forget") {
    event.waitUntil(Promise.all([caches.delete(PAGES), caches.delete(FILES)]));
  }
});

const until = (res) => Number(res.headers.get(UNTIL) || 0);
const saved = (res) => Number(res.headers.get(SAVED) || 0);

/** A copy of a response with the time it may be kept until and when it was saved. */
async function stamped(res, keepUntil, savedAt = Date.now()) {
  const headers = new Headers(res.headers);
  headers.set(UNTIL, String(keepUntil));
  headers.set(SAVED, String(savedAt));
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers });
}

function isPage(url) {
  return url.origin === self.location.origin && PAGE.test(url.pathname);
}

/** Deletes every copy that's out of date; with none left, the app files go too. */
async function purge() {
  const pages = await caches.open(PAGES);
  const keys = await pages.keys();
  let left = 0;
  for (const req of keys) {
    const res = await pages.match(req);
    if (!res || until(res) <= Date.now()) await pages.delete(req);
    else left += 1;
  }
  if (left === 0) await caches.delete(FILES);
}

async function keep(path, keepUntil, files) {
  const url = new URL(path, self.location.origin);
  if (!isPage(url) || keepUntil <= Date.now()) return;
  const pages = await caches.open(PAGES);
  const have = await pages.match(url.href);
  if (have && Date.now() - saved(have) < FRESH_MS) {
    await pages.put(url.href, await stamped(have, keepUntil, saved(have)));
  } else {
    // The first visit, or a copy a few minutes old: fetch it now (the page has kept itself up to date since).
    try {
      const res = await fetch(url.href, { credentials: "same-origin", redirect: "manual" });
      if (res.ok && res.type === "basic") await pages.put(url.href, await stamped(res, keepUntil));
      else if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 500)) await pages.delete(url.href);
      else if (have) await pages.put(url.href, await stamped(have, keepUntil, saved(have)));
    } catch {
      if (have) await pages.put(url.href, await stamped(have, keepUntil, saved(have)));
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
  await purge();
}

/** The kept copy of a page, if it's still in date. */
async function copyOf(href) {
  const pages = await caches.open(PAGES);
  const res = await pages.match(href);
  if (!res) return null;
  if (until(res) <= Date.now()) {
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
        const old = await pages.match(href);
        // Only a copy the page asked for is refreshed; a page load never starts one by itself.
        if (!old) return;
        if (copy.ok && !copy.redirected && copy.type === "basic") {
          if (until(old) > Date.now()) await pages.put(href, await stamped(copy, until(old)));
          else await pages.delete(href);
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
