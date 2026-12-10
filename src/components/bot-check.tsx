"use client";

import { useEffect, useRef } from "react";

// The browser half of the bot check (lib/bot-check.ts). Cloudflare Turnstile
// adds a hidden "cf-turnstile-response" field to the form; it only shows a
// checkbox when something looks off. Renders nothing until the site key is set.

type Turnstile = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
/** The check is on in this build, so a send needs a token. */
export const botCheckOn = Boolean(SITE_KEY);
/** A form with `manualReset` dispatches this on itself after a real send, for a fresh pass. */
export const BOT_CHECK_RESET = "bot-check-reset";

/**
 * Waits (up to `ms`) for the form's pass from the check, for a send nobody tapped (back online after a request that
 * couldn't go). True once there's a token, or when the check is off.
 */
export async function waitForBotCheck(form: HTMLFormElement, ms = 15000): Promise<boolean> {
  if (!SITE_KEY) return true;
  const token = () => (form.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]')?.value ?? "") !== "";
  const until = Date.now() + ms;
  while (!token()) {
    if (Date.now() > until) return false;
    await new Promise((r) => setTimeout(r, 300));
  }
  return true;
}
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let loading: Promise<void> | null = null;
function loadTurnstile() {
  loading ??= new Promise<void>((resolve, reject) => {
    if (window.turnstile) return resolve();
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error("Couldn't load the security check"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * Put inside a public form, above its submit button. Cloudflare's check (about 1.5 MB) loads only once
 * someone starts using the form (a tap, a click, or a key in it), not when the page opens: pages stay fast,
 * and the check still has the seconds it takes to fill the form in to finish. If they send before it's
 * ready, the volunteer sign-up waits for the pass (waitForBotCheck) before sending; other forms get the server's
 * "wait a moment" (BOT_CHECK_FAILED). `eager`: load straight away, for a step whose first tap is often the send
 * (the confirm step, the sign-up's review).
 */
export function BotCheck({ eager = false, manualReset = false }: { eager?: boolean; manualReset?: boolean } = {}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!SITE_KEY || !el) return;
    let id: string | undefined;
    let gone = false;
    let started = false;
    const form = el.closest("form");
    const start = () => {
      if (started) return;
      started = true;
      loadTurnstile()
        .then(() => {
          if (!gone && window.turnstile) id = window.turnstile.render(el, { sitekey: SITE_KEY, appearance: "interaction-only" });
        })
        .catch(() => {});
    };
    const firstUse = ["focusin", "pointerdown", "keydown"] as const;
    // A form with no wrapper (shouldn't happen): load straight away, as before.
    if (!form || eager) start();
    else for (const type of firstUse) form.addEventListener(type, start, { once: true });
    // Each pass works once: after the form is sent, get a fresh one for the next try. With `manualReset`, only when
    // the form says it really sent (a send held back while offline keeps its pass: Engineer 5, TMEA built check).
    const reset = () => setTimeout(() => id !== undefined && window.turnstile?.reset(id), 1000);
    const onSubmit = () => {
      start();
      if (!manualReset) reset();
    };
    form?.addEventListener("submit", onSubmit);
    if (manualReset) form?.addEventListener(BOT_CHECK_RESET, reset);
    return () => {
      gone = true;
      for (const type of firstUse) form?.removeEventListener(type, start);
      form?.removeEventListener("submit", onSubmit);
      form?.removeEventListener(BOT_CHECK_RESET, reset);
      if (id !== undefined) window.turnstile?.remove(id);
    };
  }, [eager, manualReset]);
  if (!SITE_KEY) return null;
  return <div ref={ref} />;
}
