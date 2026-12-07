// The top of a package card, shared by /pricing and the sign-up offer pages (/tmea) so both show one card (UI U4, TMEA
// built check): the name, the yearly price, then monthly and what yearly saves, then the row of kinds-of-event icons,
// then "Best for". No hooks, so it works in server and client components.
import type { ReactNode } from "react";
import { LineIcon } from "@/components/line-icon";
import { Badge } from "@/components/ui";
import { monthWords, saveWords, yearWords } from "@/lib/campaign";
import { bestFor, packageFeatures, WEBSITE_KINDS, type PackageContents } from "@/lib/pricing";

const icon = (t: string) => WEBSITE_KINDS.find((k) => k.value === t)?.icon ?? "sparkle";

type Card = PackageContents & { name: string; price_year_cents: number | null; price_month_cents?: number | null; best_for?: string | null };

/** Name, prices, what yearly saves, an optional line under the prices (the teacher rate), and the kinds row. */
export function PackageCardTop({ p, underPrice }: { p: Card; underPrice?: ReactNode }) {
  const f = packageFeatures(p);
  const saving = saveWords({ price_year_cents: p.price_year_cents, price_month_cents: p.price_month_cents ?? null });
  return (
    <div>
      <h3 className="text-xl font-semibold">{p.name}</h3>
      {p.price_year_cents != null ? (
        <>
          <p className="mt-2 text-3xl font-medium tracking-tight tabular-nums">{yearWords(p.price_year_cents)}</p>
          {/* Monthly prices and what yearly saves, from the package's own prices (2026-12-04 decision 3). */}
          {p.price_month_cents != null && <p className="mt-0.5 text-muted tabular-nums">or {monthWords(p.price_month_cents)}</p>}
          {saving && (
            <p className="mt-2">
              <Badge tone="success">
                {saving}
                <span className="sr-only"> by paying yearly</span>
              </Badge>
            </p>
          )}
        </>
      ) : (
        <>
          <p className="mt-2 text-3xl font-medium tracking-tight">Ask us</p>
          <p className="mt-0.5 text-muted">We&apos;ll send a price for your events</p>
        </>
      )}
      {underPrice}
      <div className="mt-3">
        <p className="text-sm font-semibold">{f.allKinds ? "Every kind of event" : `${f.kinds.length} of ${WEBSITE_KINDS.length} kinds of event`}</p>
        <ul className="mt-1 flex flex-wrap gap-1.5" aria-label={`Kinds of event ${p.name} includes`}>
          {f.kinds.map((k) => (
            <li key={k.value} title={k.label} className="inline-flex size-8 items-center justify-center rounded-md bg-brand-soft text-brand dark:text-foreground">
              <LineIcon name={icon(k.value)} className="size-5" />
              <span className="sr-only">
                {k.label}
                {k.one ? ", one at a time" : ""}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** "Best for: …", on its own row under the top. */
export function PackageBestFor({ p }: { p: Card }) {
  return (
    <p className="pt-4 text-sm leading-6">
      <span className="font-semibold">Best for: </span>
      {bestFor(p).text}
    </p>
  );
}
