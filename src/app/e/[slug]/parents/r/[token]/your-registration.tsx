"use client";

import { useEffect, useRef, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Button, Card } from "@/components/ui";
import { cancelParents, updateParents, type ParentState } from "../../actions";
import { ParentsForm, type ParentTrust } from "../../parents-form";
import { ChildList, Coming, EventWhen, IdNote, type VisitEvent } from "../../parts";

const LINK = "inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4";

/**
 * A family's own page, from the link in their email: what they registered, the calendar, and Change or Cancel.
 * Changing opens the same form in place of the details, with its bar pinned only while it's open.
 */
export function YourRegistration({
  slug,
  token,
  event,
  trust,
  values,
  adults,
  checkedIn,
  canChange,
  googleCalendar,
  grades,
}: {
  slug: string;
  token: string;
  event: VisitEvent;
  trust: ParentTrust;
  values: NonNullable<ParentState["values"]>;
  /** Everyone coming, the registering adult first. */
  adults: string[];
  checkedIn: boolean;
  canChange: boolean;
  googleCalendar: string | null;
  grades: readonly string[];
}) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<ParentState["confirmed"] | null>(null);
  // Opening or closing the form starts back at the top, with the focus on what's there now.
  const top = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) top.current?.focus();
  }, [editing]);
  const show = (form: boolean) => {
    moved.current = true;
    setEditing(form);
  };

  if (editing) {
    return (
      <div className="space-y-3">
        <div>
          <button type="button" onClick={() => show(false)} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground">
            ← Back without saving
          </button>
          <h1 ref={top} tabIndex={-1} className="scroll-mt-16 text-3xl font-medium leading-tight tracking-tight outline-none">
            Change my registration
          </h1>
        </div>
        <ParentsForm
          action={async (prev, formData) => {
            const result = await updateParents(token, prev, formData);
            if (result.confirmed) {
              setSaved(result.confirmed);
              show(false);
            }
            return result;
          }}
          trust={trust}
          event={event}
          grades={grades}
          initial={values}
          maxWidth="max-w-md"
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-semibold text-success">✓ {checkedIn ? "Checked in" : "You're registered"}</p>
        <h1 ref={top} tabIndex={-1} className="mt-1 scroll-mt-16 text-3xl font-medium leading-tight tracking-tight outline-none">
          {event.name}
        </h1>
        <EventWhen event={event} className="mt-2" />
      </div>
      {saved && (
        <Card role="status" className="space-y-1 border-success/30 !bg-success-soft">
          <p className="font-semibold">Changes saved</p>
          <p className="text-sm">
            {saved.emailSent ? (
              <>
                We emailed an updated calendar invite to <span className="[overflow-wrap:anywhere]">{saved.email}</span>.
              </>
            ) : (
              "We couldn't send the email, but your changes are in."
            )}
          </p>
        </Card>
      )}
      <IdNote />
      <Card className="space-y-3">
        {/* What was just saved shows at once, before the page's own copy catches up. */}
        <Coming adults={saved?.adults ?? adults} />
        <ChildList list={saved?.children ?? values.children} />
        <div>
          <h2 className="text-sm font-semibold">Email</h2>
          <p className="[overflow-wrap:anywhere]">{values.email}</p>
        </div>
        {canChange ? (
          <Button type="button" className="w-full" onClick={() => show(true)}>
            Change my registration
          </Button>
        ) : (
          <p className="text-sm text-muted">Registration is closed, so changes can&apos;t be made online. Contact the school.</p>
        )}
      </Card>
      {googleCalendar && !checkedIn && (
        <Card>
          <h2 className="font-semibold">Add to your calendar</h2>
          <p className="flex flex-wrap gap-x-4 text-sm">
            <a href={googleCalendar} target="_blank" rel="noreferrer" className={LINK}>
              Google
            </a>
            <a href={`/e/${slug}/parents/r/${token}/calendar`} className={LINK}>
              Apple or Outlook
            </a>
          </p>
        </Card>
      )}
      {!checkedIn && (
        <ActionForm action={cancelParents.bind(null, token)} confirmMessage="Cancel this registration?" className="text-center">
          <SubmitButton variant="quiet-danger" pendingText="Canceling…" className="underline underline-offset-4">
            Cancel my registration
          </SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}
