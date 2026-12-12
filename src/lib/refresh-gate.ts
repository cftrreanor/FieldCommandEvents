// The event-day page's background refresh and its taps (M3, built-page check EV36): Next.js runs a page refresh and a
// server action one after the other, so a tap made while a refresh is still loading isn't sent until that refresh
// ends. The 8-second "didn't save" limit counts from then, not from the tap, so a slow refresh on weak signal doesn't
// make a tap look failed. Pure, so `npm test` covers it.

let inFlight = 0;
let waiters: (() => void)[] = [];

/** A background refresh started. */
export function refreshStarted() {
  inFlight += 1;
}

/** A background refresh ended (loaded, or gave up). */
export function refreshEnded() {
  inFlight = Math.max(0, inFlight - 1);
  if (inFlight === 0) waiters.splice(0).forEach((go) => go());
}

/**
 * Resolves when no background refresh is loading: right away, or when the current one ends. Never waits longer than
 * `capMs`, so a refresh that never reports back can't hold a tap's limit forever.
 */
export function whenNoRefresh(capMs = 15_000): Promise<void> {
  if (inFlight === 0) return Promise.resolve();
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      waiters = waiters.filter((w) => w !== go);
      resolve();
    }, capMs);
    const go = () => {
      clearTimeout(t);
      resolve();
    };
    waiters.push(go);
  });
}

/**
 * Calls `onLate` `ms` after `ready` resolves, unless cancelled first (the answer came back). Returns the cancel.
 */
export function limitAfter(ready: Promise<void>, ms: number, onLate: () => void): () => void {
  let done = false;
  let t: ReturnType<typeof setTimeout> | undefined;
  void ready.then(() => {
    if (!done) t = setTimeout(() => !done && onLate(), ms);
  });
  return () => {
    done = true;
    if (t) clearTimeout(t);
  };
}
