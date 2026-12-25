import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readCode, type SpinCard } from "@/lib/booth-floor";
import { createClient } from "@/lib/supabase/server";
import { loadAdminBooth, loadFloor } from "../../parts";
import { ClaimCard } from "./card";

export const metadata: Metadata = { title: "Claim code" };

/** One claim code: hand the prize over, or don't. */
export default async function BoothCodePage({ params }: { params: Promise<{ code: string }> }) {
  const [{ code: typed }, b] = [await params, await loadAdminBooth()];
  await loadFloor(true);
  const { data, error } = await (await createClient()).rpc("admin_booth_code", { p_campaign: b.key, p_code: readCode(typed) ?? "" });
  if (error) throw new Error(`admin_booth_code failed: ${error.message}`);
  if (!data) redirect("/admin/booth/scan");
  const card = data as SpinCard;
  return <ClaimCard key={`${card.code}:${card.status}`} start={card} closes={b.days.find((d) => d.day === card.day)?.closes ?? null} />;
}
