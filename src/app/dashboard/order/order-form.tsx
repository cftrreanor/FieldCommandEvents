"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { Callout } from "@/components/callout";
import { LineIcon } from "@/components/line-icon";
import { NumberInput } from "@/components/number-input";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { ChoiceRows } from "@/components/setup-parts";
import { Button, Field, FieldError, Input, Textarea } from "@/components/ui";
import { LINK } from "@/lib/button-classes";
import type { Ask, Quote } from "@/lib/order-server";
import type { OrderView } from "@/lib/order-view";
import { uploadToSignedUrl } from "@/lib/signed-upload";
import { checkCode, placeOrder, prepareCertificate, quoteOrder, removeCertificate, saveCertificate, sendCode, setupLater } from "./actions";

type Ok = Extract<Quote, { state: "ok" }>;
const OFFLINE = "You lost your internet connection. Try again when you're back online.";
const TEXT_LINK = `${LINK} inline-flex min-h-11 items-center text-base`;

/**
 * The order page. The server works out every word and amount (src/lib/order-view.ts); a choice here asks it again, and
 * the button sends back what was on screen, so an amount that changed meanwhile is shown before anyone pays it.
 */
export function OrderForm({ first, ask: start, back, left }: { first: Ok; ask: Ask; back: { href: string; label: string } | null; left: boolean }) {
  const router = useRouter();
  const [ask, setAsk] = useState<Ask>({ ...start, billing: first.view.billing });
  const [q, setQ] = useState<Ok>(first);
  const [zip, setZip] = useState(first.view.zip?.value ?? "");
  const [exempt, setExempt] = useState(Boolean(first.view.exempt?.certificate));
  const [teacher, setTeacher] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [marks, setMarks] = useState<{ zip?: string; exempt?: string }>({});
  const [why, setWhy] = useState("");
  const [sure, setSure] = useState(false);
  const [updating, startUpdate] = useTransition();
  const [placing, startPlace] = useTransition();
  const latest = useRef(0);
  const v = q.view;

  /** Ask the server for the page with these choices. Only the newest answer counts. */
  const update = (next: Ask) => {
    setAsk(next);
    setProblem(null);
    // In the address too, so leaving and coming Back opens on the same choices.
    const here = new URLSearchParams(window.location.search);
    here.delete("left");
    here.set("billing", next.billing);
    if (next.when) here.set("when", next.when);
    else here.delete("when");
    window.history.replaceState(null, "", `?${here}`);
    const n = ++latest.current;
    startUpdate(async () => {
      try {
        const got = await quoteOrder(next);
        if (n !== latest.current) return;
        if (got.state === "ok") setQ(got);
        else if (got.state === "nothing") router.refresh();
        else setProblem(got.text);
      } catch {
        if (n === latest.current) setProblem(OFFLINE);
      }
    });
  };

  const go = (confirmed = false) => {
    if (placing || updating) return;
    const needs = {
      ...(v.zip && !/^\d{5}$/.test(zip) ? { zip: "Enter the 5-digit ZIP on your card or bank account" } : v.zip?.error ? { zip: v.zip.error } : {}),
      ...(v.exempt && exempt && !v.exempt.certificate ? { exempt: "Upload your certificate, or uncheck the box" } : {}),
    };
    setMarks(needs);
    if (needs.zip || needs.exempt) {
      document.getElementById(needs.zip ? "billing-zip" : "certificate")?.focus();
      return;
    }
    if (v.confirm && !confirmed) return setSure(true);
    setProblem(null);
    startPlace(async () => {
      try {
        const done = await placeOrder(ask, v.seen, why);
        setSure(false);
        if ("go" in done) {
          if (done.go.startsWith("http")) window.location.assign(done.go);
          else router.push(done.go);
        } else if ("error" in done) setProblem(done.error);
        else if (done.changed.state === "ok") {
          setQ(done.changed);
          setProblem("The amount or dates changed since you opened this page. Check them, then go ahead.");
        } else setProblem(done.changed.text);
      } catch {
        setSure(false);
        setProblem("We couldn't tell if that went through. Check your Account page before you try again.");
      }
    });
  };

  const title = (
    <>
      {back && (
        <Link href={back.href} className={TEXT_LINK}>
          {back.label}
        </Link>
      )}
      <h1 className="mt-2 text-3xl leading-tight font-medium tracking-tight sm:text-4xl">{v.title}</h1>
      <p className="mt-1 text-base leading-6 text-muted">{v.sub}</p>
    </>
  );

  // Asking for the teacher rate: just that, until it's unlocked or they go back to the regular price (01f, 01g).
  if (q.teacher && teacher) {
    return (
      <div>
        {title}
        <TeacherRate
          offer={q.teacher}
          packageName={q.packageName}
          onRegular={() => setTeacher(false)}
          onUnlocked={() => {
            setTeacher(false);
            setUnlocked(true);
            update(ask);
          }}
        />
      </div>
    );
  }

  return (
    <div>
      {title}
      {left && (
        <div className="mt-4 rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm leading-6">
          <p className="font-semibold">No payment made. Nothing changed.</p>
          <p>Your choices are still here.</p>
        </div>
      )}
      {unlocked && !q.teacher && (
        <Callout tone="success" className="mt-4">
          <p className="font-semibold">Teacher rate unlocked</p>
          <p>Your school email is confirmed.</p>
        </Callout>
      )}
      {v.window && (
        <div className="mt-4 rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm leading-6">
          <span className="font-semibold">{v.window.until}</span> {v.window.counts}
        </div>
      )}
      <div className="mt-6 space-y-6">
        {v.lead.length > 0 && (
          <div className="space-y-2 text-base leading-6">
            {v.lead.map((l) => (
              <p key={l}>{l}</p>
            ))}
            {!v.segments && v.billingNote && <p className="text-sm text-muted">{v.billingNote}</p>}
          </div>
        )}
        {v.keepFirst && (
          <Link href="/dashboard/order?keep=1" className={TEXT_LINK}>
            {v.keepFirst}
          </Link>
        )}
        {v.segments && (
          <fieldset>
            <legend className="text-sm font-semibold">How do you want to pay?</legend>
            <div className="mt-2 grid grid-cols-2 overflow-hidden rounded-lg border border-field-border">
              {v.segments.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  aria-pressed={ask.billing === s.value}
                  onClick={() => ask.billing !== s.value && update({ ...ask, billing: s.value })}
                  className={`min-h-14 px-2 py-2 text-center ${ask.billing === s.value ? "bg-brand text-brand-foreground" : "bg-surface hover:bg-brand-soft"}`}
                >
                  <span className="block text-base font-semibold">{s.label}</span>
                  <span className="block text-sm">{s.price}</span>
                </button>
              ))}
            </div>
            {v.billingNote && <p className="mt-2 text-sm leading-5 text-muted">{v.billingNote}</p>}
          </fieldset>
        )}
        {!v.segments && v.lead.length === 0 && v.billingNote && <p className="text-sm leading-5 text-muted">{v.billingNote}</p>}
        {q.teacher && (
          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-field-border px-3 py-2">
            <input type="checkbox" checked={false} onChange={() => setTeacher(true)} className="size-5 shrink-0 accent-[var(--brand)]" />
            <span className="text-sm">
              <span className="block font-semibold">I&apos;m a classroom teacher using this for my own classes</span>
              <span className="block text-muted">{teacherPrice(q.teacher)}</span>
            </span>
          </label>
        )}
        {v.when &&
          (v.when.items.length === 1 ? (
            <div className="rounded-lg border border-border px-3 py-2 text-sm">
              <p className="font-semibold">{v.when.items[0].label}</p>
              <p className="text-muted">{v.when.items[0].text}</p>
            </div>
          ) : (
            <ChoiceRows
              name="when"
              legend={v.when.legend}
              items={v.when.items.map((i) => ({ value: i.value, label: i.label, sub: i.text }))}
              value={ask.when && v.when.items.some((i) => i.value === ask.when) ? ask.when : v.when.value}
              onChange={(when) => update({ ...ask, when })}
            />
          ))}
        {v.note && <p className="rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm leading-6">{v.note}</p>}
        {v.ends && (
          <div className="text-sm leading-6">
            <h2 className="font-semibold">{v.ends.title}</h2>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {v.ends.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        )}
        {v.zip && (
          <Zip
            value={zip}
            place={v.zip.place}
            error={marks.zip ?? (zip === v.zip.value ? v.zip.error : null)}
            onChange={(z) => {
              setZip(z);
              setMarks((m) => ({ ...m, zip: undefined }));
              if (z.length === 5) update({ ...ask, zip: z });
            }}
          />
        )}
        {v.exempt && (
          <Exempt
            checked={exempt}
            certificate={v.exempt.certificate}
            error={marks.exempt ?? null}
            onChecked={(on) => {
              setExempt(on);
              setMarks((m) => ({ ...m, exempt: undefined }));
            }}
            onChanged={() => {
              setMarks((m) => ({ ...m, exempt: undefined }));
              update(ask);
            }}
          />
        )}

        <div aria-live="polite" aria-busy={updating}>
          <Rows rows={v.rows} />
          {v.askWhy && (
            <label className="mt-4 block">
              <span className="text-sm font-semibold">What made you change your mind? (optional)</span>
              <Textarea value={why} onChange={(e) => setWhy(e.target.value)} maxLength={1000} className="mt-1" />
            </label>
          )}
          {v.hint && <p className="mt-3 text-sm text-muted">{v.hint}</p>}
          {v.know && !v.keepFirst && (
            <Callout tone="warning" className="mt-3">
              <strong className="font-semibold">{v.know}</strong>
            </Callout>
          )}
          {v.chargesSaved && !v.keepFirst && (
            <Callout tone="warning" className="mt-3">
              <strong className="font-semibold">This charges your saved card.</strong> {v.chargesSaved}
            </Callout>
          )}
          {problem && (
            <Callout tone="danger" alert className="mt-3">
              {problem}
            </Callout>
          )}
          {!v.keepFirst && (
            <Button type="button" data-solid onClick={() => go()} aria-disabled={placing || updating} className="mt-3 min-h-12 w-full text-base">
              {placing ? "One moment…" : updating ? "Updating…" : v.button}
            </Button>
          )}
          {v.under && <p className="mt-2 text-sm leading-5 text-muted">{v.under}</p>}
          {v.otherCard && (
            <button type="button" onClick={() => update({ ...ask, differentCard: true })} className={TEXT_LINK}>
              Use a different card
            </button>
          )}
          {ask.setup && <Later />}
        </div>
        {v.upsell && (
          <div>
            <h2 className="text-base font-semibold">{v.upsell.title}</h2>
            <p className="mt-1 text-sm leading-5 text-muted">{v.upsell.text}</p>
            <Link href="/dashboard/account?package=1" className={TEXT_LINK}>
              See packages
            </Link>
          </div>
        )}
        <Folds folds={v.folds} />
      </div>
      {v.confirm && (
        <SetupDrawer
          open={sure}
          title={v.confirm.title}
          shape="center"
          guard={false}
          onClose={() => setSure(false)}
          foot={
            <DrawerFoot stack>
              <Button type="button" variant="secondary" onClick={() => setSure(false)}>
                Keep the event
              </Button>
              <Button type="button" variant="warn" aria-disabled={placing} onClick={() => go(true)}>
                {placing ? "One moment…" : v.confirm.button}
              </Button>
            </DrawerFoot>
          }
        >
          <ul className="list-disc space-y-2 pl-5 text-sm leading-6">
            {v.confirm.text.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </SetupDrawer>
      )}
    </div>
  );
}

