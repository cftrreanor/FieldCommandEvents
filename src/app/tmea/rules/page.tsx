import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { BOOTH_PATH } from "@/lib/booth";
import { loadBoothPage } from "@/lib/booth-server";
import { missing } from "@/lib/schema-check";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { BoothShell, SPIN } from "../spin/parts";
import { RulesBody, rulesTitle } from "./body";

export const metadata: Metadata = { title: "Event Day Kit drawing: official rules", robots: { index: false, follow: false } };

/** The drawing's official rules, with the hours and booth from admin, so they never say a different time. */
export default async function RulesPage() {
  await connection();
  if (!isSupabaseConfigured) notFound();
  const res = await loadBoothPage(BOOTH_PATH);
  if (res.status === "missing") missing();
  if (res.status !== "ok") notFound();
  return (
    <BoothShell title={rulesTitle(res.page)} back={{ href: SPIN, label: "Back to spin to win" }}>
      <RulesBody page={res.page} />
    </BoothShell>
  );
}
