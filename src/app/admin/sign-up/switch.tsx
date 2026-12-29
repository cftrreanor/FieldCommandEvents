"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { FormMessage } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { setSelfSignUp } from "./actions";

export function SignUpSwitch({ on }: { on: boolean }) {
  const [state, action] = useActionState<ActionState>(() => setSelfSignUp(!on), {});
  return (
    <form action={action} className="mt-3 space-y-2">
      <SubmitButton variant={on ? "secondary" : "primary"} className="w-full" pendingText="Saving…">
        {on ? "Turn off self sign-up" : "Turn on self sign-up"}
      </SubmitButton>
      {state.error && <FormMessage error={state.error} />}
    </form>
  );
}
