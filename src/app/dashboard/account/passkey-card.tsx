"use client";

import { useActionState, useState } from "react";
import { confirmDialog } from "@/components/confirm-dialog";
import { Callout } from "@/components/callout";
import { usePasskey, usePasskeySupport } from "@/components/passkeys";
import { Button, Card, FormMessage } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { LINK } from "@/lib/button-classes";
import type { Passkey } from "@/lib/passkeys";
import { passkeyAdded, removePasskey } from "./actions";

/** Their passkeys: add one, or remove one (approved mock-ups, 2026-12-29). `passkeys`: null when they couldn't be read. */
export function PasskeyCard({ passkeys, canAdd }: { passkeys: Passkey[] | null; canAdd: boolean }) {
  const supported = usePasskeySupport();
  const [added, setAdded] = useState(false);
  const { go, busy, failed, already } = usePasskey("add", async () => {
    setAdded(true);
    await passkeyAdded();
    return false;
  });
  const [removed, remove, removing] = useActionState<ActionState, string>((_prev, id) => removePasskey(id), {});
  const ask = async (p: Passkey) => {
    if (!(await confirmDialog({ title: `Remove ${p.name}?`, message: "It won't sign you in any more, and your other devices are signed out. You can still sign in with an email link.", confirmLabel: "Remove passkey", cancelLabel: "Keep it", danger: true }))) return;
    setAdded(false);
    remove(p.id);
  };
  return (
    <div className="space-y-4">
      {added && (
        <div role="status">
          <Callout tone="success">
            <strong className="font-semibold">Your passkey is ready.</strong> Next time, tap &quot;Sign in with a passkey.&quot;
          </Callout>
        </div>
      )}
      <Card id="passkeys">
        <h2 className="text-lg font-semibold">Passkeys</h2>
        <p className="mt-1 text-sm text-muted">Sign in with your face, fingerprint, or phone passcode.</p>
        {!passkeys && <p className="mt-3 text-sm">We couldn&apos;t load your passkeys. Reload the page to try again.</p>}
        {passkeys && passkeys.length > 0 && (
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {passkeys.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 text-sm">
                  <span className="block font-semibold [overflow-wrap:anywhere]">{p.name}</span>
                  <span className="block text-muted">Added {p.added}</span>
                </span>
                <button type="button" disabled={removing} onClick={() => ask(p)} className={`${LINK} min-h-11 shrink-0 text-sm`}>
                  Remove<span className="sr-only"> {p.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {removed.error && <FormMessage error={removed.error} />}
        {failed && (
          <Callout tone="warning" alert className="mt-3">
            {passkeys?.length ? (
              <>
                <p className="font-semibold">{already ? "You already have a passkey here" : "No new passkey was added"}</p>
                <p>
                  {already ? "This browser saved one for your account, and it still works." : "It was canceled, or this browser already saved one for your account."} To add another, use a different device or browser.
                </p>
              </>
            ) : (
              <>
                <p className="font-semibold">Your passkey isn&apos;t set up yet</p>
                <p>It was canceled, or this device can&apos;t use passkeys. Try again, or keep signing in the way you do now.</p>
              </>
            )}
          </Callout>
        )}
        {!canAdd || !passkeys ? null : supported ? (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            className="mt-4 w-full"
            onClick={() => {
              setAdded(false);
              void go();
            }}
          >
            {busy ? "Waiting for your device…" : passkeys.length ? "Add another passkey" : "Set up a passkey"}
          </Button>
        ) : (
          <p className="mt-3 text-sm text-muted">This browser can&apos;t set one up. Try on your phone or another browser.</p>
        )}
      </Card>
    </div>
  );
}