function Rows({ rows }: { rows: OrderView["rows"] }) {
  return (
    <dl className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className={`flex items-baseline justify-between gap-4 ${r.strong ? "border-t border-border pt-2 text-lg font-semibold" : "text-sm"} ${r.quiet ? "text-muted" : ""}`}>
          <dt>{r.label}</dt>
          <dd className="shrink-0 tabular-nums">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Folds({ folds }: { folds: OrderView["folds"] }) {
  if (!folds.length) return null;
  return (
    <div className="divide-y divide-border border-y border-border">
      {folds.map((f) => (
        <details key={f.title} className="group">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-base font-semibold [&::-webkit-details-marker]:hidden">
            {f.title}
            <svg aria-hidden viewBox="0 0 20 20" className="size-5 text-brand transition-transform group-open:rotate-180 dark:text-foreground" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 7.5l5 5 5-5" />
            </svg>
          </summary>
          {f.list ? (
            <ul className="list-disc space-y-1 pb-4 pl-5 text-sm leading-6">
              {f.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          ) : (
            <div className="space-y-2 pb-4 text-sm leading-6">
              {f.lines.map((l) => (
                <p key={l}>{l}</p>
              ))}
            </div>
          )}
        </details>
      ))}
    </div>
  );
}

function Zip({ value, place, error, onChange }: { value: string; place: string | null; error: string | null; onChange: (z: string) => void }) {
  return (
    <div>
      <label htmlFor="billing-zip" className="text-sm font-semibold">
        Billing ZIP
      </label>
      <div className="mt-1 flex items-center gap-3">
        <div className="w-32">
          <NumberInput id="billing-zip" value={value} maxLength={5} aria-invalid={error ? true : undefined} aria-describedby={error ? "billing-zip-error" : undefined} onChange={(e) => onChange(e.target.value)} />
        </div>
        {place && !error && value.length === 5 && <span className="text-sm text-muted">{place}</span>}
      </div>
      {error && (
        <p className="mt-1">
          <FieldError id="billing-zip-error">{error}</FieldError>
        </p>
      )}
    </div>
  );
}

/** "Our group is tax-exempt": the certificate or letter takes the tax off now, and we check it afterward (01b). */
function Exempt({ checked, certificate, error, onChecked, onChanged }: { checked: boolean; certificate: string | null; error: string | null; onChecked: (on: boolean) => void; onChanged: () => void }) {
  const [about, setAbout] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const upload = (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    startBusy(async () => {
      try {
        const ready = await prepareCertificate({ contentType: file.type, size: file.size });
        if ("error" in ready) return setProblem(ready.error);
        if (!(await uploadToSignedUrl(ready.url, file))) return setProblem("The upload didn't finish. Try again.");
        const saved = await saveCertificate(ready.path, file.name);
        if (saved.error) return setProblem(saved.error);
        onChanged();
      } catch {
        setProblem(OFFLINE);
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  };
  const remove = (uncheck: boolean) => {
    setProblem(null);
    startBusy(async () => {
      try {
        const done = await removeCertificate();
        if (done.error) return setProblem(done.error);
        if (uncheck) onChecked(false);
        onChanged();
      } catch {
        setProblem(OFFLINE);
      }
    });
  };
  const wrong = problem ?? error;
  return (
    <div>
      <div className="flex items-center">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base">
          <input type="checkbox" autoComplete="off" checked={checked} disabled={busy} onChange={(e) => (certificate && !e.target.checked ? remove(true) : onChecked(e.target.checked))} className="size-5 accent-[var(--brand)]" />
          Our group is tax-exempt
        </label>
        <button type="button" aria-expanded={about} aria-controls={id} aria-label="About being tax-exempt" onClick={() => setAbout(!about)} className="inline-flex size-11 items-center justify-center text-brand dark:text-foreground">
          <LineIcon name="info" className="size-6" />
        </button>
      </div>
      {about && (
        <p id={id} className="mt-1 rounded-md border border-border bg-background p-3 text-sm leading-6">
          Many schools, PTOs, and booster clubs don&apos;t pay Texas sales tax. Upload the certificate or the state&apos;s letter, and we take the tax off.
        </p>
      )}
      {checked && (
        <div className="mt-2">
          <p className="text-sm font-semibold">Texas exemption certificate (Form 01-339) or exemption letter</p>
          {certificate ? (
            <div className="mt-1 flex items-center justify-between gap-3 rounded-md border border-border px-3 text-sm">
              <span className="min-w-0 py-2 [overflow-wrap:anywhere]">{certificate} · Uploaded</span>
              <button id="certificate" type="button" disabled={busy} onClick={() => remove(false)} className={`${LINK} min-h-11 shrink-0`}>
                {busy ? "Removing…" : "Remove"}
              </button>
            </div>
          ) : (
            <>
              <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => upload(e.target.files?.[0])} />
              <Button id="certificate" type="button" variant="secondary" aria-disabled={busy} aria-describedby={wrong ? `${id}-error` : `${id}-kinds`} onClick={() => !busy && input.current?.click()} className="mt-1 w-full">
                {busy ? "Uploading…" : "Upload certificate"}
              </Button>
              <p id={`${id}-kinds`} className="mt-1 text-sm text-muted">
                PDF, JPG, or PNG, up to 10 MB
              </p>
            </>
          )}
          <p className="mt-1 text-sm text-muted">We check it afterward. It stays on file for later charges.</p>
        </div>
      )}
      {wrong && (
        <p role="alert" className="mt-1">
          <FieldError id={`${id}-error`}>{wrong}</FieldError>
        </p>
      )}
    </div>
  );
}

function Later() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  return (
    <div className="mt-2">
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          start(async () => {
            const done = await setupLater().catch(() => ({ ok: false }));
            if (done.ok) router.push("/dashboard");
            else setFailed(true);
          })
        }
        className={TEXT_LINK}
      >
        Remind me later
      </button>
      {failed && <FieldError>That didn&apos;t save. Try again.</FieldError>}
    </div>
  );
}

const dollars = (c: number) => `$${(c / 100).toLocaleString("en-US", c % 100 ? { minimumFractionDigits: 2 } : {})}`;
const teacherPrice = (t: { yearly: number; monthly: number | null }) => `Teacher rate: ${dollars(t.yearly)} a year${t.monthly == null ? "" : ` or ${dollars(t.monthly)} a month`}`;

/** 01f and 01g: the school email, then its 6-digit code. */
function TeacherRate({ offer, packageName, onRegular, onUnlocked }: { offer: NonNullable<Ok["teacher"]>; packageName: string; onRegular: () => void; onUnlocked: () => void }) {
  const [school, setSchool] = useState("");
  const [email, setEmail] = useState(offer.code === "ask" ? "" : offer.code.email);
  const [step, setStep] = useState<"email" | "code">(offer.code === "ask" ? "email" : "code");
  const [code, setCode] = useState("");
  const [fields, setFields] = useState<{ school?: string; email?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const send = () => {
    if (busy) return;
    // Came back to a code already sent: the school's name isn't on this page anymore.
    if (step === "code" && !school) return setStep("email");
    setProblem(null);
    setNote(null);
    start(async () => {
      try {
        const done = await sendCode(school, email, packageName);
        setFields(done.fields ?? {});
        if (done.fields) return document.getElementById(done.fields.school ? "school-name" : "school-email")?.focus();
        if (done.error) return setProblem(done.error);
        if (step === "code") setNote("We sent a new code. Only the newest one works.");
        setCode("");
        setStep("code");
      } catch {
        setProblem(OFFLINE);
      }
    });
  };
  const check = () => {
    if (busy) return;
    setNote(null);
    start(async () => {
      try {
        const done = await checkCode(code);
        if ("ok" in done) onUnlocked();
        else setProblem(done.error);
      } catch {
        setProblem(OFFLINE);
      }
    });
  };
  const regular = (
    <button type="button" onClick={onRegular} className={TEXT_LINK}>
      Pay the regular price instead
    </button>
  );
  const alert = problem && (
    <Callout tone="danger" alert>
      {problem}
    </Callout>
  );
  if (step === "code") {
    return (
      <form
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          check();
        }}
      >
        <h2 className="text-xl font-semibold">Enter your code</h2>
        <p className="text-base leading-6 [overflow-wrap:anywhere]">We sent a 6-digit code to {email}. It works for 15 minutes.</p>
        <Field label="Code" className="max-w-40">
          <NumberInput value={code} maxLength={6} autoFocus onChange={(e) => setCode(e.target.value)} className="text-lg tabular-nums" />
        </Field>
        {alert}
        {note && <Callout tone="success">{note}</Callout>}
        <Button type="submit" aria-disabled={busy} className="min-h-12 w-full text-base">
          {busy ? "Checking…" : "Unlock teacher rate"}
        </Button>
        <div className="flex flex-col items-start">
          <button type="button" onClick={send} className={TEXT_LINK}>
            Send a new code
          </button>
          <button
            type="button"
            onClick={() => {
              setProblem(null);
              setStep("email");
            }}
            className={TEXT_LINK}
          >
            Change school email
          </button>
          {regular}
        </div>
      </form>
    );
  }
  return (
    <form
      noValidate
      className="mt-6 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-brand bg-brand-soft px-3 py-2 ring-1 ring-brand">
        <input type="checkbox" checked onChange={onRegular} className="size-5 shrink-0 accent-[var(--brand)]" />
        <span className="text-sm">
          <span className="block font-semibold">I&apos;m a classroom teacher using this for my own classes</span>
          <span className="block text-muted">{teacherPrice(offer)}</span>
        </span>
      </label>
      <Field label="School name" error={fields.school} errorId="school-name-error">
        <Input id="school-name" value={school} maxLength={160} aria-invalid={fields.school ? true : undefined} aria-describedby={fields.school ? "school-name-error" : undefined} onChange={(e) => setSchool(e.target.value)} />
      </Field>
      <Field label="School email" hint="We email a 6-digit code to it. Only our team sees this address." error={fields.email} errorId="school-email-error">
        <Input id="school-email" type="email" inputMode="email" autoComplete="email" value={email} maxLength={254} aria-invalid={fields.email ? true : undefined} aria-describedby={fields.email ? "school-email-error" : undefined} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      {alert}
      <Button type="submit" aria-disabled={busy} className="min-h-12 w-full text-base">
        {busy ? "Sending…" : "Send code"}
      </Button>
      {regular}
    </form>
  );
}

