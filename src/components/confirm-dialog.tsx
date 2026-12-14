"use client";

import { useState, useSyncExternalStore } from "react";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { Button, Field, Input } from "@/components/ui";
import type { Share } from "@/lib/action-state";

// Our own windows in place of the browser's confirm(), prompt() and "copy
// this" boxes, which look different in every browser and can't be styled.
// Call confirmDialog() (or askDialog() / copyDialog()) from anywhere in the
// browser; the one <DialogHost /> in the root layout shows it.

export type ConfirmOptions = {
  /** The question, as a short heading ("Delete this banner?"). */
  title: string;
  /** What happens, in a sentence or two. */
  message?: string;
  /** What happens, as a short list (after the message, if there is one). */
  bullets?: string[];
  /** The action button's words ("Delete banner"). */
  confirmLabel?: string;
  /** The way out ("Keep it"). */
  cancelLabel?: string;
  /** Red action button, for deleting and other things that can't be undone. */
  danger?: boolean;
  /**
   * The way out is the safe choice and the main button ("Check names first"), the action a plain one beside it
   * ("Download anyway"); stacked full width on a phone, the main one on top.
   */
  cancelIsMain?: boolean;
};

type AskField = { name: string; label: string; defaultValue?: string; placeholder?: string; type?: "text" | "url" };

type Request = { id: number } & (
  | ({ kind: "confirm"; resolve: (ok: boolean) => void } & ConfirmOptions)
  | { kind: "ask"; title: string; fields: AskField[]; confirmLabel?: string; resolve: (values: Record<string, string> | null) => void }
  | { kind: "copy"; title: string; text: string; resolve: () => void }
  | ({ kind: "share"; resolve: () => void } & Share)
);
type NewRequest = Request extends infer R ? (R extends Request ? Omit<R, "id"> : never) : never;

let current: Request | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const show = (r: NewRequest | null) => {
  current = r ? ({ ...r, id: nextId++ } as Request) : null;
  listeners.forEach((fn) => fn());
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/**
 * Splits an old one-line confirm ("Cancel the meeting? We'll email them.")
 * into the question (the title) and what happens (the message).
 */
export function confirmFromText(text: string, extra?: Partial<ConfirmOptions>): ConfirmOptions {
  const m = /^([^?]+\?)\s+([\s\S]+)$/.exec(text.trim());
  const danger = /\b(delete|remove|can't be undone|cannot be undone|permanently|cancel|discard|close the account|suspend|close [a-z ]*(registration|sign-up))\b/i.test(text);
  return { title: m ? m[1] : text.trim(), message: m ? m[2] : undefined, danger, ...extra };
}

/** Ask before doing something. Resolves true when they press the action button. */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => show({ kind: "confirm", ...options, resolve }));
}

/** Ask for a value or two (a link and its text). Resolves null when they back out. */
export function askDialog(title: string, fields: AskField[], confirmLabel?: string): Promise<Record<string, string> | null> {
  return new Promise((resolve) => show({ kind: "ask", title, fields, confirmLabel, resolve }));
}

/** When copying to the clipboard isn't allowed: show the text, ready to select and copy. */
export function copyDialog(title: string, text: string): Promise<void> {
  return new Promise((resolve) => show({ kind: "copy", title, text, resolve }));
}

/** Something just went public: its link, ready to copy, open, or share as a QR code. */
export function shareDialog(share: Share): Promise<void> {
  return new Promise((resolve) => show({ kind: "share", ...share, resolve }));
}

/**
 * Close the window, then answer. Closing takes the window's Back entry off the history (history.back()); a page that
 * goes somewhere right after "yes" would have that step back land after its navigation and undo it (M7,
 * src/components/job-bar.tsx). So the answer waits for the step back (at most 400 ms).
 */
function answer(resolve: () => void) {
  const drawerEntry = Boolean((history.state as { setupDrawer?: string } | null)?.setupDrawer);
  show(null);
  if (!drawerEntry) return resolve();
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    window.removeEventListener("popstate", once);
    resolve();
  };
  window.addEventListener("popstate", once);
  setTimeout(once, 400);
}

/**
 * Shows the window asked for, once per page (in the root layout): the shared window's question shape, from the bottom
 * on phones and a small box in the middle from 820 px (src/components/setup-drawer.tsx).
 */
export function DialogHost() {
  const request = useSyncExternalStore(subscribe, () => current, () => null);
  // The last request stays drawn while the window closes, so its words don't vanish first.
  const [shown, setShown] = useState<Request | null>(null);
  if (request && request !== shown) setShown(request);

  // Every way out (Escape, the phone's Back, a tap outside, the back-out button) answers "no".
  const close = () => {
    const r = current;
    if (!r) return;
    answer(() => (r.kind === "confirm" ? r.resolve(false) : r.kind === "ask" ? r.resolve(null) : r.resolve()));
  };

  const r = shown;
  return (
    <SetupDrawer
      open={Boolean(request)}
      shape="center"
      size={r?.kind === "share" ? "lg" : "md"}
      title={r?.title ?? ""}
      onClose={close}
      foot={r ? <DialogFoot key={r.id} request={r} close={close} /> : null}
    >
      {r && <DialogBody key={r.id} request={r} />}
    </SetupDrawer>
  );
}

