import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { boothDevice } from "@/lib/booth-device";
import type { ScreenState } from "@/lib/booth-floor";
import { getOrigin } from "@/lib/data";
import { qrPath } from "@/lib/qr-path";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SPIN } from "../spin/parts";
import { BoothScreen } from "./screen";

export const metadata: Metadata = { title: "Booth screen", robots: { index: false, follow: false } };

/** The booth screen for the monitor. Its own pass only reads, and keeps going after the laptop signs the admin out. */
export default async function BoothScreenPage() {
  await connection();
  if (!isSupabaseConfigured) notFound();
  const device = await boothDevice("screen");
  const { data, error } = device ? await createAdminClient().rpc("booth_screen", device) : { data: null, error: null };
  if (error) throw new Error(`booth_screen failed: ${error.message}`);
  return <BoothScreen start={data as ScreenState | null} qr={qrPath(`${await getOrigin()}${SPIN}`)} />;
}
