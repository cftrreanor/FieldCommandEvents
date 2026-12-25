import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getOrigin } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { BoothLaptop } from "./laptop";
import { laptopPing } from "./send";

export const metadata: Metadata = { title: "Spin to win", robots: { index: false, follow: false } };

/** The booth laptop's wheel. Its pass is a cookie that only an admin can put on it (Admin, Booth, Set up the laptop and monitor). */
export default async function BoothLaptopPage() {
  await connection();
  if (!isSupabaseConfigured) notFound();
  return <BoothLaptop start={await laptopPing(0)} origin={await getOrigin()} />;
}
