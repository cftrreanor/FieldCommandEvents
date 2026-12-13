"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { confirmDialog } from "@/components/confirm-dialog";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { InfoButton, InfoPanel } from "@/app/dashboard/team/team-parts";
import { endKiosk, startKiosk } from "@/app/kiosk/actions";
import { KIOSK_PATH, validPin } from "@/lib/kiosk-rules";

// The sign-up kiosk in the event page's Links to share, Sign-up page row (spec 2026-12-13, screens 01, 01b, 02; moved there by the owner, 2026-12-13): Start sign-up
// kiosk and its drawer, or End kiosk while one runs on another device.

// Links to share's "Sign-up page" row (owner, 2026-12-13): the row's other actions are links, so these match them.
const START = "inline-flex min-h-11 items-center whitespace-nowrap font-medium text-brand underline-offset-4 hover:underline";
const END = "inline-flex min-h-11 items-center whitespace-nowrap font-medium text-danger underline underline-offset-4";
const FILLED =
  "inline-flex min-h-11 w-full items-center justify-center rounded-md bg-brand px-4 text-base font-semibold text-brand-foreground hover:bg-brand-hover";

export type KioskStatus = { running: boolean; startedAt: string; people: number } | null;

/** The kiosk's button for the card's row of buttons: Start, or End while one runs. */
export function KioskButton({
  eventId,
  eventName,
  orgName,
  hasLogo,
  running,
}: {
  eventId: string;
  eventName: string;
  orgName: string;
  hasLogo: boolean;
  running: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  if (running)
    return (
      <button
        type="button"
        disabled={ending}
        className={END}
        onClick={async () => {
          const ok = await confirmDialog({
            title: "End the sign-up kiosk?",
            message: "The device running it shows that the kiosk has ended. Everyone who signed up on it stays signed up.",
            confirmLabel: "End kiosk",
            danger: true,
          });
          if (!ok) return;
          setEnding(true);
          const res = await endKiosk(eventId);
          setEnding(false);
          if (res.error) await confirmDialog({ title: "Couldn't end the kiosk", message: res.error, confirmLabel: "OK" });
          router.push(`/dashboard/events/${eventId}?kiosk=ended#share`, { scroll: false });
          router.refresh();
        }}
      >
        {ending ? "Ending…" : "End kiosk"}
      </button>
    );
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={START}>
        Start sign-up kiosk
      </button>
      <StartDrawer open={open} onClose={() => setOpen(false)} eventId={eventId} eventName={eventName} orgName={orgName} hasLogo={hasLogo} />
    </>
  );
}

/** The line under the card's buttons: what the kiosk is for, or the one running now (01b). */
export function KioskLine({ status, tz }: { status: KioskStatus; tz: string }) {
  if (status?.running) {
    const at = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(status.startedAt));
    return (
      <p className="text-sm text-muted">
        A kiosk is running on another device, started {at}. {status.people} {status.people === 1 ? "person has" : "people have"} signed up on it.
      </p>
    );
  }
  return <p className="text-sm text-muted">For a meeting: pass one device around, or set it at the door.</p>;
}

/** 18: the kiosk just ended, how many signed up on it, and the list of them. */
export function KioskEndedNote({ eventId, people, runId }: { eventId: string; people: number; runId: string }) {
  return (
    <p className="mt-4 rounded-lg border border-brand/25 bg-brand-soft px-4 py-3 text-sm">
      <span className="font-semibold">Kiosk ended.</span> {people} {people === 1 ? "person" : "people"} signed up on it.{" "}
      <Link
        href={`/dashboard/events/${eventId}/volunteers?kiosk=${runId}`}
        className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4 dark:text-foreground"
      >
        See who signed up
      </Link>
    </p>
  );
}

/** Four boxes for a PIN: one number box underneath, shown as four (digits only, the number keypad on phones). */
function PinBoxes({ value, onChange, label, hint, id }: { value: string; onChange: (v: string) => void; label: string; hint?: string; id: string }) {
  const box = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="relative mt-2 flex justify-center gap-3" onClick={() => box.current?.focus()}>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            aria-hidden
            className={`flex size-14 items-center justify-center rounded-lg border bg-surface text-2xl ${focused && i === Math.min(value.length, 3) ? "border-2 border-brand" : "border-field-border"}`}
          >
            {i < value.length ? "•" : ""}
          </span>
        ))}
        <input
          ref={box}
          id={id}
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          maxLength={4}
          value={value}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-2 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

function StartDrawer({
  open,
  onClose,
  eventId,
  eventName,
  orgName,
  hasLogo,
}: {
  open: boolean;
  onClose: () => void;
  eventId: string;
  eventName: string;
  orgName: string;
  hasLogo: boolean;
}) {
  const id = useId();
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [brand, setBrand] = useState(hasLogo);
  const [how, setHow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const start = async () => {
    if (busy) return;
    if (!validPin(pin)) return setError("Choose a PIN of 4 numbers.");
    if (pin !== again) return setError("The two PINs don't match. Type it again.");
    setBusy(true);
    setError(null);
    const data = new FormData();
    data.set("pin", pin);
    data.set("again", again);
    if (brand) data.set("brand", "1");
    const res = await startKiosk(eventId, {}, data).catch(() => ({ error: "We couldn't start the kiosk. Please try again." }));
    if ("started" in res && res.started) {
      // No organizer page behind the kiosk in this tab's history.
      window.location.replace(KIOSK_PATH);
      return;
    }
    setBusy(false);
    setError(res.error ?? "We couldn't start the kiosk. Please try again.");
  };
  return (
    <SetupDrawer
      open={open}
      title="Start sign-up kiosk"
      onClose={onClose}
      onEnter={start}
      foot={
        <DrawerFoot
          note={
            error ? (
              <p role="alert" className="text-sm font-semibold text-danger">
                {error}
              </p>
            ) : undefined
          }
        >
          <button type="button" onClick={start} aria-disabled={busy || undefined} className={FILLED}>
            {busy ? "Starting…" : "Start sign-up kiosk"}
          </button>
        </DrawerFoot>
      }
    >
      <div className="grid gap-5">
        <p className="text-sm">
          This device becomes a sign-up page for {eventName}. Each person signs up and gets an email. Nothing is remembered on the device.
        </p>
        <PinBoxes id={`${id}-pin`} label="Choose a 4-digit PIN" hint="You'll need it to leave the kiosk." value={pin} onChange={setPin} />
        <PinBoxes id={`${id}-again`} label="Type it again" value={again} onChange={setAgain} />
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input type="checkbox" checked={brand} onChange={(e) => setBrand(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]" />
          <span>Show {orgName}&apos;s logo and name on the welcome screen</span>
        </label>
        <div className="text-sm">
          <p className="flex items-start">
            <span>
              Lock the screen so people stay on this page: turn on Guided Access (iPhone or iPad) or screen pinning (Android)
            </span>
            <InfoButton name="How to lock the screen" open={how} controls={`${id}-how`} onClick={() => setHow(!how)} brandInDark />
          </p>
          {how && (
            <InfoPanel id={`${id}-how`}>
              <p>
                iPhone or iPad: in Settings, open Accessibility, then Guided Access, and turn it on. On the kiosk, press the side or top button three
                times to start it, and three times again with its passcode to stop it.
              </p>
              <p className="mt-2">
                Android: in Settings, search for &quot;pinning&quot; and turn on app pinning. Open the recent apps, tap the browser&apos;s icon, and
                choose Pin. To stop, hold Back and Overview together.
              </p>
            </InfoPanel>
          )}
        </div>
      </div>
    </SetupDrawer>
  );
}
