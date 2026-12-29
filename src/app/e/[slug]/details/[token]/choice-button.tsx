"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { FormMessage } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { setDetailsChoice } from "./actions";

/** The page's one button: nothing changes until it's tapped. */
export function ChoiceButton({ slug, token, forget, label }: { slug: string; token: string; forget: boolean; label: string }) {
  const [state, action] = useActionState<ActionState, FormData>(() => setDetailsChoice(slug, token, forget), {});
  return (
    <form action={action} className="mt-6 space-y-3">
      <FormMessage error={state.error} />
      <SubmitButton className="w-full sm:w-auto" pendingText="Saving…">
        {label}
      </SubmitButton>
    </form>
  );
}
