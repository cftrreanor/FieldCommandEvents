// Shared pieces of the booth's visitor pages (spin, prize page, rules). Safe in server and client components.
import Link from "next/link";
import type { ReactNode, Ref } from "react";
import { HeaderBar } from "@/components/logo";
import { Card } from "@/components/ui";
import { boothDates, boothTitle, clock, dayFrom, entryWords, longDay, nextDrawing, type BoothDay } from "@/lib/booth";
import { LINK } from "../parts";

export const h2 = "text-lg font-semibold leading-tight";
export const OFFER = "/tmea";
export const RULES = "/tmea/rules";
export const SPIN = "/tmea/spin";

/** The page: the logo, one title, and (on the form) a pinned bar. */
export function BoothShell({
  title,
  sub,
  back,
  banner,
  bar,
  titleRef,
  children,
}: {
  title: string;
  sub?: ReactNode;
  back?: { href: string; label: string };
  banner?: ReactNode;
  bar?: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <HeaderBar maxWidth="max-w-2xl" />
      {banner}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-4 sm:px-6 sm:py-8">
        {back && (
          <Link href={back.href} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground">
            ← {back.label}
          </Link>
        )}
        <h1 ref={titleRef} tabIndex={-1} className="text-3xl font-medium leading-tight tracking-tight outline-none">
          {title}
        </h1>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
        {children}
      </main>
      {bar && (
        <div className="sticky bottom-0 z-10 border-t-2 border-border bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_16px_rgb(0_0_0/0.10)]">
          <div className="mx-auto max-w-2xl sm:px-2">{bar}</div>
        </div>
      )}
    </div>
  );
}

export function RulesLine({ drawing }: { drawing: boolean }) {
  return (
    <p className="text-sm">
      Free to enter.{drawing ? " The drawing is for adults who work with or support a school music program." : ""}{" "}
      <Link href={RULES} className={LINK}>
        Official rules
      </Link>
    </p>
  );
}

export function HoursCard({ days }: { days: BoothDay[] }) {
  return (
    <Card>
      <h2 className={h2}>When we&apos;re at the booth</h2>
      <dl className="mt-3 space-y-2 text-sm">
        {days.map((d) => (
          <div key={d.day} className="flex justify-between gap-3">
            <dt className="font-semibold">{longDay(d.day)}</dt>
            <dd>
              {clock(d.opens, true)} to {clock(d.closes, true)}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/** Their place in the drawing, on the prize page. */
export function KitCard({ entries, most, days, booth, at, today }: { entries: number; most: number; days: BoothDay[]; booth: string | null; at: Date; today: string }) {
  const next = nextDrawing(days, at);
  if (!next)
    return (
      <Card>
        <h2 className={h2}>The Event Day Kit drawings are done</h2>
        <p className="mt-1 text-sm">Thanks for entering.</p>
      </Card>
    );
  return (
    <Card>
      <h2 className={h2}>You&apos;re in every drawing until you win</h2>
      <p className="mt-1 text-sm">Event Day Kit · {boothDates(days)} · Must be present to win</p>
      <p className="mt-3 text-2xl font-semibold tabular-nums">You have {entryWords(entries)}</p>
      <p className="text-sm">{entries < most ? `You can earn up to ${most}` : "That's the most anyone can have"}</p>
      <div aria-hidden className="mt-2 flex gap-1">
        {Array.from({ length: Math.max(most, entries) }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-sm ${i < entries ? "bg-brand" : "border border-field-border"}`} />
        ))}
      </div>
      <p className="mt-3 text-sm">
        <span className="font-semibold">{next.last ? "Last drawing:" : "Next drawing:"}</span> {dayFrom(today, next.day)}, {clock(next.drawing)}, {boothTitle(booth)}
      </p>
    </Card>
  );
}
