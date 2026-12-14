"use client";

import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { Button } from "@/components/ui";
import { forgetEventDay } from "@/lib/event-day-offline";
import { useHeld } from "@/lib/held-taps-store";

const CHOICES = [
  { value: "local", label: "This device", hint: "Stay signed in on your other phones and computers" },
  { value: "global", label: "All devices", hint: "Signs you out everywhere, like after losing a phone" },
] as const;

/**
 * "Sign out", asking where first: just this device (picked to start), or every
 * device signed in to the account. Then a Sign out button does it. The shared window's question shape: from the
 * bottom on phones, a small box in the middle from 820 px (src/components/setup-drawer.tsx). Drawn on the body, so a
 * header that hides on small screens can't hide it.
 */
export function SignOutButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const formId = useId();
  // Event-day taps still waiting on this phone (issue 475): signing out deletes them, so say so first.
  const waiting = useHeld().length;
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        Sign out
      </button>
      {open &&
        createPortal(
          <SetupDrawer
            open
            shape="center"
            title="Sign out"
            sub="Where do you want to sign out?"
            onClose={() => setOpen(false)}
            foot={
              <DrawerFoot stack>
                <Button type="button" variant="secondary" data-autofocus onClick={() => setOpen(false)}>
                  Stay signed in
                </Button>
                <Button type="submit" form={formId}>
                  Sign out
                </Button>
              </DrawerFoot>
            }
          >
            <form
              id={formId}
              action="/auth/signout"
              method="post"
              onSubmit={(e) => {
                // First delete the Event day copy and any taps held on this phone (issue 475), a second at most.
                e.preventDefault();
                const form = e.currentTarget;
                void Promise.race([forgetEventDay(), new Promise((ok) => setTimeout(ok, 1000))]).then(() => form.submit());
              }}
            >
              <fieldset aria-label="Where do you want to sign out?">
                <div className="space-y-2">
                  {CHOICES.map((c) => (
                    <label
                      key={c.value}
                      className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5 hover:border-brand/50 has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
                    >
                      <input
                        type="radio"
                        name="scope"
                        value={c.value}
                        defaultChecked={c.value === "local"}
                        className="mt-1 h-4 w-4 shrink-0 accent-[var(--brand)]"
                      />
                      <span>
                        <span className="block text-sm font-medium">{c.label}</span>
                        <span className="block text-xs text-muted">{c.hint}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {waiting > 0 && (
                <p role="alert" className="mt-4 rounded-lg border-2 border-warning bg-warning-soft px-3 py-2 text-sm font-medium">
                  {waiting === 1 ? "1 event-day tap hasn't" : `${waiting} event-day taps haven't`} sent yet. Signing out deletes{" "}
                  {waiting === 1 ? "it" : "them"}. Stay signed in until you have a signal.
                </p>
              )}
            </form>
          </SetupDrawer>,
          document.body,
        )}
    </>
  );
}
