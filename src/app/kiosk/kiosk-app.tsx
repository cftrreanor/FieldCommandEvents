"use client";

import { TrustProvider } from "@/components/trust-context";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { KioskContext, type KioskMode } from "@/components/kiosk-mode";
import { LineIcon } from "@/components/line-icon";
import { Card } from "@/components/ui";
import { brand as product } from "@/lib/brand";
import type { EventFile } from "@/lib/event-files";
import { fileMeta } from "@/lib/file-meta";
import { ERASE_COUNTDOWN_S, IDLE_MS, KIOSK_PATH, PAUSED_RESET_MS, RESET_MS, SPOTS_REFRESH_MS, lockedWords } from "@/lib/kiosk-rules";
import { SignupForm } from "../e/[slug]/volunteer/signup-form";
import type { SignupState } from "../e/[slug]/volunteer/save-signup";
import { FILLED, OUTLINE } from "../e/[slug]/volunteer/step-parts";
import { kioskPin, kioskRunning, kioskSpots } from "./actions";
import { FileViewer } from "./file-viewer";
import type { KioskData } from "./load";

// The volunteer sign-up kiosk's screens around today's sign-up form (docs/design-specs/2026-12-13-volunteer-kiosk.md):
// welcome (03, 03b, 15b, 17, 17b), the file viewer (03d), Signed up (11, 11b), Still signing up? (12), Start over?
// (12b), and the organizer's PIN (13, 14). Each person gets a freshly mounted form; nothing is kept on the device.

type Screen = "welcome" | "form" | "done" | "pin" | "file" | "ended" | "closed";
type Done = { firstName: string; email: string; emailFailed: boolean; picked: { title: string; detail: string }[] };

const HEAD_BUTTON = "inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-white underline underline-offset-4";

/** The kiosk's header: our logo (not a link: nothing leaves the kiosk), the account's logo when branded, and one button. */
function KioskHeader({ logo, children }: { logo: string | null; children?: ReactNode }) {
  return (
    <header className="bg-header text-header-foreground">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Image src="/logo.png" alt={product.name} width={78} height={48} preload className="h-11 w-auto sm:h-12" />
          {logo && (
            <>
              <span aria-hidden className="h-9 w-px shrink-0 bg-white/35" />
              <span className="flex h-11 min-w-0 items-center rounded-md bg-white px-2 py-1 sm:h-12">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logo} alt="Organizer logo" className="max-h-full max-w-[9rem] object-contain sm:max-w-[12rem]" />
              </span>
            </>
          )}
        </div>
        {children}
      </div>
    </header>
  );
}

/** 03c: the kiosk has ended (or this device has none). No way to start one here. */
export function KioskEnded() {
  return (
    <>
      <KioskHeader logo={null} />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
        <Card>
          <h1 className="text-xl font-semibold">This kiosk has ended</h1>
          <p className="mt-1 text-muted">Please hand this device back to an organizer.</p>
        </Card>
      </main>
    </>
  );
}

