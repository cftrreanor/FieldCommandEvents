"use client";

// The sign-up form (approved mock-ups, 2026-12-29). What's typed stays in this tab until it's sent, except the password.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type SyntheticEvent } from "react";
import { BOT_CHECK_RESET, BotCheck } from "@/components/bot-check";
import { Callout } from "@/components/callout";
import { NewPassword } from "@/components/new-password";
import { usePasskeySupport } from "@/components/passkeys";
import { ChoiceRows } from "@/components/setup-parts";
import { pilotSource } from "@/components/site-metrics";
import { Button, Card, Field, Input } from "@/components/ui";
import { WhyWeAsk } from "@/components/why-we-ask";
import { FILLED_WIDE, LINK } from "@/lib/button-classes";
import { dayWords } from "@/lib/campaign";
import { newRequestId } from "@/lib/request-id";
import { checkSignUp, fixSignUp, signUpFreeUntil, type SignUpAnswers, type SignUpRole } from "@/lib/sign-up";
import { startSignUp } from "./actions";
import { SignInLine } from "./parts";

export type Known = { name: string; email: string; school: string; role: SignUpRole };
type Pkg = { code: string; name: string; price: string; line: string };
type Typed = { name: string; email: string; school: string; role: SignUpRole | null; pkg: string | null };
const DRAFT = "fc-sign-up";

