"use client";

import * as Sentry from "@sentry/nextjs";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useSyncExternalStore } from "react";
import { confirmDialog } from "@/components/confirm-dialog";
import { hasOpenNames, leaveOpenNames } from "@/components/open-names";

/**
 * Everything on a page that isn't saved yet (a volunteer job's page, band registration): an item to bring
 * saving itself ("saving", or "failed"), and a shift or item to bring typed in but not added
 * ("unadded"). The job's pinned bar reads it to say what's not saved, and to wait or ask before leaving.
 */
/** "incomplete": typed but not saveable yet (a half-typed phone number); leaving asks, nothing shows as saving. */
/** line: what's waiting, in the step bar's words ("1 item not added"); the bar says "Not saved" without one. */
type Entry = { kind: "saving" | "failed" | "unadded" | "incomplete"; flush?: () => void; line?: string };

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
let version = 0;
/** How long a save on its way can go without an answer before it shows as not saved. */
const NO_ANSWER_MS = 15_000;
const watchdogs = new Map<string, ReturnType<typeof setTimeout>>();
/** How to send each form's save again, if one never gets an answer. */
const retries = new Map<string, () => void>();

/** Registers how to send a form's save again; returns the way to forget it. */
export function onRetry(key: string, fn: () => void) {
  retries.set(key, fn);
  return () => {
    if (retries.get(key) === fn) retries.delete(key);
  };
}

export function setPending(key: string, entry: Entry | null) {
  clearTimeout(watchdogs.get(key));
  watchdogs.delete(key);
  // A save that's been sent (saving, nothing left to wait for): if no answer comes, it never sits on
  // "Saving…" forever. It shows as not saved, with Try again, and the team hears about it.
  if (entry?.kind === "saving" && !entry.flush) {
    watchdogs.set(
      key,
      setTimeout(() => {
        if (entries.get(key) !== entry) return;
        setPending(key, { kind: "failed", flush: retries.get(key) });
        if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("save-no-answer", { detail: key }));
        Sentry.captureMessage("Autosave got no answer", { level: "warning", extra: { key, path: typeof location !== "undefined" ? location.pathname : null } });
      }, NO_ANSWER_MS),
    );
  }
  const before = entries.get(key);
  if (entry) entries.set(key, entry);
  else if (!entries.delete(key)) return;
  // The same state again (a form saying "saving" at every letter typed): nothing a reader shows changed, so nothing
  // re-renders. The entry is still replaced, so the newest flush is the one used.
  if (entry && before && before.kind === entry.kind && before.line === entry.line && Boolean(before.flush) === Boolean(entry.flush)) return;
  version++;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function pendingCounts() {
  const counts = { saving: 0, failed: 0, unadded: 0, incomplete: 0, line: undefined as string | undefined };
  entries.forEach((e) => {
    counts[e.kind]++;
    if (e.kind !== "saving" && e.line && !counts.line) counts.line = e.line;
  });
  return counts;
}

/** The counts, kept up to date. */
export function usePendingCounts() {
  useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
  return pendingCounts();
}

/** Saves whatever is waiting to save itself, now. */
export function flushPending() {
  entries.forEach((e) => e.flush?.());
}

/** Resolves true once nothing is saving, false if a save fails or it takes too long. */
export function settled(timeoutMs = 8000) {
  return new Promise<boolean>((resolve) => {
    const check = () => {
      const c = pendingCounts();
      if (c.failed) return finish(false);
      if (!c.saving) return finish(true);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    const stop = subscribe(check);
    function finish(ok: boolean) {
      clearTimeout(timer);
      stop();
      resolve(ok);
    }
    check();
  });
}

/** Whether a form's boxes differ from what it started with (hidden fields don't count). */
export function formChanged(form: HTMLFormElement) {
  return [...form.elements].some((el) => {
    if (el instanceof HTMLInputElement) {
      if (el.type === "hidden" || el.type === "submit" || el.type === "button") return false;
      if (el.type === "checkbox" || el.type === "radio") return el.checked !== el.defaultChecked;
      return el.value !== el.defaultValue;
    }
    if (el instanceof HTMLTextAreaElement) return el.value !== el.defaultValue;
    if (el instanceof HTMLSelectElement) return [...el.options].some((o) => o.selected !== o.defaultSelected);
    return false;
  });
}

/** For a form that adds or edits with its own button: notes when something's typed in but not saved. */
export function useUnadded() {
  const key = useId();
  useEffect(() => () => setPending(key, null), [key]);
  return useCallback((form: HTMLFormElement) => setPending(key, formChanged(form) ? { kind: "unadded" } : null), [key]);
}

/**
 * While anything on the page isn't saved: closing the tab asks first, switching apps saves at once,
 * and a link to another page waits for pending saves, then goes. If a save failed, or something is
 * typed but not added, it asks first, naming what would be lost.
 */
export function useLeaveGuard(what = "A change", words?: { keep?: string; unsavedTitle?: string }) {
  const keep = words?.keep ?? "Stay here";
  const unsavedTitle = words?.unsavedTitle ?? "Leave without saving it?";
  const router = useRouter();
  const counts = usePendingCounts();
  const unsaved = counts.saving + counts.failed + counts.unadded + counts.incomplete > 0;
  const leaving = useRef(false);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden") flushPending();
    };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", flushPending);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", flushPending);
    };
  }, []);

  useEffect(() => {
    const guard = (e: MouseEvent) => {
      const c = pendingCounts();
      // A name open for editing (Edit beside an item's or a job's name) counts as a way out to handle, including a
      // link to another part of the same page ("?station=…", More options), spec 2026-12-08 1a.
      const names = hasOpenNames();
      if (!names && !c.saving && !c.failed && !c.unadded && !c.incomplete) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      const href = a.getAttribute("href") ?? "";
      if (!href.startsWith("/") && !(names && href.startsWith("?"))) return;
      e.preventDefault();
      e.stopPropagation();
      if (leaving.current) return;
      leaving.current = true;
      void (async () => {
        // Save the open name (or ask first on a published event); if it can't be saved, stay, with the field saying why.
        if (names && !(await leaveOpenNames())) {
          leaving.current = false;
          return;
        }
        // Let the page take the closed box off its "not saved" line before checking what's left.
        if (names) await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
        flushPending();
        const saved = await settled();
        // Something isn't filled in: show which boxes (each says why) before asking.
        if (pendingCounts().incomplete) document.querySelectorAll("form").forEach((f) => !f.noValidate && f.checkValidity());
        const go =
          (saved && !pendingCounts().unadded && !pendingCounts().incomplete) ||
          (await confirmDialog(
            saved
              ? { title: unsavedTitle, message: "Something you typed isn't added or saved yet.", confirmLabel: "Leave anyway", cancelLabel: keep }
              : { title: "Leave before it saves?", message: `${what} isn't saved.`, confirmLabel: "Leave anyway", cancelLabel: keep },
          ));
        leaving.current = false;
        if (go) router.push(href, { scroll: new URL(href, location.href).pathname !== location.pathname });
      })();
    };
    document.addEventListener("click", guard, true);
    return () => document.removeEventListener("click", guard, true);
  }, [router, what, keep, unsavedTitle]);

  return counts;
}
