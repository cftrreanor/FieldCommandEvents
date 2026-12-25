import Link from "next/link";
import type { ReactNode } from "react";

const row = "flex min-h-14 items-center gap-3 px-4 py-2 text-sm hover:bg-brand-soft";
/** A whole-row link, in server and client pieces. `file`: it downloads. */
export function BoothRow({ href, title, sub, file = false }: { href: string; title: string; sub?: ReactNode; file?: boolean }) {
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">{title}</span>
        {sub && <span className="block text-muted">{sub}</span>}
      </span>
      <span aria-hidden className="text-xl text-muted">
        {file ? "↓" : "›"}
      </span>
    </>
  );
  return file ? (
    <a href={href} download className={row}>
      {inner}
    </a>
  ) : (
    <Link href={href} className={row}>
      {inner}
    </Link>
  );
}
