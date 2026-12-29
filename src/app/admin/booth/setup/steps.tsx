"use client";

import { useState, useTransition, type ReactNode } from "react";
import { FILLED, OUTLINE } from "@/components/setup-parts";
import { LAPTOP_PATH } from "@/lib/booth-floor";
import { startBoothMode } from "../floor-actions";
import { usePin } from "../pin-boxes";
import { BOX } from "../ui";

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4 px-4 py-4 sm:px-6">
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft font-semibold text-brand dark:text-foreground">
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </li>
  );
}

/** `running`: booth mode is on somewhere already, and starting here turns that one off. */
export function SetupSteps({ campaign, running }: { campaign: string; running: boolean }) {
  const { check, boxes } = usePin();
  const [error, setError] = useState<string | null>(null);
  const [busy, go] = useTransition();
  const start = () => {
    const pin = check();
    if (!pin) return;
    setError(null);
    go(async () => {
      try {
        const res = await startBoothMode(campaign, pin);
        if (res.error) return setError(res.error);
        // Back can't lead from the wheel to the admin's pages.
        window.location.replace(LAPTOP_PATH);
        await new Promise(() => {});
      } catch {
        setError("We couldn't start booth mode. Check the laptop's connection, then try again.");
      }
    });
  };
  return (
    <>
      <p className="mt-4 rounded-lg bg-brand-soft px-4 py-3 text-sm font-semibold lg:hidden">Open this page on the booth laptop to do these steps.</p>
      <ol className={`mt-4 ${BOX}`}>
        <Step n={1} title="Plug in the monitor">
          <p className="mt-1">In the laptop&apos;s display settings, choose Extend, not Mirror. That lets each one show something different.</p>
        </Step>
        <Step n={2} title="Put the drawing on the monitor">
          <p className="mt-1">It opens in a new window. Drag it to the monitor, then click Full screen.</p>
          <form action="/admin/booth/screen" method="post" target="booth-screen" onSubmit={() => window.open("", "booth-screen", "popup,width=1280,height=720")} className="mt-3 hidden lg:block">
            <button type="submit" className={OUTLINE}>
              Open the booth screen
            </button>
          </form>
        </Step>
        <Step n={3} title="Choose a PIN">
          <p className="mt-1">You&apos;ll need these 4 digits to leave booth mode.</p>
          <div className="mt-3 hidden max-w-[420px] lg:block">{boxes}</div>
        </Step>
        <Step n={4} title="Put the wheel on the laptop">
          <p className="mt-1">This signs you out on the laptop, so visitors can&apos;t reach your account. Your phone stays signed in, and the monitor keeps going.</p>
          {running && <p className="mt-2 font-semibold">Booth mode is already on. Starting it here turns it off on the other laptop.</p>}
          <div className="mt-3 hidden lg:block">
            <button type="button" aria-disabled={busy || undefined} onClick={() => !busy && start()} className={FILLED}>
              {busy ? "Starting…" : "Start booth mode"}
            </button>
            <p aria-live="polite" className="mt-2 text-sm font-semibold text-danger">
              {error}
            </p>
          </div>
        </Step>
      </ol>
    </>
  );
}
