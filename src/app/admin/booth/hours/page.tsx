import type { Metadata } from "next";
import { BoothPageShell, loadAdminBooth } from "../parts";
import { HoursForm } from "./form";

export const metadata: Metadata = { title: "Hours and drawing times" };

export default async function BoothHoursPage() {
  const b = await loadAdminBooth();
  return (
    <BoothPageShell title="Hours and drawing times" sub="All times are Central Time" back={{ href: "/admin/booth", label: "Booth" }}>
      <HoursForm campaign={b.key} booth={b.booth ?? ""} drawingOn={b.drawing_on} days={b.days} />
    </BoothPageShell>
  );
}
