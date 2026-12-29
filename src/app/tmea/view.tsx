// The sign-up offer page (/tmea for TMEA 2027), in its states: before the convention, during it, between the
// convention and the offer's last day, and after the offer. Each optional part (booth, call link, PDF) is gone
// completely until it's set (L10), and every word tied to a date switches on that date, in Central time (L31).
// Approved mock-ups: docs/design-reviews/2026-12-04-tmea-mockups/, with the review's fixes and decisions 6-12.
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { askHref } from "@/app/pricing/parts";
import { AUDIENCES } from "@/lib/audiences";
import { brand } from "@/lib/brand";
import {
  boothParts,
  boothShows,
  dayWords,
  LICENSE_LINE,
  NO_LICENSE,
  offerOpen,
  offerWords,
  pdfHref,
  PDF_LABEL,
  pdfDetails,
  PRICES_PER_ACCOUNT,
  RENEW_LINE,
  seeUsShows,
  yearlySavingLine,
  type CampaignPage,
} from "@/lib/campaign";
import { listWords } from "@/lib/plan";
import { kindWords } from "@/lib/pricing";
import { SPONSOR_KINDS, SPONSOR_PROMISE } from "@/lib/sponsors";
import type { BoothPage } from "@/lib/booth";
import { DrawingBanner } from "./drawing-banner";
import { OfferPackageCard } from "./package-card";
import { BTN_OUTLINE, DownloadIcon, ExternalIcon, InfoNote, LINK, OfferHeader, PILL, PinIcon, sectionTitle, WIDTH } from "./parts";

const CONTACT = `mailto:${brand.supportEmail}`;
const EMAIL = (
  <a href={CONTACT} className={`${LINK} [overflow-wrap:anywhere]`}>
    {brand.supportEmail}
  </a>
);

/** The request form, with a package filled in. */
export const requestHref = (path: string, plan?: string) => `/${path}/request${plan ? `?package=${encodeURIComponent(plan)}` : ""}`;
/** The sign-up form, with the offer and a package filled in. */
const signUpHref = (path: string, plan?: string) => `/create-account?offer=${path}${plan ? `&package=${encodeURIComponent(plan)}` : ""}`;

// "See how it works", to the pages for the events these programs run (PM 10, Marketing 6).
const SEE_IT = ["/band-contests", "/choir-festivals", "/volunteer-events"]
  .map((path) => AUDIENCES.find((a) => a.path === path))
  .filter((a): a is (typeof AUDIENCES)[number] => Boolean(a));

