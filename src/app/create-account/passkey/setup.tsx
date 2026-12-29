"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Callout } from "@/components/callout";
import { usePasskey } from "@/components/passkeys";
import { Button } from "@/components/ui";
import { LINK } from "@/lib/button-classes";
import { FIRST_EVENT } from "@/lib/sign-up";
import { passkeyAdded } from "@/app/dashboard/account/actions";

export function SetUpPasskey() {
  const router = useRouter();
  const { go, busy, failed } = usePasskey("add", async () => {
    // The passkey works even if this doesn't get through.
    await passkeyAdded().catch(() => {});
    router.push(FIRST_EVENT);
    return true;
  });
  return (
    <>
      {failed ? (
        <Callout tone="warning" alert>
          <p className="font-semibold">Your passkey isn&apos;t set up yet</p>
          <p>It was canceled, or this device can&apos;t use passkeys. Your account is open either way.</p>
        </Callout>
      ) : (
        <>
          <p>
            <span className="font-semibold text-success">✓ Your email is verified.</span> One quick step, then your first event.
          </p>
          <p>Your device will ask for your face, fingerprint, or passcode. We never see it.</p>
        </>
      )}
      <Button type="button" disabled={busy} className="w-full" onClick={() => void go()}>
        {busy ? "Waiting for your device…" : failed ? "Try again" : "Set up my passkey"}
      </Button>
      <div className="text-center text-sm">
        <Link href={FIRST_EVENT} className={`${LINK} inline-flex min-h-11 items-center`}>
          Skip for now
        </Link>
        <p className="text-muted">
          If you skip, we&apos;ll email you a link when you sign in.{failed && " You can add a passkey or a password later on your Account page."}
        </p>
      </div>
    </>
  );
}
