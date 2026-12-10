"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useActionState, useEffect, useRef, useState, startTransition, type ReactNode } from "react";
import { confirmDialog, confirmFromText, shareDialog } from "@/components/confirm-dialog";
import type { ActionState } from "@/lib/action-state";
import { toast } from "./toaster";
import { FormMessage } from "./ui";
import { enterMoves } from "@/components/enter-moves";

/** Lets <SubmitButton> know a manually-submitted ActionForm is saving. */
export const ActionPendingContext = createContext(false);

const FieldErrorsContext = createContext<Record<string, string>>({});

/** The surrounding ActionForm's message, for a form that places it itself (`messageInside`). */
const FormMessageContext = createContext<{ error?: string | null; link?: { href: string; label: string } }>({});

/** Where a `messageInside` ActionForm shows its error: today's message box, placed wherever this sits in the form. */
export function ActionFormMessage({ className }: { className?: string }) {
  const { error, link } = use(FormMessageContext);
  if (!error) return null;
  return (
    <div className={className}>
      <FormMessage error={error} link={link} />
    </div>
  );
}

/** The current per-field errors of the surrounding ActionForm, keyed by input name. */
export function useFieldErrors() {
  return use(FieldErrorsContext);
}

/**
 * A form wired to a Server Action that returns ActionState. Shows the error or
 * success message, keeps what the user typed when there's an error, and
 * clears the form after a success. `validate` checks answers in the browser
 * first, so simple slips don't need a trip to the server. After an error, the
 * first field with a problem (or else the message) is scrolled to and focused.
 */
export function ActionForm({
  action,
  children,
  className,
  confirmMessage,
  confirmLabel,
  cancelLabel,
  resetOnSuccess = true,
  onSuccess,
  validate,
  noValidate,
  onEdit,
  quiet = false,
  noToast = false,
  onError,
  id,
  enterNext = false,
  messageInside = false,
  renderLink,
}: {
  /** Lets a button outside the form (form={id}) submit it. */
  id?: string;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
  /** Ask first, in our confirm window: "The question? What happens." */
  confirmMessage?: string;
  /** The confirm window's action button ("Delete sign-up"); "Continue" if not given. */
  confirmLabel?: string;
  /** The confirm window's back-out button (default "Never mind"). */
  cancelLabel?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
  validate?: (data: FormData) => ActionState | null;
  /** Skip the browser's own one-at-a-time pop-ups, when `validate` shows every problem itself. */
  noValidate?: boolean;
  /** Called as the user types or picks anything (after a reset too), with the form. */
  onEdit?: (form: HTMLFormElement) => void;
  /** Saves itself as people type: something else shows its errors, and the cursor never jumps to them. */
  quiet?: boolean;
  /** Don't toast the success message (the form shows its own saved status). */
  noToast?: boolean;
  /** Called with each error the server sends back (for a form that shows them somewhere of its own). */
  onError?: (error: string) => void;
  /** A full step page: the keyboard's Enter moves through the boxes and the last closes the keyboard, never saving or
   * leaving the page (keyboard spec, rule 4e). */
  enterNext?: boolean;
  /** The form places its own message with <ActionFormMessage /> (a bottom sheet shows it above its buttons), instead
   * of at the form's top. Off by default. */
  messageInside?: boolean;
  /** Draws the error's way to fix it (ActionState.link) as the form wants it, in place of the plain link. */
  renderLink?: (link: { href: string; label: string }) => ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  // A problem found in the browser, shown instead of the last server answer.
  const [checked, setChecked] = useState<ActionState | null>(null);
  const shown = checked ?? state;
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const onEditRef = useRef(onEdit);
  useEffect(() => {
    onEditRef.current = onEdit;
  });

  useEffect(() => {
    // For whoever's waiting on this save (the guided setup's Skip for now).
    if (state.ok || state.error) ref.current?.dispatchEvent(new Event(state.ok ? "form-saved" : "form-failed", { bubbles: true }));
    if (state.error) onError?.(state.error);
    if (state.ok) {
      if (resetOnSuccess) ref.current?.reset();
      // Something went public: show its link to share, not just a toast.
      if (state.share) shareDialog(state.share);
      // Self-saving setup steps report in their own status bar, so no toast as well.
      else if (state.message && !noToast) toast(state.message);
      onSuccess?.();
      if (resetOnSuccess && ref.current) onEditRef.current?.(ref.current);
      // A server redirect would jump to the top of the page; this stays put.
      if (state.goTo) router.push(state.goTo, { scroll: false });
    }
    // Only when a new answer comes back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  useEffect(() => {
    const form = ref.current;
    if (!shown.error || !form || quiet) return;
    const bad = new Set(Object.keys(shown.fieldErrors ?? {}));
    const field = [...form.elements].find(
      (el): el is HTMLElement => el instanceof HTMLElement && el.tabIndex >= 0 && bad.has(el.getAttribute("name") ?? ""),
    );
    const target = field ?? form.querySelector<HTMLElement>("[data-form-message]");
    target?.scrollIntoView({ block: field ? "center" : "nearest" });
    target?.focus({ preventScroll: true });
  }, [shown, quiet]);

  return (
    <form
      ref={ref}
      id={id}
      className={className}
      noValidate={noValidate}
      action={formAction}
      {...(enterNext ? enterMoves() : {})}
      onInput={onEdit ? (e) => onEdit(e.currentTarget) : undefined}
      onChange={onEdit ? (e) => onEdit(e.currentTarget) : undefined}
      onSubmit={async (e) => {
        // Submit manually so React doesn't wipe the inputs when we show an error.
        e.preventDefault();
        // With the button pressed, so a form with two buttons (name="intent") knows which.
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        const problem = validate?.(data);
        setChecked(problem ?? null);
        const form = e.currentTarget;
        const failed = () => void form.dispatchEvent(new Event("form-failed", { bubbles: true }));
        if (problem) {
          // Quiet forms (self-saving steps) show problems in their own status line, not above the form.
          if (problem.error) onError?.(problem.error);
          return failed();
        }
        if (confirmMessage && !(await confirmDialog(confirmFromText(confirmMessage, { ...(confirmLabel ? { confirmLabel } : {}), ...(cancelLabel ? { cancelLabel } : {}) })))) return failed();
        startTransition(() => formAction(data));
      }}
    >
      <ActionPendingContext value={pending}>
        {/* Success shows as a toast (top right); errors stay with the form. */}
        {!quiet && !messageInside && <FormMessage error={shown.error} link={shown.link} renderLink={renderLink} />}
        <FormMessageContext value={messageInside && !quiet ? { error: shown.error, link: shown.link } : {}}>
          <FieldErrorsContext value={shown.fieldErrors ?? {}}>{children}</FieldErrorsContext>
        </FormMessageContext>
      </ActionPendingContext>
    </form>
  );
}
