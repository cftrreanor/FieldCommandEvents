import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/admin";
import { BOOTH_PATH, type BoothPage, type PrizePage } from "@/lib/booth";
import { loadBoothPage, qrPath } from "@/lib/booth-server";
import { missing } from "@/lib/schema-check";
import { PrizeView } from "../../prize/[token]/view";
import { PreviewNote } from "../../view";
import { PreviewGame } from "./game";

// An admin's preview of the wheel and the prize page on convention day, with the saved prizes and hours: the real
// pages are closed until then. Nothing is saved, emailed, or counted. Admins only.
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

const SCREENS = [
  ["spin", "The wheel"],
  ["early", "Before it opens"],
  ["evening", "After closing"],
  ["over", "When it's over"],
  ["out", "Out of prizes"],
  ["again", "Already spun"],
  ["prize", "Prize page"],
  ["collected", "Picked up"],
  ["missed", "Not picked up"],
  ["closed", "Prize page closed"],
] as const;
type Show = (typeof SCREENS)[number][0];

export default async function SpinPreview({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requirePlatformAdmin();
  const { show: asked } = await searchParams;
  const res = await loadBoothPage(BOOTH_PATH);
  if (res.status === "missing") missing();
  if (res.status !== "ok") notFound();
  const show: Show = SCREENS.find(([k]) => k === asked)?.[0] ?? "spin";
  const [first] = res.page.days;
  const last = res.page.days[res.page.days.length - 1];
  const at = (day: string, time: string, minutes: number) => {
    // The convention is in winter, so Central is 6 hours behind; a summer one is off by an hour here, in a preview.
    return new Date(new Date(`${day}T${time}:00-06:00`).getTime() + minutes * 60_000).toISOString();
  };
  const now =
    show === "early" ? at(first.day, first.opens, -20 * 60) : show === "evening" || show === "missed" ? at(first.day, first.closes, 60) : show === "over" ? at(last.day, last.closes, 60) : show === "closed" ? at(last.day, "12:00", 24 * 60) : at(first.day, first.opens, 90);
  const page: BoothPage = {
    ...res.page,
    now,
    adults: res.page.adults.length ? res.page.adults : ["Sample prize"],
    students: res.page.students.length ? res.page.students : ["Sample student prize"],
  };
  const banner = (
    <PreviewNote>
      <p>
        <span className="font-semibold">Preview:</span> nothing here is saved or emailed.{" "}
        <Link href="/admin/booth" className="font-semibold underline underline-offset-4">
          Back to Booth
        </Link>
      </p>
      <nav aria-label="Preview screens" className="flex flex-wrap gap-x-4">
        {SCREENS.map(([k, label]) => (
          <Link key={k} href={`/tmea/spin/preview?show=${k}`} aria-current={k === show ? "page" : undefined} className={`inline-flex min-h-11 items-center underline underline-offset-4 ${k === show ? "font-semibold" : ""}`}>
            {label}
          </Link>
        ))}
      </nav>
    </PreviewNote>
  );
  if (show === "prize" || show === "collected" || show === "missed" || show === "closed") {
    const p: PrizePage = {
      campaign: page.key,
      path: BOOTH_PATH,
      entrant: "",
      name: "Dana Whitfield",
      email: "dana@example.org",
      email_failed: false,
      entries: 2,
      spin: { day: first.day, prize: page.adults[0], code: "K7M4QX", picked_up_at: show === "collected" ? at(first.day, first.opens, 80) : null },
    };
    return <PrizeView key={show} token={null} p={p} page={page} qr={qrPath("K7M4QX")} fresh={show === "prize"} banner={banner} />;
  }
  return <PreviewGame key={show} page={page} start={show === "out" || show === "again" ? show : undefined} banner={banner} />;
}
