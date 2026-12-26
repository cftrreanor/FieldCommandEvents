"use client";

// The booth laptop: visitors spin here one after another, and take their prize right away. It has to work on
// convention Wi-Fi: when a request doesn't come back, the laptop picks the prize itself from the stock it last saw,
// keeps the person here, and sends them once it's online (queue.ts). Nothing about a visitor stays on the screen for
// the next one. Design: docs/design-briefs/2026-12-24-tmea-spin-and-prize-page.md.
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { FILLED, LINK, OUTLINE } from "@/components/setup-parts";
import { FieldError } from "@/components/ui";
import { aPrize, boothMoment, CALL_ENTRIES, checkBoothForm, clock, dayFrom, entryWords, firstName, itThem, nextDrawing, saysStudent, weekday, wheelSlices, whenDay, type BoothErrors, type BoothRole } from "@/lib/booth";
import { pickPrize, savedWords, wheelNames, type LaptopState } from "@/lib/booth-floor";
import { brand } from "@/lib/brand";
import { maskEmail } from "@/lib/kiosk-rules";
import { qrPath } from "@/lib/qr-path";
import { RulesBody, rulesTitle } from "../rules/body";
import { AdultFields, EMPTY, OtherField, RoleChoices, RolePicked, StudentQuiz, type Details, type Quiz } from "../spin/fields";
import { HoursCard } from "../spin/parts";
import { Wheel } from "../spin/wheel";
import { BoothPin } from "./pin";
import { addToQueue, readQueue, takeFromQueue, type Waiting } from "./queue";
import type { LaptopAnswer, PinAnswer } from "./send";
import { useAwake } from "./wake";

