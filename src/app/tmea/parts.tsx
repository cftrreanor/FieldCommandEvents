// The sign-up offer page's shared pieces (the /tmea page, its request form, and the admin's previews). Safe in server
// and client components: no "use client", no server-only imports.
import Link from "next/link";
import { HeaderBar, headerLinkClass } from "@/components/logo";
import { PublicMenu } from "@/components/public-menu";
import { PRICES } from "@/components/site-prices";

export const LINK = "font-semibold text-brand underline underline-offset-4 dark:text-foreground";
export const BTN_OUTLINE =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-4 py-2 text-center text-sm font-semibold leading-5 text-foreground hover:border-brand";
/** The hero's one filled button, on the dark hero only. */
export const PILL = "inline-flex min-h-11 items-center justify-center rounded-full bg-violet px-6 font-semibold text-header hover:brightness-90";
/** The form's send button on a white page: filled deep blue (UI 4, consultant 17). */
export const SEND =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-brand px-6 font-semibold text-brand-foreground hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60";
export const sectionTitle = "text-3xl font-normal leading-[1.02] tracking-tight sm:text-4xl";
export const WIDTH = "max-w-6xl";

/**
 * The site header on the offer page: not in the main menu, so no "This page" mark, and no header button in any state
 * (UI 5): the hero's one filled button is the way in. "Prices" only while /pricing is live (decision 6).
 */
export function OfferHeader({ pricingLive }: { pricingLive: boolean }) {
  return (
    <HeaderBar maxWidth={WIDTH}>
      <Link href="/" className={`hidden sm:block ${headerLinkClass}`}>
        All kinds of events
      </Link>
      {pricingLive && (
        <Link href={PRICES.href} className={`hidden sm:block ${headerLinkClass}`}>
          {PRICES.label}
        </Link>
      )}
      <PublicMenu links={[{ href: "/#organizing", label: "All kinds of events" }, ...(pricingLive ? [PRICES] : [])]} />
      <Link href="/login" className={headerLinkClass}>
        Sign in
      </Link>
    </HeaderBar>
  );
}

export function CheckIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

/** A map pin for the booth line (the icon set has none yet). */
export function PinIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </svg>
  );
}

export function DownloadIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14" />
    </svg>
  );
}

export function ExternalIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5" />
    </svg>
  );
}

/** An information note: brand-soft fill and a left rule, so it never looks like a box to type in (consultant 15). */
export function InfoNote({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`border-l-4 border-brand bg-brand-soft px-4 py-3 leading-7 dark:border-foreground ${className}`}>{children}</div>;
}
