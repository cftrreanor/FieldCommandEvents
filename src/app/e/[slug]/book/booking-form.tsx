"use client";

import { BOOKING_EMAIL_HINT } from "@/lib/trust";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { ActionPendingContext } from "@/components/action-form";
import { BotCheck } from "@/components/bot-check";
import { SubmitButton } from "@/components/submit-button";
import { Button, Card, Field, Input, Textarea } from "@/components/ui";
import type { Mode } from "@/lib/conferences";
import type { BookingState } from "./actions";
import { DayCalendar, longDay } from "./day-calendar";

/** How a family can meet, as they see it. */
export const FAMILY_MODES: { value: Mode; label: string; hint: string }[] = [
  { value: "in_person", label: "In person", hint: "Come to the classroom." },
  { value: "video", label: "Video", hint: "The link to join is in your confirmation email." },
  { value: "phone", label: "Phone call", hint: "Your child's teacher calls you." },
];

type Parent = { name: string; email: string; phone: string };
const blankParent = (): Parent => ({ name: "", email: "", phone: "" });

/** One open meeting time: its value (an ISO instant), how it reads ("3:20 PM"), and its day ("2026-11-03", "Tue, Nov 3"). */
export type OpenTime = { value: string; label: string; day: string; dayLabel: string };

/**
 * A family books a meeting: pick an open time, their child, the parents who'll
 * come (each is emailed), how they'll meet when the teacher offers more than
 * one way (and the number to call, for a phone call), and an optional note.
 * Booked times never show. Book sits in a bar pinned to the bottom of the
 * screen, inside the form (so the form's own checks reach it), with what's
 * still needed above it.
 */
