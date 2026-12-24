import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { BOOTH_PATH, centralNow } from "@/lib/booth";
import { loadBoothPage } from "@/lib/booth-server";
import { missing } from "@/lib/schema-check";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { spinStudentWheel, spinWheel } from "./actions";
import { SpinGame } from "./game";

export const metadata: Metadata = {
  title: "Spin to win",
  description: "Stop by our booth and spin the wheel. Every spin wins a prize.",
  robots: { index: false, follow: false },
};

/** The booth's spin to win page (/tmea/spin): what the booth's QR code opens. Open only during booth hours. */
export default async function SpinPage() {
  await connection();
  if (!isSupabaseConfigured) notFound();
  const res = await loadBoothPage(BOOTH_PATH);
  if (res.status === "missing") missing();
  if (res.status !== "ok") notFound();
  const { page } = res;
  return <SpinGame page={page} actions={{ adult: spinWheel, student: spinStudentWheel }} offerOpen={centralNow(new Date(page.now)).date <= page.offer_ends_on} />;
}
