"use client";

// The booth screen, on the monitor: the next drawing and a QR code to spin, then the names as they're drawn. It has no
// controls (the owner's phone runs the drawing) and only first names and last initials. Every size is a share of a
// 1280 × 720 screen, so it fills any monitor.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { FILLED } from "@/components/setup-parts";
import { boothMoment, boothTitle, boothWords, clock, clockAt, nextDrawing, weekday, whenDay } from "@/lib/booth";
import { screenView, shortTimes, stillWaiting, type ScreenDraw, type ScreenState } from "@/lib/booth-floor";
import { useAwake } from "../booth/wake";

const POLL_MS = 2000;
/** The names roll this long before it lands. */
const ROLL_MS = 5500;
const u = (n: number) => `calc(${n} * var(--u))`;
const size = (n: number, more?: CSSProperties): CSSProperties => ({ fontSize: u(n), ...more });

export function BoothScreen({ start, qr, preview = false, banner }: { start: ScreenState | null; qr: { d: string; size: number }; preview?: boolean; banner?: ReactNode }) {
  const [s, setS] = useState(start);
  const [now, setNow] = useState(() => (start ? new Date(start.page.now) : new Date(0)));
  const [full, setFull] = useState(true);
  // Draws already up when this page opened, or already rolled, don't roll again.
  const [rolled, setRolled] = useState<string[]>(() => (preview ? [] : (start?.draws ?? []).map((d) => d.id)));
  useAwake(!preview);

  useEffect(() => {
    if (preview) return;
    let ahead = start ? new Date(start.page.now).getTime() - Date.now() : 0;
    let over = false;
    let t: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const stop = new AbortController();
      const limit = setTimeout(() => stop.abort(), 8000);
      try {
        const res = await fetch("/api/booth-screen", { cache: "no-store", signal: stop.signal });
        if (res.ok) {
          const { state } = (await res.json()) as { state: ScreenState | null };
          if (over) return;
          if (state) ahead = new Date(state.page.now).getTime() - Date.now();
          setS(state);
        }
      } catch {
        // Offline: what's up stays up, and the clock below keeps it honest.
      } finally {
        clearTimeout(limit);
        if (!over) t = setTimeout(poll, POLL_MS);
      }
    };
    t = setTimeout(poll, POLL_MS);
    const clockTick = setInterval(() => setNow(new Date(Date.now() + ahead)), 1000);
    return () => {
      over = true;
      clearTimeout(t);
      clearInterval(clockTick);
    };
  }, [preview, start]);
  useEffect(() => {
    const look = () => setFull(Boolean(document.fullscreenElement) || window.innerHeight >= window.screen.height);
    look();
    document.addEventListener("fullscreenchange", look);
    window.addEventListener("resize", look);
    return () => {
      document.removeEventListener("fullscreenchange", look);
      window.removeEventListener("resize", look);
    };
  }, []);

  if (!s)
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
        <h1 className="text-4xl font-medium tracking-tight">The booth screen isn&apos;t open here</h1>
        <p className="mt-4 text-lg">Sign in on this computer, then open it from Booth, under Set up the laptop and monitor.</p>
        <a href="/login?next=/admin/booth/setup" className={`${FILLED} mt-6`}>
          Sign in
        </a>
      </main>
    );

  const { page } = s;
  const v = screenView(s, now);
  const today = boothMoment(page.days, now).today;
  const next = page.drawing_on ? nextDrawing(page.days, now) : null;
  const draw = "draw" in v ? v.draw : null;
  const waiting = stillWaiting(s, now, v.show === "timed" ? v.draw.id : undefined);
  const rolling = draw && v.show !== "won" && !rolled.includes(draw.id) ? draw : null;

  let middle: ReactNode;
  if (rolling) middle = <Reel key={rolling.id} draw={rolling} done={() => setRolled((r) => [...r, rolling.id])} />;
  else if (v.show === "armed")
    middle = (
      <div>
        <p style={size(36)}>We&apos;re about to draw a name</p>
        <p className="mx-auto font-semibold leading-tight" style={size(104, { marginTop: u(24), maxWidth: u(1050) })}>
          {v.kind === "timed" ? "You get 10 minutes to get here" : "Be here now to win"}
        </p>
      </div>
    );
  else if (v.show !== "idle") {
    const won = v.show === "won";
    middle = (
      <div>
        <p style={size(36)}>{won ? "Congratulations" : "We drew"}</p>
        <Name name={v.draw.name} />
        <p className="font-semibold" style={size(48, { marginTop: u(32) })}>
          {won ? "You won the Event Day Kit" : v.show === "timed" ? `Come to ${boothWords(page.booth)} by ${clockAt(v.draw.until!)}` : "Are you here? Come up now"}
        </p>
      </div>
    );
  } else
    middle = (
      <div className="flex w-full items-center justify-between text-left">
        <div>
          {next ? (
            <>
              <p style={size(36)}>{next.day === today ? "Today at" : `${whenDay(today, next.day) === "tomorrow" ? "Tomorrow" : weekday(next.day)} at`}</p>
              <p className="whitespace-nowrap font-semibold leading-none" style={size(150, { marginTop: u(8) })}>
                {clock(next.drawing)}
              </p>
            </>
          ) : (
            <p className="font-semibold leading-tight" style={size(84, { maxWidth: u(720) })}>
              {page.drawing_on ? "The drawings are done. Thanks for coming" : "Every spin wins a prize while supplies last"}
            </p>
          )}
          <p className="font-semibold" style={size(48, { marginTop: u(32) })}>
            {boothTitle(page.booth)}
          </p>
          {next && s.people > 0 && (
            <p style={size(24, { marginTop: u(16) })}>
              {s.people} {s.people === 1 ? "person is" : "people are"} in the drawing
            </p>
          )}
        </div>
        {boothMoment(page.days, now).state !== "over" && (
          <div className="text-center">
            <span className="inline-block rounded-lg bg-white" style={{ padding: u(14) }}>
              <svg role="img" aria-label="QR code that opens the wheel" viewBox={`0 0 ${qr.size} ${qr.size}`} style={{ width: u(280), height: u(280) }} shapeRendering="crispEdges">
                <path d={qr.d} fill="#0a0a0a" />
              </svg>
            </span>
            <p className="font-semibold" style={size(30, { marginTop: u(16) })}>
              {next ? "Scan to spin and enter" : "Scan to spin"}
            </p>
          </div>
        )}
      </div>
    );

  const nowOnly = (v.show === "armed" && v.kind === "now") || (draw?.kind === "now" && v.show !== "won");
  return (
    <div className="flex flex-1 flex-col">
      {banner}
      <main
        className="hero-sky relative flex h-dvh flex-col items-center justify-between overflow-hidden text-center text-white"
        style={{ "--u": "min(100vw / 1280, 100dvh / 720)", padding: `${u(48)} ${u(64)}` } as CSSProperties}
      >
        <h1 className="font-semibold" style={size(30)}>
          {!page.drawing_on ? "Spin to win" : nowOnly ? "Event Day Kit drawing · Be here now to win" : "Event Day Kit drawing every day · Must be present to win"}
        </h1>
        <div role="status" className="flex w-full justify-center">
          {middle}
        </div>
        <div style={size(24)}>
          {waiting.length > 0 && !rolling && (
            <p className="font-semibold" style={{ marginBottom: u(8) }}>
              Still waiting for {waiting.map((d) => `${d.name}, until ${clockAt(d.until!)}`).join(" · ")}
            </p>
          )}
          {page.drawing_on && <p>{shortTimes(page.days)} · For adults who work with or support school music</p>}
        </div>
        {!full && !preview && (
          <button type="button" onClick={() => void document.documentElement.requestFullscreen?.().catch(() => {})} className="absolute right-4 top-4 min-h-11 rounded-md border border-white bg-header px-4 text-sm font-semibold">
            Full screen
          </button>
        )}
      </main>
    </div>
  );
}

