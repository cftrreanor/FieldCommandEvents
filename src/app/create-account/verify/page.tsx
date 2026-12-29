import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { waitingSignUp } from "@/lib/sign-up-server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SignUpShell } from "../parts";
import { VerifyEmail } from "./verify";

export const metadata: Metadata = { title: "Verify your email address", robots: { index: false, follow: false } };

/** After the form, in the browser that filled it in: where the link went, and another one if it didn't arrive. */
export default async function VerifyPage() {
  const waiting = isSupabaseConfigured ? await waitingSignUp() : null;
  if (!waiting) redirect("/create-account");
  if (waiting.opened) redirect("/dashboard");
  const left = Math.max(0, Math.ceil(60 - (Date.now() - new Date(waiting.sentAt).getTime()) / 1000));
  return (
    <SignUpShell title="Verify your email address" sub={waiting.passkey ? "Tap the link we sent to your email, then set up your passkey." : "Tap the link we sent to your email, and you'll go straight to your first event."}>
      <VerifyEmail email={waiting.email} again={waiting.sends > 1} left={Math.min(60, left)} />
    </SignUpShell>
  );
}