type Phase = "form" | "spinning" | "landing" | "won" | "out" | "again" | "rules" | "pin";
type Answer = { prize: string; names: string[]; token: string | null; entries: number; saved: boolean; email: string; name: string };
const NO_ANSWER: Answer = { prize: "", names: [], token: null, entries: 0, saved: false, email: "", name: "" };
const NO_QUIZ: Quiz = { level: "", part: "", poll: "" };
/** No answer in this long, and the laptop goes on without it. */
const GIVE_UP_MS = 6000;
/** How often it checks in. */
const CHECK_IN_MS = 20_000;
const TURN_MS = 1200;
/** A screen with someone's details on it clears after this long; a form says so for its last few seconds. */
const CLEAR_S = 60;
const WARN_S = 15;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post<T>(body: object, ms = GIVE_UP_MS): Promise<T> {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), ms);
  try {
    const res = await fetch("/api/booth-laptop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: stop.signal });
    if (!res.ok) throw new Error(`booth-laptop ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(t);
  }
}
/** The address of this person's prize page, made here so its QR code can show before our server has them. */
const newToken = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
const settled = (r: LaptopAnswer) => r.status === "won" || r.status === "out" || r.status === "again" || r.status === "student" || r.status === "refused";

export function BoothLaptop({
  start,
  origin,
  preview,
  banner,
}: {
  /** Null: this laptop isn't in booth mode. */
  start: LaptopState | null;
  origin: string;
  /** An admin's preview: nothing is sent or saved. */
  preview?: { online: boolean };
  banner?: ReactNode;
}) {
  const [box, setBox] = useState(start);
  const [ahead, setAhead] = useState(() => (start ? new Date(start.page.now).getTime() - Date.now() : 0));
  const [now, setNow] = useState(() => (start ? new Date(start.page.now) : new Date(0)));
  const [online, setOnline] = useState(preview?.online ?? true);
  const [queue, setQueue] = useState<Waiting[]>([]);
  const [phase, setPhase] = useState<Phase>("form");
  const [role, setRole] = useState<BoothRole | null>(null);
  const [f, setF] = useState<Details>(EMPTY);
  const [quiz, setQuiz] = useState<Quiz>(NO_QUIZ);
  const [errors, setErrors] = useState<BoothErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<Answer>(NO_ANSWER);
  const [left, setLeft] = useState(CLEAR_S);
  const clearAt = useRef(0);
  const title = useRef<HTMLHeadingElement>(null);
  const busy = useRef(false);
  const syncing = useRef(false);
  const live = !preview;
  useAwake(live && Boolean(box?.on));

  const keepOpen = useCallback(() => {
    clearAt.current = Date.now() + CLEAR_S * 1000;
    setLeft(CLEAR_S);
  }, []);
  const next = useCallback(() => {
    setRole(null);
    setF(EMPTY);
    setQuiz(NO_QUIZ);
    setErrors({});
    setError(null);
    setAnswer(NO_ANSWER);
    setPhase("form");
  }, []);

  // ---- Checking in, and sending whoever is saved here ----
  const checkIn = useCallback(async () => {
    try {
      const { state } = await post<{ state: LaptopState | null }>({ do: "ping", waiting: readQueue().length }, 10_000);
      setOnline(true);
      if (state) {
        setBox(state);
        setAhead(new Date(state.page.now).getTime() - Date.now());
      } else setBox((b) => b && { ...b, on: false });
      return true;
    } catch {
      setOnline(false);
      return false;
    }
  }, []);
  const sync = useCallback(async () => {
    if (syncing.current) return;
    syncing.current = true;
    try {
      if (!(await checkIn())) return;
      let sent = 0;
      for (const w of readQueue()) {
        const r = await post<LaptopAnswer>({ do: w.who, spin: w.spin, form: w.form, ...(w.who === "adult" && { token: w.token }), saved: { at: w.at, prize: w.prize } }, 15_000);
        // One that can't be saved stays here, and doesn't hold up the others.
        if (!settled(r)) continue;
        sent++;
        setQueue(takeFromQueue(w.spin));
        // Our server has it now, but the count here is from before: if the next one fails, the prize must stay gone.
        setBox((b) => b && { ...b, stock: b.stock.map((p) => (p.id === w.prize ? { ...p, left: p.left - 1 } : p)) });
      }
      if (sent) await checkIn();
    } catch {
      setOnline(false);
    } finally {
      syncing.current = false;
    }
  }, [checkIn]);
  useEffect(() => {
    if (!live) return;
     
    setQueue(readQueue());
    void sync();
    const t = setInterval(sync, CHECK_IN_MS);
    const drop = () => setOnline(false);
    window.addEventListener("online", sync);
    window.addEventListener("offline", drop);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", drop);
    };
  }, [live, sync]);

  // Offline, this page couldn't open again: the browser asks before closing it.
  const risky = live && (!online || queue.length > 0);
  useEffect(() => {
    if (!risky) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [risky]);

  // ---- The clock, and clearing the screen for the next visitor ----
  const clears = phase === "form" ? role !== null : phase !== "spinning" && phase !== "landing";
  const tick = useRef(() => {});
  useEffect(() => {
    tick.current = () => {
      if (live) setNow(new Date(Date.now() + ahead));
      if (!clears) return;
      const s = Math.ceil((clearAt.current - Date.now()) / 1000);
      if (s > 0) setLeft(s);
      else next();
    };
  });
  useEffect(() => {
    const t = setInterval(() => tick.current(), 1000);
    return () => clearInterval(t);
  }, []);
  const at = `${phase}:${role ?? ""}`;
  const shown = useRef(at);
  useEffect(() => {
    if (shown.current === at) return;
    shown.current = at;
    clearAt.current = Date.now() + CLEAR_S * 1000;
     
    setLeft(CLEAR_S);
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [at]);
  // Anything they do on a form keeps it open. A prize screen has its own "More time".
  const typing = phase === "form" || phase === "pin" || phase === "rules";
  useEffect(() => {
    if (!typing) return;
    const on = () => keepOpen();
    window.addEventListener("keydown", on);
    window.addEventListener("pointerdown", on);
    return () => {
      window.removeEventListener("keydown", on);
      window.removeEventListener("pointerdown", on);
    };
  }, [typing, keepOpen]);

  if (!box?.on)
    return (
      <div className="flex flex-1 flex-col">
        <Bar />
        <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
          <h1 className="text-4xl font-medium tracking-tight">Booth mode is off on this laptop</h1>
          <p className="mt-4 text-lg">Sign in, then start it from Booth, under Set up the laptop and monitor.</p>
          {queue.length > 0 && <p className="mt-4 text-lg font-semibold">{savedWords(queue.length)} and not sent yet. Keep this page open while we send them.</p>}
          <a href="/login?next=/admin/booth/setup" className={`${FILLED} mt-6 min-h-14 px-8 text-lg`}>
            Sign in
          </a>
        </main>
      </div>
    );

  const { page } = box;
  // What's saved here isn't in our server's count yet.
  const stock = box.stock.map((p) => ({ ...p, left: p.left - queue.filter((w) => w.prize === p.id).length }));
  const m = boothMoment(page.days, now);
  const drawing = page.drawing_on ? nextDrawing(page.days, now) : null;
  // Only a call adds entries from the phone: the news box is on this form.
  const more = drawing && page.calls ? CALL_ENTRIES : 0;
  const student = role === "student";
  const names = answer.prize ? answer.names : wheelNames(stock, student);
  const slices = wheelSlices(names.length ? names : ["Prizes"]);
  const land = answer.prize ? slices.indexOf(answer.prize) : -1;
  const first = firstName(answer.name);
  const tomorrow = page.days.find((d) => d.day > m.today);

  const change = (patch: Partial<Details>) => {
    setF((v) => ({ ...v, ...patch }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
    setError(null);
  };
  const pick = (r: BoothRole | null) => {
    setRole(r);
    setErrors({});
    setError(null);
    // Nothing an adult typed stays around once someone says they're a student.
    if (r === "student") setF(EMPTY);
  };

  async function onSpin(e: FormEvent) {
    e.preventDefault();
    if (busy.current || !role || !box) return;
    if (role === "other" && saysStudent(f.other)) return pick("student");
    const { form, errors: found } = checkBoothForm({ ...f, role });
    if (!student && Object.keys(found).length) {
      setErrors(found);
      const bad = (["other", "name", "email", "school"] as const).find((k) => found[k]);
      if (bad) document.getElementById(`booth-${bad}`)?.focus();
      return;
    }
    busy.current = true;
    setError(null);
    const since = Date.now();
    const spin = crypto.randomUUID();
    const token = newToken();
    const spunAt = new Date(Date.now() + ahead).toISOString();
    const wheel = wheelNames(stock, student);
    const who = { email: form.email, name: student ? "" : form.name };
    setAnswer({ ...NO_ANSWER, ...who });
    setPhase("spinning");
    try {
      let r: LaptopAnswer | null = null;
      if (preview) r = preview.online && wheel.length ? { status: "won", prize: wheel[0], token: student ? null : token, entries: form.news ? 2 : 1 } : null;
      else if (online) {
        r = await post<LaptopAnswer>({ do: student ? "student" : "adult", spin, form: student ? quiz : form, token }).catch(() => {
          setOnline(false);
          return null;
        });
        if (r?.status === "error" && r.errors && Object.keys(r.errors).length) {
          setErrors(r.errors);
          return setPhase("form");
        }
        if (r?.status === "refused") {
          setError("Check the name, email, and school, then try again.");
          return setPhase("form");
        }
        if (r?.status === "student") {
          pick("student");
          return setPhase("form");
        }
      }
      if (r?.status === "closed") {
        await checkIn();
        setError("The wheel isn't open right now.");
        return setPhase("form");
      }
      // No answer, or one that didn't save them: the laptop picks, and keeps them until our server has them.
      const saved = !r || r.status === "error" || r.status === "off";
      if (saved) {
        const had = !student && readQueue().some((w) => w.who === "adult" && w.day === m.today && w.form.email === form.email);
        if (had) r = { status: "again" };
        else {
          const got = pickPrize(stock, student, Math.random());
          const w = { spin, at: spunAt, day: m.today, prize: got?.id ?? null };
          if (!preview) setQueue(addToQueue(student ? { ...w, who: "student", form: quiz } : { ...w, who: "adult", form, token }));
          r = { status: got ? "won" : "out", prize: got?.name ?? "", token: student ? null : token, entries: 0 };
        }
      }
      const rest = TURN_MS - (Date.now() - since);
      if (rest > 0) await wait(rest);
      if (r!.status === "won" || r!.status === "out") {
        const a = r as Extract<LaptopAnswer, { prize: string }>;
        setAnswer({ ...who, prize: a.prize, names: !a.prize || wheel.includes(a.prize) ? wheel : [...wheel, a.prize], token: a.token, entries: a.entries, saved });
        setPhase(a.status === "won" ? "landing" : "out");
      } else setPhase("again");
      if (!saved && !preview) void checkIn();
    } finally {
      busy.current = false;
    }
  }

  const clearing = (
    <div className="mt-auto flex items-center justify-between gap-4 pt-6">
      <p className="text-lg">
        This screen clears in{" "}
        <span className="font-semibold tabular-nums">
          {left} {left === 1 ? "second" : "seconds"}
        </span>
      </p>
      <button type="button" onClick={keepOpen} className={`${OUTLINE} min-h-12 px-6 text-base`}>
        More time
      </button>
    </div>
  );
  const nextVisitor = (label: string) => (
    <button type="button" onClick={next} className={`${FILLED} mt-6 min-h-14 w-72 text-lg`}>
      {label}
    </button>
  );
  const h1 = (words: string, big = true) => (
    <h1 ref={title} tabIndex={-1} className={`${big ? "text-5xl" : "text-4xl"} font-medium leading-tight tracking-tight outline-none`}>
      {words}
    </h1>
  );

  let side: ReactNode;
  if (phase === "spinning" || phase === "landing")
    side = (
      <>
        {h1(first ? `Good luck, ${first}` : "Good luck")}
        <p role="status" className="mt-2 text-lg">
          Spinning…
        </p>
      </>
    );
  else if (phase === "won")
    side = (
      <>
        {h1(`You won ${aPrize(answer.prize)}`)}
        <p className="mt-2 text-lg">
          Nice spin{first && `, ${first}`}. Pick {itThem(answer.prize)} up right here.
        </p>
        {nextVisitor("Got it, next visitor")}
        {!student && (
          <div className="mt-8 flex items-center gap-6 rounded-lg border border-border bg-surface p-6">
            {answer.token && <PageQr url={`${origin}/tmea/prize/${answer.token}`} />}
            <div>
              <h2 className="text-xl font-semibold">{answer.saved ? "We'll email your prize page" : answer.token ? "Take your prize page with you" : "We emailed your prize page"}</h2>
              <p className="mt-2">{answer.saved ? "We're offline right now. You'll get it when we're back online." : more > 0 && answer.token ? `Earn up to ${more} more entries on your phone` : `Your entries${drawing ? " and the next drawing" : ""} are there.`}</p>
              <p className="mt-2 text-muted">
                {answer.saved ? "Scan this for later: it opens once we're back online. If you've spun here before, use the link in the email." : answer.token ? `We emailed the same link to ${maskEmail(answer.email)}.` : `Look for it at ${maskEmail(answer.email)}.`}
              </p>
            </div>
          </div>
        )}
        {clearing}
      </>
    );
  else if (phase === "out")
    side = (
      <>
        {h1("We're out of prizes for today")}
        <p className="mt-2 text-lg">
          Sorry{first && `, ${first}`}. {tomorrow ? `Come spin again ${whenDay(m.today, tomorrow.day)}, from ${clock(tomorrow.opens)}.` : "This was our last day of prizes."}
        </p>
        {!student && page.drawing_on && <p className="mt-2 text-lg">You&apos;re still in the Event Day Kit drawing. {answer.saved ? "We'll email" : "We emailed"} your prize page to {maskEmail(answer.email)}.</p>}
        {nextVisitor("Next visitor")}
        {clearing}
      </>
    );
  else if (phase === "again")
    side = (
      <>
        {h1("You've already spun today")}
        <p className="mt-2 text-lg">Your prize and your entries are on your prize page. We sent its link to {maskEmail(answer.email)}.</p>
        <p className="mt-2 text-lg">{tomorrow ? `You can spin again ${whenDay(m.today, tomorrow.day)}, from ${clock(tomorrow.opens)}.` : "This was the last day of the wheel. Thanks for stopping by."}</p>
        {nextVisitor("Next visitor")}
        {clearing}
      </>
    );
  else if (m.state !== "open" && !role) {
    const d = m.day;
    side = (
      <>
        {h1(!d ? `That's a wrap for ${page.short_name}` : m.state === "evening" ? "We're closed for today" : "The wheel isn't open yet")}
        <p className="mt-2 text-lg">{d ? `Come back ${d.day === m.today ? "" : `${weekday(d.day)} `}at ${clock(d.opens)}` : "Thanks for stopping by."}</p>
        {d && (
          <div className="mt-6">
            <HoursCard days={page.days} />
          </div>
        )}
      </>
    );
  } else
    side = (
      <>
        {h1("Spin to win", false)}
        <p className="mt-1 text-lg text-muted">Every spin wins a prize while supplies last</p>
        {!role ? (
          <RoleChoices pick={pick} />
        ) : (
          <form noValidate autoComplete="off" onSubmit={onSpin} className="mt-4 space-y-3">
            <RolePicked role={role} pick={pick} />
            {student ? (
              <StudentQuiz quiz={quiz} setQuiz={setQuiz} wide />
            ) : (
              <>
                {role === "other" && <OtherField f={f} errors={errors} change={change} />}
                {errors.role && <FieldError>{errors.role}</FieldError>}
                <AdultFields f={f} errors={errors} change={change} drawing={page.drawing_on} shared />
              </>
            )}
            <div aria-live="polite">{error && <p className="font-semibold text-danger">{error}</p>}</div>
            <button type="submit" className={`${FILLED} min-h-14 w-full text-lg`}>
              Spin the wheel
            </button>
          </form>
        )}
        {role && left <= WARN_S ? (
          clearing
        ) : (
          !student && (
            <div className="mt-auto pt-3 text-sm">
              <p>
                Free to enter.{page.drawing_on && " The drawing is for adults who work with or support a school music program."}{" "}
                <button type="button" onClick={() => setPhase("rules")} className={`${LINK} inline`}>
                  Official rules
                </button>
              </p>
              {page.drawing_on && <p>If we draw you, your first name and last initial show on our booth screen.</p>}
            </div>
          )
        )}
      </>
    );

  const drawAt = drawing && `Next drawing ${drawing.day === m.today ? "" : `${dayFrom(m.today, drawing.day).toLowerCase() === "tomorrow" ? "tomorrow" : weekday(drawing.day)}, `}${clock(drawing.drawing)}`;
  return (
    <div className="flex flex-1 flex-col">
      <Bar
        onLeave={phase === "form" && !role ? () => setPhase("pin") : undefined}
        note={!online ? `Offline${queue.length ? `. ${savedWords(queue.length)}` : ""}` : queue.length ? `Sending ${queue.length} saved ${queue.length === 1 ? "person" : "people"}` : null}
      >
        {drawAt && !student && `${drawAt} · Must be present to win`}
      </Bar>
      {banner}
      {phase === "pin" ? (
        <BoothPin titleRef={title} waiting={queue.length} online={online} onBack={next} check={(pin) => (preview ? Promise.resolve({ status: "wrong" }) : post<PinAnswer>({ do: "pin", pin }, 15_000))} />
      ) : phase === "rules" ? (
        <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-6">
          <button type="button" onClick={() => setPhase("form")} className={`${LINK} min-h-11`}>
            ← Back to the wheel
          </button>
          {h1(rulesTitle(page), false)}
          <RulesBody page={page} />
        </main>
      ) : (
        <main className="grid flex-1 gap-8 px-6 py-4 lg:grid-cols-2 lg:gap-12 lg:px-12 [&_input:not([type=checkbox])]:text-lg [&_label_span]:text-base [&_legend]:text-lg [&_select]:text-lg">
          <div className="flex flex-col">{side}</div>
          <div
            className={`flex-col items-center justify-center lg:flex ${phase === "form" ? "hidden" : "flex"}`}
            onAnimationEnd={(e) => e.animationName === "prize-wheel-land" && setTimeout(() => setPhase((p) => (p === "landing" ? "won" : p)), 700)}
          >
            <Wheel
              items={slices}
              motion={phase === "spinning" ? "turn" : phase === "landing" ? "land" : undefined}
              win={(phase === "landing" || phase === "won") && land >= 0 ? land : undefined}
              dim={phase === "out" || phase === "again"}
              className="max-w-[min(540px,calc(100dvh-10rem))]!"
            />
            {phase === "won" && !student && page.drawing_on && (drawing || !answer.saved) && (
              <p className="mt-4 max-w-[480px] text-center text-xl">
                {answer.saved ? (
                  `You're in the drawing once we're back online.${drawing?.last ? "" : ` If that's after ${clock(drawing!.drawing)}, you'll be in the next one.`}`
                ) : (
                  <>
                    <span className="font-semibold">You have {entryWords(answer.entries)}</span> in the Event Day Kit drawing
                  </>
                )}
              </p>
            )}
          </div>
          {phase === "landing" && <Landed done={() => setPhase((p) => (p === "landing" ? "won" : p))} />}
        </main>
      )}
    </div>
  );
}