/** A long first name gets smaller, so it stays on one line. */
function Name({ name }: { name: string }) {
  return (
    <p className="whitespace-nowrap font-semibold leading-none" style={size(Math.min(168, 1900 / Math.max(name.length, 1)), { marginTop: u(16) })}>
      {name}
    </p>
  );
}

/** Names roll past, slower and slower, and stop on the one that was drawn. */
function Reel({ draw, done }: { draw: ScreenDraw; done: () => void }) {
  const names = draw.reel.length ? draw.reel : [draw.name];
  const steps = 28;
  // The list, ending on the winner, with a few after it so the last frame is full.
  const list = Array.from({ length: steps + 3 }, (_, i) => (i === steps ? draw.name : names[i % names.length]));
  const [i, setI] = useState(0);
  const finish = useRef(done);
  useEffect(() => {
    finish.current = done;
  });
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish.current();
      return;
    }
    const started = performance.now();
    const t = setInterval(() => {
      const p = Math.min(1, (performance.now() - started) / ROLL_MS);
      setI(Math.round(steps * (1 - (1 - p) ** 3)));
      if (p === 1) {
        clearInterval(t);
        setTimeout(() => finish.current(), 700);
      }
    }, 50);
    return () => clearInterval(t);
  }, []);
  const line = (k: number, px: number, light: string) => (
    <p className={`whitespace-nowrap ${light}`} style={size(px)}>
      {list[k] ?? "\u00a0"}
    </p>
  );
  return (
    <div aria-hidden className="w-full" style={{ display: "grid", gap: u(12) }}>
      {line(i - 2, 48, "text-white/60")}
      {line(i - 1, 60, "text-white/75")}
      <p className="mx-auto whitespace-nowrap rounded-lg bg-white font-semibold leading-none text-[#0b3558]" style={size(Math.min(104, 1150 / Math.max(list[i].length, 1)), { width: u(900), padding: `${u(24)} 0` })}>
        {list[i]}
      </p>
      {line(i + 1, 60, "text-white/75")}
      {line(i + 2, 48, "text-white/60")}
    </div>
  );
}
