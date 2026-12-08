"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { CopyLink } from "@/components/copy-link";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** The secondary look for a row's buttons: 44 px tall, 14 px words (L12). */
export const ROW_BUTTON = "min-h-11 px-3 text-sm";

/**
 * After a row is removed, keep keyboard and screen-reader users in place: focus moves to the
 * heading of the section the row was in (the row itself is gone), not the top of the page.
 */
export function focusSection(from: HTMLElement | null) {
  const heading = from?.closest("section")?.querySelector<HTMLElement>("h2") ?? document.querySelector<HTMLElement>("main h1");
  if (!heading) return;
  heading.tabIndex = -1;
  requestAnimationFrame(() => heading.focus());
}

/** A window opened by a button, closed by Escape, a click outside, or its way-out button. */
export function useWindow() {
  const ref = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState(0);
  return {
    ref,
    key,
    open: () => {
      // A fresh form each time it opens.
      setKey((k) => k + 1);
      ref.current?.showModal();
    },
    close: () => ref.current?.close(),
  };
}

export function Window({
  dialogRef,
  formKey,
  close,
  title,
  children,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  formKey: number;
  close: () => void;
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  // Opening rebuilds the form (a fresh one each time), which drops the focus showModal() gave it: put it on the
  // window's question, so screen readers hear it and keyboards start inside the window.
  useEffect(() => {
    if (formKey && dialogRef.current?.open) heading.current?.focus();
  }, [formKey, dialogRef]);
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={id}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="team-window m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-border p-0 text-left text-foreground shadow-elevated"
    >
      <div key={formKey} className="p-6">
        <h2 id={id} ref={heading} tabIndex={-1} className="text-lg font-semibold leading-7 outline-none [overflow-wrap:anywhere]">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}

/** "Let Marcus know by email": checked to start; the email says who removed them and who to ask. */
export function NotifyBox({ label }: { label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
      <input type="checkbox" name="notify" defaultChecked className="size-4 shrink-0 accent-[var(--brand)]" />
      {label}
    </label>
  );
}

/** What happens, as short bullets in body text. */
export function Points({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm leading-6">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

/** The way out (outlined, naming what you keep), then the action. */
export function WindowButtons({ keep, close, children }: { keep: string; close: () => void; children: ReactNode }) {
  return (
    // On phones: full width, the action on top; wider: one row, the way out first.
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end [&>*]:w-full sm:[&>*]:w-auto">
      <Button type="button" variant="secondary" onClick={close}>
        {keep}
      </Button>
      {children}
    </div>
  );
}

/** Copy link, on every invitation: for sending it yourself when the email didn't arrive. */
export function CopyInviteLink({ url, email }: { url: string; email: string }) {
  return (
    <CopyLink
      url={url}
      label="Copy link"
      ariaLabel={`Copy link for ${email}`}
      className={`inline-flex items-center justify-center rounded-md border border-field-border bg-surface font-semibold hover:border-brand hover:bg-background ${ROW_BUTTON}`}
    />
  );
}

/**
 * Right after removing someone: what was removed and one Undo, until the time runs out (shown in
 * the viewer's own clock time, then the note goes away). A fresh note takes focus so keyboard and
 * screen-reader users find it (design review 2026-11-07).
 */
export function UndoNote({
  until,
  minutes,
  action,
  name,
  children,
}: {
  until: string;
  /** How long Undo lasts: a note with nearly all of it left was just made. */
  minutes: number;
  action: Action;
  name: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const end = new Date(until).getTime();
    // Clock time only after hydrating (the server's time zone isn't the viewer's).
    const first = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    // When time's up: keep keyboard users on the page, and redraw it so rows offer Invite again.
    const done = setTimeout(() => {
      if (ref.current?.contains(document.activeElement)) {
        const heading = document.querySelector<HTMLElement>("main h1");
        if (heading) {
          heading.tabIndex = -1;
          heading.focus();
        }
      }
      setNow(end);
      router.refresh();
    }, Math.max(0, end - Date.now()));
    // After the window closes and the page updates (which moves focus to the section heading).
    const fresh = end - Date.now() > (minutes * 60 - 30) * 1000;
    const focus = fresh ? setTimeout(() => ref.current?.focus(), 150) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      clearTimeout(done);
      clearTimeout(focus);
    };
  }, [until, minutes, router]);
  if (now !== null && now >= new Date(until).getTime()) return null;
  const time = now === null ? null : new Date(until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  // The last minute says so (announced once, politely), so a glance back isn't a surprise.
  const lastMinute = now !== null && new Date(until).getTime() - now <= 60_000;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      // Focus moves here after a removal, which reads it out; a live region as well would read it twice.
      role="group"
      aria-label={`Just removed ${name}`}
      className="flex flex-col gap-3 rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 focus:outline-2 focus:outline-offset-2 focus:outline-[var(--focus)] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="text-sm leading-6">
        {children}
        <p className={lastMinute ? "font-semibold" : "text-muted"} aria-live="polite">
          {lastMinute ? "Undo ends in under a minute." : time ? `You can undo this until ${time}.` : "You can undo this for a few minutes."}
        </p>
      </div>
      <ActionForm action={action} resetOnSuccess={false} className="contents">
        <SubmitButton variant="secondary" pendingText="Undoing…" className={`${ROW_BUTTON} shrink-0`} aria-label={`Undo: put ${name} back`}>
          Undo
        </SubmitButton>
      </ActionForm>
    </div>
  );
}
