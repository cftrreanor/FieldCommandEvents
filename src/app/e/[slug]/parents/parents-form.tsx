"use client";

import { startTransition, useActionState, useEffect, useRef, useState, useTransition } from "react";
import { InfoLine } from "@/app/dashboard/team/team-parts";
import { ActionPendingContext } from "@/components/action-form";
import { BotCheck, waitForBotCheck } from "@/components/bot-check";
import { InfoLink } from "@/components/info-link";
import { LineIcon } from "@/components/line-icon";
import { SubmitBar } from "@/components/pinned-bar";
import { SubmitButton } from "@/components/submit-button";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { WhyWeAsk } from "@/components/why-we-ask";
import { NO_ACCOUNT_WHY, PARENT_EMAIL_WHY, parentKeptLine, parentPhoneWhy } from "@/lib/trust";
import { ID_REMINDER, stillNeeded } from "@/lib/visitor-form";
import type { FormAdult, ParentState } from "./actions";
import { ChildList, Coming, EventWhen, IdNote, type VisitEvent } from "./parts";

type Child = { name: string; teacher: string; grade: string };
/** A child or adult on the form; `key` keeps each one's boxes in place as others are removed. */
type ChildRow = Child & { key: number };
type AdultRow = FormAdult & { key: number };
let nextKey = 1;
const blankChild = (): ChildRow => ({ name: "", teacher: "", grade: "", key: nextKey++ });

const MAX_ADULTS = 5;
const MAX_CHILDREN = 8;
const REMOVE = "inline-flex min-h-11 items-center text-sm font-medium text-danger underline underline-offset-4";

/** Who the form's details are for, and when they're deleted (trust signals, 2026-12-17). */
export type ParentTrust = { organizer: string; startsOn: string; endsOn: string; slug: string };

/** First name and Last name, side by side on phones too. */
function NameBoxes({
  first,
  last,
  onFirst,
  onLast,
  you = false,
  describedBy,
}: {
  first: string;
  last: string;
  onFirst: (v: string) => void;
  onLast: (v: string) => void;
  /** The registering adult: their boxes go with the form (the others go in one hidden field) and fill in on their own. */
  you?: boolean;
  describedBy?: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="First name">
        <Input
          name={you ? "parentFirst" : undefined}
          required
          maxLength={60}
          autoComplete={you ? "given-name" : "off"}
          aria-describedby={describedBy}
          value={first}
          onChange={(e) => onFirst(e.target.value)}
        />
      </Field>
      <Field label="Last name">
        <Input
          name={you ? "parentLast" : undefined}
          required
          maxLength={60}
          autoComplete={you ? "family-name" : "off"}
          aria-describedby={describedBy}
          value={last}
          onChange={(e) => onLast(e.target.value)}
        />
      </Field>
    </div>
  );
}

/**
 * Parent registration: the parent, each child (name, teacher, grade), other adults, and the photo ID promise. The
 * Register bar stays pinned at the bottom and says what's still needed. With `initial`, the parent is changing their
 * registration from their own link (the email can't change).
 */
