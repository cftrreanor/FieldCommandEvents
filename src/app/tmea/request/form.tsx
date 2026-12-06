"use client";

// The offer page's request form, built for convention Wi-Fi (consultant's one change): what's typed is kept in this
// tab until it's sent ("Start over" clears it, after asking), every answer is checked before sending, and sending, no
// connection, couldn't send, and a double tap each have their own state. A request that couldn't go is kept on this
// device (localStorage, only the form's own answers) until it's sent or cleared, so closing the tab doesn't lose it
// (UX F1, TMEA built check); back online, it sends itself once the bot check has a fresh pass (Engineer 5). Sent shows
// what happens next, in honest words ("in time for the offer", "if the offer applies"). Words from the reviews
// (Content F1, F4, F8, F9; UX 3, 4, 5, 14; built check Content F2, UX F1, F6, F11, UI U3, U13).
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode, type SyntheticEvent } from "react";
import { BOT_CHECK_RESET, BotCheck, waitForBotCheck } from "@/components/bot-check";
import { pilotSource } from "@/components/site-metrics";
import { Field, FieldError, Input } from "@/components/ui";
import {
  checkCampaignRequest,
  dayWords,
  fixWords,
  freeIncludes,
  licenseWords,
  longDayWords,
  monthWords,
  NOT_SURE,
  PROGRAMS,
  ROLES,
  yearWords,
  type CampaignSent,
  type FreeContents,
} from "@/lib/campaign";
import type { CampaignResult } from "./actions";
import { CheckIcon, InfoNote, LINK, SEND, BTN_OUTLINE } from "../parts";

type Pkg = { code: string; name: string; max_team: number | null; price_year_cents: number | null; price_month_cents: number | null };
type OfferInfo = {
  key: string;
  shortName: string;
  path: string;
  offerEndsOn: string;
  freeThrough: string;
  open: boolean;
  pricingLive: boolean;
  free: FreeContents | null;
  packages: Pkg[];
};

type Phase = "form" | "sending" | "offline" | "failed" | "sent";

const draftKey = (key: string) => `offer-draft:${key}`;
/** A request that was sent while offline (or dropped on the way): kept on this device until it's sent. */
const pendingKey = (key: string) => `offer-pending:${key}`;
/** This tab already sent one: the day it was received. */
const sentKey = (key: string) => `offer-sent:${key}`;
const FIELDS = ["name", "email", "school", "phone", "role", "package"] as const;
type Draft = Record<string, unknown>;


function read(store: () => Storage, k: string): Draft | null {
  try {
    return JSON.parse(store().getItem(k) ?? "null") as Draft | null;
  } catch {
    return null;
  }
}
function write(store: () => Storage, k: string, v: unknown) {
  try {
    if (v === null) store().removeItem(k);
    else store().setItem(k, JSON.stringify(v));
  } catch {
    // Storage blocked: the form still works, it just isn't kept.
  }
}
const local = () => window.localStorage;
const tab = () => window.sessionStorage;

function priceWords(p: Pkg) {
  if (p.price_year_cents == null) return "Ask us for a price";
  return `${yearWords(p.price_year_cents)}${p.price_month_cents != null ? ` or ${monthWords(p.price_month_cents)}` : ""}`;
}

/** Only the form's own answers: never the bot check's pass or any other hidden field. */
function answers(form: HTMLFormElement): Draft {
  const d = new FormData(form);
  return {
    ...Object.fromEntries(FIELDS.map((f) => [f, String(d.get(f) ?? "")])),
    programs: d.getAll("programs").map(String),
    hasAccount: d.get("hasAccount") === "1",
  };
}

/** What's typed, kept in this tab only (sessionStorage), never sent anywhere until the form is. */
const saveDraft = (form: HTMLFormElement, key: string) => write(tab, draftKey(key), answers(form));
/** A request that couldn't go yet: kept on this device (localStorage) until it's sent or cleared. */
const savePending = (form: HTMLFormElement, key: string) => write(local, pendingKey(key), { ...answers(form), savedAt: Date.now() });

