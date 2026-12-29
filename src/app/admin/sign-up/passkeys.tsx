"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { FormMessage } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { setPasskeys } from "./actions";

export function PasskeySwitch({ on }: { on: boolean }) {
  const [state, action] = useActionState<ActionState>(() => setPasskeys(!on), {});
  return (
    <form action={action} className="mt-3 space-y-2">
      <SubmitButton variant={on ? "secondary" : "primary"} className="w-full" pendingText="Checking…">
        {on ? "Turn off passkeys" : "Turn on passkeys"}
      </SubmitButton>
      {state.error && <FormMessage error={state.error} />}
    </form>
  );
}
