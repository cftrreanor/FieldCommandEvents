"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Callout } from "@/components/callout";
import { usePasskey, usePasskeySupport } from "@/components/passkeys";
import { PasswordInput } from "@/components/password-input";
import { SubmitButton } from "@/components/submit-button";
import { Button, Field, FormMessage, Input } from "@/components/ui";
import { LINK } from "@/lib/button-classes";
import { afterPasskey, sendLoginLink, signInWithPassword, type LoginState } from "./actions";

/** Counts down from `seconds` (restarting whenever `key` changes). */
function useCountdown(seconds: number | undefined, key: unknown) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!seconds) return;
    const until = Date.now() + seconds * 1000;
    const tick = () => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [seconds, key]);
  return left;
}

const RESEND_AFTER = 60; // Supabase allows one email per address per minute.

function formatSeconds(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function LoginForm({
  linkError,
  next,
  email,
  sentTo,
  passkeys,
  signUp,
}: {
  linkError?: boolean;
  next?: string;
  email?: string;
  /** A link was already emailed here (e.g. leaving demo mode). */
  sentTo?: string;
  passkeys: boolean;
  /** "Create an account" is under the form. */
  signUp: boolean;
}) {
  const withPasskey = usePasskeySupport() && passkeys;
  const passkey = usePasskey("signIn", async () => {
    // Signed in either way. Tried twice: it also ends a sign-up kiosk on this device.
    await afterPasskey().catch(() => afterPasskey()).catch(() => {});
    window.location.assign(next ?? "/dashboard");
    return true;
  });
  const [mode, setMode] = useState<"link" | "password">("link");
  const [linkState, linkAction] = useActionState<LoginState, FormData>(sendLoginLink, sentTo ? { sentTo } : {});
  const [pwState, pwAction] = useActionState<LoginState, FormData>(signInWithPassword, {});
  const state = mode === "link" ? linkState : pwState;
  const wait = useCountdown(state.sentTo ? RESEND_AFTER : state.retryAfter, state);
  // Kept in state so it carries over when switching between link and password.
  const [typed, setTyped] = useState(email ?? "");
  const submitRef = useRef<HTMLButtonElement>(null);

  if (mode === "link" && linkState.sentTo) {
    return (
      <div className="space-y-4" role="status">
        <h2 className="text-xl font-semibold">Check your email</h2>
        <p className="leading-7 text-muted">
          We sent a sign-in link to <strong className="text-foreground">{linkState.sentTo}</strong>. Open it on
          this device to finish signing in. It may take a minute to arrive, so check your spam folder too.
        </p>
        <form action={linkAction}>
          {next && <input type="hidden" name="next" value={next} />}
          <input type="hidden" name="email" value={linkState.sentTo} />
          <SubmitButton variant="secondary" className="w-full" disabled={wait > 0} pendingText="Sending…">
            {wait > 0 ? `Resend link in ${formatSeconds(wait)}` : "Resend link"}
          </SubmitButton>
        </form>
      </div>
    );
  }

  /** Back to the email link, with the address kept and the send button ready to tap. */
  const backToLink = () => {
    setMode("link");
    requestAnimationFrame(() => submitRef.current?.focus());
  };

  const link = mode === "link";
  return (
    <div className="space-y-4">
      {/* A passkey first, an email link second, and a password last (owner, 2026-12-28). */}
      {withPasskey && link && (
        <>
          {passkey.failed && (
            <Callout tone="warning" alert>
              <p className="font-semibold">You&apos;re not signed in yet</p>
              <p>Your passkey didn&apos;t go through. Try again, or use your email below. No passkey yet? You can add one after you sign in.</p>
            </Callout>
          )}
          <div>
            <Button type="button" className="w-full" disabled={passkey.busy} onClick={() => void passkey.go()}>
              {passkey.busy ? "Waiting for your device…" : "Sign in with a passkey"}
            </Button>
            <p className="mt-2 text-center text-sm text-muted">Use your face, fingerprint, or passcode</p>
          </div>
          <div className="flex items-center gap-3 text-sm text-muted">
            <span aria-hidden className="h-px flex-1 bg-border" />
            or use your email
            <span aria-hidden className="h-px flex-1 bg-border" />
          </div>
        </>
      )}
      <form action={link ? linkAction : pwAction} className="space-y-4">
        {next && <input type="hidden" name="next" value={next} />}
        <FormMessage
          error={state.error ?? (linkError && link ? "That sign-in link has expired or was already used. Request a new one below." : null)}
        />
        <Field label="Email">
          <Input
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            required
            autoFocus={!passkeys}
          />
        </Field>
        {!link && (
          // Not <Field>: its <label> would wrap the Show button and add "Show" to the box's name.
          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-password" className="text-sm font-semibold">
              Password
            </label>
            <PasswordInput id="login-password" name="password" autoComplete="current-password" required autoFocus={!!typed} />
          </div>
        )}
        <SubmitButton
          ref={submitRef}
          data-solid
          variant={withPasskey && link ? "secondary" : "primary"}
          className="w-full"
          disabled={wait > 0}
          pendingText={link ? "Sending…" : "Signing in…"}
        >
          {wait > 0 ? `Try again in ${formatSeconds(wait)}` : link ? "Email me a sign-in link" : "Sign in"}
        </SubmitButton>
        {link && !signUp && (
          <p className="text-sm text-muted">No password needed. First time here? We&apos;ll get a few details from you to set up your account.</p>
        )}
      </form>

      {link ? (
        <button type="button" onClick={() => setMode("password")} className={`${LINK} min-h-11 w-full text-sm`}>
          Sign in with a password instead
        </button>
      ) : (
        <p className="text-sm text-muted">
          Forgot your password, or never set one?{" "}
          <button type="button" onClick={backToLink} className={`${LINK} min-h-11`}>
            Sign in with an email link instead
          </button>
        </p>
      )}
    </div>
  );
}