export function KioskApp({
  data,
  band,
  logo,
  group,
  heading,
  short,
  keepsHistory,
  action,
  pin,
}: {
  data: KioskData;
  band: boolean;
  logo: string | null;
  group: string | null;
  heading: ReactNode;
  short: ReactNode;
  keepsHistory: boolean;
  action: (prev: SignupState, formData: FormData) => Promise<SignupState>;
  pin: { off: boolean; lockedUntil: string | null };
}) {
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>(data.state === "closed" ? "closed" : "welcome");
  // A new key per person: a freshly mounted form, nothing carried over.
  const [formKey, setFormKey] = useState(0);
  const [thanks, setThanks] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [file, setFile] = useState<EventFile | null>(null);
  // Where Cancel on the PIN goes back to, and where the file viewer was opened from.
  const [pinFrom, setPinFrom] = useState<Screen>("welcome");
  const [fileFrom, setFileFrom] = useState<Screen>("welcome");
  const [online, setOnline] = useState(true);
  const [spots, setSpots] = useState<Record<string, number> | null>(null);
  const [asking, setAsking] = useState(false); // 12b
  const [erasing, setErasing] = useState<number | null>(null); // 12: seconds left
  const dirty = useRef(false);
  const lastTap = useRef(0);
  const fileFromRef = useRef(fileFrom);
  useEffect(() => {
    fileFromRef.current = fileFrom;
  }, [fileFrom]);
  const screenRef = useRef(screen);
  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);
  const root = useRef<HTMLDivElement>(null);

  // Erase everything and go to the welcome screen. History gets a new top entry, so Back and Forward stay on 03.
  const reset = useCallback(
    (after?: "thanks") => {
      setAsking(false);
      setErasing(null);
      setDone(null);
      setFile(null);
      setThanks(after === "thanks");
      dirty.current = false;
      setFormKey((k) => k + 1);
      setScreen("welcome");
      window.history.pushState({ kiosk: "home" }, "", "/kiosk");
      window.scrollTo(0, 0);
      // Fresh open spots and counts, and whether the kiosk still runs.
      router.refresh();
      void kioskRunning().then((s) => {
        if (s === "ended") setScreen("ended");
        else if (s === "closed") setScreen("closed");
      });
    },
    [router],
  );

  // History: this page sits on two entries, so Back on the welcome screen stays here.
  useEffect(() => {
    window.history.replaceState({ kiosk: "base" }, "", "/kiosk");
    window.history.pushState({ kiosk: "home" }, "", "/kiosk");
    lastTap.current = Date.now();
    const onPop = (e: PopStateEvent) => {
      const st = e.state as { kiosk?: string; vs?: unknown } | null;
      const now = screenRef.current;
      if (now === "form") {
        // The form's own steps are its business. Back past its first step: the welcome screen, after asking when
        // something is picked or typed.
        if (st?.vs) return;
        if (dirty.current) {
          window.history.pushState({ kiosk: "form" }, "", "/kiosk");
          setAsking(true);
          return;
        }
        setFormKey((k) => k + 1);
        setScreen("welcome");
        window.history.pushState({ kiosk: "home" }, "", "/kiosk");
        return;
      }
      // Anywhere else, Back and Forward stay put (the file viewer closes).
      if (now === "file") setScreen(fileFromRef.current);
      window.history.pushState({ kiosk: "home" }, "", "/kiosk");
    };
    // A page brought back from the browser's cache starts over.
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) reset();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("pageshow", onShow);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Online or not (15, 15b).
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  // Any tap or key counts as someone still there (a ref only: nothing re-renders while typing, E9).
  useEffect(() => {
    const tap = () => {
      lastTap.current = Date.now();
    };
    document.addEventListener("pointerdown", tap, true);
    document.addEventListener("keydown", tap, true);
    document.addEventListener("input", tap, true);
    return () => {
      document.removeEventListener("pointerdown", tap, true);
      document.removeEventListener("keydown", tap, true);
      document.removeEventListener("input", tap, true);
    };
  }, []);

  // 12: after 60 seconds with no taps on any step after the welcome screen (the file viewer too), a solid screen
  // counts down from 30, then erases.
  const counting = screen === "form" || screen === "file";
  useEffect(() => {
    if (!counting) return;
    lastTap.current = Date.now();
    const timer = window.setInterval(() => {
      const quiet = Date.now() - lastTap.current;
      if (quiet < IDLE_MS) return;
      const left = ERASE_COUNTDOWN_S - Math.floor((quiet - IDLE_MS) / 1000);
      if (left <= 0) reset();
      else setErasing(left);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [counting, reset]);

  // 05: open spots refreshed every 30 seconds, quietly, while someone is picking.
  useEffect(() => {
    if (screen !== "form") return;
    const timer = window.setInterval(() => {
      if (navigator.onLine) void kioskSpots().then((s) => s && setSpots(s)).catch(() => {});
    }, SPOTS_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [screen]);

  // Kiosk fields: no autofill, autocorrect, or spell check, and names the browser can't recognize, so it saves nothing.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const salt = Math.random().toString(36).slice(2, 8);
    const harden = () => {
      el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea").forEach((f) => {
        if (f.dataset.kiosk || (f instanceof HTMLInputElement && ["hidden", "checkbox", "radio"].includes(f.type))) return;
        f.dataset.kiosk = "1";
        f.setAttribute("autocomplete", "off");
        f.setAttribute("autocorrect", "off");
        f.setAttribute("spellcheck", "false");
        if (!f.getAttribute("name")) f.setAttribute("name", `k${salt}${Math.random().toString(36).slice(2, 8)}`);
      });
    };
    harden();
    const watch = new MutationObserver(harden);
    watch.observe(el, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);

  const startOver = () => {
    if (dirty.current) setAsking(true);
    else reset();
  };

  const mode: KioskMode = useMemo(
    () => ({
      done: (who, picked) => {
        setDone({ ...who, picked });
        dirty.current = false;
        setScreen("done");
        window.history.pushState({ kiosk: "home" }, "", "/kiosk");
        window.scrollTo(0, 0);
      },
      stop: (why) => {
        dirty.current = false;
        setScreen(why);
        router.refresh();
      },
      dirty: (any) => {
        dirty.current = any;
      },
      restart: () => reset(),
      online,
      spots,
    }),
    [online, spots, reset, router],
  );

  const openFile = (f: EventFile) => {
    setFileFrom(screen);
    setFile(f);
    setScreen("file");
    window.scrollTo(0, 0);
  };

  let body: ReactNode;
  let headRight: ReactNode = null;
  if (screen === "ended") {
    return <KioskEnded />;
  } else if (screen === "pin") {
    body = <PinPad eventId={data.event.id} start={pin} onCancel={() => setScreen(pinFrom)} />;
  } else if (screen === "done" && done) {
    body = <SignedUp done={done} onNext={() => reset("thanks")} />;
  } else if (screen === "file" && file) {
    headRight = (
      <button type="button" onClick={startOver} className={HEAD_BUTTON}>
        Start over
      </button>
    );
    body = <FileViewer file={file} onBack={() => setScreen(fileFrom)} />;
  } else if (screen === "form") {
    headRight = (
      <button type="button" onClick={startOver} className={HEAD_BUTTON}>
        Start over
      </button>
    );
  } else {
    headRight = (
      <button
        type="button"
        onClick={() => {
          setPinFrom(screen);
          setScreen("pin");
        }}
        className={HEAD_BUTTON}
      >
        <LineIcon name="lock" className="size-4" />
        Organizer
      </button>
    );
    body = (
      <Welcome
        data={data}
        band={band}
        group={group}
        heading={heading}
        thanks={thanks}
        online={online}
        closed={screen === "closed"}
        onStart={() => {
          setThanks(false);
          window.history.pushState({ kiosk: "form" }, "", "/kiosk");
          setScreen("form");
          window.scrollTo(0, 0);
        }}
        onFile={openFile}
      />
    );
  }

  return (
    <KioskContext value={mode}>
      <div ref={root} className="contents">
        <KioskHeader logo={logo}>{headRight}</KioskHeader>
        {screen === "form" && band && short}
        {/* Tablets get today's 640 px column. The form is mounted only while someone is signing up. */}
        {screen === "form" ? (
          <main className="mx-auto w-full max-w-[640px] flex-1 px-4 py-4 sm:py-8">
            {!band && <div className="[&_header]:mt-0">{short}</div>}
            <div className="mt-4">
              <TrustProvider
                value={{ organizer: data.orgName ?? data.event.name, lastDay: data.event.endsOn, slug: data.event.slug, keepsHistory }}
              >
                <SignupForm
                  key={formKey}
                  action={action}
                  spots={async () => (await kioskSpots()) ?? {}}
                  stations={data.stations}
                  vol
                  tz={data.event.tz}
                  zone={data.event.zone}
                />
              </TrustProvider>
            </div>
          </main>
        ) : (
          <main className="mx-auto w-full max-w-[640px] flex-1">{body}</main>
        )}
        {erasing != null && (
          <Solid>
            <h2 className="text-2xl font-semibold">Still signing up?</h2>
            <p className="mt-2 text-muted" aria-live="polite">
              We&apos;ll erase what you typed in {erasing} {erasing === 1 ? "second" : "seconds"} so the next person can start.
            </p>
            <div className="mt-6 space-y-3">
              <button
                type="button"
                className={`${FILLED} w-full text-base`}
                onClick={() => {
                  lastTap.current = Date.now();
                  setErasing(null);
                }}
              >
                Keep going
              </button>
              <button type="button" className={`${OUTLINE} w-full text-base`} onClick={() => reset()}>
                Erase and start over
              </button>
            </div>
          </Solid>
        )}
        {asking && erasing == null && (
          <Solid>
            <h2 className="text-2xl font-semibold">Start over?</h2>
            <p className="mt-2 text-muted">This erases the shifts you picked and anything you typed.</p>
            <div className="mt-6 space-y-3">
              <button type="button" className={`${FILLED} w-full text-base`} onClick={() => setAsking(false)}>
                Keep going
              </button>
              <button type="button" className={`${OUTLINE} w-full text-base`} onClick={() => reset()}>
                Erase and start over
              </button>
            </div>
          </Solid>
        )}
      </div>
    </KioskContext>
  );
}

/** A solid screen over everything, so nothing typed shows behind it (12, 12b). */
function Solid({ children }: { children: ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 overflow-y-auto bg-background">
      <div className="mx-auto max-w-md px-4 py-16 text-center">{children}</div>
    </div>
  );
}

/** 03: today's public event page, with the kiosk changes. */
function Welcome({
  data,
  band,
  group,
  heading,
  thanks,
  online,
  closed,
  onStart,
  onFile,
}: {
  data: KioskData;
  band: boolean;
  group: string | null;
  heading: ReactNode;
  thanks: boolean;
  online: boolean;
  closed: boolean;
  onStart: () => void;
  onFile: (f: EventFile) => void;
}) {
  const { counts, state, event } = data;
  const itemsOnly = counts.openSpots == null && counts.itemsNeeded != null;
  const line = [
    counts.openSpots ? `${counts.openSpots} open ${counts.openSpots === 1 ? "spot" : "spots"}` : null,
    counts.itemsNeeded ? `${counts.itemsNeeded} ${counts.itemsNeeded === 1 ? "item" : "items"} still needed` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      {band && heading}
      <div className="px-4 py-4 sm:py-8">
        {group && (
          <div className="mb-4 flex items-center gap-3">
            <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-header text-base font-semibold text-white">
              {initials(group)}
            </span>
            <span className="font-medium">{group}</span>
          </div>
        )}
        {!band && <div className="[&>header]:mt-0">{heading}</div>}
        {!online && (
          <p role="status" className="mt-4 flex gap-2 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2.5 text-sm font-medium">
            <LineIcon name="warning" className="mt-0.5 size-5" />
            <span>Offline. You can start, but sign-ups can&apos;t be saved until the connection is back.</span>
          </p>
        )}
        <section aria-labelledby="volunteer-card" className="mt-6">
          {closed ? (
            <Card>
              <h2 id="volunteer-card" className="text-lg leading-tight font-semibold">
                Sign-up for {event.name} is closed
              </h2>
              <p className="mt-1 text-sm text-muted">Ask an organizer if you&apos;d still like to help.</p>
            </Card>
          ) : state === "full" ? (
            <Card>
              <h2 id="volunteer-card" className="text-lg leading-tight font-semibold">
                Every shift is full
              </h2>
              <p className="mt-1 text-sm text-muted">Thank you for helping.</p>
            </Card>
          ) : (
            <Card className="border-2 border-brand">
              <h2 id="volunteer-card" className="text-lg leading-tight font-semibold">
                Volunteers needed
              </h2>
              {line && <p className="mt-1 font-semibold tabular-nums">{line}</p>}
              <p className="mt-1 text-sm text-muted">
                {itemsOnly ? "Pick something to bring" : counts.itemsNeeded ? "Pick a shift or something to bring" : "Pick a shift that works for you"}. It
                takes about a minute.
              </p>
              <button type="button" onClick={onStart} className={`${FILLED} mt-4 w-full text-base`}>
                {itemsOnly ? "Sign up to bring an item" : "Sign up to volunteer"}
              </button>
              {thanks && <p className="mt-3 text-center text-sm font-semibold">Thanks. Pass to the next person</p>}
            </Card>
          )}
        </section>
        {data.files.length > 0 && (
          <section className="mt-10" aria-labelledby="maps-heading">
            <h2 id="maps-heading" className="text-xl font-semibold">
              Maps &amp; info
            </h2>
            <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-surface">
              {data.files.map((f) => (
                <li key={f.id}>
                  <button type="button" onClick={() => onFile(f)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-background">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-brand">{f.label}</span>
                      <span className="block text-xs text-muted">{fileMeta(f)}</span>
                      {f.uploaded_when && <span className="block text-xs text-muted">{f.uploaded_when}</span>}
                    </span>
                    <span className="shrink-0 text-sm text-muted">Open</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z0-9]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

/** 11 and 11b: who signed up, where the email went, and a short countdown to the next person. */
function SignedUp({ done, onNext }: { done: Done; onNext: () => void }) {
  const [paused, setPaused] = useState(false);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    // The bar fills over the 3 seconds (reduced motion: it doesn't move).
    const frame = requestAnimationFrame(() => setStarted(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(onNext, paused ? PAUSED_RESET_MS : RESET_MS);
    return () => window.clearTimeout(timer);
  }, [paused, onNext]);
  return (
    <div className="px-4 py-4 sm:py-8">
      <div onPointerDown={() => setPaused(true)} className="rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6">
        <h1 id="signed-up" tabIndex={-1} className="flex items-center gap-3 text-2xl font-semibold outline-none">
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success text-white">
            ✓
          </span>
          You&apos;re signed up, {done.firstName}
        </h1>
        <p className="mt-3 text-muted">
          {done.emailFailed ? (
            "We couldn't send your email just now. Ask an organizer for your shift times."
          ) : (
            <>
              We emailed everything to <span className="font-semibold text-foreground">{done.email}</span>: your shift times, where to report, the
              organizer&apos;s notes, calendar invites, and a link to change or cancel.
            </>
          )}
        </p>
        {done.picked.length > 0 && (
          <ul className="mt-4 divide-y divide-border rounded-lg border border-border px-4">
            {done.picked.map((p, i) => (
              <li key={i} className="py-3">
                <p className="font-semibold">{p.title}</p>
                <p className="text-sm text-muted">{p.detail}</p>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-5 font-semibold">Please pass this to the next person</p>
        <p className="mt-2 text-sm text-muted" aria-live="polite">
          {paused ? "This screen stays open until you start a new sign-up." : "This screen clears in 3 seconds. Tap it to keep it open."}
        </p>
        <div aria-hidden className="mt-3 h-1 overflow-hidden rounded-full bg-border">
          <div
            className={`h-full bg-brand ease-linear motion-reduce:transition-none ${paused ? "" : "transition-[width] duration-[3000ms]"}`}
            style={{ width: paused ? "0%" : started ? "100%" : "0%" }}
          />
        </div>
        <button type="button" onClick={onNext} className={`${OUTLINE} mt-4 w-full text-base`}>
          Start a new sign-up
        </button>
      </div>
    </div>
  );
}

/** 13 and 14: the organizer's PIN, checked only on the server. */
function PinPad({ eventId, start, onCancel }: { eventId: string; start: { off: boolean; lockedUntil: string | null }; onCancel: () => void }) {
  const [digits, setDigits] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The right PIN: the organizer's event page is loading (owner, 2026-12-13), so the screen says so.
  const [leaving, setLeaving] = useState(false);
  const [off, setOff] = useState(start.off);
  const [lockedUntil, setLockedUntil] = useState<Date | null>(() => {
    const at = start.lockedUntil ? new Date(start.lockedUntil) : null;
    return at && at > new Date() ? at : null;
  });
  const [, tick] = useState(0);
  useEffect(() => {
    if (!lockedUntil) return;
    const timer = window.setInterval(() => {
      if (lockedUntil <= new Date()) setLockedUntil(null);
      else tick((n) => n + 1);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);
  const locked = off || Boolean(lockedUntil);

  const send = async (pin: string) => {
    setBusy(true);
    const data = new FormData();
    data.set("pin", pin);
    const res = await kioskPin({}, data).catch(() => ({ error: "Something went wrong. Please try again." }) as const);
    setBusy(false);
    setDigits("");
    if ("to" in res && res.to) {
      if (res.to !== KIOSK_PATH) setLeaving(true);
      window.location.replace(res.to);
      return;
    }
    if ("off" in res && res.off) setOff(true);
    else if ("locked" in res && res.locked) {
      if (res.lockedUntil) setLockedUntil(new Date(res.lockedUntil));
      else setError(res.locked);
    } else setError(res.error ?? null);
  };
  const press = (d: string) => {
    if (locked || busy) return;
    setError(null);
    const next = (digits + d).slice(0, 4);
    setDigits(next);
    if (next.length === 4) void send(next);
  };
  const KEY = "flex min-h-14 items-center justify-center rounded-lg border border-border bg-surface text-xl font-medium disabled:opacity-40";
  if (leaving)
    return (
      <div role="status" className="mx-auto flex min-h-[60vh] max-w-sm flex-col items-center justify-center gap-4 px-4 py-8 text-center">
        <span aria-hidden className="size-10 animate-spin rounded-full border-4 border-brand border-t-transparent motion-reduce:animate-none" />
        <p className="text-lg font-semibold">Taking you back to the event</p>
      </div>
    );
  return (
    <div className="mx-auto max-w-sm px-4 py-8 text-center">
      <h1 className="text-2xl font-semibold">Organizer PIN</h1>
      <p className="mt-2 text-sm text-muted">Enter the PIN to leave the kiosk.</p>
      <div className="mt-5 flex justify-center gap-3" aria-label={`${digits.length} of 4 numbers entered`}>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`flex size-14 items-center justify-center rounded-lg border text-2xl ${!locked && i === digits.length ? "border-2 border-brand" : "border-field-border"}`}
          >
            {i < digits.length ? "•" : ""}
          </span>
        ))}
      </div>
      {busy && (
        <p role="status" className="mt-4 flex items-center justify-center gap-2 text-sm text-muted">
          <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-brand border-t-transparent motion-reduce:animate-none" />
          Checking the PIN
        </p>
      )}
      {(locked || error) && (
        <p role="alert" className="mt-4 text-sm font-semibold">
          {off ? "Too many tries. The PIN no longer works on this device." : lockedUntil ? lockedWords(lockedUntil) : error}
        </p>
      )}
      {locked && (
        <p className="mt-1">
          <a href={`/login?next=${encodeURIComponent(`/dashboard/events/${eventId}`)}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4">
            Forgot the PIN? Sign in as the organizer to end the kiosk
          </a>
        </p>
      )}
      <div className="mt-5 grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" disabled={locked || busy} onClick={() => press(d)} className={KEY}>
            {d}
          </button>
        ))}
        <span />
        <button type="button" disabled={locked || busy} onClick={() => press("0")} className={KEY}>
          0
        </button>
        <button type="button" disabled={locked || busy || !digits} onClick={() => setDigits(digits.slice(0, -1))} className={KEY} aria-label="Delete">
          ⌫
        </button>
      </div>
      <button type="button" onClick={onCancel} className="mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4">
        Cancel
      </button>
    </div>
  );
}
