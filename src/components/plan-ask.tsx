import Link from "next/link";
import { brand } from "@/lib/brand";
import type { AccountHost } from "@/lib/plan";

/**
 * How to get a plan, for whoever is looking: the Account Host chooses a package
 * (or emails us while card payment is off, `pay`), and anyone else emails the Account Host. `kind` ("school fairs") goes in the
 * email's subject. A button in notices, a link in cards and notes.
 */
export function PlanAsk({
  host,
  orgName,
  kind,
  pay,
  variant = "link",
}: {
  host: AccountHost;
  orgName: string;
  kind?: string;
  /** Card payment is on (cardPaymentsOn): packages are sold on the Account page. */
  pay: boolean;
  variant?: "button" | "link";
}) {
  const subject = encodeURIComponent(kind ? `A package for ${orgName}: ${kind}` : `A package for ${orgName}`);
  const buttonClass =
    "relative z-10 inline-flex min-h-11 items-center rounded-md border border-field-border bg-surface px-4 font-semibold text-foreground hover:border-brand";
  const linkClass = "relative z-10 font-medium text-brand underline underline-offset-4";
  const usLink = (
    <a href={`mailto:${brand.supportEmail}?subject=${subject}`} className={variant === "button" ? buttonClass : linkClass}>
      Email us about a package
    </a>
  );
  if (host.isMe && pay) {
    return (
      <Link href="/dashboard/account?package=1" className={variant === "button" ? buttonClass : linkClass}>
        See packages
      </Link>
    );
  }
  if (host.isMe) {
    return variant === "button" ? (
      // The address gets its own line, so it never wraps mid-sentence beside the button on a phone.
      <span className="flex flex-col items-start gap-1">
        {usLink}
        <span>
          Or email{" "}
          <a href={`mailto:${brand.supportEmail}`} className="font-medium text-brand underline underline-offset-4 dark:text-foreground">
            {brand.supportEmail}
          </a>
          . We reply within a day.
        </span>
      </span>
    ) : (
      usLink
    );
  }
  if (host.unknown) {
    return (
      <span>
        Ask your Account Host about a package, or email us at{" "}
        <a href={`mailto:${brand.supportEmail}?subject=${subject}`} className={linkClass}>
          {brand.supportEmail}
        </a>
        .
      </span>
    );
  }
  const named = host.name !== "your Account Host";
  if (!host.email) return <span className="font-medium">Ask {host.name}{named && ", your Account Host,"} about a package.</span>;
  const href = `mailto:${host.email}?subject=${subject}`;
  return variant === "button" ? (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <a href={href} className={buttonClass}>
        Email {host.name} about a package
      </a>
      <span>Your Account Host can get one for the account.</span>
    </span>
  ) : (
    <span>
      <a href={href} className={linkClass}>
        Email {host.name}
      </a>
      , your Account Host, about a package.
    </span>
  );
}
