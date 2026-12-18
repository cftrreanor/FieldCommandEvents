"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { InfoLink } from "@/components/info-link";
import { INFO_PATH } from "@/lib/trust";
import type { InfoRole } from "@/lib/your-info-words";

/** What the person is doing on this page of an event, so the info shows their answers (design review 2026-12-18). */
function roleFor(path: string): InfoRole | undefined {
  if (/\/volunteer(\/|$)/.test(path)) return "signup";
  if (/\/parents(\/|$)/.test(path)) return "visit";
  if (/\/book(\/|$)/.test(path)) return "booking";
  if (/\/(register|details)(\/|$)/.test(path)) return "band";
  return undefined;
}

/**
 * The one footer line on every public event page and organization page. No promotion of the product here (trust
 * signals, owner 2026-12-17): only the way to "How we handle your info", for the people signing up. On an event's
 * pages it carries the event, and opens in the shared window, so a form behind it keeps what's typed.
 */
export function PublicFooter({ slug }: { slug?: string }) {
  const path = usePathname() ?? "";
  const style = "inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4";
  return (
    <footer className="mt-auto border-t border-border">
      <p className="mx-auto max-w-3xl px-4 py-6 text-center text-sm text-muted sm:px-6">
        {slug ? (
          <InfoLink slug={slug} role={roleFor(path)} className="!text-foreground inline-flex min-h-11 items-center" />
        ) : (
          <Link href={INFO_PATH} className={style}>
            How we handle your info
          </Link>
        )}
      </p>
    </footer>
  );
}