export function BookingForm({
  action,
  times,
  modes,
  teacher,
  place,
  zone,
  askChild = true,
  calendar = false,
  meeting = false,
  contact = null,
  preview = false,
  privacy,
  whoSees,
}: {
  /** Who sees a booking, as the phone and note hints say it (trust signals: src/lib/trust.ts bookingWhoSees). */
  whoSees: string;
  action: (prev: BookingState, formData: FormData) => Promise<BookingState>;
  times: OpenTime[];
  /** The ways the teacher offers; with more than one, the family picks. */
  modes: Mode[];
  /** The teacher's name, as families see it. */
  teacher: string;
  /** The room and school, for meeting in person. */
  place: string;
  /** The conference's time zone by name, e.g. "Central Time". */
  zone: string;
  /** The teacher asks for the child's name (Edit event details). */
  askChild?: boolean;
  /** Weekly hours: a month calendar of open days, with that day's times beside it. */
  calendar?: boolean;
  /** Meetings: "meeting" where conferences say "conference", and no school wording. */
  meeting?: boolean;
  /** Who to write to when every time is booked (shown only then). */
  contact?: string | null;
  /** The organizer previewing a draft: no Book button. */
  preview?: boolean;
  /** How long it's kept, with "How we handle your info": at the form's end, above the bar, and under "You're booked". */
  privacy?: ReactNode;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(action, {});
  const askMode = modes.length > 1;
  const [mode, setMode] = useState<Mode | "">(() => {
    const before = modes.find((m) => m === state.values?.mode);
    return before ?? (askMode ? "" : (modes[0] ?? ""));
  });
  // Phone calls: ask for the number the teacher calls.
  const askPhone = mode === "phone";
  const [startedAt] = useState(() => Date.now());
  const [time, setTime] = useState(state.values?.startsAt ?? "");
  const [parents, setParents] = useState<Parent[]>(() => state.values?.parents ?? [blankParent()]);
  const set = (i: number, patch: Partial<Parent>) => setParents((list) => list.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  // Someone took the time first: fetch the times that are still open. The
  // taken one drops out of the list, which clears the pick.
  useEffect(() => {
    if (state.taken) router.refresh();
  }, [state, router]);
  const picked = times.some((t) => t.value === time) ? time : "";
  // Weekly hours: pick a day, then a time.
  const days = [...new Map(times.map((t) => [t.day, t.dayLabel]))];
  const [day, setDay] = useState(() => times.find((t) => t.value === state.values?.startsAt)?.day ?? days[0]?.[0] ?? "");
  const shown = calendar || days.length > 1 ? times.filter((t) => t.day === day) : times;
  const openOn = (d: string) => times.filter((t) => t.day === d).length;
  const openDays = new Map(days.map(([d]) => [d, openOn(d)]));
  const pickedTime = times.find((t) => t.value === picked);
  // Pressing Book with no time picked: the form's required check focuses the
  // first time (components/required-fields.tsx); this says what's missing there.
  const [noTime, setNoTime] = useState(false);
  // The time was just taken: the times are marked like an empty pick and scrolled into view.
  const flagTimes = (noTime || Boolean(state.taken)) && !picked;
  const timesRef = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (state.taken) timesRef.current?.scrollIntoView({ block: "center" });
  }, [state]);

  // The pinned bar measures itself, so the page leaves exactly its height + 16 px under everything (globals.css
  // [data-sheet-bar], spacing standard 2026-12-09).
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const root = document.documentElement;
    const setH = () => root.style.setProperty("--sheet-bar", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    setH();
    const watch = new ResizeObserver(setH);
    watch.observe(el);
    return () => {
      watch.disconnect();
      root.style.removeProperty("--sheet-bar");
    };
  });

  // "You're booked" takes the focus, so a screen reader starts there (the form it replaces had it).
  const bookedHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (state.booked) bookedHeading.current?.focus();
  }, [state.booked]);
  const hint = (m: Mode) =>
    m === "in_person" && place
      ? `Come to ${place}.`
      : m === "phone"
        ? `${teacher} calls you.`
        : meeting && m === "in_person"
          ? "Meet in person."
          : FAMILY_MODES.find((x) => x.value === m)!.hint;

  // Who each person on the booking is: parents at a conference that asks for the child, otherwise "You" and the others.
  const personLabel = (i: number) => (askChild ? `Parent or guardian ${i + 1}` : i === 0 ? "You" : `Person ${i + 1}`);

  // One open time: a radio styled as a button.
  const timeChoice = (t: OpenTime) => (
    <label
      key={t.value}
      className={`flex min-h-11 cursor-pointer items-center justify-center rounded-md border text-sm font-semibold tabular-nums has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)] ${
        picked === t.value
          ? "border-brand bg-brand text-brand-foreground"
          : flagTimes
            ? "border-danger hover:border-brand"
            : "border-field-border hover:border-brand"
      }`}
    >
      <input
        type="radio"
        name="time"
        value={t.value}
        checked={picked === t.value}
        onChange={() => setTime(t.value)}
        onInvalid={() => setNoTime(true)}
        required
        className="sr-only"
      />
      {t.label}
    </label>
  );

  if (state.booked) {
    const b = state.booked;
    return (
      <>
        {/* One padding (16 px on phones), lines 4 px apart; the green fill wins over the card's own. */}
        <Card data-booked className="space-y-1 border-success/30 !bg-success-soft">
          <h2 ref={bookedHeading} tabIndex={-1} className="flex items-center gap-2 text-2xl font-semibold leading-tight outline-none">
            <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-success text-base text-success-foreground">
              ✓
            </span>
            You&apos;re booked
          </h2>
          <p className="text-lg font-medium">{b.when}</p>
          <p>{b.child ? `Conference for ${b.child}` : `${meeting ? "Meeting" : "Conference"} with ${teacher}`}</p>
          {/* How and where, so no one has to open the email to find out (decisions 2026-11-07). */}
          {mode && (
            <p>
              <span className="font-semibold">{FAMILY_MODES.find((x) => x.value === mode)?.label}:</span>{" "}
              {mode === "in_person"
                ? place
                  ? `come to ${place}.`
                  : "the place is in your confirmation email."
                : mode === "video"
                  ? b.own
                    ? b.own.link
                      ? `on ${b.own.provider}, with a link just for your ${meeting ? "meeting" : "conference"}.`
                      : `your ${b.own.provider} link is on its way. We'll email it soon, with an updated calendar invite.`
                    : b.emailSent
                    ? "the link to join is in your confirmation email."
                    : "the link to join is on your booking page, below."
                  : `${teacher} calls you at the number you gave.`}
            </p>
          )}
          {/* Their own meeting's link, right here (video links, screen 8). */}
          {mode === "video" && b.own?.link && (
            <div className="space-y-2">
              <a
                href={b.own.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-brand px-5 font-semibold text-brand-foreground hover:bg-brand-hover sm:w-auto"
              >
                Join on {b.own.provider}
              </a>
              <p className="text-sm">
                {b.own.passcode && (
                  <>
                    Passcode <span className="font-semibold tabular-nums">{b.own.passcode}</span>
                    {" · "}
                  </>
                )}
                Join a minute early and wait. {teacher} lets you in when it&apos;s your turn.
              </p>
            </div>
          )}
          <p className="text-sm text-muted">
            {b.own?.link && b.emailSent ? "The link and a calendar invite are in your email too. " : ""}
            {b.emailSent
              ? `We emailed your confirmation to ${b.emails.join(" and ")}. It has the details, a calendar invite, and a link to change or cancel. We'll remind you the day before.`
              : "We couldn't send every confirmation email, but your time is booked. Save the link below to change or cancel."}
          </p>
          {/* A 44 px outline button, full width on phones. */}
          <a
            href={b.link}
            className="!mt-3 inline-flex min-h-11 w-full sm:!mt-4 items-center justify-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold text-brand hover:bg-background sm:w-auto dark:text-foreground"
          >
            See, change, or cancel your {meeting ? "meeting" : "conference"}
          </a>
        </Card>
        {/* "Who sees your details" stays under the card while open times remain, as before the form moved it inside. */}
        {times.length > 0 && privacy && <div className="mt-6 sm:mt-8">{privacy}</div>}
      </>
    );
  }

  if (!times.length) {
    return (
      <Card>
        <h2 className="text-lg font-semibold leading-tight">Every time is booked</h2>
        <p className="mt-1 text-sm text-muted">
          {contact ? (
            <>
              To find another time, write to {meeting ? teacher : <>your child&apos;s teacher</>} at{" "}
              {/* Inside a sentence: its 44 px tap area comes from py-3, which doesn't stretch the line. */}
              <a href={`mailto:${contact}`} className="py-3 font-medium text-brand underline underline-offset-4 [overflow-wrap:anywhere] dark:text-foreground">
                {contact}
              </a>
              .
            </>
          ) : (
            "Times open up when someone cancels, so check back later."
          )}
        </p>
        {/* Writing to the organizer is the one thing to do here: a full-size target, not just a link in a sentence. */}
        {contact && (
          <a
            href={`mailto:${contact}`}
            className="mt-3 inline-flex min-h-11 items-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:bg-background max-sm:w-full max-sm:justify-center"
          >
            Email {meeting ? teacher : "the teacher"}
          </a>
        )}
        <p className="mt-3 text-sm text-muted">Already booked? Use the link in your confirmation email to change or cancel.</p>
      </Card>
    );
  }

  // What's still needed, in the bar beside Book (one "not ready yet" signal everywhere, decisions 2026-11-08).
  const needed = [!pickedTime && "a time", askMode && !mode && "how you'll meet", !(parents[0]?.name.trim() && parents[0]?.email.trim()) && "your name and email"].filter(
    (x): x is string => Boolean(x),
  );
  const heading = "text-xl font-semibold leading-tight sm:text-2xl";

  return (
    // The bar says what's missing, so there's no second "Fill in the marked boxes." under the form (globals.css).
    <div data-bar-says-missing>
      <form
        // Sent by hand, like ActionForm: React's own form action clears the form after every answer, which unticked the
        // picked time (and way to meet) after a server error while they still looked picked. The browser's checks run first.
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          startTransition(() => formAction(data));
        }}
        className="space-y-6 sm:space-y-8"
      >
        <ActionPendingContext value={pending}>
          <input type="hidden" name="startedAt" value={startedAt} />
          <input type="hidden" name="startsAt" value={picked} />
          <input type="hidden" name="parents" value={JSON.stringify(parents)} />
          {/* Left empty by people; bots fill it in. */}
          <div aria-hidden className="hidden">
            <label>
              Website <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          <section aria-labelledby="meeting-heading" className="space-y-4">
            <h2 id="meeting-heading" className={heading}>
              Your meeting
            </h2>

            {calendar ? (
              <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:gap-8">
                <fieldset>
                  <legend className="font-semibold">Pick a day</legend>
                  <p className="text-sm text-muted">Circled days have open times.</p>
                  <div className="mt-2 sm:mt-3">
                    <DayCalendar
                      open={openDays}
                      selected={day}
                      onSelect={(d) => {
                        setDay(d);
                        setTime("");
                      }}
                    />
                  </div>
                </fieldset>
                <fieldset ref={timesRef} aria-describedby={noTime && !picked ? "time-error" : undefined} className="min-w-0">
                  <legend className="font-semibold">{day ? longDay(day) : "Pick a time"}</legend>
                  <p className="text-sm text-muted">All times are {zone}.</p>
                  {noTime && !picked && (
                    <p id="time-error" role="alert" className="mt-1 text-sm font-semibold text-danger">
                      Choose a time to book.
                    </p>
                  )}
                  {/* Three across on phones, like a one-day conference. */}
                  <div className="mt-2 grid grid-cols-3 gap-2 sm:mt-3 sm:max-h-[22rem] sm:grid-cols-1 sm:overflow-y-auto sm:pr-1">{shown.map(timeChoice)}</div>
                </fieldset>
              </div>
            ) : (
              <>
                {days.length > 1 && (
                  <fieldset>
                    <legend className="font-semibold">Pick a day</legend>
                    <div className="mt-2 grid grid-cols-3 gap-2 sm:mt-3 sm:grid-cols-4">
                      {days.map(([value, label]) => (
                        <label
                          key={value}
                          className={`flex min-h-11 cursor-pointer items-center justify-center rounded-md border px-1 text-center text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)] ${
                            day === value ? "border-brand bg-brand text-brand-foreground" : "border-field-border hover:border-brand"
                          }`}
                        >
                          <input type="radio" name="day" value={value} checked={day === value} onChange={() => setDay(value)} className="sr-only" />
                          <span className="flex flex-col items-center py-1 leading-tight">
                            {label}
                            <span className={`text-xs font-normal ${day === value ? "" : "text-muted"}`}>{openOn(value)} open</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                <fieldset ref={timesRef} aria-describedby={noTime && !picked ? "time-error" : undefined}>
                  <legend className="font-semibold">Pick a time</legend>
                  <p className="text-sm text-muted">Only open times are shown. All times are {zone}.</p>
                  {noTime && !picked && (
                    <p id="time-error" role="alert" className="mt-1 text-sm font-semibold text-danger">
                      Choose a time to book.
                    </p>
                  )}
                  <div className="mt-2 grid grid-cols-3 gap-2 sm:mt-3 sm:grid-cols-5">{shown.map(timeChoice)}</div>
                </fieldset>
              </>
            )}

            {askMode && (
              <fieldset>
                <legend className="font-semibold">How would you like to meet?</legend>
                <div className={`mt-2 grid gap-2 ${modes.length > 2 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
                  {FAMILY_MODES.filter((m) => modes.includes(m.value)).map((m) => (
                    <label
                      key={m.value}
                      className="flex min-h-11 cursor-pointer gap-3 rounded-lg border border-field-border px-3 py-2 has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
                    >
                      <input
                        type="radio"
                        name="mode"
                        value={m.value}
                        required
                        checked={mode === m.value}
                        onChange={() => setMode(m.value)}
                        className="team-radio mt-1"
                      />
                      <span>
                        <span className="block font-semibold">{m.label}</span>
                        <span className="block text-sm text-muted">{hint(m.value)}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            {askPhone && (
              <Field label="Phone number for the call" hint={`${teacher} calls you at this number. The call may come from a school or private number.`}>
                <Input name="callPhone" type="tel" required maxLength={30} defaultValue={state.values?.callPhone} autoComplete="tel" />
              </Field>
            )}
          </section>

          <section aria-labelledby="family-heading" className="space-y-4">
            <h2 id="family-heading" className={heading}>
              {askChild ? "Your family" : "Who's coming"}
            </h2>

            {askChild && (
              <Field label="Your child's first and last name">
                <Input name="child" required maxLength={120} defaultValue={state.values?.child} autoComplete="off" />
              </Field>
            )}

            <fieldset className="space-y-2">
              <legend className="font-semibold">
                {askChild
                  ? askPhone
                    ? "Parents or guardians on the call"
                    : "Parents or guardians coming"
                  : askPhone
                    ? "You, and anyone else on the call"
                    : "You, and anyone else coming"}
              </legend>
              <p className="!mt-0 text-sm text-muted">Each person gets the confirmation, calendar invite, and reminder.</p>
              {parents.map((p, i) => (
                <fieldset key={i} className="grid gap-4 rounded-lg border border-border p-4 sm:grid-cols-2">
                  {/* Says whose "Name" and "Email" these are; shown once there's more than one. */}
                  <legend className={parents.length > 1 ? "px-1 text-sm font-semibold text-muted" : "sr-only"}>{personLabel(i)}</legend>
                  <Field label="Name">
                    <Input required maxLength={120} value={p.name} onChange={(e) => set(i, { name: e.target.value })} autoComplete={i ? "off" : "name"} />
                  </Field>
                  <Field label="Email" hint={i === 0 ? BOOKING_EMAIL_HINT : undefined}>
                    <Input
                      required
                      type="email"
                      maxLength={254}
                      value={p.email}
                      onChange={(e) => set(i, { email: e.target.value })}
                      autoComplete={i ? "off" : "email"}
                    />
                  </Field>
                  {/* Phone calls: the first parent's number is the one asked for above. */}
                  {!(askPhone && i === 0) && (
                    <Field label="Mobile phone (optional)" hint={i === 0 ? `Only ${whoSees} see it.` : undefined}>
                      <Input type="tel" maxLength={30} value={p.phone} onChange={(e) => set(i, { phone: e.target.value })} autoComplete={i ? "off" : "tel"} />
                    </Field>
                  )}
                  {/* Without the child, "You" stays; only the people added can be removed. */}
                  {parents.length > 1 && (askChild || i > 0) && (
                    <div className="flex items-end">
                      <Button
                        type="button"
                        variant="danger"
                        className="max-sm:w-full"
                        aria-label={`Remove ${askChild ? `parent or guardian ${i + 1}` : `person ${i + 1}`}`}
                        onClick={() => setParents((list) => list.filter((_, j) => j !== i))}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                </fieldset>
              ))}
              {parents.length < 4 && (
                <Button type="button" variant="secondary" className="max-sm:w-full" onClick={() => setParents((list) => [...list, blankParent()])}>
                  {askChild ? "+ Add another parent or guardian" : "+ Add someone else"}
                </Button>
              )}
            </fieldset>

            <Field
              label="Anything you'd like to talk about? (optional)"
              // Without the child's name, the note isn't about a student, so no medical caution.
              hint={`Only ${whoSees} see your note.${askChild ? " Please leave out health details." : ""}`}
            >
              <Textarea name="note" rows={3} maxLength={500} defaultValue={state.values?.note} />
            </Field>
          </section>

          {/* How long the booking is kept, at the form's end just above the bar (never after Book). */}
          {privacy}
          {/* The security check, where it asks for a tap: at the form's end, just above the bar. */}
          {!preview && <BotCheck />}

          {/* The bar pinned to the bottom holds Book. It stays the form's child, so form:invalid (Book's muted "not ready
              yet" look) and form[data-missing] (the red line) reach it, and Book stays the form's own submit button. */}
          <div ref={bar} data-sheet-bar className="fixed inset-x-0 bottom-[var(--pin-bottom,0px)] z-20 border-t-2 border-border bg-surface shadow-[0_-6px_16px_rgb(0_0_0/0.10)]">
            <div className="mx-auto max-w-2xl px-4 py-3">
              {preview ? (
                // The organizer's preview of a draft: everything as people will see it, except booking.
                <p className="rounded-md border border-border bg-brand-soft px-3 py-2 text-sm">Preview: booking opens when you publish.</p>
              ) : (
                <div className="sm:flex sm:items-center sm:gap-4">
                  {/* The bar's lines. With the keyboard up only Book shows, unless the server has said something. */}
                  <div data-bar-lines className={`sm:flex-1 ${state.error ? "" : "kb-hide"} ${state.error || needed.length ? "mb-2 sm:mb-0" : ""}`}>
                    {/* After Book is tapped early, whatever is missing: "Fill in the marked boxes." (globals.css [data-missing-line]). */}
                    <p data-missing-line className="text-sm font-semibold text-danger" />
                    {state.error ? (
                      // The server's own message, in the bar where the person just tapped (L41), shown and read out with the keyboard up too.
                      <p role="alert" tabIndex={-1} data-form-message className="text-sm font-semibold text-danger">
                        {state.error}
                      </p>
                    ) : (
                      needed.length > 0 && <p className="text-sm text-muted">Still needed: {listWords(needed)}</p>
                    )}
                  </div>
                  {/* Today's muted "not ready yet" look until the form is ready (form:invalid, globals.css; owner CK2). */}
                  <SubmitButton pendingText="Booking…" className="w-full text-base sm:w-auto">
                    {/* With a day to pick (several days, or weekly hours' calendar, even with one open day left), Book names the day too. */}
                    {pickedTime ? `Book ${calendar || days.length > 1 ? `${pickedTime.dayLabel}, ` : ""}${pickedTime.label}` : "Book this time"}
                  </SubmitButton>
                </div>
              )}
            </div>
          </div>
        </ActionPendingContext>
      </form>
    </div>
  );
}

/** "a time", "a time and your name", "a time, how you'll meet, and your name" (Oxford comma). */
function listWords(items: string[]) {
  if (items.length < 3) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}