/** Reduced motion ends the turn at once, and a browser that skips the event still moves on. */
function Landed({ done }: { done: () => void }) {
  const latest = useRef(done);
  useEffect(() => {
    const t = setTimeout(() => latest.current(), 4500);
    return () => clearTimeout(t);
  }, []);
  return null;
}

function PageQr({ url }: { url: string }) {
  const qr = qrPath(url);
  return (
    <span className="shrink-0 rounded-lg border border-border bg-white p-3">
      <svg role="img" aria-label="QR code that opens your prize page" viewBox={`0 0 ${qr.size} ${qr.size}`} width={168} height={168} shapeRendering="crispEdges">
        <path d={qr.d} fill="#0a0a0a" />
      </svg>
    </span>
  );
}

/** The laptop's header. The logo isn't a link: there's no way off the wheel without the PIN. */
function Bar({ onLeave, note, children }: { onLeave?: () => void; note?: string | null; children?: ReactNode }) {
  return (
    <header className="flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-1 bg-header px-8 py-2 text-header-foreground">
      <span className="flex flex-wrap items-center gap-4">
        <Image src="/logo.png" alt={brand.name} width={72} height={44} preload className="h-11 w-auto" />
        <span className="font-semibold">Booth mode</span>
        {onLeave && (
          <button type="button" onClick={onLeave} className="min-h-11 text-sm underline underline-offset-4">
            Leave
          </button>
        )}
        <span role="status">{note && <span className="rounded-full bg-warning-soft px-4 py-1 font-semibold text-foreground">{note}</span>}</span>
      </span>
      <span className="font-semibold">{children}</span>
    </header>
  );
}
