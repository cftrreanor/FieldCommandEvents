import Link from "next/link";
import { INFO_PATH } from "@/lib/trust";

/**
 * The one footer line on every public event page and organization page. No promotion of the product here (trust
 * signals, owner 2026-12-17): only the way to "How we handle your info", for the people signing up.
 */
export function PublicFooter() {
  return (
    <footer className="mt-auto border-t border-border">
      <p className="mx-auto max-w-3xl px-4 py-6 text-center text-sm text-muted sm:px-6">
        <Link href={INFO_PATH} className="inline-block py-3 font-medium text-foreground underline-offset-4 hover:underline">
          How we handle your info
        </Link>
      </p>
    </footer>
  );
}
