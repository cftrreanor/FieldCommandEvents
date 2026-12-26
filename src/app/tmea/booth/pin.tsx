"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { LINK } from "@/components/setup-parts";
import { lockedWords } from "@/lib/kiosk-rules";
import type { PinAnswer } from "./send";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];
const key = "min-h-14 rounded-lg border border-field-border bg-surface text-2xl font-semibold hover:border-brand hover:bg-brand-soft aria-disabled:opacity-50";

/** The PIN to leave booth mode, by the buttons or the laptop's keyboard. Only the server checks it. */
export function BoothPin({ waiting, online, check, onBack, titleRef }: { waiting: number; online: boolean; check: (pin: string) => Promise<PinAnswer>; onBack: () => void; titleRef: RefObject<HTMLHeadingElement | null> }) {
  const [digits, setDigits] = useState("");
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Leaving takes this laptop's pass away, so nobody saved here could be sent afterward.
  const stuck = waiting > 0 || !online;

  const press = async (k: string) => {
    if (busy || leaving || stuck) return;
    setError(null);
    if (k === "⌫") return setDigits(digits.slice(0, -1));
    const next = (digits + k).slice(0, 4);
    setDigits(next);
    if (next.length < 4) return;
    setBusy(true);
    const r = await check(next).catch(() => ({ status: "error" }) as const);
    setBusy(false);
    setDigits("");
    if (r.status === "ok") {
      setLeaving(true);
      window.location.replace("/login?next=/admin/booth");
    } else if (r.status === "locked") setError(lockedWords(new Date(r.until)));
    else setError(r.status === "wrong" ? "That PIN didn't match. Try again." : "We couldn't check the PIN. Try again in a moment.");
  };
  const latest = useRef(press);
  useEffect(() => {
    latest.current = press;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) void latest.current(e.key);
      else if (e.key === "Backspace") void latest.current("⌫");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-6 text-center">
      <h1 ref={titleRef} tabIndex={-1} className="text-4xl font-medium tracking-tight outline-none">
        Booth PIN
      </h1>
      {stuck ? (
        <div className="mt-4 max-w-md space-y-2 text-lg">
          <p className="font-semibold">{online ? "Hang on, we're still sending" : "This laptop is offline"}</p>
          <p>{waiting ? `${waiting} ${waiting === 1 ? "person is" : "people are"} saved here and not sent yet. You can leave booth mode once they're sent.` : "You can leave booth mode when it's back online."}</p>
        </div>
      ) : (
        <>
          <p className="mt-2 text-lg">{leaving ? "Opening the sign-in page" : "Enter the PIN to leave booth mode"}</p>
          <div role="img" aria-label={`${digits.length} of 4 numbers entered`} className="mt-6 flex gap-3">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`flex size-14 items-center justify-center rounded-lg border text-3xl ${i === digits.length ? "border-2 border-brand" : "border-field-border"}`}>
                {i < digits.length ? "•" : ""}
              </span>
            ))}
          </div>
          <p aria-live="assertive" className={`mt-4 min-h-6 font-semibold ${error ? "text-danger" : ""}`}>
            {busy ? "Checking the PIN" : error}
          </p>
          <div className="mt-2 grid w-72 grid-cols-3 gap-3">
            {KEYS.map((k, i) =>
              k ? (
                <button key={k} type="button" aria-label={k === "⌫" ? "Delete" : undefined} aria-disabled={busy || leaving || undefined} onClick={() => void press(k)} className={key}>
                  {k}
                </button>
              ) : (
                <span key={i} />
              ),
            )}
          </div>
          <p className="mt-6">Forgot it? Set a new one on your phone, under Hours and drawing times.</p>
        </>
      )}
      <button type="button" onClick={onBack} className={`${LINK} mt-2 min-h-11`}>
        Back to the wheel
      </button>
    </main>
  );
}
