"use client";

import { useEffect, useRef, useState } from "react";
import { BandForm, type MealOffer } from "@/components/band-form";
import type { ActionState } from "@/lib/action-state";
import { ConfirmCode } from "./confirm-code";
import { startGuestRegistration, type GuestState } from "./guest-actions";

/**
 * Registering without signing in first: fill in the form, then confirm with
 * the code we email the head director. The form stays (hidden) while they
 * confirm, so "Fix the email address" brings every answer back.
 */
export function GuestRegister({
  eventId,
  classifications,
  chaperoneLimit,
  kind,
  meals = null,
  trust,
}: {
  /** The trust words and "Don't keep my details" box (src/components/band-form.tsx). */
  trust: { organizer: string; lastDay: string; slug: string };
  eventId: string;
  classifications: string[];
  chaperoneLimit: number;
  kind: "band" | "group";
  /** The host provides meals: the form asks how many. */
  meals?: MealOffer | null;
}) {
  const [pending, setPending] = useState<GuestState["pending"] | null>(null);
  const formWrap = useRef<HTMLDivElement>(null);
  const codeWrap = useRef<HTMLDivElement>(null);
  // Bring the code box into view (the form above it is now hidden).
  useEffect(() => {
    if (pending)
      codeWrap.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [pending]);

  async function submit(
    prev: ActionState,
    formData: FormData,
  ): Promise<ActionState> {
    const result = await startGuestRegistration(eventId, prev, formData);
    if (result.pending) setPending(result.pending);
    return result;
  }

  return (
    <>
      {pending && (
        <div ref={codeWrap} className="scroll-mt-4">
          <ConfirmCode
            pendingId={pending.id}
            email={pending.email}
            bandName={pending.bandName}
            onFixEmail={() => {
              setPending(null);
              requestAnimationFrame(() => {
                const box = formWrap.current?.querySelector<HTMLInputElement>(
                  'input[name="headDirectorEmail"]',
                );
                box?.scrollIntoView({ block: "center" });
                box?.focus();
              });
            }}
          />
        </div>
      )}
      <div ref={formWrap} hidden={Boolean(pending)}>
        <BandForm
          action={submit}
          classifications={classifications}
          chaperoneLimit={chaperoneLimit}
          submitLabel={`Register ${kind}`}
          kind={kind}
          meals={meals}
          trust={{ ...trust, guest: true }}
        />
      </div>
    </>
  );
}
