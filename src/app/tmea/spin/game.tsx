"use client";

// Spin to win: pick what you do, a few answers, and the wheel. Built for convention Wi-Fi: each spin has an id made
// here, so sending it again after a dropped connection brings back the same prize, and the wheel never lands before the
// answer is in. Students get their own wheel and an anonymous poll: no bot check, and nothing kept but their prize, on
// their own phone. Design: docs/design-briefs/2026-12-24-tmea-spin-and-prize-page.md.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { BOT_CHECK_RESET, BotCheck, waitForBotCheck } from "@/components/bot-check";
import { ChoiceRows, FILLED, LINK, OUTLINE } from "@/components/setup-parts";
import { pilotSource } from "@/components/site-metrics";
import { Button, Card, Field, FieldError, Input, Select } from "@/components/ui";
import { WhyWeAsk } from "@/components/why-we-ask";
import {
  aPrize,
  BOOTH_LEVELS,
  BOOTH_PARTS,
  BOOTH_POLL,
  BOOTH_ROLES,
  boothMoment,
  boothRoleLabel,
  boothTitle,
  boothWords,
  checkBoothForm,
  clock,
  clockAt,
  codeWords,
  drawingWords,
  firstName,
  itThem,
  longDay,
  nextDrawing,
  saysStudent,
  shortDay,
  weekday,
  wheelSlices,
  whenDay,
  type BoothErrors,
  type BoothForm,
  type BoothPage,
  type BoothRole,
  type SpinAnswer,
  type StudentAnswer,
} from "@/lib/booth";
import { BoothShell, h2, HoursCard, OFFER, RulesLine } from "./parts";
import { readDraft, readMine, saveDraft, saveMine, spinAnswered, spinId, type Mine } from "./store";
import { Wheel } from "./wheel";

