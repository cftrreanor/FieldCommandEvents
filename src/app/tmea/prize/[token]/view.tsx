"use client";

// A visitor's prize page: the code to show at the booth, and their place in the drawing. It keeps time by the server's
// clock, so an open page turns to the right screen when the booth closes, with no connection needed.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { FILLED, OUTLINE } from "@/components/setup-parts";
import { Card } from "@/components/ui";
import { aPrize, boothMoment, boothTitle, boothWords, centralNow, clock, clockAt, codeWords, firstName, itThem, prizeState, prizeWord, shortDay, weekday, whenDay, type BoothPage, type PrizePage } from "@/lib/booth";
import { dayWords } from "@/lib/campaign";
import { BoothShell, h2, KitCard, OFFER, RulesLine, SPIN } from "../../spin/parts";
import { readMine, saveMine } from "../../spin/store";

export function PrizeView({
  token,
  p,
  page,
  qr,
  fresh,
  banner,
}: {
  /** Null in an admin's preview: nothing is remembered. */
  token: string | null;
  p: PrizePage;
  page: BoothPage;
  qr: { d: string; size: number } | null;
  /** They just spun. */
  fresh: boolean;
  banner?: ReactNode;
}) {
  const [now, setNow] = useState(() => new Date(page.now));
  useEffect(() => {
    if (!token) return;
    const ahead = new Date(page.now).getTime() - Date.now();
    const t = setInterval(() => setNow(new Date(Date.now() + ahead)), 15_000);
    return () => clearInterval(t);
  }, [page.now, token]);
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
      <Link href={OFFER} className={`${cls} w-full`}>
        See our {page.short_name.replace(/ \d{4}$/, "")} offer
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
  const kit = page.drawing_on && <KitCard entries={p.entries} days={days} booth={booth} at={now} today={today} />;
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

  const closes = days.find((d) => d.day === spin.day)?.closes;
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
        {state === "collected" ? (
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
        )}
        {again}
        {kit}
        {foot}
      </div>
    </BoothShell>
  );
}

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