function clearKept(key: string) {
  write(tab, draftKey(key), null);
  write(local, pendingKey(key), null);
}

export function CampaignRequestForm({
  c,
  picked,
  supportEmail,
  productName,
  action,
  paused = false,
}: {
  c: OfferInfo;
  /** From "Choose [package]" (or "not-sure"); null from the hero's button. */
  picked: string | null;
  supportEmail: string;
  productName: string;
  action: (formData: FormData) => Promise<CampaignResult>;
  /** Live site without bot-check keys: show a calm note and send nothing (Engineer, TMEA built check). */
  paused?: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  const touched = useRef<HTMLInputElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const sendingNow = useRef(false);
  const [startedAt] = useState(() => Date.now());
  const [source, setSource] = useState("");
  const [phase, setPhase] = useState<Phase>("form");
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<CampaignSent | null>(null);
  /** A request from an earlier visit that hasn't been sent yet (UX F1). */
  const [resumed, setResumed] = useState(false);
  /** This tab sent one already: the day it was received (UX F11). */
  const [sentBefore, setSentBefore] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  /** Bumped to move focus to the list of problems once it's on screen. */
  const [focusSummary, setFocusSummary] = useState(0);
  const pickedPkg = c.packages.find((p) => p.code === picked) ?? null;
  const sendLabel = c.open ? "Request your free account" : "Request an account";

  // Put back what was typed: a request that hasn't been sent yet (kept on this device) wins, then this tab's answers.
  // A package picked on the page wins over a typed one.
  useEffect(() => {
    const el = form.current;
    const pending = read(local, pendingKey(c.key));
    const done = read(tab, sentKey(c.key));
    /* eslint-disable react-hooks/set-state-in-effect -- reading this device's storage once, after the page loads */
    if (!pending && typeof done?.receivedOn === "string") setSentBefore(done.receivedOn);
    if (pending) setResumed(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    const draft = pending ?? read(tab, draftKey(c.key));
    if (!el || !draft) return;
    for (const f of ["name", "email", "school", "phone"] as const) {
      const input = el.elements.namedItem(f) as HTMLInputElement | null;
      if (input && typeof draft[f] === "string") input.value = draft[f] as string;
    }
    const check = (name: string, values: string[]) => {
      el.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`).forEach((i) => (i.checked = values.includes(i.value)));
    };
    if (Array.isArray(draft.programs)) check("programs", draft.programs as string[]);
    if (typeof draft.role === "string" && draft.role) check("role", [draft.role]);
    if ((pending || !picked) && typeof draft.package === "string" && draft.package) check("package", [draft.package]);
    const has = el.elements.namedItem("hasAccount") as HTMLInputElement | null;
    if (has) has.checked = Boolean(draft.hasAccount);
  }, [c.key, picked]);

  // Back online with a request waiting: send it, once the bot check has a fresh pass (Engineer 5).
  useEffect(() => {
    if (phase !== "offline") return;
    let gone = false;
    const back = async () => {
      const el = form.current;
      if (!el) return;
      const ready = await waitForBotCheck(el);
      if (gone) return;
      if (ready) el.requestSubmit();
      else setPhase("failed");
    };
    window.addEventListener("online", back);
    return () => {
      gone = true;
      window.removeEventListener("online", back);
    };
  }, [phase]);

  useEffect(() => {
    if (focusSummary) summary.current?.focus();
  }, [focusSummary]);

  const markTouched = (e: SyntheticEvent) => {
    if (!e.nativeEvent.isTrusted) return;
    if (touched.current && touched.current.value !== "1") {
      touched.current.value = "1";
      setSource(pilotSource());
    }
  };

  /** A real send happened: the bot check's pass is used up, so get a fresh one. */
  const passUsed = () => form.current?.dispatchEvent(new Event(BOT_CHECK_RESET));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const el = e.currentTarget;
    if (sendingNow.current) return; // A double tap: the first send is already on its way.
    const data = new FormData(el);
    const { fieldErrors } = checkCampaignRequest(data);
    setErrors(fieldErrors);
    setConfirmClear(false);
    if (Object.keys(fieldErrors).length) {
      // One list at the top of the form, which takes focus; each field keeps its own message (UI U3, Content F2).
      setError(null);
      setPhase("form");
      setFocusSummary((n) => n + 1);
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      // Not sent: the bot check's pass is kept for the send that happens when the connection is back.
      savePending(el, c.key);
      setError(null);
      setPhase("offline");
      return;
    }
    sendingNow.current = true;
    setError(null);
    setPhase("sending");
    try {
      const res = await action(data);
      passUsed();
      if (res.ok) {
        clearKept(c.key);
        write(tab, sentKey(c.key), { receivedOn: res.sent.receivedOn });
        setResumed(false);
        setSent(res.sent);
        setPhase("sent");
        return;
      }
      setErrors(res.fieldErrors ?? {});
      setPhase("form");
      if (res.fieldErrors && Object.keys(res.fieldErrors).length) setFocusSummary((n) => n + 1);
      else setError(res.error);
    } catch {
      // The connection dropped on the way: what's typed is kept on this device until it's sent.
      passUsed();
      savePending(el, c.key);
      setPhase(navigator.onLine === false ? "offline" : "failed");
    } finally {
      sendingNow.current = false;
    }
  }

  // "Start over" clears what's kept in the tab and on the device (UX F1, F6).
  const startOver = () => {
    clearKept(c.key);
    form.current?.reset();
    setErrors({});
    setError(null);
    setResumed(false);
    setConfirmClear(false);
    setPhase("form");
  };

  if (phase === "sent" && sent) return <Sent c={c} sent={sent} supportEmail={supportEmail} />;
  const nProblems = Object.keys(errors).length;

  const describe = (name: string) => (errors[name] ? { "aria-invalid": true, "aria-describedby": `offer-${name}-error` } : {});
  const problem = (name: string) => ({ error: errors[name], errorId: `offer-${name}-error` });
  const sending = phase === "sending";
  const radio =
    "flex min-h-11 cursor-pointer items-start gap-3 rounded-md border bg-surface px-3 py-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:ring-1 has-[:checked]:ring-brand";
  const chip =
    "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border bg-surface px-3 text-sm font-semibold has-[:checked]:border-brand has-[:checked]:bg-brand-soft";

  if (paused) {
    return (
      <>
        <p className="mb-4">
          <Link href={`/${c.path}`} className={`${LINK} inline-flex min-h-11 items-center`}>
            ← Back to the {c.shortName} page
          </Link>
        </p>
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">{sendLabel}</h1>
        <p className="mt-4 text-lg leading-7">
          Requests are paused for a moment. Write to us at{" "}
          <a href={`mailto:${supportEmail}`} className={LINK}>
            {supportEmail}
          </a>
          .
        </p>
      </>
    );
  }

  return (
    <>
      <p className="mb-4">
        <Link href={`/${c.path}`} className={`${LINK} inline-flex min-h-11 items-center`}>
          ← Back to the {c.shortName} page
        </Link>
      </p>
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">{c.open ? "Request your free account" : "Request an account"}</h1>
      {/* Phones only: on wider screens the package list is in view (UX F11). */}
      {pickedPkg && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 sm:hidden">
          <span>
            You picked <strong className="font-semibold">{pickedPkg.name}</strong>
          </span>
          <a href="#package" className={`${LINK} inline-flex min-h-11 items-center`}>
            Change
          </a>
        </p>
      )}
      {c.open ? (
        <>
          <p className="mt-3 text-lg leading-7">
            Send this by 11:59 PM Central on {dayWords(c.offerEndsOn)}, and your package is free through {dayWords(c.freeThrough)}.
          </p>
          <p className="mt-2 text-sm leading-6 text-muted">
            One account per school program. If your director or booster club already asked, we&apos;ll add you to the same account. A real person replies
            within a day.
          </p>
        </>
      ) : (
        <p className="mt-3 text-lg leading-7">
          The {c.shortName} offer ended {dayWords(c.offerEndsOn)}. Tell us about your program, and a real person replies within a day to help you get set
          up and choose a package.
        </p>
      )}

      {/* This tab sent one already: say so before offering a second (UX F11). */}
      {sentBefore && (
        <InfoNote className="mt-6 text-sm">
          <p>
            <strong className="font-semibold">Request sent on {dayWords(sentBefore)}.</strong>
          </p>
          <button
            type="button"
            onClick={() => {
              write(tab, sentKey(c.key), null);
              setSentBefore(null);
            }}
            className={`${LINK} mt-1 inline-flex min-h-11 items-center`}
          >
            Send another request
          </button>
        </InfoNote>
      )}
      {resumed && phase === "form" && (
        <InfoNote className="mt-6 text-sm">
          <strong className="font-semibold">Your request hasn&apos;t been sent yet.</strong> Check your answers and tap {sendLabel}.
        </InfoNote>
      )}

      <form
        ref={form}
        onSubmit={onSubmit}
        onInput={(e) => saveDraft(e.currentTarget, c.key)}
        noValidate
        hidden={Boolean(sentBefore)}
        className="mt-8 space-y-6"
      >
        {/* The list of problems, at the top of the form, where focus goes (UI U3, Content F2). */}
        {nProblems > 0 && phase === "form" && (
          <div ref={summary} tabIndex={-1} role="alert" className="rounded-md border border-danger/40 bg-danger/5 px-3 py-2 text-sm font-semibold text-danger outline-none focus-visible:ring-2 focus-visible:ring-danger">
            {fixWords(nProblems)}
          </div>
        )}
        <div className="space-y-6" onPointerDownCapture={markTouched} onKeyDownCapture={markTouched} onFocusCapture={markTouched}>
          <input type="hidden" name="startedAt" value={startedAt} />
          <input type="hidden" name="touched" ref={touched} defaultValue="" />
          <input type="hidden" name="page" value={`/${c.path}`} />
          <input type="hidden" name="source" value={source} />
          <input type="hidden" name="freeThrough" value={c.freeThrough} />
          <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>
              Website
              <input type="text" name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" {...problem("name")}>
              <Input name="name" required maxLength={200} autoComplete="name" {...describe("name")} />
            </Field>
            <Field label="Email" hint="Where we send your invitation" {...problem("email")}>
              <Input name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" {...describe("email")} />
            </Field>
            <Field label="School" {...problem("school")}>
              <Input name="school" required maxLength={200} autoComplete="organization" {...describe("school")} />
            </Field>
            <Field label="Phone (optional)" hint="Only if you'd like a call when we set up your account" {...problem("phone")}>
              <Input name="phone" type="tel" maxLength={30} autoComplete="tel" {...describe("phone")} />
            </Field>
          </div>

          <fieldset aria-describedby={errors.programs ? "offer-programs-error" : "offer-programs-hint"}>
            <legend className="text-sm font-semibold">Which program?</legend>
            <p id="offer-programs-hint" className="mt-1 text-sm text-muted">
              Choose all that apply. Booster clubs: choose the program you support.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PROGRAMS.map((p) => (
                <label key={p.value} className={`${chip} ${errors.programs ? "border-danger" : "border-field-border"}`}>
                  <input type="checkbox" name="programs" value={p.value} className="size-5 accent-[var(--brand)]" />
                  {p.label}
                </label>
              ))}
            </div>
            {errors.programs && (
              <p className="mt-2">
                <FieldError id="offer-programs-error">{errors.programs}</FieldError>
              </p>
            )}
          </fieldset>

          <fieldset aria-describedby={errors.role ? "offer-role-error" : undefined}>
            <legend className="text-sm font-semibold">Your role</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {ROLES.map((r) => (
                <label key={r.value} className={`${radio} items-center ${errors.role ? "border-danger" : "border-field-border"}`}>
                  <input type="radio" name="role" value={r.value} className="size-5 shrink-0 accent-[var(--brand)]" />
                  <span className="font-semibold">{r.label}</span>
                </label>
              ))}
            </div>
            {errors.role && (
              <p className="mt-2">
                <FieldError id="offer-role-error">{errors.role}</FieldError>
              </p>
            )}
          </fieldset>

          {c.packages.length > 0 && (
            <fieldset id="package" className="scroll-mt-4">
              <legend className="text-sm font-semibold">{c.open ? "Which package?" : "Which package are you interested in?"}</legend>
              <p className="mt-1 text-sm text-muted">
                {c.open
                  ? `Every package is free through ${dayWords(c.freeThrough)}. You can change your choice when we set up your account.`
                  : "You can change your choice when we set up your account."}
              </p>
              <div className="mt-2 grid gap-2">
                {c.packages.map((p) => (
                  <label key={p.code} className={`${radio} border-field-border`}>
                    <input
                      type="radio"
                      name="package"
                      value={p.code}
                      defaultChecked={picked === p.code}
                      className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{p.name}</span>
                      <span className="block text-sm text-muted tabular-nums">
                        {licenseWords(p.max_team)} · {c.open ? "after the free period, " : ""}
                        {priceWords(p)}
                      </span>
                    </span>
                  </label>
                ))}
                <label className={`${radio} border-field-border`}>
                  <input
                    type="radio"
                    name="package"
                    value={NOT_SURE}
                    defaultChecked={!c.packages.some((p) => p.code === picked)}
                    className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">Not sure yet</span>
                    <span className="block text-sm text-muted">Help me choose when you set up my account</span>
                  </span>
                </label>
              </div>
              <p className="mt-1 text-sm">
                <Link href={`/${c.path}#packages`} className={`${LINK} inline-flex min-h-11 items-center`}>
                  Compare the packages
                </Link>
              </p>
            </fieldset>
          )}

          <label className="flex min-h-11 cursor-pointer items-start gap-3">
            <input type="checkbox" name="hasAccount" value="1" className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" />
            <span>
              <span className="block font-semibold">I already have a {productName} account</span>
              {c.open && <span className="block text-sm text-muted">Your account gets the same date, {dayWords(c.freeThrough)}</span>}
            </span>
          </label>

          <p className="text-sm leading-6 text-muted">
            Who sees this: only our team, to set up your account. No ads, no spam. What you type is kept on this device until it&apos;s sent, even if the
            connection drops.
          </p>

          <BotCheck manualReset eager={resumed} />

          {/* The form's own states, in words (consultant 3): one message at a time, read out as it changes. */}
          <div aria-live="polite">
            {phase === "offline" && (
              <InfoNote className="text-sm">
                <strong className="font-semibold">Not sent yet.</strong> Keep this page open, and it sends when you&apos;re back online. Or tap {sendLabel}{" "}
                again when you have signal.
              </InfoNote>
            )}
            {phase === "failed" && (
              <InfoNote className="text-sm">
                <strong className="font-semibold">Couldn&apos;t send.</strong> Your answers are saved on this device. Try again.
              </InfoNote>
            )}
            {error && phase === "form" && nProblems === 0 && (
              <p role="alert" className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-y-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
            <button type="submit" disabled={sending} aria-busy={sending} className={`${SEND} w-full sm:w-auto`}>
              {sending ? "Sending…" : phase === "failed" ? "Try again" : sendLabel}
            </button>
            {/* "Start over" asks first, in place, so a stray tap never clears a whole form (UX F6). */}
            {confirmClear ? (
              <div role="group" aria-labelledby="offer-clear-q" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span id="offer-clear-q" className="font-semibold">
                  Clear every answer?
                </span>
                <button type="button" onClick={startOver} className="inline-flex min-h-11 items-center font-semibold text-danger underline underline-offset-4">
                  Clear answers
                </button>
                <span aria-hidden className="text-muted">
                  ·
                </span>
                <button
                  type="button"
                  autoFocus
                  onClick={() => setConfirmClear(false)}
                  className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4 dark:text-foreground"
                >
                  Keep them
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-muted underline underline-offset-4 hover:text-foreground"
              >
                Start over
              </button>
            )}
          </div>
        </div>
      </form>
    </>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold ring-1 ring-brand/30">
        {n}
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** Sent: an h1 that takes focus and is read out, and what happens next, in honest words. */
function Sent({ c, sent, supportEmail }: { c: OfferInfo; sent: CampaignSent; supportEmail: string }) {
  const h1 = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => h1.current?.focus(), []);
  // The address on its own bold line, then where else to look (UI U13).
  const email = <strong className="mt-1 block font-semibold [overflow-wrap:anywhere]">{sent.email}</strong>;
  const includes = freeIncludes(c.free);
  const freeName = c.free?.name ?? "Free";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${c.path}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div role="status">
      <div className="rounded-lg border border-success bg-surface p-5 sm:p-6">
        <h1 ref={h1} tabIndex={-1} className="flex items-center gap-2 text-3xl font-medium tracking-tight outline-none">
          <CheckIcon className="size-7 text-success" /> Request sent
        </h1>
        <h2 className="mt-5 text-lg font-semibold">Here&apos;s what happens next</h2>
        {sent.inTime ? (
          <ol className="mt-3 space-y-4 leading-7">
            <Step n={1}>
              We received your request on <strong className="font-semibold">{longDayWords(sent.receivedOn)}</strong>, in time for the {c.shortName} offer.
              We&apos;ve emailed you a copy.
            </Step>
            <Step n={2}>
              {sent.saysHasAccount ? (
                <>A real person reads your request and emails you within a day about your account, at {email}</>
              ) : (
                <>A real person replies within a day and emails your invitation to {email}</>
              )}
              <span className="mt-1 block">If you don&apos;t see it, check your spam folder.</span>
            </Step>
            <Step n={3}>
              If the offer applies, {sent.packageName ?? "the package you choose"} is free through {dayWords(sent.freeThrough)}. After that, your account
              moves to the {freeName} package{includes ? `, which includes ${includes},` : ""} unless you choose a package. Your published events stay
              live, and you&apos;re never charged unless you choose one.
            </Step>
          </ol>
        ) : (
          <ol className="mt-3 space-y-4 leading-7">
            <Step n={1}>
              We received your request on <strong className="font-semibold">{longDayWords(sent.receivedOn)}</strong>, after the {c.shortName} offer ended on{" "}
              {dayWords(c.offerEndsOn)}, so the free period doesn&apos;t apply. We&apos;ve emailed you a copy.
            </Step>
            <Step n={2}>
              A real person reads your request and emails you within a day to help you get set up and choose a package, at {email}
              <span className="mt-1 block">If you don&apos;t see it, check your spam folder.</span>
            </Step>
          </ol>
        )}
        {sent.inTime && (
          <p className="mt-5 border-t border-border pt-4 text-sm leading-6 text-muted">
            The offer is for one account per school program. We check this first, and we&apos;ll tell you in our email if your request doesn&apos;t
            qualify.
          </p>
        )}
      </div>
      <p className="mt-4 text-sm leading-6">
        Wrong email? Write to us at{" "}
        <a href={`mailto:${supportEmail}`} className={`${LINK} [overflow-wrap:anywhere]`}>
          {supportEmail}
        </a>
        {sent.inTime ? ", and we'll fix it. Your request still counts." : ", and we'll fix it."}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href={`/${c.path}`} className={BTN_OUTLINE}>
          Back to the {c.shortName} page
        </Link>
        {!sent.inTime && c.pricingLive && (
          <Link href="/pricing" className={BTN_OUTLINE}>
            See packages and prices
          </Link>
        )}
        {sent.inTime && (
          <button type="button" onClick={copy} className={BTN_OUTLINE}>
            {copied ? "Link copied" : "Copy the link to share"}
          </button>
        )}
      </div>
      {sent.inTime && <p className="mt-2 text-sm text-muted">Send the offer to your director or booster club</p>}
    </div>
  );
}