export function ParentsForm({
  action,
  grades,
  initial,
  trust,
  event,
  maxWidth,
}: {
  trust: ParentTrust;
  event: VisitEvent;
  action: (prev: ParentState, formData: FormData) => Promise<ParentState>;
  grades: readonly string[];
  initial?: NonNullable<ParentState["values"]>;
  /** The page's width, for the bar's. */
  maxWidth?: string;
}) {
  const editing = Boolean(initial);
  const [state, formAction, sending] = useActionState(action, {});
  const [checking, startCheck] = useTransition();
  const [startedAt] = useState(() => Date.now());
  const [you, setYou] = useState({ first: initial?.parentFirst ?? "", last: initial?.parentLast ?? "" });
  const [email, setEmail] = useState(initial?.email ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [idAgreed, setIdAgreed] = useState(false);
  const [children, setChildren] = useState<ChildRow[]>(() => (initial ? initial.children.map((c) => ({ ...c, key: nextKey++ })) : [blankChild()]));
  const [adults, setAdults] = useState<AdultRow[]>(() => (initial?.otherAdults ?? []).map((a) => ({ ...a, key: nextKey++ })));
  const setAdult = (key: number, patch: Partial<FormAdult>) => setAdults((list) => list.map((a) => (a.key === key ? { ...a, ...patch } : a)));
  const setChild = (key: number, patch: Partial<Child>) => setChildren((list) => list.map((c) => (c.key === key ? { ...c, ...patch } : c)));

  // "You're registered" takes the focus, so a screen reader and the page start there (the form it replaces had it).
  const doneHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (state.confirmed) doneHeading.current?.focus();
  }, [state.confirmed]);

  if (state.confirmed?.existing) {
    return (
      <Card data-registered className="space-y-3">
        <h1 ref={doneHeading} tabIndex={-1} className="scroll-mt-4 text-2xl font-semibold leading-tight outline-none">
          Check your email
        </h1>
        <p>
          This email is already registered for this event, so nothing was changed. We&apos;ve emailed{" "}
          <span className="font-medium [overflow-wrap:anywhere]">{state.confirmed.email}</span> a link to see, change, or cancel that registration.
        </p>
        <p className="text-sm text-muted">Don&apos;t see it? Check your spam folder. We send it at most once every 10 minutes.</p>
      </Card>
    );
  }
  // A saved change shows on the parent's own page (r/[token]/your-registration.tsx).
  if (state.confirmed && !editing) {
    const c = state.confirmed;
    return (
      <div data-registered className="space-y-3">
        <Card className="space-y-3 border-success/30 !bg-success-soft">
          <h1 ref={doneHeading} tabIndex={-1} className="flex scroll-mt-4 items-center gap-2 text-2xl font-semibold leading-tight outline-none">
            <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-success text-base text-success-foreground">
              ✓
            </span>
            You&apos;re registered
          </h1>
          <div>
            <p className="text-lg font-medium">{event.name}</p>
            <EventWhen event={event} className="mt-2" />
          </div>
          <Coming adults={c.adults} />
          <ChildList list={c.children} />
        </Card>
        <IdNote />
        <Card className="space-y-1">
          {c.emailSent ? (
            <>
              <h2 className="font-semibold">Check your email</h2>
              <p className="text-sm">
                We sent a calendar invite to <span className="[overflow-wrap:anywhere]">{c.email}</span>, with a link to change or cancel. We&apos;ll remind you the day before.
              </p>
            </>
          ) : (
            <p className="text-sm">We couldn&apos;t send the confirmation email, but you&apos;re registered.</p>
          )}
        </Card>
      </div>
    );
  }

  const needed = stillNeeded({ you, email, children, otherAdults: adults.map((a) => ({ first: a.first_name, last: a.last_name })), idAgreed });

  return (
    // The bar says what's missing, so there's no second "Fill in the marked boxes." under the form (globals.css).
    <div data-bar-says-missing>
      <form
        // Sent by hand, like ActionForm: React's own form action clears the form after every answer. The browser's
        // checks run first. A security check still loading gets a few seconds to finish before the send.
        onSubmit={(e) => {
          e.preventDefault();
          if (sending || checking) return;
          const form = e.currentTarget;
          startCheck(async () => {
            if (!editing) await waitForBotCheck(form, 4000);
            startTransition(() => formAction(new FormData(form)));
          });
        }}
        className="space-y-3"
      >
        <ActionPendingContext value={sending || checking}>
          <input type="hidden" name="children" value={JSON.stringify(children.map(({ name, teacher, grade }) => ({ name, teacher, grade })))} />
          {/* Each adult already on the registration goes back with their id, so a renamed adult stays the same person. */}
          <input type="hidden" name="otherAdults" value={JSON.stringify(adults.map((a) => ({ id: a.id, first_name: a.first_name, last_name: a.last_name })))} />
          <input type="hidden" name="startedAt" value={startedAt} />
          {/* Left empty by people; bots fill it in. */}
          <div aria-hidden className="hidden">
            <label>
              Website <input type="text" name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          <Card className="space-y-4">
            <h2 className="text-xl font-semibold leading-tight">You</h2>
            <div>
              <NameBoxes you first={you.first} last={you.last} onFirst={(first) => setYou((y) => ({ ...y, first }))} onLast={(last) => setYou((y) => ({ ...y, last }))} describedBy="name-hint" />
              <InfoLine className="mt-1 text-sm text-muted" name="About names" line={<p id="name-hint">As it&apos;s on your photo ID, with your whole last name</p>}>
                <p>
                  Put a last name like Van Dyke or García López all in Last name. The school may check each adult&apos;s name in its visitor system
                  before the event.
                </p>
              </InfoLine>
            </div>
            <Field label="Email" hint={editing ? "To use a different email, cancel and register again." : undefined}>
              <Input name="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} readOnly={editing} />
            </Field>
            <div>
              <Field label="Mobile phone (optional)">
                <Input name="phone" type="tel" inputMode="tel" maxLength={30} autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <WhyWeAsk>
                <p>
                  <strong>Email:</strong> {PARENT_EMAIL_WHY}
                </p>
                <p>
                  <strong>Phone:</strong> {parentPhoneWhy(trust.organizer, trust.startsOn, trust.endsOn)}
                </p>
                <p>{NO_ACCOUNT_WHY}</p>
              </WhyWeAsk>
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-xl font-semibold leading-tight">{children.length > 1 ? "Your children" : "Your child"}</h2>
            {children.map((c, i) => (
              <fieldset key={c.key} className={`space-y-4 ${i > 0 ? "border-t border-border pt-4" : ""}`}>
                <legend className="sr-only">Child {i + 1}</legend>
                <Field label="Child's first and last name">
                  <Input value={c.name} onChange={(e) => setChild(c.key, { name: e.target.value })} required maxLength={120} autoComplete="off" />
                </Field>
                <div className="grid grid-cols-[1.4fr_1fr] gap-3">
                  <Field label="Teacher's last name">
                    <Input value={c.teacher} onChange={(e) => setChild(c.key, { teacher: e.target.value })} required maxLength={80} autoComplete="off" />
                  </Field>
                  <Field label="Grade">
                    <Select data-pick-one value={c.grade} onChange={(e) => setChild(c.key, { grade: e.target.value })} required>
                      <option value="">Pick</option>
                      {grades.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                {children.length > 1 && (
                  <button type="button" className={REMOVE} onClick={() => setChildren((list) => list.filter((x) => x.key !== c.key))}>
                    Remove {c.name.trim().split(/\s+/)[0] || "this child"}
                  </button>
                )}
              </fieldset>
            ))}
            {children.length < MAX_CHILDREN && (
              <Button type="button" variant="secondary" className="max-sm:w-full" onClick={() => setChildren((list) => [...list, blankChild()])}>
                + Add another child
              </Button>
            )}
          </Card>

          <Card className="space-y-4">
            <div>
              <h2 className="text-xl font-semibold leading-tight">Other adults coming with you</h2>
              <p className="mt-1 text-sm text-muted">
                Anyone else coming for the same {children.length > 1 ? "children" : "child"}. Each needs their own photo ID, and the name must match it.
              </p>
            </div>
            {adults.map((a, i) => (
              <fieldset key={a.key}>
                <legend className="text-sm font-semibold">Adult {i + 2}</legend>
                <div className="mt-2">
                  <NameBoxes first={a.first_name} last={a.last_name} onFirst={(v) => setAdult(a.key, { first_name: v })} onLast={(v) => setAdult(a.key, { last_name: v })} />
                </div>
                <button type="button" className={`mt-1 ${REMOVE}`} onClick={() => setAdults((list) => list.filter((x) => x.key !== a.key))}>
                  Remove {`${a.first_name} ${a.last_name}`.trim() || `adult ${i + 2}`}
                </button>
              </fieldset>
            ))}
            {adults.length < MAX_ADULTS && (
              <Button
                type="button"
                variant="secondary"
                className="max-sm:w-full"
                onClick={() => setAdults((list) => [...list, { first_name: "", last_name: "", key: nextKey++ }])}
              >
                + Add another adult
              </Button>
            )}
          </Card>

          <IdPromise checked={idAgreed} onChange={setIdAgreed} />

          <p className="text-sm text-muted">
            {parentKeptLine(trust.endsOn)} <InfoLink slug={trust.slug} role="visit" />
          </p>
          {/* The security check, where it asks for a tap: at the form's end, just above the bar that points at it. */}
          {!editing && <BotCheck />}

          <SubmitBar error={sending || checking ? null : state.error} needed={needed} maxWidth={maxWidth}>
            <SubmitButton pendingText={editing ? "Saving…" : "Registering…"} className="w-full text-base sm:w-auto">
              {editing ? "Save changes" : "Register"}
            </SubmitButton>
          </SubmitBar>
        </ActionPendingContext>
      </form>
    </div>
  );
}

/** The photo ID rule and the box that agrees to it. */
function IdPromise({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Card className="space-y-2 !bg-warning-soft">
      <h2 className="font-semibold">
        <LineIcon name="id" inline />
        Photo ID required
      </h2>
      <p className="text-sm leading-6">{ID_REMINDER}</p>
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          name="idAgreed"
          required
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="size-6 shrink-0 accent-[var(--brand)]"
        />
        I&apos;ll bring my photo ID
      </label>
      <p data-tick-line className="text-sm font-semibold text-danger">
        ▲ Check this box to register
      </p>
    </Card>
  );
}
