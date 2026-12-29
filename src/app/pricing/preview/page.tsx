import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadPricingPage } from "@/lib/pricing";
import { SCHEDULE_PILOT_END_LABEL, SCHOOL_PILOT_END_LABEL, type PilotPhase } from "@/lib/pilot";
import { missing } from "@/lib/schema-check";
import { pilotPhase } from "@/lib/site-pricing";
import { createClient } from "@/lib/supabase/server";
import { LINK } from "../parts";
import { PreviewBanner, PricingView } from "../pricing-view";

export const metadata: Metadata = { title: "Packages and prices (preview)", robots: { index: false, follow: false } };

/** The pilot's periods (src/lib/pilot.ts), in the order they come, as the banner names them. */
const PERIODS: { phase: PilotPhase; label: string }[] = [
  { phase: "both", label: `through ${SCHEDULE_PILOT_END_LABEL}` },
  { phase: "schools", label: `from February 2 to ${SCHOOL_PILOT_END_LABEL}` },
  { phase: "over", label: `after ${SCHOOL_PILOT_END_LABEL}` },
];
const isPhase = (v: unknown): v is PilotPhase => PERIODS.some((p) => p.phase === v);

/**
 * An admin's look at the pricing page, live or not. pricing_page() returns it only to platform admins while the page
 * is off; anyone else gets "not found". It shows the words for after the pilot (the day the page goes live, PM F1)
 * unless ?words= asks for another period still to come: "today", or a phase ("both", "schools", "over").
 */
export default async function PricingPreview({ searchParams }: { searchParams: Promise<{ words?: string }> }) {
  await requireUser();
  const supabase = await createClient();
  const { data: isAdmin, error } = await supabase.rpc("is_platform_admin");
  if (error) missing();
  if (!isAdmin) notFound();
  const load = await loadPricingPage(supabase);
  if (load.status === "missing") missing();
  if (load.status === "hidden") notFound();
  const today = pilotPhase();
  // Only today's period and the ones after it.
  const ahead = PERIODS.slice(PERIODS.findIndex((p) => p.phase === today));
  const asked = (await searchParams).words;
  const wanted = asked === "today" ? today : isPhase(asked) ? asked : "over";
  const shown = ahead.some((p) => p.phase === wanted) ? wanted : "over";
  const live = load.status === "ok" && load.page.live;
  const label = (p: PilotPhase) => `${PERIODS.find((x) => x.phase === p)!.label}${p === today ? " (today)" : ""}`;
  const others = ahead.filter((p) => p.phase !== shown);
  const wordsNote = others.length ? (
    <>
      Showing the words used {label(shown)}. Show the words used{" "}
      {others.map((p, i) => (
        <span key={p.phase}>
          {i > 0 && " or "}
          <Link href={p.phase === "over" ? "/pricing/preview" : `/pricing/preview?words=${p.phase}`} className={LINK}>
            {label(p.phase)}
          </Link>
        </span>
      ))}
    </>
  ) : null;
  const banner = live ? (
    wordsNote && (
      <div role="note" className="border-b border-border bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-3 text-sm leading-6 sm:px-6">
          <span className="font-semibold">This page is public. </span>
          {wordsNote}
        </div>
      </div>
    )
  ) : (
    <PreviewBanner>{wordsNote}</PreviewBanner>
  );
  return <PricingView page={load.status === "ok" ? load.page : null} phase={shown} banner={banner} />;
}
