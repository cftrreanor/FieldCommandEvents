import type { Metadata } from "next";
import { clock, daysSet, shortDay } from "@/lib/booth";
import { BoothPageShell, loadAdminBooth, loadFloor } from "../parts";
import { DrawingForm } from "./form";

export const metadata: Metadata = { title: "Drawing" };

/** Picks the kind of winner, then draws a name. Nothing is drawn before Spin. */
export default async function BoothDrawingPage() {
  const [b, floor] = [await loadAdminBooth(), await loadFloor(true)];
  const days = daysSet(b.days);
  const today = days.find((d) => d.day === b.moment.today);
  return (
    <BoothPageShell title={today ? `${clock(today.drawing)} drawing` : "Drawing"} sub={`Event Day Kit · ${shortDay(b.moment.today)}`} back={{ href: "/admin/booth", label: "Booth" }}>
      <DrawingForm campaign={b.key} on={b.drawing_on} days={days} start={floor} />
    </BoothPageShell>
  );
}
