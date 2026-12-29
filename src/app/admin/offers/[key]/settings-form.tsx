"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, useFieldErrors } from "@/components/action-form";
import { DateField } from "@/components/date-field";
import { SubmitButton } from "@/components/submit-button";
import { Field, FieldError, Input } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { uploadToSignedUrl } from "@/lib/signed-upload";
import { prepareCampaignPdf, saveCampaignPdf } from "../actions";

export type SettingsValues = {
  shortName: string;
  offerEndsOn: string;
  freeThrough: string;
  conventionStartsOn: string;
  conventionEndsOn: string;
  city: string;
  booth: string;
  callLink: string;
  packages: string[];
  /** Ask for payment setup at first sign-in; null before the payment update runs. */
  paymentSetup: boolean | null;
};

const hint = "text-sm text-muted";

/**
 * A sign-up offer's settings, saved together with one button ("Changes show in the change log"). Every rule here is
 * also the database's (admin_save_campaign). Dates use DateField; no "Offer starts" (decision 11).
 */
export function CampaignSettingsForm({
  action,
  values,
  choices,
  freeThroughNow,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  values: SettingsValues;
  /** Packages that can be in the offer: the paid packages the website shows, plus any already in it (marked). */
  choices: { code: string; name: string; shown: boolean }[];
  freeThroughNow: string;
}) {
  return (
    <ActionForm action={action} resetOnSuccess={false} className="space-y-6" noValidate>
      <Fields values={values} choices={choices} freeThroughNow={freeThroughNow} />
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <SubmitButton pendingText="Saving…">Save the offer&apos;s settings</SubmitButton>
        <span className={hint}>Changes show in the change log</span>
      </div>
    </ActionForm>
  );
}

function Fields({ values, choices, freeThroughNow }: { values: SettingsValues; choices: { code: string; name: string; shown: boolean }[]; freeThroughNow: string }) {
  const errors = useFieldErrors();
  return (
    <>
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">The offer</legend>
        <Field label="Short name" hint="How requests, accounts, and the page name it, like TMEA 2027" error={errors.shortName} className="max-w-xs">
          <Input name="shortName" defaultValue={values.shortName} maxLength={40} required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Offer ends"
            hint="The last day requests count, through 11:59 PM Central. Requests count from the day the page went live. The offer leaves the page the next day on its own."
            error={errors.offerEndsOn}
          >
            <DateField name="offerEndsOn" defaultValue={values.offerEndsOn} required />
          </Field>
          <Field
            label="Free through"
            hint="Can only be moved later, so no one gets less than they were told. Requests keep the date they were shown."
            error={errors.freeThrough}
          >
            <DateField name="freeThrough" defaultValue={values.freeThrough} min={freeThroughNow} required />
          </Field>
        </div>
        <fieldset>
          <legend className="text-sm font-semibold">Packages in the offer</legend>
          <p className={hint}>Only checked packages show on the page and can be free through the date above. Packages hidden from the website can&apos;t be checked.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {choices.map((p) => (
              <label
                key={p.code}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-field-border bg-surface px-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
              >
                <input type="checkbox" name="packages" value={p.code} defaultChecked={values.packages.includes(p.code)} className="size-5 accent-[var(--brand)]" />
                <span className="font-semibold">{p.name}</span>
                {!p.shown && <span className="text-muted">(hidden from the website)</span>}
              </label>
            ))}
          </div>
          {errors.packages && (
            <p className="mt-1">
              <FieldError>{errors.packages}</FieldError>
            </p>
          )}
        </fieldset>
      </fieldset>

      <fieldset className="space-y-3 border-t border-border pt-5">
        <legend className="text-sm font-semibold">The convention</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Convention starts" error={errors.conventionStartsOn}>
            <DateField name="conventionStartsOn" defaultValue={values.conventionStartsOn} required />
          </Field>
          <Field label="Convention ends" error={errors.conventionEndsOn}>
            <DateField name="conventionEndsOn" defaultValue={values.conventionEndsOn} required />
          </Field>
          <Field label="City" error={errors.city}>
            <Input name="city" defaultValue={values.city} maxLength={60} required />
          </Field>
        </div>
        <Field
          label="Booth number (optional)"
          hint="Up to 10 characters. Leave it blank and the booth line is gone from the page. It shows through the convention's last day."
          error={errors.booth}
          className="max-w-md"
        >
          <Input name="booth" defaultValue={values.booth} maxLength={10} />
        </Field>
      </fieldset>

      <fieldset className="space-y-3 border-t border-border pt-5">
        <legend className="text-sm font-semibold">The call</legend>
        <Field
          label="Call link (optional)"
          hint="A booking page, starting with https://. Opens in a new tab. Leave it blank and “Book a 30-minute call” is gone."
          error={errors.callLink}
        >
          <Input name="callLink" type="url" inputMode="url" defaultValue={values.callLink} maxLength={500} />
        </Field>
      </fieldset>

      {values.paymentSetup !== null && (
        <fieldset className="space-y-1 border-t border-border pt-5">
          <legend className="text-sm font-semibold">Payment</legend>
          <input type="hidden" name="paymentSetupShown" value="1" />
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" name="paymentSetup" defaultChecked={values.paymentSetup} className="size-5 accent-[var(--brand)]" />
            Ask for payment setup at first sign-in
          </label>
          <p className={hint}>Nothing is charged before the free period ends, and they can choose “Remind me later.” It shows only while card payment is on.</p>
        </fieldset>
      )}

      <Field label="Note for the change log (optional)" className="border-t border-border pt-5">
        <Input name="note" maxLength={200} />
      </Field>
    </>
  );
}

