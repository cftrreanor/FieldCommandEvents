"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** My events covers the events and bands under it; every other link covers its own pages. */
function isCurrent(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard" || pathname.startsWith("/dashboard/events") || pathname.startsWith("/dashboard/bands");
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * A header link that marks the page you're on: bold, with a 2 px underline, and `aria-current="page"` (panel,
 * 2026-12-06, severity 1). The same in the bar and in ☰.
 */
export function HeaderNavLink({ href, match, className, children }: { href: string; match?: string; className: string; children: ReactNode }) {
  const pathname = usePathname();
  const current = isCurrent(pathname, match ?? href);
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`${className} aria-[current=page]:font-semibold aria-[current=page]:text-white aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8`}
    >
      {children}
    </Link>
  );
}
