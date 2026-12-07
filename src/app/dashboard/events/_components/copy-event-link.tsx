"use client";

import { useRouter } from "next/navigation";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DateField } from "@/components/date-field";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { ChoiceRows, FILLED, OFF, OUTLINE } from "@/components/setup-parts";
import { Field, Input } from "@/components/ui";
import { newRequestId } from "@/lib/request-id";
import {
  duplicateEvent,
  type DuplicateState,
} from "@/app/dashboard/duplicate-actions";
import type { PastEvent } from "./start-from-event";

/**
 * Step 1's "Or copy one of your events ›" (spec finding 11, B8): pick one of this kind's events, then its name and
 * "New first day", and Copy event makes the draft in the drawer (one request id per drawer, so a double tap or a retry
 * makes one copy). The package line says the same as step 1. Only shown to people who can make events (never a
 * co-host of one event).
 */
export function CopyEventLink({
  events,
  limit,
}: {
  events: PastEvent[];
  limit?: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [day, setDay] = useState("");
  const request = useRef<string>("");
  const [requestId, setRequestId] = useState("");
  const from = events.find((e) => e.id === picked) ?? null;
  const [state, action, pending] = useActionState<DuplicateState, FormData>(
    (prev, fd) =>
      from
        ? duplicateEvent(from.id, requestId, prev, fd)
        : Promise.resolve({ error: "Pick an event to copy" }),
    {},
  );
  useEffect(() => {
    if (state.ok && state.eventId)
      router.push(`/dashboard/events/${state.eventId}/volunteering?copied=1`);
  }, [state, router]);
  const begin = () => {
    request.current = newRequestId();
    setRequestId(request.current);
    setOpen(true);
  };
  const pick = (id: string) => {
    setPicked(id);
    const e = events.find((x) => x.id === id);
    // Last year's name with the next year, when it ends in one ("Field Day 2026" becomes "Field Day 2027").
    if (e)
      setName(
        e.name.replace(/\b(20\d\d)\b(?!.*\b20\d\d\b)/, (y) =>
          String(Number(y) + 1),
        ),
      );
  };
  const ready = Boolean(picked && name.trim() && day);
  // No <form> of its own: step 1 is a form, and the drawer sits inside it (a form can't hold another).
  const copy = () => {
    if (!ready || pending) return;
    const fd = new FormData();
    fd.set("name", name);
    fd.set("startsOn", day);
    startTransition(() => action(fd));
  };
  return (
    <>
      <button
        type="button"
        onClick={begin}
        className="-mt-3 inline-flex min-h-11 items-center gap-1 justify-self-start text-sm font-semibold text-brand underline underline-offset-4 sm:col-span-2 dark:text-foreground"
      >
        Or copy one of your events <span aria-hidden>›</span>
      </button>
      <SetupDrawer
        open={open}
        title="Copy one of your events"
        onClose={() => setOpen(false)}
        foot={
          <DrawerFoot
            note={
              state.error ? (
                <p role="alert" className="text-sm font-semibold text-danger">
                  {state.error}
                </p>
              ) : !ready ? (
                <p className="text-sm text-muted">
                  {!picked
                    ? "Pick an event to copy"
                    : !day
                      ? "Pick the new first day"
                      : "Add the new event's name"}
                </p>
              ) : undefined
            }
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              className={OUTLINE}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={copy}
              aria-disabled={!ready || pending || undefined}
              className={ready ? FILLED : OFF}
            >
              {pending ? "Copying…" : "Copy event"}
            </button>
          </DrawerFoot>
        }
      >
        <div
          className="grid gap-4"
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              e.target instanceof HTMLInputElement &&
              e.target.type !== "radio"
            ) {
              e.preventDefault();
              copy();
            }
          }}
        >
          <p className="text-sm text-muted">
            Jobs, shifts, things to bring, and Coordinators are copied. Sign-ups
            aren&apos;t. Every shift moves to the new first day
          </p>
          {limit && (
            <div className="rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm leading-6">
              {limit}
            </div>
          )}
          <ChoiceRows
            name="copy-from"
            legend="Event to copy"
            value={picked}
            onChange={pick}
            items={events.map((e) => ({
              value: e.id,
              label: e.name,
              sub: `${e.dates} · ${e.summary}`,
            }))}
          />
          {picked && (
            <>
              <Field label="New first day" error={state.fieldErrors?.startsOn}>
                <DateField
                  name="startsOn"
                  required
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                />
              </Field>
              <Field label="New event's name" error={state.fieldErrors?.name}>
                <Input
                  name="name"
                  required
                  value={name}
                  maxLength={120}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="off"
                />
              </Field>
            </>
          )}
        </div>
      </SetupDrawer>
    </>
  );
}
