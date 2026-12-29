import type { Metadata } from "next";
import { shortDay } from "@/lib/booth";
import { BoothPageShell, loadAdminBooth, loadFloor } from "../../parts";
import { NamesToday } from "../[drawId]/view";

export const metadata: Metadata = { title: "Names drawn" };

/** Everyone drawn, day by day, and what came of it. */
export default async function BoothNamesPage() {
  const [, floor] = [await loadAdminBooth(), await loadFloor(true)];
  const days = [...new Set(floor.draws.map((d) => d.day))];
  return (
    <BoothPageShell title="Names drawn" back={{ href: "/admin/booth/drawing", label: "Drawing" }}>
      <div className="mt-4 space-y-6">
        {days.length ? days.map((day) => <NamesToday key={day} title={shortDay(day)} draws={floor.draws.filter((d) => d.day === day)} now={new Date(floor.now)} />) : <p>None yet. Each name shows here as it&apos;s drawn.</p>}
      </div>
    </BoothPageShell>
  );
}
