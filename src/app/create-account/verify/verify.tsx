"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { BotCheck } from "@/components/bot-check";
import { Callout } from "@/components/callout";
import { LINK } from "@/components/setup-parts";
import { Button, Card, Field, Input } from "@/components/ui";
import { waitClock } from "@/lib/sign-up";
import { resendSignUp } from "../actions";

export function VerifyEmail({ email: first, again: before, left: start }: { email: string; again: boolean; left: number }) {
  const [email, setEmail] = useState(first);
  const [again, setAgain] = useState(before);
  const [wait, setWait] = useState({ seconds: start, n: 0 });
  const [left, setLeft] = useState(start);
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  useEffect(() => {
    const until = Date.now() + wait.seconds * 1000;
    const t = setInterval(() => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000))), 500);
    return () => clearInterval(t);
  }, [wait]);

  async function send(change?: FormData) {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError(null);
    try {
      const res = await resendSignUp(change);
      if (res.ok) {
        setEmail(res.email);
        setAgain(true);
        setChanging(false);
      } else setError(res.error);
      const seconds = res.ok ? 60 : (res.wait ?? 0);
      if (seconds) {
        setLeft(seconds);
        setWait((w) => ({ seconds, n: w.n + 1 }));
      }
    } catch {
      setError("You lost your internet connection. Try again when you're back online.");
    }
    busy.current = false;
    setSending(false);
  }
  const change = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void send(new FormData(e.currentTarget));
  };

  return (
    <>
      <Card>
        {changing ? (
          <form onSubmit={change} noValidate className="space-y-3">
            <Field label="Your email" error={error ?? undefined} errorId="change-email-error">
              <Input name="email" type="email" inputMode="email" autoComplete="email" defaultValue={email} maxLength={254} autoFocus {...(error ? { "aria-invalid": true, "aria-describedby": "change-email-error" } : {})} />
            </Field>
            <BotCheck eager />
            <Button type="submit" disabled={sending} className="w-full">
              {sending ? "Sending…" : "Send the link here"}
            </Button>
            <button
              type="button"
              onClick={() => {
                setChanging(false);
                setError(null);
              }}
              className={`${LINK} min-h-11 text-sm`}
            >
              Keep {email}
            </button>
          </form>
        ) : (
          <>
            <p className="text-sm text-muted">We sent it to</p>
            <p className="font-semibold [overflow-wrap:anywhere]">{email}</p>
            <button type="button" onClick={() => setChanging(true)} className={`${LINK} -mb-3 min-h-11 text-sm`}>
              Change my email
            </button>
          </>
        )}
      </Card>
      <div role="status" className="empty:hidden">
        {again && !changing && <Callout tone="success">We sent it again. Use the newest email.</Callout>}
      </div>
      <div>
        <h2 className="font-semibold">Why we ask</h2>
        <p>So your event updates and sign-in links reach you, and nobody else can open an account with your email.</p>
      </div>
      {error && !changing && <Callout tone="danger" alert>{error}</Callout>}
      {!changing && (
        <>
          <p className="text-sm text-muted">
            {again
              ? "Still nothing? Look in your spam or junk folder. Some schools block new senders, so you can also change to a personal email."
              : "If you don't see it in a minute, look in your spam or junk folder."}
          </p>
          <Button type="button" variant="secondary" disabled={left > 0 || sending} onClick={() => send()} className="w-full">
            {sending ? "Sending…" : left > 0 ? `Send the link again in ${waitClock(left)}` : "Send the link again"}
          </Button>
        </>
      )}
    </>
  );
}
