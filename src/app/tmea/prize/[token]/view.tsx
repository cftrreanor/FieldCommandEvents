"use client";

// A visitor's prize page: the code to show at the booth, and their place in the drawing. It keeps time by the server's
// clock, so an open page turns to the right screen when the booth closes, with no connection needed.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { FILLED, OUTLINE } from "@/components/setup-parts";
import { Card } from "@/components/ui";
import { aPrize, boothMoment, boothTitle, boothWords, centralNow, clock, clockAt, codeWords, entryWords, firstName, itThem, prizeState, prizeWord, shortDay, weekday, whenDay, type BoothDay, type BoothPage, type PrizePage } from "@/lib/booth";
import { drawStatus, minutesUntil } from "@/lib/booth-floor";
import { dayWords } from "@/lib/campaign";
import { BoothShell, h2, OFFER, RulesLine, SPIN } from "../../spin/parts";
import { readMine, saveMine } from "../../spin/store";
import { Drawing } from "./drawing";

export function PrizeView({
  token,
  p: loaded,
  page,
  qr,
  fresh,
  banner,
  signUp = false,
}: {
  /** Null in an admin's preview: nothing is remembered. */
  token: string | null;
  p: PrizePage;
  page: BoothPage;
  qr: { d: string; size: number } | null;
  /** They just spun. */
  fresh: boolean;
  banner?: ReactNode;
  /** Self sign-up is on: the offer's button goes straight to the form, with their details filled in. */
  signUp?: boolean;
}) {
  const [now, setNow] = useState(() => new Date(page.now));
  const [news, setNews] = useState<Pick<PrizePage, "entries" | "spin" | "draw" | "call_at"> | null>(null);
  const p = news ? { ...loaded, ...news } : loaded;
  useEffect(() => {
    if (!token) return;
    const ahead = new Date(page.now).getTime() - Date.now();
    const t = setInterval(() => setNow(new Date(Date.now() + ahead)), 15_000);
    return () => clearInterval(t);
  }, [page.now, token]);
  // While the booth is open, the page asks if their name was drawn, or their prize picked up. A fetch, not a page
  // refresh: with no connection, what's showing has to stay.
  // Coming back to it, at any hour, asks too: they may have just booked a call.
  const { state: wheel } = boothMoment(page.days, now);
  const open = wheel === "open";
  useEffect(() => {
    if (!token || wheel === "over") return;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/booth-prize", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }), signal: AbortSignal.timeout(10_000) });
        if (!res.ok) return;
        const { entries, spin, draw, call_at } = await res.json();
        // A new prize needs its own QR code, which comes with the page.
        if (spin?.code === loaded.spin?.code) setNews({ entries, spin, draw, call_at });
      } catch {
        // Offline: the page keeps what it has.
      }
    };
    const t = open ? setInterval(ask, 30_000) : undefined;
    // The browser's Back can show the page as it was left.
    const back = (e: PageTransitionEvent) => e.persisted && ask();
    document.addEventListener("visibilitychange", ask);
    window.addEventListener("pageshow", back);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", ask);
      window.removeEventListener("pageshow", back);
    };
  }, [token, wheel, open, loaded.spin?.code]);
  // This phone has the page's link, so the wheel page can offer it, and tomorrow's spin comes back here.
  useEffect(() => {
    if (!token) return;
    const had = readMine(page.key);
    if (had?.who !== "adult" || had.token !== token) saveMine(page.key, { who: "adult", day: p.spin?.day ?? null, token });
  }, [token, page.key, p.spin?.day]);

  const { days, booth } = page;
  const today = centralNow(now).date;
  const last = days[days.length - 1].day;
  const state = prizeState(p, days, now);
  const m = boothMoment(days, now);
  const canOffer = today <= page.offer_ends_on;
  const canSpin = m.state === "open" && p.spin?.day !== today;
  const offer = (cls: string) =>
    canOffer && (
      <Link href={signUp && token ? `/create-account?prize=${token}` : OFFER} className={`${cls} w-full`}>
        {signUp && token ? "Create your free account" : `See our ${page.short_name.replace(/ \d{4}$/, "")} offer`}
      </Link>
    );

  if (state === "expired")
    return (
      <BoothShell title="This prize page has closed" banner={banner}>
        <div className="mt-4 space-y-4">
          <p>
            {page.short_name} ended on {dayWords(last).replace(/, \d{4}$/, "")}
            {page.drawing_on ? ", and so did the drawings" : ""}. Thanks for stopping by.
          </p>
          {canOffer ? (
            <div>
              {offer(FILLED)}
              <p className="mt-2 text-sm">You have until {dayWords(page.offer_ends_on).replace(/, \d{4}$/, "")} to ask for it.</p>
            </div>
          ) : (
            <Link href="/" className={`${OUTLINE} w-full`}>
              See what we do
            </Link>
          )}
        </div>
      </BoothShell>
    );

  const first = firstName(p.name);
  const spin = p.spin;
  const closes = days.find((d) => d.day === spin?.day)?.closes;
  // Their prize: the code to show, or that they have it.
  const got =
    !spin || (state !== "collected" && state !== "code") ? null : state === "collected" ? (
      <Card>
        <h2 className={h2}>
          <span aria-hidden className="text-success">
            ✓{" "}
          </span>
          You picked up your {prizeWord(spin.prize)}
        </h2>
        <p className="mt-1 text-sm">
          {shortDay(spin.day)} at {clockAt(spin.picked_up_at!)}
        </p>
      </Card>
    ) : (
      <Card>
        <div className="text-center">
          <p className="text-sm font-semibold">Show this at the booth to pick {itThem(spin.prize)} up</p>
          {qr && (
            <span className="mt-3 inline-block rounded-lg border border-border bg-white p-3">
              <svg role="img" aria-label="QR code with your claim code" viewBox={`0 0 ${qr.size} ${qr.size}`} width={176} height={176} shapeRendering="crispEdges">
                <path d={qr.d} fill="#0a0a0a" />
              </svg>
            </span>
          )}
          <p className="mt-2 font-mono text-3xl font-semibold tracking-widest">{codeWords(spin.code)}</p>
          <p className="mt-2 font-semibold">
            {boothTitle(booth)}
            {closes && `, by ${clock(closes)} today`}
          </p>
          <p className="mt-1 text-sm text-muted">
            Works once. If you don&apos;t pick {itThem(spin.prize)} up by closing, {itThem(spin.prize) === "it" ? "it goes" : "they go"} back on the wheel.
          </p>
        </div>
      </Card>
    );
  const kit = <Drawing token={token} p={p} page={page} now={now} today={today} />;
  const again = canSpin && (
    <Link href={SPIN} className={`${FILLED} w-full`}>
      Spin again
    </Link>
  );
  // One filled button: Spin again when the wheel is open for them, else the offer.
  const foot = (
    <>
      {offer(canSpin ? OUTLINE : FILLED)}
      <RulesLine drawing={page.drawing_on} />
    </>
  );
  const nextDay = m.day && (m.state === "open" ? days.find((d) => d.day > today) : m.day);

  // Their name was drawn: on its way out of here, or won, or a little late today.
  const draw = p.draw;
  const drawn = draw && drawStatus(draw, now);
  if (draw && drawn === "won")
    return (
      <BoothShell title="You won the Event Day Kit" sub={`Congratulations, ${first}`} banner={banner}>
        <div className="mt-4 space-y-4">
          <Card>
            <h2 className={h2}>Enjoy your kit</h2>
            <p className="mt-1 text-sm">If you don&apos;t have it yet, ask us at {boothWords(booth)}.</p>
          </Card>
          <p>It&apos;s one kit per person, so your name won&apos;t be drawn again.</p>
          {got}
          {again}
          {offer(canSpin ? OUTLINE : FILLED)}
        </div>
      </BoothShell>
    );
  if (draw && draw.day === today && drawn === "waiting") {
    const left = draw.until ? minutesUntil(draw.until, now) : 0;
    return (
      <BoothShell title="Your name was drawn" sub={`Come get your Event Day Kit, ${first}`} banner={banner}>
        <div className="mt-4 space-y-4">
          <Card>
            <p className="text-sm font-semibold">
              {draw.until ? "Be at" : "Come to"} {boothWords(booth)} {draw.until && "by"}
            </p>
            <p className="mt-1 text-4xl font-semibold">{draw.until ? clockAt(draw.until) : "Right now"}</p>
            {draw.until && (
              <p className="mt-2 text-sm">
                About {left} {left === 1 ? "minute" : "minutes"} from now
              </p>
            )}
          </Card>
          <p>
            If you can&apos;t make it in time, the kit goes to someone else.
            {days.some((d) => d.day > today) && ` You'll still be in ${drawingDay(days, today)}'s drawing.`}
          </p>
          {got}
        </div>
      </BoothShell>
    );
  }
  if (draw && draw.day === today && drawn === "late")
    return (
      <BoothShell title="You just missed it" sub={`We held your kit until ${clockAt(draw.until!)}`} banner={banner}>
        <div className="mt-4 space-y-4">
          <p>
            {days.some((d) => d.day > today)
              ? `You're still in ${drawingDay(days, today)}'s drawing with ${p.entries === 1 ? "your entry" : `all ${entryWords(p.entries)}`}.`
              : "That was the last day of drawings. Thanks for stopping by."}
          </p>
          <Drawing token={token} p={p} page={{ ...page, days: days.filter((d) => d.day > today) }} now={now} today={today} />
          {got}
          {again}
          {offer(canSpin ? OUTLINE : FILLED)}
        </div>
      </BoothShell>
    );

  if (state === "missed" && spin) {
    const closed = days.find((d) => d.day === spin.day);
    return (
      <BoothShell title={`Your ${prizeWord(spin.prize)} went back on the wheel`} sub={closed && `We were holding ${itThem(spin.prize)} until ${clock(closed.closes)} ${weekday(spin.day)}`} banner={banner}>
        <div className="mt-4 space-y-4">
          <p>
            {canSpin
              ? `The wheel is open until ${clock(m.day!.closes)}. Spin again and win something new.`
              : nextDay
                ? `You can spin again ${weekday(nextDay.day)}, from ${clock(nextDay.opens)} to ${clock(nextDay.closes)}, and win something new.`
                : "That was the last day of the wheel. Thanks for stopping by."}
          </p>
          {again}
          {kit}
          {foot}
        </div>
      </BoothShell>
    );
  }

  if (!spin)
    return (
      <BoothShell title={page.drawing_on ? "You're in the drawing" : "We ran out of prizes"} sub={`Sorry we ran out of prizes for the wheel, ${first}`} banner={banner}>
        <div className="mt-4 space-y-4">
          {kit}
          <p>
            {canSpin
              ? "If we've put out more prizes, you can spin again now."
              : nextDay
                ? `We'll have more prizes ${whenDay(today, nextDay.day)}. Come spin again from ${clock(nextDay.opens)}.`
                : "That was our last day of prizes. Thanks for stopping by."}
          </p>
          {again}
          {foot}
        </div>
      </BoothShell>
    );

  return (
    <BoothShell
      title={`You won ${aPrize(spin.prize)}`}
      sub={
        fresh ? (
          p.email_failed ? (
            `Nice spin, ${first}`
          ) : (
            <>
              Nice spin, {first}. We emailed a link to <span className="break-words">{p.email}</span>
            </>
          )
        ) : (
          `${first}'s prize page`
        )
      }
      banner={banner}
    >
      <div className="mt-4 space-y-4">
        {p.email_failed && state === "code" && (
          <div className="rounded-lg bg-warning-soft px-4 py-3 text-sm ring-1 ring-warning/30">
            <p className="font-semibold">We couldn&apos;t email you this page</p>
            <p>Keep it open, or take a screenshot of your code.</p>
          </div>
        )}
        {got}
        {again}
        {kit}
        {foot}
      </div>
    </BoothShell>
  );
}

/** The next day with a drawing: "tomorrow" or "Saturday". */
const drawingDay = (days: BoothDay[], today: string) => whenDay(today, days.find((d) => d.day > today)!.day);

/** A link that opens no page. */
export function NoPrizePage({ booth }: { booth: string | null }) {
  return (
    <BoothShell title="We can't find that prize page">
      <div className="mt-4 space-y-4">
        <p>Open the link from your email again, or ask us at {boothWords(booth)}.</p>
        <Link href={SPIN} className={`${OUTLINE} w-full`}>
          Go to the wheel
        </Link>
      </div>
    </BoothShell>
  );
}
