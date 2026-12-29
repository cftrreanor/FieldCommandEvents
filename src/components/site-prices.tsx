import Link from "next/link";
import type { ReactNode } from "react";
import { JumpLink } from "@/components/jump-link";
import { headerLinkClass } from "@/components/logo";
import { AFTER_PILOT_NOTE, OTHER_GROUPS_PACKAGES, OTHER_GROUPS_PRICES, otherGroupsLine, PILOT_NOTE, type PilotPhase } from "@/lib/pilot";

// The website's links to the pricing page, shown only while it's switched on (sitePricing() in
// src/lib/site-pricing.ts), and the header's main button, which follows the pilot's end (src/lib/pilot.ts).

export const PRICES = { href: "/pricing", label: "Prices" } as const;
/** An answer's or paragraph's link to the pricing page, only while it's live. */
export const PRICES_LINK = { href: PRICES.href, label: "See packages and prices" } as const;

/** For a page's Menu (phones): "Prices" next to "Pilot details", only while the page is live. */
export const pricesLinks = (live: boolean) => (live ? [PRICES] : []);

/** "Prices" in the header from `sm` up (phones have it in the Menu). */
export function PricesHeaderLink({ live }: { live: boolean }) {
  if (!live) return null;
  return (
    <Link href={PRICES.href} className={`hidden sm:block ${headerLinkClass}`}>
      {PRICES.label}
    </Link>
  );
}

/**
 * Where every "Get started" (and "Start free") goes: once the pilot is over and the pricing page is live, the pricing
 * request form, with the page's kind of event filled in; otherwise the form on the page (`joinHref`). One form, not two
 * (owner decision, follow-up check 2). During the pilot, with self sign-up on, people create their own account.
 */
export function startHref(site: { live: boolean; afterPilot: boolean; signUp?: boolean }, joinHref: string, kinds: readonly string[] = []): string {
  if (site.signUp && !site.afterPilot) return "/create-account";
  if (!(site.afterPilot && site.live)) return joinHref;
  return `/pricing/ask?start=1${kinds.length ? `&kinds=${kinds.map(encodeURIComponent).join(",")}` : ""}`;
}

/** Whether "Get started" goes to the pricing request form, so the page's own form gives way to a button. */
export const startsOnPricingForm = (site: { live: boolean; afterPilot: boolean }) => site.afterPilot && site.live;

/** A call-to-action link: a jump down the page for "#join", else a page link. */
export function CtaLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  if (href.startsWith("#")) {
    return (
      <JumpLink href={href as `#${string}`} className={className}>
        {children}
      </JumpLink>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export const HEADER_CTA_CLASS =
  "inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-violet px-3 text-[13px] font-semibold text-header transition hover:brightness-90 sm:px-5 sm:text-sm";

/**
 * The header's main button. During the pilot: "Join the pilot" (or the page's own words) to the form on the page.
 * After it: "Get started", to the pricing request form while the pricing page is live, else to the form on the
 * page (docs/design-decisions/2026-11-22-pricing-page.md; Marketing and Engineer rulings on the header).
 */
export function HeaderCta({
  afterPilot,
  live,
  signUp = false,
  joinHref,
  label = "Join the pilot",
  afterLabel = "Get started",
  kinds = [],
}: {
  afterPilot: boolean;
  live: boolean;
  /** Self sign-up is on. */
  signUp?: boolean;
  /** The pilot form: "#join" on its own page, "/#join" elsewhere. */
  joinHref: string;
  label?: string;
  /** Its words once the pilot ends ("Start free" on the conferences page, where a teacher account is always free). */
  afterLabel?: string;
  /** The page's kind of event, filled in on the request form. */
  kinds?: readonly string[];
}) {
  const text = afterPilot ? afterLabel : label;
  // The request form says where it came from: "Get started: ask about a package" (Content F10).
  return (
    <CtaLink href={startHref({ live, afterPilot, signUp }, joinHref, kinds)} className={HEADER_CTA_CLASS}>
      {text}
    </CtaLink>
  );
}

type PilotSite = { live: boolean; phase: PilotPhase };

/**
 * Who else the pilot is free for, as a sentence after the school line (docs/design-decisions/2026-12-02-pilot-dates.md):
 * through February 1, 2027, other groups and anyone who only needs meeting scheduling; from February 2 through June 30,
 * 2027, other groups go to the packages (linked only while the pricing page is live); after that, nothing.
 */
export function OtherGroupsLine({ site, linkClassName }: { site: PilotSite; linkClassName: string }) {
  if (site.phase === "both") return <>{otherGroupsLine()}</>;
  if (site.phase === "over") return null;
  if (!site.live) return <>{OTHER_GROUPS_PRICES}</>;
  // A full sentence, so the words after it read on (OTHER_GROUPS_PACKAGES, with its link).
  return (
    <>
      {OTHER_GROUPS_PACKAGES.replace(/\.$/, "")} on our{" "}
      <Link href={PRICES_LINK.href} className={linkClassName}>
        packages and prices
      </Link>{" "}
      page.
    </>
  );
}

/**
 * Under a hero's main button: during the pilot, the school line and a reply within a day, then who else it's free
 * for on a line of its own; once it's over (`after`), only the reply. `extra` follows the school line ("No credit card.").
 */
export function PilotHeroNote({ site, after, extra = "" }: { site: PilotSite; after: boolean; extra?: string }) {
  if (after) return <p className="mt-4 text-sm text-on-dark-mute">{AFTER_PILOT_NOTE}</p>;
  return (
    <>
      <p className="mt-4 text-sm text-on-dark-mute">
        {PILOT_NOTE}
        {extra && ` ${extra}`}
      </p>
      <p className="mt-1 text-sm text-on-dark-mute">
        <OtherGroupsLine site={site} linkClassName="font-semibold text-white underline underline-offset-4" />
      </p>
    </>
  );
}
