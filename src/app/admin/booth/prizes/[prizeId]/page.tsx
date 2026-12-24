import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BoothPageShell, loadAdminBooth } from "../../parts";
import { PrizeForm } from "./form";

export const metadata: Metadata = { title: "Prize" };

/** Add a prize (/prizes/new), or change one: its name, who can win it, and how many each day. */
export default async function BoothPrizePage({ params }: { params: Promise<{ prizeId: string }> }) {
  const [{ prizeId }, b] = await Promise.all([params, loadAdminBooth()]);
  const prize = b.prizes.find((p) => p.id === prizeId) ?? null;
  if (!prize && prizeId !== "new") notFound();
  return (
    <BoothPageShell title={prize ? prize.name : "Add a prize"} sub={prize ? "Change this prize" : undefined} back={{ href: "/admin/booth/prizes", label: "Prizes" }}>
      <PrizeForm campaign={b.key} prize={prize} days={b.days.map((d) => d.day)} />
    </BoothPageShell>
  );
}
