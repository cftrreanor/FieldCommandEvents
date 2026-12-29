import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/admin";
import { centralMoment } from "@/lib/booth";
import { loadBoothPage } from "@/lib/booth-server";
import { loadCampaignPage, longDayWords, previewDay } from "@/lib/campaign";
import { missing } from "@/lib/schema-check";
import { createAnonClient } from "@/lib/site-pricing";
import { OfferView, PreviewNote } from "../view";

// An admin's preview of the offer page on a day of their choosing (before, during, or after), from the saved settings
// (UX 10, consultant 11). Admins only; never indexed.
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

const PATH = "tmea";
const MOMENTS = { before: "before the convention", during: "during the convention", after: "after the offer ends" } as const;

export default async function OfferPreview({ searchParams }: { searchParams: Promise<{ moment?: string }> }) {
  await requirePlatformAdmin();
  const res = await loadCampaignPage(createAnonClient(), PATH);
  if (res.status === "missing") missing();
  if (res.status !== "ok") notFound();
  const { moment } = await searchParams;
  const m = moment === "before" || moment === "during" || moment === "after" ? moment : "during";
  const day = previewDay(res.page, m);
  // During the convention: 40 minutes before that day's drawing.
  const load = await loadBoothPage(PATH);
  const page = load.status === "ok" ? load.page : null;
  const shown = page?.days.find((d) => d.day === day);
  const now = shown ? new Date(centralMoment(day, shown.drawing).getTime() - 40 * 60_000) : centralMoment(day, "12:00");
  return (
    <OfferView
      c={res.page}
      today={day}
      booth={page && { ...page, now: now.toISOString() }}
      banner={
        <PreviewNote>
          <span className="font-semibold">Preview, {MOMENTS[m]}: </span>
          the page as of {longDayWords(day)}, Central time, with the saved settings. Visitors see today&apos;s page.{" "}
          <Link href={`/admin/offers/${res.page.key}`} className="font-semibold underline underline-offset-4">
            Back to the offer&apos;s settings
          </Link>
        </PreviewNote>
      }
    />
  );
}