/** Count a PDF's pages in the browser (pdf.js, already used for map backs). Null if it can't be read. */
async function countPages(file: File): Promise<number | null> {
  try {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const n = doc.numPages;
    await doc.cleanup();
    return n;
  } catch {
    return null;
  }
}

/** The booster club overview: upload straight to private storage, replace, or remove (confirmed). */
export function CampaignPdf({
  campaignKey,
  path,
  current,
}: {
  campaignKey: string;
  path: string;
  current: { name: string; detail: string } | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const upload = async (file: File) => {
    setError(null);
    setBusy("Uploading…");
    const ticket = await prepareCampaignPdf(campaignKey, { contentType: file.type, size: file.size });
    if (ticket.error || !ticket.url || !ticket.path) {
      setBusy(null);
      return setError(ticket.error ?? "We couldn't start the upload. Try again.");
    }
    if (!(await uploadToSignedUrl(ticket.url, file))) {
      setBusy(null);
      return setError("The upload didn't finish. Check the connection and try again.");
    }
    const pages = await countPages(file);
    const saved = await saveCampaignPdf(campaignKey, path, { path: ticket.path, name: file.name.slice(0, 200), pages, bytes: file.size });
    setBusy(null);
    if (saved.error) return setError(saved.error);
    router.refresh();
  };

  const remove = async () => {
    setConfirming(false);
    setBusy("Removing…");
    const saved = await saveCampaignPdf(campaignKey, path, { path: null, name: null, pages: null, bytes: null });
    setBusy(null);
    if (saved.error) return setError(saved.error);
    router.refresh();
  };

  const btn = "inline-flex h-8 items-center rounded-sm border border-border bg-surface px-3 text-sm font-semibold hover:bg-background disabled:opacity-60";
  return (
    <div>
      <p className="text-sm font-semibold">Booster club overview (optional)</p>
      <input
        ref={input}
        type="file"
        accept="application/pdf"
        className="sr-only"
        aria-label="Choose the booster club overview PDF"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void upload(f);
        }}
      />
      {current ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-3 rounded-sm border border-border bg-background px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            <span className="block font-semibold [overflow-wrap:anywhere]">{current.name}</span>
            <span className="block text-muted tabular-nums">{current.detail}</span>
          </span>
          <button type="button" className={btn} disabled={Boolean(busy)} onClick={() => input.current?.click()}>
            Replace
          </button>
          {confirming ? (
            <span className="flex flex-wrap items-center gap-2">
              <span>Remove it from the page?</span>
              <button type="button" className={`${btn} border-danger text-danger`} onClick={() => void remove()}>
                Remove
              </button>
              <button type="button" className={btn} onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </span>
          ) : (
            <button type="button" className="h-8 text-sm font-semibold text-danger underline-offset-4 hover:underline" disabled={Boolean(busy)} onClick={() => setConfirming(true)}>
              Remove
            </button>
          )}
        </div>
      ) : (
        <button type="button" className={`${btn} mt-1.5`} disabled={Boolean(busy)} onClick={() => input.current?.click()}>
          Upload a PDF
        </button>
      )}
      <p className="mt-1 text-sm text-muted" aria-live="polite">
        {busy ?? "PDF only, up to 10 MB. Until a file is uploaded, the download is gone from the page."}
      </p>
      {error && (
        <p role="alert" className="mt-1 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** The booth's QR code: the link with ?source=booth, copy it, and download the picture. */
export function QrBlock({ url, qr, fileName, testCopy = false }: { url: string; qr: string | null; fileName: string; testCopy?: boolean }) {
  const [copied, setCopied] = useState(false);
  const btn = "inline-flex h-8 items-center rounded-sm border border-border bg-surface px-3 text-sm font-semibold hover:bg-background";
  return (
    <div className="space-y-2 text-sm">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {qr && <img src={qr} alt={`QR code for ${url}`} width={160} height={160} className="rounded-sm border border-border bg-white p-1" />}
      <p className="font-mono text-xs [overflow-wrap:anywhere]">{url}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={btn}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "Link copied" : "Copy link"}
        </button>
        {qr && (
          <a href={qr} download={fileName} className={btn}>
            Download QR code
          </a>
        )}
      </div>
      {testCopy && <p className="font-semibold">This is a test copy; download the QR code from the live site.</p>}
      <p className="text-muted">Scans count as booth scans in Site visits.</p>
    </div>
  );
}
