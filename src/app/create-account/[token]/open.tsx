"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Callout } from "@/components/callout";
import { NewPassword } from "@/components/new-password";
import { PasswordInput } from "@/components/password-input";
import { LINK } from "@/components/setup-parts";
import { SubmitButton } from "@/components/submit-button";
import { FieldError } from "@/components/ui";
import { openSignUp, renewExpiredLink, type ResendResult } from "../actions";
import { SignUpShell } from "../parts";

const BIG = "w-full";

/** The browser that filled in the form: it opens by itself, once. */
export function OpeningAccount({ token }: { token: string }) {
  const [state, action, pending] = useActionState(openSignUp.bind(null, token, false), null);
  const went = useRef(false);
  useEffect(() => {
    if (went.current) return;
    went.current = true;
    startTransition(() => action(null));
  }, [action]);
  return (
    <form action={action} className="space-y-4">
      {state?.error && !pending ? <Callout tone="danger" alert>{state.error}</Callout> : <p role="status">This takes a few seconds.</p>}
      <SubmitButton className={BIG} pendingText="Opening…">
        {state?.error ? "Try again" : "Open my account"}
      </SubmitButton>
    </form>
  );
}

/** One tap opens the account: they already sign in to help with events, or they chose a passkey, so there's no password to ask for. */
export function ConfirmOpen({ token, label = "Finish opening my account" }: { token: string; label?: string }) {
  const [state, action] = useActionState(openSignUp.bind(null, token, false), null);
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Callout tone="danger" alert>{state.error}</Callout>}
      <SubmitButton className={BIG} pendingText="Opening…">
        {label}
      </SubmitButton>
    </form>
  );
}

/** Another browser or device: the password they chose, or a new one. */
export function EnterPassword({ token, email, name, sameBrowser, choose: start }: { token: string; email: string; name: string; sameBrowser: boolean; choose: boolean }) {
  const [choose, setChoose] = useState(start);
  const [state, action] = useActionState(openSignUp.bind(null, token, choose), null);
  const [pw, setPw] = useState("");
  // What was wrong belongs to the box it was typed in.
  const [seen, setSeen] = useState<typeof state>(null);
  const error = state && state !== seen ? state : null;
  return (
    <SignUpShell
      title={choose ? "Choose a new password" : "Enter your password to finish"}
      subClass="text-muted"
      sub={choose ? "It replaces the one you typed on the form." : sameBrowser ? "We need it one more time to open your account." : "This looks like a different browser or device from the one you started on, so we need to know it's you."}
    >
      <p className="text-sm">
        Account for <strong className="font-semibold [overflow-wrap:anywhere]">{email}</strong>
      </p>
      <form action={action} className="space-y-4">
        {error && !error.field && <Callout tone="danger" alert>{error.error}</Callout>}
        {choose ? (
          <NewPassword key="new" label="New password" value={pw} onChange={setPw} email={email} name={name} error={error?.field ? error.error : undefined} />
        ) : (
          <div className="flex flex-col gap-1">
            <label htmlFor="chosen" className="text-sm font-semibold">
              The password you chose
            </label>
            <PasswordInput id="chosen" name="password" autoComplete="current-password" maxLength={72} value={pw} onChange={(e) => setPw(e.target.value)} aria-invalid={error?.field || undefined} aria-describedby={error?.field ? "chosen-error" : undefined} />
            {error?.field && <FieldError id="chosen-error">{error.error}</FieldError>}
          </div>
        )}
        <SubmitButton className={BIG} pendingText="Opening…">
          Open my account
        </SubmitButton>
      </form>
      {!choose && (
        <p className="text-sm">
          Forgot it?{" "}
          <button
            type="button"
            onClick={() => {
              setSeen(state);
              setPw("");
              setChoose(true);
            }}
            className={`${LINK} min-h-11`}
          >
            Choose a new password
          </button>
        </p>
      )}
      <p className="text-sm text-muted">Didn&apos;t ask for this account? Close this page, and no account will open.</p>
    </SignUpShell>
  );
}

export function RenewLink({ token }: { token: string }) {
  const [res, action] = useActionState<ResendResult | null>(async () => {
    try {
      return await renewExpiredLink(token);
    } catch {
      return { ok: false, error: "You lost your internet connection. Try again when you're back online." };
    }
  }, null);
  if (res?.ok)
    return (
      <div role="status">
        <Callout tone="success">We sent a new link. Use the newest email.</Callout>
      </div>
    );
  return (
    <form action={action} className="space-y-4">
      {res && <Callout tone="danger" alert>{res.error}</Callout>}
      <SubmitButton className={BIG} pendingText="Sending…">
        Send a new link
      </SubmitButton>
    </form>
  );
}
