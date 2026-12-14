"use client";

import { useState } from "react";
import { ActionForm, ActionFormMessage } from "@/components/action-form";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";

/**
 * "Withdraw this band", with a confirmation that says what happens and asks
 * the director to tick that they understand before the red button works.
 * The question is the shared window's question shape (src/components/setup-drawer.tsx): from the bottom on phones, a
 * box in the middle from 820 px.
 */
export function WithdrawBandButton({
  bandName,
  eventName,
  removes,
  one,
  action,
  label,
  outline = false,
}: {
  bandName: string;
  eventName: string;
  /** Registration is open and times aren't posted: the registration is removed (otherwise it's marked withdrawn). */
  removes: boolean;
  /** "band" or "group". */
  one: string;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  /** The button's words (default "Withdraw this [band]"). */
  label?: string;
  /** A red outline button (festivals: the one look for Remove, Withdraw, Turn off, and Delete). */
  outline?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const close = () => {
    setOpen(false);
    setSure(false);
  };

  return (
    <>
      <Button
        type="button"
        variant={outline ? "danger" : "quiet-danger"}
        onClick={() => setOpen(true)}
        className={outline ? "text-sm" : "min-h-11 px-0 text-sm"}
      >
        {label ?? `Withdraw this ${one}`}
      </Button>
      {/* Around the whole window, so the buttons in its foot submit it and show "Withdrawing…"; its error shows above them. */}
      <ActionForm action={action} className="contents" resetOnSuccess={false} messageInside>
        <SetupDrawer
          open={open}
          shape="center"
          size="lg"
          title={`Withdraw ${bandName}?`}
          onClose={close}
          foot={
            <DrawerFoot stack note={<ActionFormMessage />}>
              {/* The first focus, so Enter straight after it opens never withdraws. */}
              <Button type="button" variant="secondary" data-autofocus onClick={close}>
                Stay registered
              </Button>
              <SubmitButton variant="warn" disabled={!sure} pendingText="Withdrawing…">
                Withdraw {one}
              </SubmitButton>
            </DrawerFoot>
          }
        >
          <p className="leading-7">
            {bandName} won&apos;t take part in {eventName}.
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-6 text-muted">
            {removes ? (
              <>
                <li>Your registration is removed.</li>
                <li>To take part after all, register again while registration is open.</li>
              </>
            ) : (
              <>
                <li>{one === "group" ? "Your group is marked withdrawn on the organizer's list." : "Your band is marked withdrawn on the schedule."}</li>
                <li>Only the organizer can undo this.</li>
              </>
            )}
            <li>The organizer is emailed right away.</li>
          </ul>
          <label className="mt-5 flex items-start gap-3 text-sm font-medium">
            <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[var(--danger)]" />
            I understand that {bandName} is withdrawing from {eventName}.
          </label>
        </SetupDrawer>
      </ActionForm>
    </>
  );
}
