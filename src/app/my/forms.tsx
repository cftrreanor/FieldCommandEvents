"use client";

import { ActionForm } from "@/components/action-form";
import { BotCheck } from "@/components/bot-check";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, Select } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { emailMyLink, forgetThisDevice } from "./actions";

/** `whose`: the first name of someone this person signed up ("Maya"), for a shift that isn't their own. */
export function CancelShiftButton({ action, label, whose }: { action: () => Promise<ActionState>; label: string; whose?: string }) {
  return (
    <ActionForm
      action={action}
      confirmMessage={whose ? `Cancel ${whose}'s ${label} shift? The spot will open up for someone else.` : `Cancel your ${label} shift? Your spot will open up for someone else.`}
    >
      {/* Quieter than "Switch to another time" in both themes: lighter words, underlined, never a filled button. Dark mode
          has no grey text (muted is white there), so it takes the link color at a normal weight instead of white. */}
      <SubmitButton variant="ghost" pendingText="Canceling…" className="min-h-11 px-0 text-sm font-normal underline underline-offset-4 dark:text-brand">
        Cancel this shift
      </SubmitButton>
    </ActionForm>
  );
}

export function CancelItemButton({ action, label }: { action: () => Promise<ActionState>; label: string }) {
  return (
    <ActionForm action={action} confirmMessage={`Cancel bringing ${label}? Someone else can sign up for it.`}>
      <SubmitButton variant="ghost" pendingText="Canceling…" className="min-h-9 px-2 text-sm">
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
      <SubmitButton variant="ghost" pendingText="Forgetting…" className="min-h-9 px-2 text-sm">
        Forget this device
      </SubmitButton>
    </ActionForm>
  );
}

/** "Switch to another time": the open shifts this person can take instead, and a Switch button. */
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
  return (
    <details className={`group ${className}`} open={startOpen}>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand underline-offset-4 hover:underline">
        Switch to another time
      </summary>
      <ActionForm action={action} className="mt-2 flex flex-wrap items-end gap-2" resetOnSuccess={false}>
        <Field label="Switch to" className="min-w-0 flex-1">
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
        <SubmitButton pendingText="Switching…">Switch</SubmitButton>
      </ActionForm>
    </details>
  );
}