export function SignUpForm({
  packages,
  picked,
  roles,
  offer,
  known,
  today,
  requestHref,
  conferences,
  passkeys,
}: {
  packages: Pkg[];
  /** The package whose button brought them here. */
  picked: string | null;
  roles: { value: SignUpRole; label: string }[];
  /** A convention's open offer. */
  offer: { path: string; freeThrough: string } | null;
  /** From their prize page. */
  known: Known | null;
  today: string;
  requestHref: string;
  /** Say that conferences are free for teachers. */
  conferences: boolean;
  /** They can choose a passkey in place of a password. */
  passkeys: boolean;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const touched = useRef<HTMLInputElement>(null);
  const sendingNow = useRef(false);
  const [startedAt] = useState(() => Date.now());
  const [requestId, setRequestId] = useState("");
  const [source, setSource] = useState("");
  const [v, setV] = useState<Typed>({ name: known?.name ?? "", email: known?.email ?? "", school: known?.school ?? "", role: known?.role ?? null, pkg: picked });
  const [password, setPassword] = useState("");
  const canPasskey = usePasskeySupport() && passkeys;
  const [wantsPasskey, setWantsPasskey] = useState(false);
  const passkey = canPasskey && wantsPasskey;
  const switchRef = useRef<HTMLButtonElement>(null);
  const signInWith = (withPasskey: boolean) => {
    setWantsPasskey(withPasskey);
    fixed("password");
    // The button they tapped is gone: the other one takes its place.
    requestAnimationFrame(() => switchRef.current?.focus());
  };
  const [editing, setEditing] = useState(!known);
  const [choosing, setChoosing] = useState(!picked);
  const [errors, setErrors] = useState<Partial<Record<keyof SignUpAnswers, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [sending, setSending] = useState(false);
  const [bump, setBump] = useState(0);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- this tab's own answers, read once after the page loads */
    setRequestId(newRequestId());
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? "null") as Partial<Typed> | null;
      if (d && !known) {
        const pkg = picked ?? (packages.some((p) => p.code === d.pkg) ? d.pkg! : null);
        setV({ name: String(d.name ?? ""), email: String(d.email ?? ""), school: String(d.school ?? ""), role: roles.find((r) => r.value === d.role)?.value ?? null, pkg });
        setChoosing(!pkg);
      }
    } catch {
      // Storage blocked: nothing was kept.
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);
  useEffect(() => {
    if (bump) top.current?.focus();
  }, [bump]);

  // A box they've changed isn't wrong until it's checked again.
  const fixed = (...keys: (keyof SignUpAnswers)[]) => {
    if (!keys.some((k) => errors[k])) return;
    const left = Object.fromEntries(Object.entries(errors).filter(([k]) => !keys.includes(k as keyof SignUpAnswers)));
    setErrors(left);
    if (!Object.keys(left).length) setError(null);
  };
  const set = (patch: Partial<Typed>) => {
    const next = { ...v, ...patch };
    setV(next);
    fixed(...(Object.keys(patch).map((k) => (k === "pkg" ? "package" : k)) as (keyof SignUpAnswers)[]));
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify(next));
    } catch {
      // Storage blocked: the form still works.
    }
  };
  const markTouched = (e: SyntheticEvent) => {
    if (!e.nativeEvent.isTrusted || !touched.current || touched.current.value === "1") return;
    touched.current.value = "1";
    setSource(pilotSource());
  };

  const pkg = packages.find((p) => p.code === v.pkg) ?? null;
  const freeUntil = signUpFreeUntil({ offerFree: offer?.freeThrough ?? null, pkg: v.pkg, role: v.role, today });
  const day = freeUntil && dayWords(freeUntil);

  const show = (problems: typeof errors, message: string) => {
    setErrors(problems);
    setError(message);
    if (problems.name || problems.email || problems.school || problems.role) setEditing(true);
    // Passkeys were turned off while the form was open: back to the password box.
    if (problems.password) setWantsPasskey(false);
    setBump((n) => n + 1);
  };

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sendingNow.current) return;
    const data = new FormData(e.currentTarget);
    const { errors: problems } = checkSignUp(data, packages.map((p) => p.code), passkey);
    const n = Object.keys(problems).length;
    setOffline(false);
    if (n) return show(problems, fixSignUp(n));
    setErrors({});
    setError(null);
    if (navigator.onLine === false) return setOffline(true);
    sendingNow.current = true;
    setSending(true);
    try {
      const res = await startSignUp(data);
      form.current?.dispatchEvent(new Event(BOT_CHECK_RESET));
      if (res.ok) {
        try {
          sessionStorage.removeItem(DRAFT);
        } catch {
          // Storage blocked: nothing was kept.
        }
        router.push("/create-account/verify");
        return; // Still "sending" until the next screen shows.
      }
      // The day passed while the form was open: the page now asks for a request instead.
      if (res.request) router.refresh();
      else show(res.errors ?? {}, res.error);
    } catch {
      form.current?.dispatchEvent(new Event(BOT_CHECK_RESET));
      setOffline(true);
    }
    sendingNow.current = false;
    setSending(false);
  }

  const bad = (k: keyof SignUpAnswers) => ({ error: errors[k], errorId: `signup-${k}-error` });
  const box = (k: "name" | "email" | "school") => ({
    name: k,
    value: v[k],
    onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value }),
    ...(errors[k] ? { "aria-invalid": true, "aria-describedby": `signup-${k}-error` } : {}),
  });
  const roleName = roles.find((r) => r.value === v.role)?.label;

  return (
    <form ref={form} onSubmit={onSubmit} noValidate className="space-y-4" onPointerDownCapture={markTouched} onKeyDownCapture={markTouched} onFocusCapture={markTouched}>
      <div ref={top} tabIndex={-1} className="outline-none empty:hidden">
        {error && <Callout tone="danger" alert>{error}</Callout>}
      </div>
      <input type="hidden" name="startedAt" value={startedAt} />
      <input type="hidden" name="touched" ref={touched} defaultValue="" />
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="offer" value={offer?.path ?? ""} />
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {editing ? (
        <>
          <Field label="Your name" {...bad("name")}>
            <Input {...box("name")} maxLength={120} autoComplete="name" />
          </Field>
          <Field label="Email" {...bad("email")}>
            <Input {...box("email")} type="email" inputMode="email" maxLength={254} autoComplete="email" />
          </Field>
          <Field label="School or program" {...bad("school")}>
            <Input {...box("school")} maxLength={120} autoComplete="organization" />
          </Field>
          <ChoiceRows name="role-choice" legend="Your role" items={roles} value={v.role} onChange={(role) => set({ role })} error={errors.role} />
        </>
      ) : (
        <Card>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg leading-tight font-semibold">Your details</h2>
            <button type="button" onClick={() => setEditing(true)} aria-label="Change your details" className={`${LINK} -my-3 min-h-11 px-1 text-sm`}>
              Change
            </button>
          </div>
          <p className="mt-2 font-semibold">{v.name}</p>
          <p className="text-sm [overflow-wrap:anywhere]">{v.email}</p>
          <p className="mt-1 text-sm">{[roleName, v.school].filter(Boolean).join(", ")}</p>
          {(["name", "email", "school"] as const).map((k) => (
            <input key={k} type="hidden" name={k} value={v[k]} />
          ))}
        </Card>
      )}
      <input type="hidden" name="role" value={v.role ?? ""} />
      <input type="hidden" name="package" value={v.pkg ?? ""} />

      {pkg && !choosing ? (
        <div>
          <p className="text-sm font-semibold">Your package</p>
          <div className="mt-1 flex min-h-12 items-center justify-between gap-3 rounded-lg border border-brand bg-brand-soft px-3 py-1 text-sm ring-1 ring-brand">
            <span>
              <span className="block font-semibold">{pkg.name}</span>
              <span className="block text-muted">{pkg.price}</span>
            </span>
            <button type="button" onClick={() => setChoosing(true)} aria-label="Change your package" className={`${LINK} min-h-11 px-1 text-sm`}>
              Change
            </button>
          </div>
        </div>
      ) : (
        <>
          <ChoiceRows
            name="package-choice"
            legend="Your package"
            hint="A license is for each person who helps you run events. Volunteers and families never need one."
            items={packages.map((p) => ({
              value: p.code,
              label: p.name,
              sub: (
                <>
                  <span className="block text-foreground">{p.price}</span>
                  {p.line}
                </>
              ),
            }))}
            value={v.pkg}
            onChange={(code) => {
              set({ pkg: code });
              setChoosing(false);
            }}
            error={errors.package}
          />
          {conferences && (
            <div className="text-sm">
              <p>Only need parent-teacher conferences? Those are always free for teachers.</p>
              <Link href="/parent-teacher-conferences#join" className={`${LINK} inline-flex min-h-11 items-center`}>
                Set up conferences
              </Link>
            </div>
          )}
        </>
      )}

      {day ? (
        <>
          <Callout tone="success">
            <p className="font-semibold">You won&apos;t be charged during your pilot</p>
            <p>
              It runs through {day}, with no payment details needed. After {day.replace(/, \d{4}$/, "")}, you pay only if you choose to keep your package.
            </p>
          </Callout>
          {passkey ? (
            <div role="group" aria-labelledby="sign-in-with">
              <p id="sign-in-with" className="text-sm font-semibold">
                How you&apos;ll sign in
              </p>
              <input type="hidden" name="passkey" value="1" />
              <div className="mt-1 rounded-lg border border-brand bg-brand-soft px-4 pt-2 text-sm ring-1 ring-brand">
                <p className="font-semibold">With a passkey</p>
                <p className="text-muted">Your face, fingerprint, or phone passcode. You&apos;ll set it up right after you verify your email.</p>
                <button ref={switchRef} type="button" onClick={() => signInWith(false)} className={`${LINK} min-h-11`}>
                  Use a password instead
                </button>
              </div>
            </div>
          ) : (
            <NewPassword
              value={password}
              onChange={(pw) => {
                setPassword(pw);
                fixed("password");
              }}
              email={v.email}
              name={v.name}
              error={errors.password}
              beside={
                canPasskey && (
                  <button ref={switchRef} type="button" onClick={() => signInWith(true)} className={`${LINK} -my-2 min-h-11 text-sm`}>
                    Use a passkey instead
                  </button>
                )
              }
            />
          )}
          <WhyWeAsk label="Why do we need your details?">
            <p>You sign in with your email. Your role and school help us set up your account, and a real person may write to offer help.</p>
          </WhyWeAsk>
          <BotCheck manualReset />
          {offline && (
            <Callout tone="warning" alert>
              <p className="font-semibold">Your account isn&apos;t created yet</p>
              <p className="mt-1">You lost your internet connection. Your answers are still here. Try again when you&apos;re back online.</p>
            </Callout>
          )}
          <Button type="submit" disabled={sending} className="w-full">
            {sending ? "Creating your account…" : offline ? "Try again" : "Create my account"}
          </Button>
        </>
      ) : (
        <>
          <Callout tone="warning" alert>
            <p className="font-semibold">Send us a request instead</p>
            <p className="mt-1">
              {v.role === "other"
                ? "For now, we set up accounts for groups that aren't schools ourselves. A real person replies within a day."
                : v.pkg === "schedule"
                  ? `For now, we set up ${pkg?.name ?? "these"} accounts ourselves. A real person replies within a day, or you can choose another package.`
                  : "For now, we set up new accounts ourselves. A real person replies within a day."}
            </p>
          </Callout>
          <Link href={requestHref} className={FILLED_WIDE}>
            Send a request
          </Link>
        </>
      )}
      <SignInLine />
    </form>
  );
}
