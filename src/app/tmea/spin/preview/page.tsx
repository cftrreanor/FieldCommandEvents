import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/admin";
import { BOOTH_PATH, type BoothPage, type PrizePage } from "@/lib/booth";
import type { ScreenState } from "@/lib/booth-floor";
import { loadBoothPage } from "@/lib/booth-server";
import { qrPath } from "@/lib/qr-path";
import { missing } from "@/lib/schema-check";
import { PrizeView } from "../../prize/[token]/view";
import { PreviewNote } from "../../view";
import { BoothLaptop } from "../../booth/laptop";
import { BoothScreen } from "../../screen/screen";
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
  ["call", "Call booked"],
  ["soon", "15 minutes before"],
  ["collected", "Picked up"],
  ["missed", "Not picked up"],
  ["drawn", "Name drawn"],
  ["late", "Too late"],
  ["kit", "Won the kit"],
  ["closed", "Prize page closed"],
  ["laptop", "Booth laptop"],
  ["laptop-offline", "Laptop, offline"],
  ["screen", "Booth screen"],
  ["screen-pick", "Screen, before a name"],
  ["screen-name", "Screen, a name"],
  ["screen-won", "Screen, a winner"],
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
    show === "early" ? at(first.day, first.opens, -20 * 60) : show === "evening" || show === "missed" ? at(first.day, first.closes, 60) : show === "over" ? at(last.day, last.closes, 60) : show === "closed" ? at(last.day, "12:00", 24 * 60) : show === "soon" ? at(first.day, first.drawing, -15) : at(first.day, first.opens, 90);
  const page: BoothPage = {
    ...res.page,
    now,
    adults: res.page.adults.length ? res.page.adults : ["Sample prize"],
    calls: true,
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
  const names = ["Priya N.", "Marcus H.", "Elena G.", "Tom W.", "Owen R."];
  const later = (min: number) => new Date(new Date(now).getTime() + min * 60_000).toISOString();
  if (show === "laptop" || show === "laptop-offline") {
    const stock = [...page.adults.map((name) => ({ name, audience: "adults" as const })), ...page.students.map((name) => ({ name, audience: "students" as const }))];
    return (
      <BoothLaptop
        key={show}
        start={{ on: true, locked_until: null, page, stock: stock.map((s, i) => ({ ...s, id: String(i), left: 5 })) }}
        origin="https://example.org"
        preview={{ online: show === "laptop" }}
        banner={banner}
      />
    );
  }
  if (show === "screen" || show === "screen-pick" || show === "screen-name" || show === "screen-won") {
    const draw = { id: "preview", name: "Dana W.", kind: "timed" as const, until: later(10), status: show === "screen-won" ? ("won" as const) : ("waiting" as const), drawn_at: now, decided_at: show === "screen-won" ? now : null, reel: names };
    const state: ScreenState = { page, people: 41, armed: show === "screen-pick" ? "timed" : null, armed_at: null, draws: show === "screen-name" || show === "screen-won" ? [draw] : [] };
    return <BoothScreen key={show} start={state} qr={qrPath("https://example.org/tmea/spin")} preview banner={banner} />;
  }
  if (show === "prize" || show === "call" || show === "soon" || show === "drawn" || show === "late" || show === "kit" || show === "collected" || show === "missed" || show === "closed") {
    const p: PrizePage = {
      campaign: page.key,
      path: BOOTH_PATH,
      entrant: "",
      name: "Dana Whitfield",
      email: "dana@example.org",
      email_failed: false,
      entries: show === "call" || show === "soon" ? 4 : 2,
      call_at: show === "call" || show === "soon" ? at(last.day, "16:00", 3 * 24 * 60) : null,
      spin: { day: first.day, prize: page.adults[0], code: "K7M4QX", picked_up_at: show === "collected" || show === "soon" || show === "drawn" || show === "late" || show === "kit" ? at(first.day, first.opens, 80) : null },
      draw:
        show === "drawn" || show === "late" || show === "kit"
          ? { day: first.day, kind: "timed", until: later(show === "late" ? -1 : 6), drawn_at: now, status: show === "kit" ? "won" : "waiting" }
          : null,
    };
    return <PrizeView key={show} token={null} p={p} page={page} qr={qrPath("K7M4QX")} fresh={show === "prize"} banner={banner} />;
  }
  return <PreviewGame key={show} page={page} start={show === "out" || show === "again" ? show : undefined} banner={banner} />;
}