/** `booth`: the wheel's hours and drawings, when they're set. */
export function OfferView({ c, today, booth, banner, signUp = false }: { c: CampaignPage; today: string; booth?: BoothPage | null; banner?: ReactNode; /** Self sign-up is on. */ signUp?: boolean }) {
  const open = offerOpen(c, today);
  const w = offerWords(c);
  const saving = yearlySavingLine(c.packages);
  // With self sign-up on, people create their own account while the offer is open.
  const start = (code?: string) => (signUp && open ? signUpHref(c.page_path, code) : requestHref(c.page_path, code));
  const request = { href: start(), label: open ? (signUp ? "Create your free account" : "Request your free account") : "Request an account" };
  const sponsorWords = listWords(SPONSOR_KINDS.map(kindWords));
  const callAndPdf = Boolean(c.call_link || c.pdf);
  // After the offer, with /pricing live, a card's question goes to its request form (decision 6); otherwise this page's.
  const cardButton = (code: string, name: string) =>
    open
      ? { href: start(code), label: `Choose ${name}` }
      : { href: c.pricing_live ? askHref(code) : requestHref(c.page_path, code), label: `Ask about ${name}` };

  // The booth line: only with a booth number, and only through the convention's last day.
  const boothLine = boothShows(c, today) && (
    <div className="border-b border-border bg-brand-soft">
      <p className={`mx-auto ${WIDTH} flex flex-wrap items-center gap-x-2 gap-y-0.5 px-4 py-3 font-medium sm:px-6`}>
        <PinIcon className="size-5 text-brand dark:text-foreground" />
        <span className="font-semibold">{boothParts(c)[0]}</span>
        <span aria-hidden className="hidden text-muted sm:inline">
          ·
        </span>
        <span className="basis-full pl-7 sm:basis-auto sm:pl-0">{boothParts(c).slice(1).join(" · ")}</span>
      </p>
    </div>
  );

  return (
    <div className="flex flex-1 flex-col">
      <OfferHeader pricingLive={c.pricing_live} />
      {banner}
      <main className="flex-1">
        {/* Hero: the offer and its one button on the first phone screen */}
        <section className="hero-sky text-white" data-section="Top of page">
          <div className={`mx-auto ${WIDTH} grid gap-6 px-4 pt-7 pb-8 sm:px-6 sm:pt-16 sm:pb-16 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-12`}>
            <div>
              {/* Plain small text, not a pill that looks like a button (UI 10). */}
              {open && (
                <p className="text-sm font-semibold tracking-wide text-on-dark-mute uppercase">
                  {seeUsShows(c, today) ? `See us at ${c.short_name}` : `The ${c.short_name} offer`}
                </p>
              )}
              <h1 className="mt-3 max-w-3xl text-4xl font-medium leading-[0.98] text-balance sm:mt-5 sm:text-6xl">Events without the clipboards</h1>
              <p className="mt-4 max-w-2xl text-lg leading-7 text-on-dark-mute sm:mt-6 sm:leading-8">
                Volunteer sign-ups, band contests, and festivals for fine arts programs and booster clubs. Volunteers and families never need an account.
              </p>
            </div>

            {open ? (
              <div className="rounded-lg bg-white/[0.07] p-4 ring-1 ring-white/25 sm:p-6">
                <p className="text-xl font-medium leading-7 text-white sm:text-2xl sm:leading-8">{w.offer}</p>
                <Link href={request.href} className={`${PILL} mt-4 w-full sm:w-auto`}>
                  {request.label}
                </Link>
                <p className="mt-3 text-sm leading-6 text-on-dark-mute">{w.conditions}</p>
                <p className="mt-2 text-sm leading-6 text-on-dark-mute">{w.existing}</p>
              </div>
            ) : (
              <div>
                {/* A late QR scan: one calm line, no box, no amber, then the way in (Content F14, consultant 15). */}
                <p className="text-lg leading-7 text-white">
                  {w.ended} You can still request an account and choose a package.
                </p>
                <Link href={request.href} className={`${PILL} mt-4 w-full sm:w-auto`}>
                  {request.label}
                </Link>
                <p className="mt-3 text-sm leading-6 text-on-dark-mute">A real person replies within a day to help you get set up.</p>
                <p className="mt-2 text-sm leading-6 text-on-dark-mute">
                  Sent a request by {dayWords(c.offer_ends_on)}? It still counts. Look for your invitation email.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* On convention days with a drawing to come, the drawing takes the booth line's place */}
        {booth ? <DrawingBanner key={booth.now} page={booth} width={WIDTH} preview={Boolean(banner)} fallback={boothLine} /> : boothLine}

        {/* Packages: only those in the offer and shown on the website */}
        {c.packages.length > 0 && (
          <section id="packages" aria-labelledby="packages-title" className="scroll-mt-4 border-b border-border bg-surface">
            <div className={`mx-auto ${WIDTH} px-4 py-12 sm:px-6 sm:py-14`}>
              <h2 id="packages-title" className={sectionTitle}>
                Choose your package
              </h2>
              <p className="mt-3 max-w-2xl leading-7 text-muted">
                {open ? w.packagesIntro : "Choose the package that fits the events you run. Pay monthly or yearly."}
              </p>
              {saving && <p className="mt-2 max-w-2xl font-semibold">{saving}</p>}
              <p className="mt-2 max-w-2xl leading-7">
                {LICENSE_LINE} <span className="font-semibold">{NO_LICENSE}</span>
              </p>
              <ul className={`mt-8 grid gap-x-4 gap-y-6 md:grid-cols-2 ${c.packages.length >= 3 ? "lg:grid-cols-3" : ""}`}>
                {c.packages.map((t, i) => (
                  <OfferPackageCard key={t.code} t={t} before={i > 0 ? c.packages[i - 1] : null} button={cardButton(t.code, t.name)} />
                ))}
              </ul>
              <div className="mt-6 max-w-3xl space-y-1 leading-7">
                <p className="text-muted">
                  {PRICES_PER_ACCOUNT} {RENEW_LINE}
                </p>
                {/* Links to /pricing follow its switch (decision 6). */}
                {c.pricing_live && (
                  <p>
                    <Link href="/pricing#compare" className={`${LINK} inline-flex min-h-11 items-center`}>
                      Compare every package
                    </Link>
                  </p>
                )}
                <p className="flex flex-wrap items-center gap-x-3">
                  <span className="text-muted">See how it works:</span>
                  {SEE_IT.map((a) => (
                    <Link key={a.path} href={a.path} className={`${LINK} inline-flex min-h-11 items-center`}>
                      {a.name}
                    </Link>
                  ))}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Sponsors add-on, as on the Prices page */}
        <section className={`mx-auto w-full ${WIDTH} px-4 py-12 sm:px-6`}>
          <div className="rounded-lg border border-border bg-surface p-5 sm:p-8">
            <p className="text-sm font-semibold tracking-wide text-muted uppercase">Add-on</p>
            <h2 className="mt-1 text-2xl font-semibold">Sponsors</h2>
            <p className="mt-2 max-w-3xl leading-7">Thank your sponsors on the public pages of your {sponsorWords}. Ask us for a price.</p>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">{SPONSOR_PROMISE}</p>
            <p className="mt-4">
              <a href={`${CONTACT}?subject=${encodeURIComponent("The Sponsors add-on")}`} className={`${LINK} inline-flex min-h-11 items-center`}>
                Ask us about Sponsors
              </a>
            </p>
          </div>
        </section>

        {/* Questions: the call and the overview, each gone until it's set; the email always (UX 13) */}
        <section aria-labelledby="questions-title" className="border-t border-border">
          <div className={`mx-auto ${WIDTH} px-4 py-12 sm:px-6`}>
            <h2 id="questions-title" className={sectionTitle}>
              Questions before you start?
            </h2>
            <p className="mt-3 max-w-2xl leading-7 text-muted">
              {c.call_link && c.pdf
                ? "Talk it through with a real person, or take the overview to your booster club."
                : c.call_link
                  ? "Talk it through with a real person."
                  : c.pdf
                    ? "Take the overview to your booster club."
                    : null}
              {/* "Or" only after a call or overview sentence (Content F1). */}
              {callAndPdf ? " Or write" : "Write"} to us at {EMAIL}, and a real person replies within a day.
            </p>
            {callAndPdf && (
              <div className="mt-6 grid max-w-3xl gap-4 sm:grid-cols-2">
                {c.call_link && (
                  <div>
                    <a href={c.call_link} target="_blank" rel="noreferrer" className={`${BTN_OUTLINE} w-full gap-2`}>
                      Book a 30-minute call
                      <ExternalIcon />
                      <span className="sr-only">(opens our booking page in a new tab)</span>
                    </a>
                    <p aria-hidden className="mt-1.5 text-sm text-muted">
                      Opens our booking page in a new tab
                    </p>
                  </div>
                )}
                {c.pdf && (
                  <div>
                    <a href={pdfHref(c.page_path)} className={`${BTN_OUTLINE} w-full gap-2`}>
                      <DownloadIcon />
                      {PDF_LABEL}
                    </a>
                    <p className="mt-1.5 text-sm text-muted tabular-nums">{pdfDetails(c.pdf)}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Closing band */}
        <section className="bg-teal-deep text-white">
          <div className={`mx-auto ${WIDTH} px-4 py-16 text-center sm:px-6 sm:py-20`}>
            <h2 className="mx-auto max-w-2xl text-3xl font-medium leading-tight sm:text-4xl">{brand.tagline}</h2>
            <p className="mx-auto mt-4 max-w-xl text-on-dark-mute">
              {open ? `${w.offer} A real person replies within a day to set up your account.` : "Choose the package that fits the events you run. A real person replies within a day."}
            </p>
            <div className="mt-8 flex flex-col items-center gap-2">
              <Link href={request.href} className="inline-flex min-h-11 items-center rounded-full bg-white px-6 font-semibold text-teal-deep hover:brightness-90">
                {request.label}
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

/** The calm note an admin sees over a preview. */
export function PreviewNote({ children }: { children: ReactNode }) {
  return (
    <div role="note" className="border-b border-border">
      <InfoNote className={`mx-auto ${WIDTH} text-sm`}>{children}</InfoNote>
    </div>
  );
}
