import type { Metadata } from "next";
import { readCode, type SpinCard } from "@/lib/booth-floor";
import { createClient } from "@/lib/supabase/server";
import { BoothPageShell, loadAdminBooth, loadFloor } from "../parts";
import { Scanner } from "./scanner";

export const metadata: Metadata = { title: "Scan a claim code" };

/** The camera, and the ways around it. `handed`: the code just marked as picked up, so it can be undone here. */
export default async function BoothScanPage({ searchParams }: { searchParams: Promise<{ handed?: string }> }) {
  const [{ handed }, b] = [await searchParams, await loadAdminBooth()];
  await loadFloor(true);
  const code = readCode(handed ?? "");
  const { data } = code ? await (await createClient()).rpc("admin_booth_code", { p_campaign: b.key, p_code: code }) : { data: null };
  const card = data as SpinCard | null;
  return (
    <BoothPageShell title="Scan a claim code" back={{ href: "/admin/booth", label: "Booth" }}>
      <Scanner key={code ?? ""} campaign={b.key} handed={card?.status === "used" ? card : null} />
    </BoothPageShell>
  );
}