type Traps = { startedAt: number; touched: boolean; website: string };
export type SpinActions = {
  adult: (campaign: string, spin: string, form: BoothForm, traps: Traps, extra: { bot: string; mine: string; source: string }) => Promise<SpinAnswer>;
  student: (campaign: string, spin: string, form: { level: string; part: string; poll: string }, traps: Traps) => Promise<StudentAnswer>;
};
type Phase = "form" | "spinning" | "landing" | "checking" | "won" | "out" | "again" | "closed";
const EMPTY: Omit<BoothForm, "role"> = { other: "", name: "", email: "", school: "", poll: "", news: false };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** No answer in this long counts as a dropped connection: the same spin is sent again. */
const NO_ANSWER_MS = 20_000;
/** The wheel turns at least this long, so a quick answer doesn't look like nothing happened. */
const TURN_MS = 1200;
/** Sends a spin, and gives up on it (so the phone lets go of the stuck request) after NO_ANSWER_MS. */
async function post<T>(body: object): Promise<T> {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), NO_ANSWER_MS);
  try {
    const res = await fetch("/api/booth-spin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: stop.signal });
    if (!res.ok) throw new Error(`booth-spin ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(t);
  }
}
const LIVE: SpinActions = {
  adult: (campaign, spin, form, traps, extra) => post({ who: "adult", campaign, spin, form, traps, ...extra }),
  student: (campaign, spin, form, traps) => post({ who: "student", campaign, spin, form, traps }),
};

/**
 * Every screen of the game. The bot check sits in the same place on all of them: React keeps it (and the pass it has
 * already earned) while the form gives way to the turning wheel.
 */
function Screen({ children, check, ...shell }: ComponentProps<typeof BoothShell> & { check: ReactNode }) {
  return (
    <BoothShell {...shell}>
      <Fragment key="screen">{children}</Fragment>
      <Fragment key="check">{check}</Fragment>
    </BoothShell>
  );
}

export function SpinGame({
  page,
  actions = LIVE,
  offerOpen,
  preview,
  banner,
}: {
  page: BoothPage;
  actions?: SpinActions;
  offerOpen: boolean;
  /** An admin's preview: nothing is sent or remembered. */
  preview?: { prizeHref: string; start?: "out" | "again" };
  banner?: ReactNode;
}) {
  const router = useRouter();
  const key = page.key;
  const title = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const sending = useRef(false);
  const touched = useRef(false);
  const started = useRef(0);
  const [now, setNow] = useState(() => new Date(page.now));
  const [role, setRole] = useState<BoothRole | null>(null);
  const [f, setF] = useState(EMPTY);
  const [quiz, setQuiz] = useState({ level: "", part: "", poll: "" });
  const [phase, setPhase] = useState<Phase>(preview?.start ?? "form");
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<BoothErrors>({});
  const [answer, setAnswer] = useState<{ prize?: string; token?: string | null; code?: string; day?: string; at?: string; resent?: boolean; own?: boolean }>(
    preview?.start === "again" ? { resent: true, own: true } : {},
  );
  const [mine, setMine] = useState<Mine | null>(null);
  const student = role === "student";
  const names = student ? page.students : page.adults;
  const slices = wheelSlices(answer.prize && !names.includes(answer.prize) ? [...names, answer.prize] : names.length ? names : ["Prizes"]);
  const m = boothMoment(page.days, now);
  const next = page.drawing_on ? nextDrawing(page.days, now) : null;
  const first = firstName(f.name);
  const nProblems = Object.keys(errors).length;

  // The clock, by the server's time: a page left open turns to the right screen when the wheel opens or closes.
  useEffect(() => {
    started.current = Date.now();
    if (preview) return;
    const ahead = new Date(page.now).getTime() - Date.now();
    const t = setInterval(() => setNow(new Date(Date.now() + ahead)), 15_000);
    return () => clearInterval(t);
  }, [page.now, preview]);

  // What this phone remembers: today's spin, or the answers typed so far.
  useEffect(() => {
    if (preview) return;
    const had = readMine(key);
    const draft = readDraft<BoothForm>(key);
    /* eslint-disable react-hooks/set-state-in-effect -- reading this phone's storage once, after the page loads */
    if (had) setMine(had);
    if (draft && BOOTH_ROLES.some((r) => r.value === draft.role && r.value !== "student")) {
      setRole(draft.role);
      setF({ ...EMPTY, ...draft });
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [key, preview]);

  useEffect(() => {
    if (!preview && role && role !== "student" && phase === "form") saveDraft(key, { ...f, role });
  }, [f, role, phase, key, preview]);

  // Each new screen starts at its title, for screen readers and for anyone scrolled down the form.
  const shown = useRef(phase);
  useEffect(() => {
    if (shown.current === phase) return;
    shown.current = phase;
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [phase]);

  // Someone who waits on the closed screen gets the wheel when it opens.
  const openNow = m.state === "open";
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the clock moved on
    if (openNow) setPhase((p) => (p === "closed" ? "form" : p));
  }, [openNow]);

  const change = (patch: Partial<typeof EMPTY>) => {
    touched.current = true;
    setF((v) => ({ ...v, ...patch }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
    setError(null);
    setOffline(false);
  };
  const pick = useCallback((r: BoothRole | null) => {
    touched.current = true;
    setRole(r);
    setErrors({});
    setError(null);
    setOffline(false);
    if (r === "student") {
      // Nothing an adult typed stays around once someone says they're a student.
      setF(EMPTY);
      saveDraft(key, null);
    }
    window.scrollTo(0, 0);
    requestAnimationFrame(() => title.current?.focus({ preventScroll: true }));
  }, [key]);

  const land = useCallback(
    async (prize: string, more: Partial<typeof answer>) => {
      setAnswer({ prize, ...more });
      setPhase("landing");
    },
    [],
  );

  const send = useCallback(
    async (again = false) => {
      if (sending.current) return;
      sending.current = true;
      setError(null);
      if (!again) setPhase("spinning");
      // The hours may have changed since this page loaded: then our own clock still says open.
      const closed = () => {
        if (m.state !== "open") return setPhase("closed");
        setPhase("form");
        setError("The wheel isn't open right now. Reload this page to see our hours.");
      };
      const since = Date.now();
      const settled = async () => {
        const left = Math.max(TURN_MS - (Date.now() - since), 0);
        if (left) await wait(left);
      };
      const traps = () => ({ startedAt: started.current, touched: touched.current, website: String(new FormData(form.current ?? undefined).get("website") ?? "") });
      try {
        const quick = 1600 - (Date.now() - started.current);
        if (quick > 0) await wait(quick);
        const id = preview ? "" : spinId(key, student ? "student" : "adult", m.today, student ? "" : f.email.trim().toLowerCase());
        const done = () => {
          if (preview) return;
          spinAnswered(key, student ? "student" : "adult");
          saveDraft(key, null);
        };
        if (student) {
          const r = await actions.student(key, id, quiz, traps());
          await settled();
          if (r.status === "error") {
            setPhase("form");
            setError(r.error);
            return;
          }
          done();
          if (r.status === "won") {
            const at = new Date().toISOString();
            const spun: Mine = { who: "student", day: m.today, prize: r.prize, at };
            if (!preview) saveMine(key, spun);
            await land(r.prize, { at, day: m.today });
          } else if (r.status === "closed") closed();
          else setPhase("out");
          return;
        }
        // The bot check's pass: the first send waits for it, and a retry asks for a fresh one.
        if (form.current && !preview) await waitForBotCheck(form.current, again ? 8000 : 15_000);
        const bot = String(new FormData(form.current ?? undefined).get("cf-turnstile-response") ?? "");
        const old = preview ? null : readMine(key);
        const own = old?.who === "adult" ? old.token : null;
        let r: SpinAnswer;
        try {
          r = await actions.adult(key, id, { ...f, role: role! }, traps(), { bot, mine: own ?? "", source: pilotSource() });
        } finally {
          form.current?.dispatchEvent(new Event(BOT_CHECK_RESET));
        }
        await settled();
        if (r.status === "error") {
          setErrors(r.errors ?? {});
          setPhase("form");
          setError(r.error || null);
          return;
        }
        if (r.status === "student") {
          pick("student");
          setPhase("form");
          return;
        }
        done();
        if (r.status === "won") {
          if (!preview) saveMine(key, { who: "adult", day: r.day, token: r.token, prize: r.prize, code: r.code });
          await land(r.prize, { token: r.token, code: r.code, day: r.day });
        } else if (r.status === "out") {
          if (r.token && !preview) saveMine(key, { who: "adult", day: null, token: r.token });
          setAnswer({ token: r.token });
          setPhase("out");
        } else if (r.status === "again") {
          setAnswer({ resent: r.resent, own: r.own, token: r.own ? own : null });
          setPhase("again");
        } else closed();
      } catch {
        // The connection dropped. The spin may have gone through: ask again with the same id until we know.
        setPhase("checking");
      } finally {
        sending.current = false;
      }
    },
    [actions, f, key, land, m.state, m.today, pick, preview, quiz, role, student],
  );

  // Hanging on: try again when the connection is back, and every few seconds.
  useEffect(() => {
    if (phase !== "checking") return;
    const retry = () => void send(true);
    window.addEventListener("online", retry);
    const t = setInterval(() => navigator.onLine !== false && retry(), 6000);
    return () => {
      window.removeEventListener("online", retry);
      clearInterval(t);
    };
  }, [phase, send]);

  function onSpin(e?: FormEvent) {
    e?.preventDefault();
    touched.current = true;
    if (!student) {
      if (role === "other" && saysStudent(f.other)) return pick("student");
      const { errors: found } = checkBoothForm({ ...f, role: role! });
      setErrors(found);
      const firstBad = (["other", "name", "email", "school"] as const).find((k) => found[k]);
      if (firstBad) {
        requestAnimationFrame(() => document.getElementById(`booth-${firstBad}`)?.focus());
        return;
      }
    }
    if (navigator.onLine === false && !preview) {
      setOffline(true);
      return;
    }
    void send();
  }

  // The wheel has stopped: an adult's prize page opens, and a student's prize stays here.
  const landed = () => {
    if (phase !== "landing") return;
    setPhase("won");
    if (student) return;
    if (preview) router.push(preview.prizeHref);
    else if (answer.token) router.push(`/tmea/prize/${answer.token}?new=1`);
  };
  // Reduced motion ends the turn at once, and a browser that skips the event still moves on.
  const stopped = useRef(landed);
  useEffect(() => {
    stopped.current = landed;
  });
  useEffect(() => {
    if (phase !== "landing") return;
    const t = setTimeout(() => stopped.current(), 4500);
    return () => clearTimeout(t);
  }, [phase]);

  const offer = (cls = FILLED) =>
    offerOpen && (
      <Link href={OFFER} className={`${cls} w-full`}>
        See our {page.short_name.replace(/ \d{4}$/, "")} offer
      </Link>
    );
  const after = page.days.find((d) => d.day > m.today);
  const closesToday = page.days.find((d) => d.day === m.today)?.closes;
  // Only for adults: Cloudflare sees a visitor's address. Someone who picked Other may be about to say they're a
  // student, so theirs waits until they start on their own details.
  const checking = role && !student && !preview && (role !== "other" || (Boolean(f.name || f.email || f.school) && !saysStudent(f.other)));
  const check = checking && (
    <form ref={form} onSubmit={(e) => e.preventDefault()} className="mt-4">
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <BotCheck eager manualReset />
    </form>
  );
  const shell = { titleRef: title, banner, check };

  const adultForm = role && !student && (
    <form id="booth-form" noValidate onSubmit={onSpin} className="space-y-4">
      <Field label="Name" error={errors.name} errorId="booth-name-error">
        <Input id="booth-name" autoComplete="name" value={f.name} maxLength={200} aria-invalid={errors.name ? true : undefined} aria-describedby={errors.name ? "booth-name-error" : undefined} onChange={(e) => change({ name: e.target.value })} />
      </Field>
      <Field label="Email" error={errors.email} errorId="booth-email-error">
        <Input id="booth-email" type="email" inputMode="email" autoComplete="email" value={f.email} maxLength={254} aria-invalid={errors.email ? true : undefined} aria-describedby={errors.email ? "booth-email-error" : undefined} onChange={(e) => change({ email: e.target.value })} />
      </Field>
      <Field label="School or program" error={errors.school} errorId="booth-school-error">
        <Input id="booth-school" autoComplete="organization" value={f.school} maxLength={200} aria-invalid={errors.school ? true : undefined} aria-describedby={errors.school ? "booth-school-error" : undefined} onChange={(e) => change({ school: e.target.value })} />
      </Field>
      <WhyWeAsk>
        <p>Your email is where your prize page goes. We only send news if you check the box below. Your poll answer is kept with your details.</p>
        {page.drawing_on && <p>If we draw your name, our booth screen shows your first name and last initial.</p>}
      </WhyWeAsk>
      <section className="space-y-2">
        <h2 className={h2}>Quick poll, optional</h2>
        <Field label="What would make contest day better?">
          <Select value={f.poll} onChange={(e) => change({ poll: e.target.value })}>
            <option value="">Choose one</option>
            {BOOTH_POLL.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
      </section>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-field-border px-3 py-2 text-sm">
        <input type="checkbox" className="size-5 shrink-0" checked={f.news} onChange={(e) => change({ news: e.target.checked })} />
        <span>Send me Field Command news and tips{page.drawing_on && " (+1 bonus entry)"}</span>
      </label>
      <button type="submit" className="sr-only" tabIndex={-1} aria-hidden>
        Spin the wheel
      </button>
    </form>
  );

  // This phone's spin from earlier today.
  const today = mine && mine.day === m.today && phase === "form" && !role ? mine : null;

  if (phase === "spinning" || phase === "landing") {
    const land = phase === "landing" && answer.prize ? slices.indexOf(answer.prize) : undefined;
    return (
      <Screen {...shell} title={first ? `Good luck, ${first}` : "Good luck"} sub="Every spin wins a prize">
        <div className="mt-8 flex justify-center" onAnimationEnd={(e) => e.animationName === "prize-wheel-land" && setTimeout(() => stopped.current(), 700)}>
          <Wheel items={slices} motion={land === undefined ? "turn" : "land"} win={land} />
        </div>
        <p role="status" className="mt-6 text-center text-lg">
          Spinning…
        </p>
      </Screen>
    );
  }
  if (phase === "checking")
    return (
      <Screen
        {...shell}
        title={first ? `Hang on, ${first}` : "Hang on"}
        sub="We're checking on your spin"
        bar={
          <Button type="button" className="w-full text-base" onClick={() => void send(true)}>
            Try again
          </Button>
        }
      >
        <div className="mt-8 flex justify-center">
          <Wheel items={slices} dim className="max-w-[320px]" />
        </div>
        <p className="mt-6 text-center">Your connection dropped. You won&apos;t lose your spin or your prize.</p>
      </Screen>
    );

  const studentWin = phase === "won" && student ? { prize: answer.prize!, day: answer.day!, at: answer.at! } : today?.who === "student" ? today : null;
  if (studentWin) {
    const wheel = wheelSlices(page.students.includes(studentWin.prize) ? page.students : [...page.students, studentWin.prize]);
    return (
      <Screen {...shell} title={`You won ${aPrize(studentWin.prize)}`} sub={`Show this screen at the booth to pick ${itThem(studentWin.prize)} up`}>
        <div className="mt-6 flex justify-center">
          <Wheel items={wheel} win={wheel.indexOf(studentWin.prize)} className="max-w-[320px]" />
        </div>
        <p className="mt-6 text-center text-lg font-semibold">{boothTitle(page.booth)}</p>
        <p className="mt-1 text-center">
          You spun at {clockAt(studentWin.at)}, {shortDay(studentWin.day)}
        </p>
        {closesToday && <p className="mt-1 text-center text-sm">Pick {itThem(studentWin.prize)} up by {clock(closesToday)} today</p>}
      </Screen>
    );
  }

  // Shown while their prize page opens, and as the prize itself when the page can't open here: this email had a page
  // already, so its link only goes to the email.
  if (phase === "won" && answer.prize)
    return (
      <Screen {...shell} title={`You won ${aPrize(answer.prize)}`} sub={first ? `Nice spin, ${first}` : undefined}>
        <div className="mt-4 space-y-4">
          <Card className="text-center">
            <p className="text-sm font-semibold">Show this at the booth to pick {itThem(answer.prize)} up</p>
            <p className="mt-2 font-mono text-3xl font-semibold tracking-widest">{codeWords(answer.code ?? "")}</p>
            <p className="mt-2 font-semibold">
              {boothTitle(page.booth)}
              {closesToday && `, by ${clock(closesToday)} today`}
            </p>
          </Card>
          {answer.token ? (
            <Link href={`/tmea/prize/${answer.token}?new=1`} className={`${OUTLINE} w-full`}>
              Open my prize page
            </Link>
          ) : (
            <p>
              Your email already has a prize page. We sent its link to <span className="font-semibold">{f.email.trim().toLowerCase()}</span>.
            </p>
          )}
          {offer()}
        </div>
      </Screen>
    );

  if (phase === "out") {
    const token = answer.token;
    return (
      <Screen {...shell} title="We're out of prizes for today" sub={`Sorry${first ? `, ${first}` : ""}. It was a busy day at the booth`}>
        <div className="mt-4 space-y-4">
          {!student && next && (
            <Card>
              <h2 className={h2}>You&apos;re still in the drawing</h2>
              <p className="mt-1 text-sm">
                Event Day Kit · {next.day === m.today ? "Today" : weekday(next.day)}, {clock(next.drawing)}, {boothTitle(page.booth)}
              </p>
              <p className="mt-1 text-sm">Must be present to win</p>
            </Card>
          )}
          <p>
            {after
              ? `We'll have more prizes ${whenDay(m.today, after.day)}. Come spin again from ${clock(after.opens)}.`
              : "This was our last day of prizes. Thanks for stopping by."}
          </p>
          {!student &&
            (token || preview ? (
              <Link href={preview ? preview.prizeHref : `/tmea/prize/${token}`} className={`${OUTLINE} w-full`}>
                Open my prize page
              </Link>
            ) : (
              <p>
                We emailed your prize page to <span className="font-semibold">{f.email.trim().toLowerCase()}</span>.
              </p>
            ))}
          {!student && offer()}
        </div>
      </Screen>
    );
  }

  if (phase === "again" || today?.who === "adult") {
    const token = phase === "again" ? answer.token : today?.who === "adult" ? today.token : null;
    const known = phase === "again" && f.email;
    return (
      <Screen {...shell} title="You've already spun today">
        <div className="mt-4 space-y-4">
          <p>
            {known ? (
              <>
                We sent your prize page to <span className="font-semibold">{f.email.trim().toLowerCase()}</span>
                {answer.resent ? " again" : " earlier today"}. Your prize and your entries are there.
              </>
            ) : (
              "Your prize and your entries are on your prize page."
            )}
          </p>
          <p>
            {after
              ? `You can spin again ${after.day === dayAfter(m.today) ? "tomorrow, " : ""}${longDay(after.day)}, from ${clock(after.opens)}.`
              : "This was the last day of the wheel. Thanks for stopping by."}
          </p>
          {known && <p className="text-sm text-muted">No email? Check your spam folder, or ask us at {boothWords(page.booth)}.</p>}
          {!token && today?.who === "adult" && today.code && (
            <p>
              Your code is <span className="font-mono font-semibold">{codeWords(today.code)}</span>. The link to your prize page is in your email.
            </p>
          )}
          {(token || preview) && (
            <Link href={preview ? preview.prizeHref : `/tmea/prize/${token}`} className={`${OUTLINE} w-full`}>
              Open my prize page
            </Link>
          )}
          {offer()}
          <button
            type="button"
            className={`${LINK} min-h-11 text-sm`}
            onClick={() => {
              setMine(null);
              setF(EMPTY);
              setRole(null);
              setAnswer({});
              setPhase("form");
            }}
          >
            Spin for someone else
          </button>
        </div>
      </Screen>
    );
  }

  // Closed. Someone partway through the form keeps it: the wheel takes spins for 5 minutes after closing.
  if (phase === "closed" || (m.state !== "open" && !role)) {
    if (m.state === "over" || m.state === "off")
      return (
        <Screen {...shell} title={`That's a wrap for ${page.short_name}`}>
          <div className="mt-4 space-y-4">
            <p>
              The wheel{page.drawing_on ? " and the drawings are" : " is"} done. Thanks for stopping by {boothWords(page.booth)}.
            </p>
            {m.today <= page.days[page.days.length - 1].day && <p>If you spun, your prize page link still works through tonight.</p>}
            {offer()}
          </div>
        </Screen>
      );
    const d = m.day!;
    const eve = m.state === "evening";
    return (
      <Screen
        {...shell}
        title={eve ? "We're closed for today" : "You're a little early"}
        sub={eve ? `Come back ${weekday(d.day)} at ${clock(d.opens)}` : `The wheel opens ${d.day === m.today ? "today" : whenDay(m.today, d.day)} at ${clock(d.opens)}`}
      >
        <div className="mt-4 space-y-4">
          <p>
            {eve
              ? `We'll be back at ${boothWords(page.booth)} with more prizes ${d.day === dayAfter(m.today) ? "in the morning" : `on ${weekday(d.day)}`}.`
              : `Stop by ${boothWords(page.booth)} in the exhibit hall and give it a spin. Everyone wins a prize.`}
          </p>
          <HoursCard days={page.days} />
          {offer()}
        </div>
      </Screen>
    );
  }

  if (!role)
    return (
      <Screen {...shell} title="Spin to win" sub="Every spin wins a prize">
        <fieldset className="mt-6">
          <legend className="text-sm font-semibold">I&apos;m a</legend>
          <div className="mt-2 space-y-2">
            {/* Buttons, not radio buttons: a choice opens the next part, so arrow keys mustn't pick one on the way. */}
            {BOOTH_ROLES.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => pick(r.value)}
                className="flex min-h-12 w-full items-center gap-3 rounded-lg border border-field-border px-3 py-2 text-left text-sm font-semibold hover:border-brand hover:bg-brand-soft"
              >
                <span aria-hidden className="size-5 shrink-0 rounded-full border-[1.5px] border-field-border bg-surface" />
                {r.label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="mt-6">
          <RulesLine drawing={page.drawing_on} />
        </div>
      </Screen>
    );

  return (
    <Screen
      {...shell}
      title="Spin to win"
      sub="Every spin wins a prize"
      bar={
        <>
          <div aria-live="polite">
            {nProblems > 0 && <p className="mb-2 text-sm font-semibold text-danger">{nProblems === 1 ? "Fix the answer marked above" : `Fix the ${nProblems} answers marked above`}</p>}
            {error && <p className="mb-2 text-sm font-semibold text-danger">{error}</p>}
            {offline && (
              <div className="mb-3 text-sm">
                <p className="font-semibold">You&apos;re offline{student ? "" : ", but your answers are saved"}</p>
                <p>Keep this page open, and tap again when you&apos;re back online.</p>
              </div>
            )}
          </div>
          <Button type="button" className="w-full text-base" onClick={() => onSpin()}>
            Spin the wheel
          </Button>
        </>
      }
    >
      <div className={`mt-4 ${student ? "space-y-6" : "space-y-4"}`}>
        <div className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-brand bg-brand-soft px-3 text-sm ring-1 ring-brand">
          <span className="font-semibold">{boothRoleLabel(role)}</span>
          <button type="button" onClick={() => pick(null)} className={`${LINK} min-h-11 text-sm`}>
            Change<span className="sr-only"> what you do</span>
          </button>
        </div>
        {student ? (
          <section className="space-y-4">
            <div>
              <h2 className={h2}>Quick poll, totally anonymous</h2>
              <p className="mt-1 text-sm">Answer any, or skip straight to the wheel.</p>
            </div>
            <fieldset>
              <legend className="text-sm font-semibold">School level</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {BOOTH_LEVELS.map((v) => {
                  const on = quiz.level === v.value;
                  return (
                    <button
                      key={v.value}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setQuiz({ ...quiz, level: on ? "" : v.value })}
                      className={`min-h-12 rounded-lg border px-1 text-sm font-semibold ${on ? "border-foreground bg-foreground text-background" : "border-field-border bg-surface hover:border-brand"}`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <Field label="Instrument or voice part">
              <Select value={quiz.part} onChange={(e) => setQuiz({ ...quiz, part: e.target.value })}>
                <option value="">Choose one</option>
                {BOOTH_PARTS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
            <ChoiceRows name="booth-poll" legend="What would make contest day better?" items={[...BOOTH_POLL]} value={(quiz.poll || null) as (typeof BOOTH_POLL)[number]["value"] | null} onChange={(poll) => setQuiz({ ...quiz, poll })} />
            <p className="text-sm font-semibold">No name, email, or school</p>
          </section>
        ) : (
          <>
            {/* Outside the form, so typing "student" here never loads the bot check. */}
            {role === "other" && (
              <Field label="What do you do?" error={errors.other} errorId="booth-other-error">
                <Input id="booth-other" value={f.other} maxLength={80} aria-invalid={errors.other ? true : undefined} aria-describedby={errors.other ? "booth-other-error" : undefined} onChange={(e) => change({ other: e.target.value })} />
              </Field>
            )}
            {errors.role && <FieldError>{errors.role}</FieldError>}
            {adultForm}
          </>
        )}
      </div>
      {!student && (
        <>
          {next && (
            <p className="mt-4 text-sm">
              You&apos;ll also be in {drawingWords(next, m.today)} for an Event Day Kit. Must be present to win. If we draw you, your first name and last initial show on our booth screen.
            </p>
          )}
          <div className="mt-4">
            <RulesLine drawing={page.drawing_on} />
          </div>
        </>
      )}
    </Screen>
  );
}

const dayAfter = (d: string) => new Date(new Date(`${d}T12:00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10);
