"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { digestOffConfirm, DigestChoices } from "@/components/digest-choices";
import { SubmitButton } from "@/components/submit-button";
import { Card } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import type { DigestPrefs } from "@/lib/notify-kinds";

/**
 * Volunteer Setup → Your daily volunteer summary: what your own summary
 * includes. Saving with nothing checked asks first (only you see it).
 */
export function DigestCard({
  action,
  prefs,
  receiving,
  hostsLink,
  vol = false,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  prefs: DigestPrefs;
  /** The hosts picked you for "Volunteer sign-ups" in Email settings. */
  receiving: boolean;
  /** For hosts: where to choose who gets it. */
  hostsLink?: string;
  /** A volunteer event: the new tab name and words. Other kinds keep main's (owner row 46). */
  vol?: boolean;
}) {
  const [value, setValue] = useState(prefs);
  const off = !Object.values(value).some(Boolean);
  return (
    <Card>
      <h3 className="text-lg font-semibold">Your daily volunteer summary</h3>
      {receiving ? (
        <>
          <p className="mt-1 text-sm text-muted">One email a day, on days with changes. Choose what it includes; you can change this anytime.</p>
          <ActionForm
            action={action}
            resetOnSuccess={false}
            className="mt-2 space-y-3"
            confirmMessage={off ? digestOffConfirm(vol) : undefined}
            confirmLabel={off ? "Turn it off" : undefined}
          >
            <DigestChoices name="digest" value={value} onChange={setValue} />
            <SubmitButton pendingText="Saving…">Save</SubmitButton>
          </ActionForm>
        </>
      ) : (
        <p className="mt-1 text-sm text-muted">
          You don&apos;t get the daily summary of new sign-ups, changes, and cancellations for this event.{" "}
          {hostsLink ? (
            <a href={hostsLink} className="font-medium text-brand underline-offset-4 hover:underline">
              Choose who gets it in {vol ? "Emails and reminders" : "Email settings"}
            </a>
          ) : (
            `Ask a host to add you in Event settings, under ${vol ? "Emails and reminders" : "Email settings"}.`
          )}
        </p>
      )}
    </Card>
  );
}
