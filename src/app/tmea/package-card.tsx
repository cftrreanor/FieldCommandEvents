// One package on the offer page: the card top shared with /pricing (name, prices, what yearly saves, the kinds row,
// Best for), what it includes with its licenses, and one outlined button (L5, L15, UI U4), from campaign_page().
import { LineIcon } from "@/components/line-icon";
import { PackageBestFor, PackageCardTop } from "@/components/package-card-top";
import { Badge } from "@/components/ui";
import { licenseWords, type CampaignPackage } from "@/lib/campaign";
import { cardContents, FEATURE_HINTS, WEBSITE_KINDS } from "@/lib/pricing";
import { BTN_OUTLINE, CheckIcon } from "./parts";

const icon = (t: string) => WEBSITE_KINDS.find((k) => k.value === t)?.icon ?? "sparkle";

function Line({ title, hint }: { title: string; hint?: string | null }) {
  return (
    <li className="flex gap-2">
      <CheckIcon className="mt-0.5 size-5 text-success" />
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        {hint && <span className="block text-muted">{hint}</span>}
      </span>
    </li>
  );
}

export function OfferPackageCard({ t, before, button }: { t: CampaignPackage; before: CampaignPackage | null; button: { href: string; label: string } }) {
  const c = cardContents(t, before);
  const f = c.features;
  const kinds = c.plusOf ? c.plus.kinds : f.kinds;
  type L = { title: string; hint: string };
  const lines = (
    (c.plusOf
      ? [
          c.plus.staff && { title: c.plus.staff, hint: FEATURE_HINTS.staff },
          c.plus.tracking && { title: c.plus.tracking, hint: FEATURE_HINTS.tracking },
          c.plus.weeklyHours && { title: c.plus.weeklyHours, hint: FEATURE_HINTS.weeklyHours },
        ]
      : [
          f.staff && { title: f.staff, hint: FEATURE_HINTS.staff },
          f.tracking && { title: f.tracking, hint: FEATURE_HINTS.tracking },
          f.weeklyHours && { title: f.weeklyHours, hint: FEATURE_HINTS.weeklyHours },
        ]) as (L | null | "")[]
  ).filter((l): l is L => Boolean(l));
  return (
    <li id={`package-${t.code}`} className="row-span-5 grid scroll-mt-20 grid-rows-subgrid gap-y-0 rounded-lg border border-border bg-surface p-5 shadow-card">
      {/* 1. Recommended, on a row of its own (no space kept when it isn't). */}
      <div className={t.recommended ? "pb-3" : ""}>{t.recommended && <Badge tone="info">Recommended</Badge>}</div>

      {/* 2. Name, prices, and the kinds row; 3. Best for: one card with /pricing (UI U4). */}
      <PackageCardTop p={t} />
      <PackageBestFor p={t} />

      {/* 4. Includes: "Everything in X, plus" only when it's true and something is added. */}
      <div className="mt-4 border-t border-border pt-4">
        <h4 className="text-sm font-semibold tracking-wide text-muted uppercase">Includes</h4>
        {c.plusOf && <p className="mt-2 font-semibold">Everything in {c.plusOf}, plus</p>}
        {kinds.length > 0 && (
          <ul className="mt-2 space-y-1.5 leading-6">
            {kinds.map((k) => (
              <li key={k.value} className="flex items-start gap-2">
                <LineIcon name={icon(k.value)} className="mt-0.5 size-5 shrink-0 text-brand dark:text-foreground" />
                <span>
                  {k.label}
                  {k.one && <span className="block text-sm text-muted">One at a time</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {(!c.plusOf || c.plus.team) && (
          <ul className="mt-3 space-y-2 text-sm leading-6">
            <Line title={licenseWords(t.max_team)} />
          </ul>
        )}
        {lines.length > 0 && (
          <ul className="mt-3 space-y-2 text-sm leading-6">
            {lines.map((l) => (
              <Line key={l.title} title={l.title} hint={l.hint} />
            ))}
          </ul>
        )}
      </div>

      {/* 5. One outlined button that says where it goes. */}
      <div className="flex pt-5">
        <a href={button.href} className={`${BTN_OUTLINE} w-full`}>
          {button.label}
        </a>
      </div>
    </li>
  );
}
