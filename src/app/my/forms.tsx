"use client";

import { ActionForm } from "@/components/action-form";
import { BotCheck } from "@/components/bot-check";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, Select } from "@/components/ui";
import { useRef } from "react";
import type { ActionState } from "@/lib/action-state";
import { emailMyLink, forgetThisDevice } from "./actions";

// Quieter than Switch in both themes: underlined words, never a filled button (screens 50-58).
const QUIET_DANGER = "min-h-11 px-0 text-sm font-medium text-danger underline underline-offset-4 hover:bg-transparent";

/**
 * `whose`: the first name of someone this person signed up ("Maya"), for a shift that isn't their own. `when`: "4:00 – 5:30 PM on
 * Sat, Feb 6", so the question says which shift. The buttons say what they do: "Cancel shift" and "Keep my shift".
 */
export function CancelShiftButton({ action, label, whose, when }: { action: () => Promise<ActionState>; label: string; whose?: string; when?: string }) {
  const at = when ? `${when}. ` : "";
  return (
    <ActionForm
      action={action}
      confirmMessage={
        whose
          ? `Cancel ${whose}'s ${label} shift? ${at}The spot will open up for someone else.`
          : `Cancel your ${label} shift? ${at}Your spot will open up for someone else.`
      }
      confirmLabel="Cancel shift"
      cancelLabel="Keep my shift"
    >
      <SubmitButton variant="ghost" pendingText="Canceling…" aria-label={`Cancel ${whose ? `${whose}'s` : "your"} ${label} shift`} className={QUIET_DANGER}>
        Cancel this shift
      </SubmitButton>
    </ActionForm>
  );
}

export function CancelItemButton({ action, label }: { action: () => Promise<ActionState>; label: string }) {
  return (
    <ActionForm
      action={action}
      confirmMessage={`Cancel bringing ${label}? Someone else can sign up for it.`}
      confirmLabel="Cancel item"
      cancelLabel="Keep bringing it"
      className="shrink-0"
    >
      <SubmitButton variant="ghost" pendingText="Canceling…" aria-label={`Cancel bringing ${label}`} className={`${QUIET_DANGER} px-2`}>
        Cancel
      </SubmitButton>
    </ActionForm>
  );
}

export function EmailMyLinkForm({ email }: { email?: string }) {
  return (
    <ActionForm action={emailMyLink} className="space-y-4" resetOnSuccess={false}>
      <Field label="The email you signed up with">
        <Input name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={email} />
      </Field>
      <BotCheck />
      <SubmitButton pendingText="Sending…">Email me my link</SubmitButton>
    </ActionForm>
  );
}

export function ForgetDeviceButton() {
  return (
    <ActionForm
      action={forgetThisDevice}
      confirmMessage="Forget this device? You'll need the link in your email to see your sign-ups here again."
    >
      <SubmitButton variant="ghost" pendingText="Forgetting…" className="min-h-11 px-2 text-sm font-medium underline underline-offset-4">
        Forget this device
      </SubmitButton>
    </ActionForm>
  );
}

/** "Switch to another time": the open shifts this person can take instead, a full-width Switch, and "Keep this time" to close it. */
export function SwitchShiftForm({
  action,
  options,
  open: startOpen = false,
  className = "",
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  options: { id: string; label: string }[];
  /** Open already (they came from "Change my sign-up" in their email). */
  open?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDetailsElement>(null);
  return (
    <details ref={box} className={`group ${className}`} open={startOpen}>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand underline underline-offset-4 group-open:no-underline group-open:text-foreground dark:text-foreground">
        Switch to another time
      </summary>
      <ActionForm action={action} className="space-y-3 pb-2" resetOnSuccess={false}>
        <Field label="Switch to">
          <Select name="shiftId" required defaultValue="">
            <option value="" disabled>
              Pick a shift
            </option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <SubmitButton pendingText="Switching…" className="w-full">
          Switch
        </SubmitButton>
        <p className="text-center">
          <button
            type="button"
            onClick={() => box.current?.removeAttribute("open")}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground"
          >
            Keep this time
          </button>
        </p>
      </ActionForm>
    </details>
  );
}
