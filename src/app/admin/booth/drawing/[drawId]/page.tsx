import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { daysSet } from "@/lib/booth";
import { loadAdminBooth, loadFloor } from "../../parts";
import { DrawView } from "./view";

export const metadata: Metadata = { title: "Name drawn" };

/** One name that was drawn: are they here, how long they have left, and what came of it. */
export default async function BoothDrawPage({ params }: { params: Promise<{ drawId: string }> }) {
  const [{ drawId }, b, floor] = [await params, await loadAdminBooth(), await loadFloor(true)];
  if (!floor.draws.some((d) => d.id === drawId)) redirect("/admin/booth/drawing");
  return <DrawView id={drawId} start={floor} days={daysSet(b.days)} />;
}
