"use client";

import { startTransition, useActionState, useState } from "react";
import { Callout } from "@/components/callout";
import { usePasskey, usePasskeySupport } from "@/components/passkeys";
import { Button, Card, FormMessage } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { LINK } from "@/lib/button-classes";
import { passkeyAdded, stopPasskeyOffer } from "./account/actions";

/** For someone who signs in with a password: a passkey, offered once under their events (approved mock-ups, 2026-12-29). */
export function PasskeyOffer({ offer }: { offer: boolean }) {
  const supported = usePasskeySupport();
  const [ready, setReady] = useState(false);
  const { go, busy, failed } = usePasskey("add", async () => {
    setReady(true);
    await passkeyAdded();
    return false;
  });
  const [stopped, stop, stopping] = useActionState<ActionState>(stopPasskeyOffer, {});
  if (ready)
    return (
      <div role="status">
        <Callout tone="success">
          <strong className="font-semibold">Your passkey is ready.</strong> Next time, tap &quot;Sign in with a passkey.&quot;
        </Callout>
      </div>
    );
  if (!offer || !supported || stopped.ok) return null;
  return (
    <Card>
      <h2 className="text-lg leading-tight font-semibold">Sign in faster next time</h2>
      <p className="mt-1 text-sm">Set up a passkey, and you can sign in with your face, fingerprint, or phone passcode. There&apos;s no password to remember.</p>
      {failed && (
        <Callout tone="warning" alert className="mt-3">
          <p className="font-semibold">Your passkey isn&apos;t set up yet</p>
          <p>It was canceled, or this device can&apos;t use passkeys. You can still sign in the way you do now.</p>
        </Callout>
      )}
      <Button type="button" variant="secondary" disabled={busy} className="mt-3 w-full" onClick={() => void go()}>
        {busy ? "Waiting for your device…" : failed ? "Try again" : "Set up a passkey"}
      </Button>
      <button type="button" disabled={stopping || busy} onClick={() => startTransition(() => stop())} className={`${LINK} mt-1 min-h-11 w-full text-sm`}>
        Not now
      </button>
      {stopped.error && <FormMessage error={stopped.error} />}
    </Card>
  );
}
