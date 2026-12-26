import type { Metadata } from "next";
import Link from "next/link";
import { clock, shortDay } from "@/lib/booth";
import { BoothPageShell, loadAdminBooth } from "../parts";
import { FILLED } from "../ui";
import { StockLists } from "./stock";

export const metadata: Metadata = { title: "Prizes" };

/** What's left of each prize, with − and + that save right away. */
export default async function BoothPrizesPage() {
  const b = await loadAdminBooth();
  const day = b.moment.day ?? b.days[0].day;
  const isToday = day === b.moment.today;
  const closes = b.days.find((d) => d.day === day)?.closes;
  return (
    <BoothPageShell title="Prizes" sub={`Left ${isToday ? "today, " : ""}${shortDay(day)}`} back={{ href: "/admin/booth", label: "Booth" }}>
      <div className="mt-4 space-y-4">
        <Link href="/admin/booth/scan" className={`${FILLED} w-full`}>
          Scan a claim code
        </Link>
        <StockLists
          campaign={b.key}
          day={day}
          kits={b.kits}
          drawingOn={b.drawing_on}
          nDays={b.days.length}
          prizes={b.prizes.map((p) => ({ id: p.id, name: p.name, audience: p.audience, left: p.left }))}
          waiting={isToday ? { n: b.waiting, closes: closes ? clock(closes) : null } : null}
        />
      </div>
    </BoothPageShell>
  );
}