const FORM_ID = "app-dialog-form";

function DialogBody({ request: r }: { request: Request }) {
  return (
    <form
      id={FORM_ID}
      method="dialog"
      className="pb-1 text-sm leading-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (current?.id !== r.id) return;
        const values = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v)]));
        answer(() => (r.kind === "confirm" ? r.resolve(true) : r.kind === "ask" ? r.resolve(values) : r.resolve()));
      }}
    >
      {r.kind === "confirm" && r.message && <p className="text-muted">{r.message}</p>}
      {r.kind === "confirm" && r.bullets?.length ? (
        <ul className={`list-disc space-y-1 pl-5 ${r.message ? "mt-3" : ""}`}>
          {r.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      ) : null}
      {r.kind === "ask" && (
        <div className="space-y-3">
          {r.fields.map((f, i) => (
            <Field key={f.name} label={f.label}>
              <Input name={f.name} type={f.type ?? "text"} defaultValue={f.defaultValue} placeholder={f.placeholder} data-autofocus={i === 0 ? true : undefined} required />
            </Field>
          ))}
        </div>
      )}
      {r.kind === "share" && (
        <div className="space-y-4">
          {r.note && <p className="text-muted">{r.note}</p>}
          <input
            readOnly
            value={r.url}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Link to share"
            className="min-h-11 w-full rounded-sm border border-field-border bg-background px-3 text-sm"
          />
          {r.qr && (
            <div className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- a data URL made on the server */}
              <img src={r.qr} alt="QR code for the link" width={96} height={96} className="shrink-0 rounded-md border border-border bg-white p-1" />
              <p className="text-muted">
                For flyers, slides, and signs.{" "}
                <a href={r.qr} download={r.qrName ?? "qr-code.png"} className="font-medium text-brand underline-offset-4 hover:underline">
                  Download QR code
                </a>
              </p>
            </div>
          )}
        </div>
      )}
      {r.kind === "copy" && (
        <textarea
          readOnly
          value={r.text}
          rows={Math.min(6, Math.max(2, Math.ceil(r.text.length / 45)))}
          onFocus={(e) => e.currentTarget.select()}
          data-autofocus
          aria-label={r.title}
          className="w-full rounded-sm border border-field-border bg-background px-3 py-2 text-sm"
        />
      )}
    </form>
  );
}

/**
 * One foot for every window: the quiet way out first in the page's order (and, for a confirm, the first focus, so
 * Enter straight after it opens never takes the action, a red Delete included), then the action. Phones: full width
 * and stacked, the action on top nearest the thumb.
 */
function DialogFoot({ request: r, close }: { request: Request; close: () => void }) {
  const [copied, setCopied] = useState(false);
  if (r.kind === "share")
    return (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <a
          href={r.url}
          target="_blank"
          rel="noreferrer"
          className="mr-auto inline-flex min-h-11 items-center rounded-md px-1 text-sm font-semibold text-muted hover:text-foreground"
        >
          Open page ↗
        </a>
        <Button
          type="button"
          variant="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(r.url);
              setCopied(true);
            } catch {
              // Blocked: the link above is ready to select and copy by hand.
            }
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </Button>
        <Button type="submit" form={FORM_ID}>
          Done
        </Button>
      </div>
    );
  if (r.kind === "copy")
    return (
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(r.text);
              setCopied(true);
            } catch {
              // Still blocked: the text is selected, ready to copy by hand.
            }
          }}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
        <Button type="submit" form={FORM_ID}>
          Done
        </Button>
      </div>
    );
  return (
    <DrawerFoot stack>
      {r.kind === "confirm" && r.cancelIsMain ? (
        <>
          <Button type="submit" form={FORM_ID} variant="secondary">
            {r.confirmLabel || "Continue"}
          </Button>
          <Button type="button" data-autofocus onClick={close}>
            {r.cancelLabel || "Never mind"}
          </Button>
        </>
      ) : (
        <>
          <Button type="button" variant="secondary" data-autofocus={r.kind === "confirm" ? true : undefined} onClick={close}>
            {(r.kind === "confirm" && r.cancelLabel) || "Never mind"}
          </Button>
          <Button type="submit" form={FORM_ID} variant={r.kind === "confirm" && r.danger ? "warn" : undefined}>
            {r.confirmLabel || (r.kind === "ask" ? "Add" : "Continue")}
          </Button>
        </>
      )}
    </DrawerFoot>
  );
}
