"use client";

import { useState } from "react";
import { ActionForm, ActionFormMessage } from "@/components/action-form";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";

/**
 * "Delete event", with a confirmation that spells out what's lost and
 * asks the host to tick that they understand before the red button works.
 * The question is the shared window's question shape (src/components/setup-drawer.tsx): from the bottom on phones, a
 * box in the middle from 820 px.
 */
export function DeleteEventButton({
  name,
  action,
}: {
  name: string;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const close = () => {
    setOpen(false);
    setSure(false);
  };

  return (
    <>
      <Button type="button" variant="danger" onClick={() => setOpen(true)} className="px-3 text-sm">
        Delete event
      </Button>
      {/* Around the whole window, so the buttons in its foot submit it and show "Deleting…"; its error shows above them. */}
      <ActionForm action={action} className="contents" resetOnSuccess={false} messageInside>
        <SetupDrawer
          open={open}
          shape="center"
          size="lg"
          title={`Delete “${name}”?`}
          onClose={close}
          foot={
            <DrawerFoot stack note={<ActionFormMessage />}>
              {/* The first focus, so Enter straight after it opens never deletes. */}
              <Button type="button" variant="secondary" data-autofocus onClick={close}>
                Keep the event
              </Button>
              <SubmitButton variant="warn" disabled={!sure} pendingText="Deleting…">
                Delete event
              </SubmitButton>
            </DrawerFoot>
          }
        >
          <p className="leading-7">This permanently deletes the event and everything in it. It can&apos;t be undone.</p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-6 text-muted">
            <li>All volunteer sign-ups, shifts, and check-ins</li>
            <li>All registrations (bands, groups, parents, and booths)</li>
            <li>Schedules, announcements, maps, and documents</li>
            <li>Your team&apos;s access to the event, and its public page</li>
          </ul>
          <p className="mt-3 text-sm text-muted">Nobody is emailed. People who signed up or registered won&apos;t be told it was deleted.</p>
          <label className="mt-5 flex items-start gap-3 text-sm font-medium">
            <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[var(--danger)]" />
            I understand that all of this event&apos;s data, including volunteer and registration information, will be lost.
          </label>
        </SetupDrawer>
      </ActionForm>
    </>
  );
}
