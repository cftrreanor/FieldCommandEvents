import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { myPasskeys, passkeysOn } from "@/lib/passkeys";
import { FIRST_EVENT } from "@/lib/sign-up";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SignUpShell } from "../parts";
import { SetUpPasskey } from "./setup";

export const metadata: Metadata = { title: "Set up your passkey", robots: { index: false, follow: false } };

/** Right after a sign-up that chose a passkey: the account is open, and this step can be skipped. */
export default async function PasskeyPage() {
  if (!isSupabaseConfigured || !(await getUser())) redirect("/login");
  if (!(await passkeysOn()) || (await myPasskeys(await createClient()))?.length) redirect(FIRST_EVENT);
  return (
    <SignUpShell title="Set up your passkey">
      <SetUpPasskey />
    </SignUpShell>
  );
}
