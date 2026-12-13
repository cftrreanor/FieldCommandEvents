"use client";

import { adultsKeptLine } from "@/lib/report-to";
import { EmailedNote, NoteText, useKiosk } from "@/components/kiosk-mode";
import { KIOSK_DIDNT_SAVE } from "@/lib/kiosk-rules";
import { LineIcon } from "@/components/line-icon";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { startTransition, useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ActionPendingContext } from "@/components/action-form";
import { BotCheck, waitForBotCheck } from "@/components/bot-check";
import { enterMoves, pressMain } from "@/components/enter-moves";
import { NumberInput } from "@/components/number-input";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Button, Card, Field, FormMessage, Input } from "@/components/ui";
import { VolunteerCopyButton } from "@/components/volunteer-copy-button";
import {
  ADULT_SIGNS_UP_UNDER,
  MAX_OTHERS,
  PHONE_ON_FILE,
  PHONE_SEEN_BY,
  PHONE_SEEN_MORE,
  consentWording,
  firstNames,
  groupProgress,
  ineligibleReason,
  needsAdult,
  shiftsOverlap,
  carryKey,
  LINK_SHIFTS_MAX,
} from "@/lib/group-signup";
import type { SignupPayload, SignupState } from "./actions";
import { folderTab, folderTabNote, folderTabRow } from "@/components/folder-tabs";
import { SignedUpContext } from "./more-ways-block";
import { volWords } from "@/lib/kind-words";
import { InfoButton, InfoPanel } from "@/app/dashboard/team/team-parts";
import { setSheetHeadingCompact } from "./sheet-heading";
import {
  BackLink,
  FILLED,
  FullJobs,
  HelpChoice,
  OUTLINE,
  QUIET_DANGER,
  StepBar,
  Tag,
  ageTags,
  jobHours,
  needsPeople,
  pickedWords,
  shortWhen,
} from "./step-parts";

// Text-link buttons: 44 px both ways, the brand color in light and dark (signup start R10, T11).
const BLINK = "inline-flex min-h-11 min-w-11 items-center text-sm font-semibold text-brand underline underline-offset-4";
// (signup start, R7) "not ready" looks one way everywhere: outlined (surface fill, field-border edge, full-strength words), still pressable.
const NOT_READY =
  "inline-flex min-h-11 items-center justify-center rounded-md border-[1.5px] border-field-border bg-surface px-4 text-sm font-semibold text-foreground";
// (signup start, severity 1) one radio look, the same ring as "Who are you signing up?", on a native radio (R17).
const RADIO =
  "size-5 shrink-0 appearance-none rounded-full border-2 border-field-border bg-surface checked:border-brand checked:bg-brand checked:shadow-[inset_0_0_0_3px_var(--surface)]";

// How long details are kept: the same facts on the form and the confirm step (docs/DATA-PRIVACY.md).
const PHONE_DAYS = 10;
const HISTORY_YEARS = 2;

/**
 * How long details are kept, on the full form (everyone in the group). `anyMinor`: someone under 18 is in the group,
 * so the permission record, which is kept, is named as the exception.
 */
// On phones, the keyboard's Next moves through the boxes, and the last box's Go presses the step's main button
// ("Review and confirm", or "Next: pick Sam's shifts"), marked data-enter-main: never "Save and add another person",
// and never sending the form early from Full name (keyboard spec K9, lesson L22, quick check E6).
const ENTER = enterMoves(pressMain);


// (built check) The who choices are one tab stop: arrow keys, Home, and End move between them
// without choosing one; Enter, Space, or a tap chooses.
function moveInGroup(e: React.KeyboardEvent<HTMLElement>) {
  const forward = e.key === "ArrowDown" || e.key === "ArrowRight";
  if (!forward && e.key !== "ArrowUp" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const at = items.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  const n = items.length;
  const to = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : (at + (forward ? 1 : -1) + n) % n;
  items[to].focus();
}

// The chosen one is the tab stop; with none chosen, the first.
function rovingStop(chosen: boolean, index: number, anyChosen: boolean) {
  return chosen || (!anyChosen && index === 0) ? 0 : -1;
}

export function retentionLine(keepsHistory: boolean, anyMinor = false) {
  if (keepsHistory)
    return `Phone numbers are deleted ${PHONE_DAYS} days after the event. The organizer keeps adults' names, emails, and shift counts for ${HISTORY_YEARS} years, to thank and invite back volunteers.${
      anyMinor ? ` Details of anyone under 18 are deleted after ${PHONE_DAYS} days, except the permission record.` : ""
    }`;
  return anyMinor
    ? `Everyone's details are deleted ${PHONE_DAYS} days after the event, except the permission record for anyone under 18.`
    : `Everyone's details are deleted ${PHONE_DAYS} days after the event.`;
}

/**
 * The confirm step's shorter fine print, for one adult. The phone sentence is left out when the phone box shows
 * (its own hint already says it).
 */
export function confirmFinePrint(eventName: string, keepsHistory: boolean, phoneBoxShown: boolean) {
  const who = phoneBoxShown
    ? `Only the people running ${eventName} see your details.`
    : `Only the people running ${eventName} see your details. Helpers on the day see your phone only on event day.`;
  const keep = keepsHistory
    ? `We delete phone numbers ${PHONE_DAYS} days after the event. The organizer keeps your name, email, and shift count for ${HISTORY_YEARS} years to thank you and invite you back.`
    : `We delete your details ${PHONE_DAYS} days after the event.`;
  return `${who} ${keep}`;
}

export type PublicShift = {
  id: string;
  title: string;
  when: string;
  startsAt: string;
  endsAt: string;
  description: string | null;
  spotsLeft: number;
  /** No one under 18 (this shift's own switch, or its sign-up's). */
  adultsOnly: boolean;
  /** For minors: the youngest age allowed. */
  minAge: number | null;
  /** Spots saved for adults (18+) that the shift still needs: under-18s can't take them. */
  adultsNeeded: number;
  /** All of the shift's spots (max_capacity), for the job list's "Needs people" tag (VS6). */
  capacity?: number;
};
/** Something to bring (Desserts), how many are still needed, and who's bringing what so far. */
export type PublicItem = {
  id: string;
  name: string;
  left: number;
  needed: number;
  /** The organizer's note for volunteers ("Drop off at the front office by 4 PM"), links tappable. */
  note?: string | null;
};
export type PublicStation = {
  id: string;
  name: string;
  location: string | null;
  /** A volunteer event: "Report to" or "Drop-off", said before the place (12e). Other kinds show the place alone. */
  placeLabel?: "Report to" | "Drop-off" | null;
  /** A volunteer event's job: spots per shift kept for adults (C3). */
  minAdults?: number | null;
  instructions: string | null;
  /** No one under 18 on this sign-up's shifts. */
  adults_only: boolean;
  shifts: PublicShift[];
  /** A station of items to bring instead of times. */
  items: PublicItem[];
};

/** Someone the booker adds, each on their own shifts. */
type Person = { key: number; name: string; minor: boolean; age: string; email: string; phone: string; shifts: string[] };
type Part = "shifts" | "items";
type Step =
  | { kind: "who" }
  | { kind: "pick"; i: number }
  | { kind: "details"; i: number }
  | { kind: "review" }
  // A volunteer event's step-through (owner VS5): "How would you like to help?", a person's job list, one job's page,
  // and the booker's details on their own screen. Each is a view of the same picks; nothing new is saved.
  | { kind: "help" }
  | { kind: "list"; i: number; part: Part }
  | { kind: "job"; i: number; id: string }
  | { kind: "you" };
const BOOKER = -1;
/** How many boxes in a form the browser won't send yet (empty or in the wrong format). */
const countInvalid = (form: HTMLFormElement) =>
  [...form.elements].filter((el) => (el as HTMLInputElement).willValidate && !(el as HTMLInputElement).validity.valid).length;
/** The step's name in the address bar (?step=), so each step is its own history entry. */
/**
 * The step-through's own record of this page's history entries: which one we're on (0 is the first step), the step each
 * one up to here shows, and a few one-shot flags. Kept in one object with methods so the page's handlers can update it.
 */
class StepHistory {
  at = 0;
  trail: Step[];
  /** After Confirm: Back leaves the page. */
  done = false;
  /** A Back or Forward landed on the review: send "Your details" again so today's checks run. */
  recheck = false;
  /** The next step replaces this entry instead of adding one (the review after a passed recheck). */
  replaceNext = false;
  /**
   * Back reached the first screen with picks, and a copy of it was pushed so the next Back stays here (spec 2026-12-10
   * signup start, 2.10). Cleared by any new step.
   */
  guarded = false;
  constructor(first: Step) {
    this.trail = [first];
  }
  /** Record a step: a new entry, or this one replaced. Returns the entry's index. */
  record(to: Step, replace: boolean) {
    const swap = replace || this.replaceNext;
    this.replaceNext = false;
    this.guarded = false;
    if (!swap) {
      this.at += 1;
      this.trail = this.trail.slice(0, this.at);
    }
    this.trail[this.at] = to;
    return { at: this.at, swap };
  }
  /** Landed on an entry by Back or Forward. */
  landed(at: number, to: Step) {
    this.at = at;
    this.trail = this.trail.slice(0, at + 1);
    this.trail[at] = to;
  }
  /** How many entries back `to` is, when it's one or two back. */
  stepsBackTo(to: Step) {
    for (let n = 1; n <= 2 && this.at - n >= 0; n++) if (JSON.stringify(this.trail[this.at - n]) === JSON.stringify(to)) return n;
    return 0;
  }
  setFlags(flags: Partial<Pick<StepHistory, "done" | "recheck" | "replaceNext" | "guarded">>) {
    Object.assign(this, flags);
  }
}

const stepName = (s: Step) => (s.kind === "list" ? s.part : s.kind === "you" ? "details" : s.kind === "details" ? "add" : s.kind);
function stepUrl(s: Step) {
  const url = new URL(window.location.href);
  url.searchParams.set("step", stepName(s));
  return `${url.pathname}${url.search}`;
}
/** The review's per-person links: 44 px tall to tap. */
const reviewLink = "inline-flex min-h-11 items-center underline-offset-4 hover:underline";

/** The first question: who this sign-up is for. "children": a parent or guardian signs up only their child or children. */
type Signing = "me" | "others" | "children";
const SIGNING_LABEL: Record<Signing, string> = { me: "Just me", others: "Me and others", children: "Only my child or children" };

/**
 * The public sign-up, a step at a time: first who it's for (just me, me and others, or only my child or children);
 * then your shifts and details (only your details, as the parent or guardian, when it's only your children); then
 * each person you're adding (their details, then their shifts); then a review of everyone before anything is saved.
 */
export function SignupForm({
  action,
  spots,
  stations,
  disabled,
  opensOn,
  keepsHistory = false,
  via,
  more,
  moreBelow = false,
  initialShift,
  moreShifts = [],
  prefill,
  startMinor = false,
  footer,
  vol = false,
  tz = "America/Chicago",
  zone,
  startChild = false,
}: {
  /**
   * Arriving with `?who=children` (the confirm step's "Signing up your child?", or the under-13 link): only children,
   * the link's shift going to the first child, and the parent's details first (spec 2026-12-10 signup start).
   */
  startChild?: boolean;
  action: (prev: SignupState, formData: FormData) => Promise<SignupState>;
  /** Spots left on each shift right now (checked again on the review screen). */
  spots: () => Promise<Record<string, number>>;
  stations: PublicStation[];
  disabled?: boolean;
  /**
   * Sign-up opens later ("Mon, Jan 4"): the shifts and items to bring are shown read-only with what's left, with no
   * details form or buttons, and a closing line saying when to come back.
   */
  opensOn?: string;
  /** The account keeps a 2-year volunteer history (packages with volunteer tracking). */
  keepsHistory?: boolean;
  /** Where the visitor came from (the link's ?via=), sent on for the names-free count of sign-ups by source. */
  via?: string;
  /** "More ways to help" (streamed in by the page), shown below the form and below "You're signed up". */
  more?: ReactNode;
  /** The account's organization page is on: a full shift points down to "More ways to help". */
  moreBelow?: boolean;
  /** A shift to start checked (arriving from another event's "More ways to help" or the organization page). */
  initialShift?: string;
  /**
   * With `startChild`: more shifts from the under-13 link (`?who=children&shift=…&shift=…`), checked by the page; the
   * open ones go to the first child with `initialShift`.
   */
  moreShifts?: string[];
  /**
   * Details this device remembers for this account: name and email, and the phone's last four digits (the number
   * itself stays on the server and is read again when the form is sent). `differentHref`: the form without them.
   */
  prefill?: { name: string; email: string; phoneEnding: string | null; differentHref: string };
  /** Arriving from the confirm step's "Under 18? Use the full sign-up form": "I'm under 18" starts checked. */
  startMinor?: boolean;
  /** A line under the form ("Already signed up?"), hidden once they've signed up (the confirmation has its own). */
  footer?: ReactNode;
  /** A volunteer event: the new words and layout. Other kinds keep main's (owner row 46). */
  vol?: boolean;
  /** The event's time zone, for a job's hours on the job list ("4:00–8:00 PM"). */
  tz?: string;
  /** "Central Time": said once above the job list. */
  zone?: string;
}) {
  const [state, formAction, sending] = useActionState(action, {});
  // The sign-up kiosk (src/app/kiosk): its own cookie proves the device, so there's no bot check, and no confirmation
  // screen here (the kiosk shows its own).
  const kiosk = useKiosk();
  // Confirm tapped before the security check finished: wait for it (the button shows it's working) and then send,
  // rather than coming back with "Please wait a moment" (owner, 2026-12-10).
  const [checking, setChecking] = useState(false);
  const pending = sending || checking;
  const sendChecked = async (form: HTMLFormElement) => {
    if (!kiosk) {
      setChecking(true);
      await waitForBotCheck(form);
      setChecking(false);
    }
    const data = new FormData(form);
    startTransition(() => formAction(data));
  };
  const pathname = usePathname();
  const [startedAt] = useState(() => Date.now());
  // "I'm under 18" checked by them on this page (not arriving checked from the confirm step's link).
  const [minorChecked, setMinorChecked] = useState(false);
  // The review has been reached once: "Back to review" means something from then on.
  const [reviewed, setReviewed] = useState(false);
  // People whose shifts are picked: only they count as added (the one being filled in is "adding").
  const [savedKeys, setSavedKeys] = useState<Set<number>>(new Set());
  // Picks dropped by choosing "Only my child or children" ("Your 2 picks were cleared…").
  // The link's other open shifts, for the first child only.
  const [extraShifts] = useState(() =>
    startChild
      ? [...new Set(moreShifts)].filter((id) => id !== initialShift && stations.some((st) => st.shifts.some((sh) => sh.id === id && sh.spotsLeft > 0)))
      : [],
  );
  const [clearedNote, setClearedNote] = useState<string | null>(() => {
    const sh = startChild && initialShift ? stations.flatMap((st) => st.shifts.map((x) => ({ x, st }))).find((r) => r.x.id === initialShift) : undefined;
    if (!sh) return null;
    // (signup start, R19) a shift that filled since the link was made says so; nothing is held on the server (R22).
    return sh.x.spotsLeft > 0
      ? extraShifts.length
        ? `For your child: ${extraShifts.length + 1} shifts. Not held yet: they're saved when you confirm.`
        : `For your child: ${sh.st.name}, ${shortWhen(sh.x.when)}. Not held yet: it's saved when you confirm.`
      : `${sh.st.name}, ${shortWhen(sh.x.when)} filled up. Pick another shift for your child on the next step.`;
  });
  const hasItems = stations.some((st) => st.items.length > 0);
  const hasShifts = stations.some((st) => st.shifts.length > 0);
  // Who it's for is asked first while sign-up is open and there are shifts to pick (people added need a shift).
  const asks = hasShifts && !opensOn && !disabled;
  const [signing, setSigning] = useState<Signing | null>(asks ? (startChild ? "children" : "me") : null);
  const childOnly = signing === "children";
  // A volunteer event's open sheet is a step-through (owner VS4, VS5): one column at every width, a step at a time.
  const stepped = vol && !opensOn;
  // A part with only one job (or one list of items) has nothing to choose between: the booker's list opens that job's
  // page instead of a one-row list (owner VS13). People added keep their list (it holds "Same shifts as you").
  const onlyJob = (part: Part) => {
    const xs = stations.filter((st) => (part === "items" ? st.items.length > 0 : st.shifts.length > 0));
    return xs.length === 1 ? xs[0] : null;
  };
  const single = (s: Step): Step => {
    const one = stepped && s.kind === "list" && s.i === BOOKER ? onlyJob(s.part) : null;
    return one ? { kind: "job", i: BOOKER, id: one.id } : s;
  };
  // Where picking starts for the booker: "How would you like to help?" when the event has both parts, else its one list.
  // Only children: the parent picks nothing, so straight to their details.
  const startFor = (mode: Signing | null): Step =>
    mode === "children"
      ? { kind: "you" }
      : hasShifts && hasItems
        ? { kind: "help" }
        : single({ kind: "list", i: BOOKER, part: hasShifts ? "shifts" : "items" });
  // (signup start) no "Who are you signing up?" page. Everyone starts on the shifts as "Just me"; a shared shift link starts on
  // that shift's job page; the confirm step's "Signing up your child?" starts on the parent's details.
  const [initialStep] = useState<Step>(() =>
    !stepped
      ? asks
        ? { kind: "who" }
        : { kind: "pick", i: BOOKER }
      : asks && startChild
        ? { kind: "you" }
        : startFor(asks ? "me" : null),
  );
  const [whoOpen, setWhoOpen] = useState(false);
  // (signup start, owner SS2) "Who's working these shifts?" on Your details. Nothing chosen for someone on the
  // default "Just me"; "Me" when they chose who themselves; "I'm under 18…" from the confirm step's under-18 link.
  type Answer = "me" | "child" | "teen";
  const [answer, setAnswer] = useState<Answer | null>(startMinor ? "teen" : startChild ? "child" : null);
  const [asked, setAsked] = useState(false); // tried to go on without answering
  // (signup start, SS5) the answer came from the question itself ("No, for my child"), not from choosing "Only my
  // child or children" on the who line. Only then does the question stay on screen in that mode.
  const [byQuestion, setByQuestion] = useState(false);
  // (signup start, R1, SS6) the people whose age box has been left (the moved-shift check runs only then), and a tap on
  // the way on while a moved shift is still to be sorted out.
  const [ageLeftKeys, setAgeLeftKeys] = useState<Set<number>>(new Set());
  const [sortTried, setSortTried] = useState(false);
  // (signup start, T2) the banner and its Undo belong to the page where the answer was given; leaving it drops them
  // (the who line and the bar carry the result from then on).
  const [noteOn, setNoteOn] = useState<string | null>(startChild ? "you" : null);
  // (signup start, T3) people added as "your child" keep the child form, even once the sign-up becomes "Me and others".
  const [childKeys, setChildKeys] = useState<Set<number>>(new Set());
  // (signup start, T10) the child link's shift had filled.
  // (signup start, T4) the step's form still has an empty required box, so the bar's button takes the not-ready look.
  const [formBad, setFormBad] = useState(false);
  const watchForm = (el: HTMLFormElement | null) => {
    if (el) requestAnimationFrame(() => setFormBad(countInvalid(el) > 0));
  };
  const [linkFull] = useState(() => Boolean(startChild && initialShift && stations.some((st) => st.shifts.some((sh) => sh.id === initialShift && sh.spotsLeft <= 0))));
  // (signup start, T10) "filled up" is a warning, not news.
  const noteTone = linkFull && clearedNote?.includes("filled up") ? ("warning" as const) : undefined;
  // The sign-up as it was before a move, for Undo (and Back from "Your child").
  // It holds the booker's own details too: a move or a takeover turns them into the parent (adult, no age), and Undo must
  // give a teen back their name, age, and "under 18" (built check, Engineer 1).
  type Snap = {
    mine: string[];
    carry: string[];
    signing: Signing | null;
    people: Person[];
    answer: Answer | null;
    step: Step;
    me?: { name: string; email: string; phone: string; minor: boolean; age: string };
    minorChecked?: boolean;
    ageLeft?: boolean;
  };
  const [snap, setSnap] = useState<Snap | null>(() =>
    // (signup start, R22) the child link's Undo gives the shift back to "Just me".
    startChild && initialShift && stations.some((st) => st.shifts.some((sh) => sh.id === initialShift && sh.spotsLeft > 0))
      ? { mine: [initialShift, ...extraShifts], carry: [], signing: "me", people: [], answer: null, step: startFor("me") }
      : null,
  );
  const [step, setStepNow] = useState<Step>(initialStep);
  const [problem, setProblem] = useState<string | null>(null);
  // How many boxes the browser found empty after a tap on the way on (the step-through's bar counts them).
  const [missing, setMissing] = useState(0);
  // The booker.
  const [me, setMe] = useState({ name: prefill?.name ?? "", email: prefill?.email ?? "", phone: "", minor: startMinor, age: "" });
  // The confirm step's "Signing up your child?" carries what was typed there in this tab's session storage (never the
  // address), read once here and then removed.
  useEffect(() => {
    if (!startChild) return;
    try {
      const key = carryKey(pathname);
      const raw = sessionStorage.getItem(key);
      if (!raw) return;
      sessionStorage.removeItem(key);
      const typed = JSON.parse(raw) as { name?: string; email?: string; phone?: string };
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMe((prev) => ({
        ...prev,
        name: prev.name || (typed.name ?? "").slice(0, 200),
        email: prev.email || (typed.email ?? "").slice(0, 320),
        phone: prev.phone || (typed.phone ?? "").slice(0, 40),
      }));
    } catch {
      // Storage blocked or unreadable: the boxes stay empty.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The remembered phone ("Phone ending 0142") until they choose to type another, for an adult only.
  const [phoneOnFile, setPhoneOnFile] = useState(Boolean(prefill?.phoneEnding));
  // Only while the email is still the remembered one (the server checks the same).
  const usesPhoneOnFile =
    phoneOnFile && !me.minor && Boolean(prefill?.phoneEnding) && me.email.trim().toLowerCase() === (prefill?.email ?? "").trim().toLowerCase();
  // A shift picked from a shared link ("?shift="): checked for the booker, or for the first child when it's only children.
  const [linkShift] = useState(() =>
    initialShift && stations.some((st) => st.shifts.some((sh) => sh.id === initialShift && sh.spotsLeft > 0)) ? initialShift : null,
  );
  const [mine, setMine] = useState<string[]>(linkShift && !startChild ? [linkShift] : []);
  // (signup start) shifts waiting for the first child ("Only my child or children" chosen after picking, or the move link).
  const [carry, setCarry] = useState<string[]>(startChild ? [...(linkShift ? [linkShift] : []), ...extraShifts] : []);
  // Items to bring they've picked, with what they'll bring ("Brownies"). Just for the booker.
  const [pickedItems, setPickedItems] = useState<Map<string, string>>(new Map());
  const [people, setPeople] = useState<Person[]>([]);
  const [nextKey, setNextKey] = useState(1);
  const [latest, setLatest] = useState<Record<string, number> | null>(null);
  const [consent, setConsent] = useState(false);
  // The booker has left the age box (or tried to go on): only then does "a parent or guardian needs to sign you up" show.
  const [ageLeft, setAgeLeft] = useState(false);
  // Someone under 18 who says they're under 13 stops here: an adult signs them up (the database refuses it too).
  const bookerTooYoung = me.minor && needsAdult(me.age);

  // The step-through's history (VS5): each step gets its own entry, so the phone's Back goes back one step and the
  // picks stay (they live here, in the form's state, until Confirm; nothing new is saved). pushState keeps Next's router
  // in step with the address bar (node_modules/next/dist/docs, "Native History API"). Only ?step= changes, on the same
  // page, so nothing remounts the form, and a server refresh renders this same page (E10).
  const resolve = (next: Step, mode: Signing | null): Step =>
    !stepped || next.kind !== "pick" ? single(next) : next.i === BOOKER ? startFor(mode) : { kind: "list", i: next.i, part: "shifts" };
  // This page's history entries (see StepHistory). Each entry also carries the key of the person it's about, so an entry
  // for someone since removed can't open someone else.
  const [book] = useState(() => new StepHistory(initialStep));
  const same = (x: Step, y: Step) => JSON.stringify(x) === JSON.stringify(y);
  const keyFor = (to: Step) =>
    "i" in to && to.i !== BOOKER ? (people[to.i]?.key ?? (to.i === people.length ? nextKey : undefined)) : undefined;
  const setStep = (next: Step, mode: Signing | null = signing, { replace = false } = {}) => {
    const to = resolve(next, mode);
    setStepNow(to);
    setMissing(0);
    if (!stepped) return;
    const { at, swap } = book.record(to, replace);
    const entry = { vs: to, vsAt: at, vsKey: keyFor(to) };
    if (swap) window.history.replaceState(entry, "", stepUrl(to));
    else window.history.pushState(entry, "", stepUrl(to));
    window.scrollTo(0, 0);
  };
  // A page's own way back ("‹ All jobs", "Save and pick more") returns to the entry it names when that's one or two
  // entries back, so the phone's Back and the page agree and no extra entry piles up; otherwise it opens the step.
  const goBack = (target: Step) => {
    const to = resolve(target, signing);
    const n = book.stepsBackTo(to);
    if (n) window.history.go(-n);
    else setStep(to);
  };
  // What Back reads: the newest people, picks, and checks (the listener is added once).
  const live = useRef({
    people: [] as Person[],
    savedKeys: new Set<number>(),
    reviewed: false,
    signing: null as Signing | null,
    gate: ((count: number) => ({ to: { kind: "review" }, count })) as (count: number) => { to: Step; problem?: string; submit?: boolean },
    step: initialStep as Step,
    picked: false,
  });
  useEffect(() => {
    if (!stepped) return;
    // This page's first entry is its first step. A reload on a later step starts there again, without the old ?step=
    // (the picks lived in the page).
    const url = new URL(window.location.href);
    url.searchParams.delete("step");
    // `?who=children` is read once (the page passed it in as startChild) and taken out of the address, so a reload or a
    // shared copy of this address starts as everyone else does.
    url.searchParams.delete("who");
    const path = url.pathname;
    // One tick later, once Next has set up its own history handling (its effects run after this one): it then adds its
    // marker to this entry, and coming back to it by Back restores the page instead of reloading it.
    const first = window.setTimeout(() => window.history.replaceState({ vs: initialStep, vsAt: 0 }, "", `${url.pathname}${url.search}`), 0);
    const onPop = (e: PopStateEvent) => {
      const st = e.state as { vs?: Step; vsAt?: number; vsKey?: number } | null;
      if (book.done) {
        // Signed up: keep going back past the steps (and any "#more" jumps) to this page's first entry.
        if (st?.vs && (st.vsAt ?? 0) > 0) window.history.go(-(st.vsAt ?? 0));
        else if (!st?.vs && window.location.pathname === path && window.location.hash) window.history.back();
        return;
      }
      // Not one of the steps' entries (a jump to "#more" on the same page): keep the step and its picks.
      if (!st?.vs) return;
      const { people: ps, savedKeys: saved, reviewed: wasReviewed, signing: mode, gate, step: shown } = live.current;
      let to: Step = st.vs;
      const at = st.vsAt ?? 0;
      // Going back past someone being added (their shifts not picked yet) drops them, as the page's own Back does.
      let count = ps.length;
      const last = ps.length - 1;
      if (last >= 0 && !saved.has(ps[last].key) && !("i" in to && to.i === last)) {
        setPeople((prev) => prev.slice(0, -1));
        count = last;
      }
      // An entry for someone who's gone, or whose place in the list is someone else's now: the review.
      if ("i" in to && to.i !== BOOKER && (to.i >= count || (st.vsKey !== undefined && ps[to.i]?.key !== st.vsKey)))
        to = wasReviewed ? { kind: "review" } : startFor(mode);
      // Only children: the parent picks nothing, so their own picking pages don't come back. "Who are you signing up?"
      // is only for before anyone's added, as today.
      if (mode === "children" && (to.kind === "help" || ((to.kind === "list" || to.kind === "job") && to.i === BOOKER))) to = startFor(mode);
      if (to.kind === "who" && count > 0) to = wasReviewed ? { kind: "review" } : startFor(mode);
      // The step-through has no "who" page: it opens in place on the who line, so it's never a history entry.
      if (to.kind === "who") to = startFor(mode);
      // Going Back, an entry that now leads to the step already on screen, or forward to the review, is skipped: it's
      // marked with where it leads (for Forward) and Back goes on, so Back never shows the same page or jumps ahead.
      if (at < book.at && !same(to, st.vs) && (same(to, shown) || to.kind === "review")) {
        window.history.replaceState({ vs: to, vsAt: at, vsKey: "i" in to && to.i !== BOOKER ? ps[to.i]?.key : undefined }, "", stepUrl(to));
        window.history.back();
        return;
      }
      let problem: string | null = null;
      if (to.kind === "review") {
        const g = gate(count);
        to = g.to;
        problem = g.problem ?? null;
        book.setFlags({ recheck: Boolean(g.submit) });
      }
      if (!same(to, st.vs))
        window.history.replaceState({ vs: to, vsAt: at, vsKey: "i" in to && to.i !== BOOKER ? ps[to.i]?.key : undefined }, "", stepUrl(to));
      book.landed(at, to);
      setProblem(problem);
      setMissing(0);
      setStepNow(to);
      window.scrollTo(0, 0);
      // Back to the first screen with picks (2.10): push a copy of it, so the phone's next Back lands here again with the
      // picks kept instead of leaving the page; the Back after that leaves.
      if (at === 0 && live.current.picked && !book.guarded) {
        const { at: copyAt } = book.record(to, false);
        book.setFlags({ guarded: true });
        window.history.pushState({ vs: to, vsAt: copyAt }, "", `${path}${new URL(window.location.href).search}`);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("popstate", onPop);
    };
    // Once: the listener reads the newest state through `live`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Landing on the review by Back or Forward: send "Your details" again, the way "Review and confirm" does, so today's
  // checks run (the boxes, the age, something picked); the review only opens when they pass.
  useEffect(() => {
    if (!book.recheck || step.kind !== "you") return;
    book.setFlags({ recheck: false });
    const form = document.querySelector<HTMLFormElement>("[data-you-form]");
    if (!form) return;
    const button =
      form.querySelector<HTMLButtonElement>('button[type="submit"][value="finish"]:not(:disabled)') ??
      form.querySelector<HTMLButtonElement>('button[type="submit"]:not([value="add"]):not(:disabled)');
    book.setFlags({ replaceNext: true });
    form.requestSubmit(button ?? undefined);
    book.setFlags({ replaceNext: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  // After Confirm, the phone's Back leaves the page in one tap: go back to this page's first entry now.
  useEffect(() => {
    if (!stepped || !state.confirmed || book.done) return;
    book.setFlags({ done: true });
    if (book.at > 0) window.history.go(-book.at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(state.confirmed)]);
  // The heading is in full on the sheet's first screens and short after (spec section 3); a new step's heading takes
  // the focus, so a screen reader starts at the new question (L35).
  const firstRender = useRef(true);
  useEffect(() => {
    if (!stepped) return;
    const full =
      !state.confirmed &&
      // (signup start, R9) the full header on the start screen only; every step after it, Your details included, is short.
      (step.kind === "who" || step.kind === "help" || (initialStep.kind !== "you" && JSON.stringify(step) === JSON.stringify(initialStep)));
    setSheetHeadingCompact(!full);
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    document.querySelector<HTMLElement>("[data-step-heading]")?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, Boolean(state.confirmed)]);
  // After Confirm: the confirmation's heading takes the focus at the top (L35); a refused send's message takes it where
  // it is, under the review (L41).
  useEffect(() => {
    if (!stepped) return;
    if (state.confirmed) {
      window.scrollTo(0, 0);
      document.getElementById("signed-up")?.focus({ preventScroll: true });
    } else if (state.error) {
      const box = document.querySelector<HTMLElement>("[data-form-message]");
      box?.scrollIntoView({ block: "center" });
      box?.focus({ preventScroll: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const shiftList = stations.flatMap((st) => st.shifts.map((sh) => ({ ...sh, station: st })));
  const shiftById = new Map(shiftList.map((s) => [s.id, s]));
  // The kiosk: its screen 11 gets the first name, the masked email, and what was picked (from here: the server returns
  // nothing else); an ended kiosk or closed sign-up goes to its own screen; anything picked or typed makes Start over
  // ask first; and the open spots it fetches every 30 seconds stand in for the page's.
  useEffect(() => {
    if (!kiosk) return;
    if (state.kiosk) {
      const line = (id: string) => ({ title: shiftById.get(id)?.station.name ?? "A shift", detail: shortWhen(shiftById.get(id)?.when ?? "") });
      const picked = [
        ...mine.map(line),
        ...stations.flatMap((st) => st.items.filter((it) => pickedItems.has(it.id)).map((it) => ({ title: `Bringing ${it.name}`, detail: st.name }))),
        ...people.flatMap((p) => p.shifts.map((id) => ({ ...line(id), title: `${p.name.trim().split(/\s+/)[0]}: ${line(id).title}` }))),
      ];
      kiosk.done(state.kiosk, picked);
    } else if (state.kioskStop) kiosk.stop(state.kioskStop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const typed = Boolean(mine.length || carry.length || pickedItems.size || people.length || me.name || me.email || me.phone || me.age || me.minor || consent);
  useEffect(() => {
    kiosk?.dirty(typed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (kiosk?.spots) setLatest(kiosk.spots);
  }, [kiosk?.spots]);
  const shiftsOf = (who: number) => (who === BOOKER ? mine : (people[who]?.shifts ?? []));
  const ageOf = (who: number) => {
    const p = who === BOOKER ? me : people[who];
    return p?.minor && p.age ? Number(p.age) : null;
  };
  const minorOf = (who: number) => (who === BOOKER ? me.minor : (people[who]?.minor ?? false));
  // Spots left for one person: the shift's open spots, less the rest of the group's picks.
  const spotsFor = (shiftId: string, who: number) => {
    const open = latest?.[shiftId] ?? shiftById.get(shiftId)?.spotsLeft ?? 0;
    const others = [BOOKER, ...people.map((_, j) => j)].filter((j) => j !== who && shiftsOf(j).includes(shiftId)).length;
    return open - others;
  };
  const whyNot = (shiftId: string, who: number) => {
    const s = shiftById.get(shiftId);
    if (!s) return null;
    const rule = ineligibleReason({ minor: minorOf(who), age: ageOf(who) }, s);
    if (rule || !minorOf(who) || !s.adultsNeeded) return rule;
    // Spots saved for adults: adults in this group picking the shift count toward them first, like the server.
    const groupAdults = [BOOKER, ...people.map((_, j) => j)].filter((j) => j !== who && !minorOf(j) && shiftsOf(j).includes(shiftId)).length;
    return spotsFor(shiftId, who) <= Math.max(0, s.adultsNeeded - groupAdults) ? "Open spots are for adults (18+)" : null;
  };
  // A shift that's at the same time as one this person already picked: "Same time as your Concessions shift".
  const clash = (shiftId: string, who: number) => {
    const s = shiftById.get(shiftId);
    const other = s && shiftsOf(who).map((id) => shiftById.get(id)).find((o) => o && o.id !== shiftId && shiftsOverlap(o, s));
    if (!other) return null;
    return `Same time as ${who === BOOKER ? "your" : `${firstName(who)}'s`} ${other.station.name} shift`;
  };
  // Why a shift can't be checked for this person right now.
  const blockedFor = (shiftId: string, who: number) => whyNot(shiftId, who) ?? clash(shiftId, who);
  const firstName = (who: number) => (who === BOOKER ? "you" : people[who]?.name.trim().split(/\s+/)[0] || "them");
  const anyMinor = me.minor || people.some((p) => p.minor);

  const goReview = async ({ replace = false } = {}) => {
    setProblem(null);
    setClearedNote(null);
    setReviewed(true);
    setStep({ kind: "review" }, signing, { replace });
    setLatest(await spots());
  };
  // Landing on the review by Back or Forward (the step-through): today's checks for each person added, as their own
  // steps make them, then "Your details" sent again for the booker's (see `recheck`).
  // `count`: how many people are still in the group (Back may have just dropped someone being added).
  const reviewGate = (count = people.length): { to: Step; problem?: string; submit?: boolean } => {
    for (let i = 0; i < Math.min(count, people.length); i++) {
      const p = people[i];
      if (me.minor && p.minor && needsAdult(p.age)) return { to: { kind: "details", i }, problem: addedTooYoung(p.name) };
      if (!p.name.trim() || (p.minor && !p.age.trim()) || (me.minor && p.minor && !p.email.trim())) return { to: { kind: "details", i } };
      if (p.shifts.length === 0) return { to: { kind: "list", i, part: "shifts" }, problem: `Pick at least one shift for ${firstName(i)}.` };
      const overlap = p.shifts.find((id) => clash(id, i));
      if (overlap) {
        const sh = shiftById.get(overlap)!;
        return {
          to: { kind: "list", i, part: "shifts" },
          problem: `${firstName(i)} has two shifts at the same time (${sh.station.name}, ${sh.when}). ${vol ? "Uncheck" : "Untick"} one to go on.`,
        };
      }
    }
    return { to: { kind: "you" }, submit: true };
  };

  useEffect(() => {
    live.current = { people, savedKeys, reviewed, signing, gate: reviewGate, step, picked: mine.length + pickedItems.size + carry.length + people.length > 0 };
  });
  useEffect(() => {
    if (clearedNote && noteOn && step.kind !== noteOn) {
      // T2: the banner belongs to the page where the answer was given.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setClearedNote(null);
      setNoteOn(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  // Signing up only children: each one starts as under 18, and the first gets the shared link's shift.
  const addPerson = (mode: Signing | null = signing, movedIds?: string[]) => {
    const kids = mode === "children";
    const moved = movedIds ?? (people.length === 0 ? carry : []);
    setPeople((prev) => [...prev, { key: nextKey, name: "", minor: kids || moved.length > 0, age: "", email: "", phone: "", shifts: moved }]);
    if (kids || moved.length > 0) setChildKeys((prev) => new Set(prev).add(nextKey));
    setNextKey((n) => n + 1);
    setStep({ kind: "details", i: people.length });
  };
  const removePerson = (i: number) => {
    setPeople((prev) => prev.filter((_, j) => j !== i));
    // The last child gone: back to the parent's details, the step before. Otherwise the review takes this entry's place,
    // so the next Back goes somewhere (entries for whoever was removed land on the review too).
    if (childOnly && people.length === 1) setStep({ kind: "pick", i: BOOKER });
    else void goReview({ replace: true });
  };
  // The answer to "Who are you signing up?". Only children: no shifts or items for the parent (a shared link's shift
  // moves to the first child), and the parent is an adult. Otherwise the shared link's shift is the booker's again.
  const shiftWords = (n: number) => `${n} ${n === 1 ? "shift" : "shifts"}`;
  const takeSnap = (): Snap => ({ mine, carry, signing, people, answer, step, me, minorChecked, ageLeft });
  // (signup start) give shifts to the first child. Nothing is cleared; items stay the parent's; a kept shift makes it
  // "Me and others". The note says what happened, with Undo.
  const moveToChild = (ids: string[], { note = true } = {}) => {
    if (!snap) setSnap(takeSnap());
    const kept = mine.filter((id) => !ids.includes(id));
    const all = [...new Set([...carry, ...ids])];
    setCarry(all);
    setMine(kept);
    setSigning(kept.length ? "others" : "children");
    setAnswer("child");
    setMe((prev) => ({ ...prev, minor: false, age: "" }));
    setMinorChecked(false);
    setProblem(null);
    if (note) {
      setClearedNote(all.length === 1 ? "Your shift goes to your child" : `Your ${all.length} shifts go to your child`);
      setNoteOn("you");
    }
    return { kept, all };
  };
  // Undo a move: the sign-up exactly as it was before it, on the step it was made from.
  const undoMove = () => {
    if (!snap) return;
    setMine(snap.mine);
    setCarry(snap.carry);
    setSigning(snap.signing);
    setPeople(snap.people);
    setAnswer(snap.answer);
    if (snap.me) setMe(snap.me);
    if (snap.minorChecked !== undefined) setMinorChecked(snap.minorChecked);
    if (snap.ageLeft !== undefined) setAgeLeft(snap.ageLeft);
    setClearedNote(null);
    setSnap(null);
    setProblem(null);
    if (step.kind !== snap.step.kind) goBack(snap.step);
  };
  // Shifts waiting for the child come back to the parent (choosing "Me", "I'm under 18…", or Just me again).
  const takeBack = (mode: Signing) => {
    setMine((prev) => [...new Set([...prev, ...carry])]);
    setCarry([]);
    setSigning(mode);
    setClearedNote(null);
    setSnap(null);
  };
  const choose = (mode: Signing) => {
    setProblem(null);
    setWhoOpen(false);
    setByQuestion(false);
    // (signup start, R5) with people added, Change keeps everyone. To "Me and others": your own picks next (today's
    // "Take a shift or bring something too"); to only children: allowed only when you have no shift of your own.
    if (people.length > 0) {
      if (mode === "others" && childOnly) return takeShiftToo();
      setSigning(mode);
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-who-change]")?.focus());
      return;
    }
    if (mode === "children") {
      setClearedNote(null);
      if (mine.length) moveToChild(mine);
      else setSigning("children");
      setAnswer(mine.length || carry.length ? "child" : null);
      setStep({ kind: "pick", i: BOOKER }, "children");
      return;
    }
    // Just me or Me and others, chosen by them: "Me" is their answer on Your details.
    if (carry.length && people.length === 0) takeBack(mode);
    else setSigning(mode);
    // (signup start, severity 1, 16b) the picks stay where they are, and the note says so.
    if (mode === "others" && signing === "me" && (mine.length || pickedItems.size))
      setClearedNote(`${mine.length === 1 && !pickedItems.size ? "Your shift stays" : "Your picks stay"} yours. You'll add others after your details.`);
    if (mode === "others" && signing === "me" && (mine.length || pickedItems.size)) setNoteOn(step.kind);
    if (answer !== "teen") setAnswer("me");
    if (signing === "children") setStep({ kind: "pick", i: BOOKER }, mode);
    else requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-who-change]")?.focus());
  };
  // "Take a shift or bring something too" on the review of only children: the parent's own picks, children kept.
  const takeShiftToo = () => {
    setSigning("others");
    setProblem(null);
    setStep({ kind: "pick", i: BOOKER }, "others");
  };
  const setPerson = (i: number, change: Partial<Person>) => setPeople((prev) => prev.map((p, j) => (j === i ? { ...p, ...change } : p)));

  const below = (
    <SignedUpContext value={{ confirmed: Boolean(state.confirmed), booked: state.confirmed?.booked ?? [], carries: state.confirmed?.carriesOver ?? false }}>
      {more}
      {!state.confirmed && footer}
    </SignedUpContext>
  );
  if (state.confirmed)
    return (
      <>
        <Confirmed confirmed={state.confirmed} pathname={pathname} vol={stepped} bookerName={me.name} />
        {below}
      </>
    );

  // The group's count shows once someone's being added. Only people whose shifts are picked count; the one being filled
  // in shows as "adding". Only children: the parent takes no spot, so isn't counted.
  const saved = people.filter((p) => savedKeys.has(p.key)).length;
  // On the step-through, an added person's job list and job pages count as adding them too.
  const editing =
    step.kind === "details" || ((step.kind === "pick" || step.kind === "list" || step.kind === "job") && step.i !== BOOKER) ? people[step.i] : undefined;
  const adding = Boolean(editing && !savedKeys.has(editing.key));
  const progress = people.length > 0 && (
    <p className="flex items-center gap-2 rounded-md bg-brand-soft px-3 py-2 text-sm font-semibold" aria-live="polite">
      <span aria-hidden className="flex gap-1">
        {Array.from({ length: childOnly ? MAX_OTHERS : MAX_OTHERS + 1 }, (_, n) => {
          const filled = childOnly ? n < saved : n <= saved;
          const next = adding && n === (childOnly ? saved : saved + 1);
          return <span key={n} className={`size-2.5 rounded-full ${filled ? "bg-brand" : next ? "ring-2 ring-brand ring-inset" : "bg-border"}`} />;
        })}
      </span>
      {groupWords(saved, !childOnly, adding)}
    </p>
  );
  const addLabel = childOnly ? "Save and add another child" : "Save and add another person";

  // What a person has to pick before going on, in this page's words (an items-only page never says "shift").
  const pickFirst = !vol ? "Pick at least one shift or item above." : hasShifts ? (hasItems ? "Pick a shift or an item first" : "Pick a shift first") : "Pick an item first";
  // The two ways on from a person's shifts. "Review and confirm" is the one full-width filled button (L13), filled even
  // while a box is still empty (data-solid: tapping it says what's missing); adding
  // someone is a quiet link under it. "Me and others" with no one added yet: adding someone is the main way on.
  // People added always take shifts, so an items-only page doesn't offer it.
  const nextButtons = (who: number) => {
    const addFirst = who === BOOKER && signing === "others" && people.length === 0;
    const canAdd = hasShifts && people.length < MAX_OTHERS && signing !== "me";
    const waiting = who === BOOKER && !addFirst && mine.length === 0 && pickedItems.size === 0 && people.length === 0;
    if (!vol)
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-3">
            {addFirst && (
              <Button type="submit" name="next" value="add" disabled={disabled}>
                {addLabel}
              </Button>
            )}
            <Button type="submit" name="next" value="finish" variant={addFirst ? "secondary" : "primary"} disabled={disabled} data-enter-main>
              Review and confirm
            </Button>
            {!addFirst && people.length < MAX_OTHERS && signing !== "me" && (
              <Button type="submit" name="next" value="add" variant="secondary" disabled={disabled}>
                {addLabel}
              </Button>
            )}
          </div>
          {people.length >= MAX_OTHERS && (
            <p className="text-sm text-muted">
              That&apos;s the most for one sign-up: {childOnly ? `${MAX_OTHERS} people` : `you and ${MAX_OTHERS} others`}. To sign up more people, start a
              new sign-up after this one.
            </p>
          )}
          {who !== BOOKER && (
            <p className="text-sm">
              <button type="button" className="inline-flex min-h-11 items-center font-medium text-danger underline-offset-4 hover:underline" onClick={() => removePerson(who)}>
                Remove {firstName(who)}
              </button>
            </p>
          )}
        </div>
      );
    return (
    <div className="space-y-2">
      {addFirst ? (
        <Button type="submit" name="next" value="add" disabled={disabled} className="w-full text-base" data-solid>
          {addLabel}
        </Button>
      ) : (
        <Button type="submit" name="next" value="finish" disabled={disabled} className="w-full text-base" data-solid data-enter-main>
          Review and confirm
        </Button>
      )}
      {waiting && !disabled && <p className="text-center text-sm text-muted">{pickFirst}</p>}
      {(addFirst || canAdd) && (
        <p className="text-center">
          <button
            type="submit"
            name="next"
            value={addFirst ? "finish" : "add"}
            disabled={disabled}
            data-enter-main={addFirst || undefined}
            className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-brand underline underline-offset-4 disabled:opacity-50"
          >
            {addFirst ? "Review and confirm" : addLabel}
          </button>
        </p>
      )}
      {people.length >= MAX_OTHERS && (
        <p className="text-sm text-muted">
          That&apos;s the most for one sign-up: {childOnly ? `${MAX_OTHERS} people` : `you and ${MAX_OTHERS} others`}. To sign up more people, start a
          new sign-up after this one.
        </p>
      )}
      {who !== BOOKER && (
        <p className="text-sm">
          <button type="button" className="inline-flex min-h-11 items-center font-medium text-danger underline-offset-4 hover:underline" onClick={() => removePerson(who)}>
            Remove {firstName(who)}
          </button>
        </p>
      )}
    </div>
    );
  };

  // After a person's shifts: on to the review, or the next person.
  const onPicked = (who: number) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    advance(who, ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value);
  };
  const moved = (j: number) => {
    const p = people[j];
    return p && p.minor && p.age.trim() && ageLeftKeys.has(p.key) ? p.shifts.filter((id) => blockedFor(id, j)) : [];
  };
  const advance = (who: number, next: string | undefined) => {
    if (who === BOOKER && bookerTooYoung) {
      setProblem(null);
      return setAgeLeft(true);
    }
    // Only children: the parent's details, then the first child (or back to the review once there are some).
    if (who === BOOKER && childOnly) {
      setProblem(null);
      if (people.length === 0) addPerson();
      else void goReview();
      return;
    }
    // An adult can sign up just the people they add: no shift for themselves.
    const nothingForMe = mine.length === 0 && pickedItems.size === 0;
    if (who === BOOKER && me.minor && next === "add" && mine.length === 0) return setProblem("Pick a shift for yourself first. Then you can add other people.");
    if (who === BOOKER && nothingForMe && next !== "add" && (me.minor || people.length === 0)) return setProblem(pickFirst);
    // (signup start, SS6) a moved shift still to sort out sends them back to its box, for "Save and add another child" too.
    if (who !== BOOKER && stepped && moved(who).length) {
      setSortTried(true);
      setProblem(null);
      requestAnimationFrame(() => {
        const box = document.querySelector<HTMLElement>("[data-sort-box]");
        box?.scrollIntoView({ block: "center" });
        box?.focus({ preventScroll: true });
      });
      return;
    }
    if (who !== BOOKER && shiftsOf(who).length === 0) return setProblem(`Pick at least one shift for ${firstName(who)}.`);
    const overlap = shiftsOf(who).find((id) => clash(id, who));
    if (overlap) {
      const s = shiftById.get(overlap)!;
      return setProblem(`${who === BOOKER ? "You have" : `${firstName(who)} has`} two shifts at the same time (${s.station.name}, ${s.when}). ${vol ? "Uncheck" : "Untick"} one to go on.`);
    }
    setProblem(null);
    setClearedNote(null);
    if (who !== BOOKER) setSavedKeys((prev) => new Set(prev).add(people[who].key));
    if (next === "add") addPerson();
    else void goReview();
  };

  // The review's facts: who's flagged, whether Confirm can be used, and what's sent (the same on every layout).
  const reviewFacts = () => {
    // Walk the group in order: once a shift's spots are used up, later people on it are flagged.
    const used = new Map<string, number>();
    const flags = new Map<number, string[]>();
    for (const who of [BOOKER, ...people.map((_, j) => j)]) {
      for (const id of shiftsOf(who)) {
        const open = latest?.[id] ?? shiftById.get(id)?.spotsLeft ?? 0;
        const n = (used.get(id) ?? 0) + 1;
        used.set(id, n);
        const why = whyNot(id, who);
        if (n > open || why) flags.set(who, [...(flags.get(who) ?? []), id]);
      }
    }
    // The booker counts when they take a shift or bring something; an adult signing up only others is the contact.
    const meToo = mine.length > 0 || pickedItems.size > 0;
    const everyone = (meToo ? 1 : 0) + people.length;
    const blocked = flags.size > 0 || !latest || everyone === 0;
    // The permission words shown here are the words saved (the server picks the same version): an adult adding one
    // child sees that child's name (signup start, round 5).
    const consentWords = consentWording(me.minor, people.some((p) => p.minor), people.filter((p) => p.minor).map((p) => p.name));
    const payload: SignupPayload = {
      booker: { name: me.name, email: me.email, phone: usesPhoneOnFile ? PHONE_ON_FILE : me.phone, minor: me.minor, age: me.minor && me.age ? Number(me.age) : null },
      shiftIds: mine,
      items: [...pickedItems.entries()].map(([item, note]) => ({ item, note })),
      people: people.map((p) => ({
        name: p.name,
        minor: p.minor,
        age: p.minor && p.age ? Number(p.age) : null,
        email: p.email.trim(),
        phone: p.phone.trim(),
        shiftIds: p.shifts,
      })),
      consent,
    };
    return { flags, meToo, everyone, blocked, consentWords, payload };
  };

  // =========================================================================
  // A volunteer event's open sheet: the step-through (owner VS4-VS10). The same questions, picks, rules, and buttons as
  // the layout below, a step at a time, with what's picked and the way on always in the pinned bar.
  if (stepped) {
    const both = hasShifts && hasItems;
    const whose = (who: number) => (who !== BOOKER ? firstName(who) : people.length > 0 || signing === "others" ? "You" : undefined);
    const openFor = (st: PublicStation, who: number) => st.shifts.reduce((n, sh) => n + Math.max(spotsFor(sh.id, who), 0), 0);
    const itemsLeft = (st: PublicStation) => st.items.reduce((n, it) => n + Math.max(it.left, 0), 0);
    const picksOf = (who: number) => pickedWords(shiftsOf(who).length, who === BOOKER ? pickedItems.size : 0, whose(who));
    const tone = problem || missing ? ("danger" as const) : undefined;
    const missingWords = missing ? `Fill in the ${missing} marked ${missing === 1 ? "box" : "boxes"}` : null;
    const clear = () => {
      setProblem(null);
      setClearedNote(null);
    };
    const lower = (r: string) => r.charAt(0).toLowerCase() + r.slice(1);
    const heading = (text: ReactNode, size = "text-xl") => (
      <h2 data-step-heading tabIndex={-1} className={`${size} font-semibold leading-tight outline-none`}>
        {text}
      </h2>
    );
    // (signup start) ONE who line on every booker screen: "Signing up: Just me · Change" (names once people are added),
    // with "Signing up a child or others?" under it only while nothing is picked. "Change" opens today's three choices in
    // its place (no box around them); choosing closes it, as do "Keep …" and Esc.
    const teenNow = me.minor && minorChecked;
    const named = people.map((p, j) => (p.name.trim() ? firstName(j) : childKeys.has(p.key) || childOnly || p.minor ? "your child" : "1 other"));
    const namesNow = firstNames(named);
    // (signup start, R8, R5) an unavailable choice says "Not available: …" under its title; with people added, a
    // choice that would drop someone isn't available, and says why.
    const ownShift = mine.length > 0;
    const whoOptions: { id: Signing; hint: string; off?: string }[] = [
      { id: "me", hint: "What you'll do, then your details", off: people.length ? `Not available while ${namesNow} ${people.length === 1 ? "is" : "are"} added` : undefined },
      { id: "others", hint: `Your shifts, then each person's, up to ${MAX_OTHERS} more` },
      {
        id: "children",
        hint: "You don't take a shift. Your details, then each child's shifts",
        off: teenNow
          ? "Not available when you're under 18"
          : people.length && (ownShift || people.some((p) => !p.minor))
            ? "Not available: you have a shift of your own"
            : undefined,
      },
    ];
    const closeWho = () => {
      setWhoOpen(false);
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-who-change]")?.focus());
    };
    const whoChoices = (
      <div
        id="who-choices"
        className="mt-1 mb-2"
        onKeyDown={(e) => {
          if (e.key === "Escape") closeWho();
        }}
      >
        <h2 id="who-q" data-who-q tabIndex={-1} className="text-lg font-semibold leading-tight outline-none">
          Who are you signing up?
        </h2>
        <p className="mt-1 text-sm text-muted">Up to {MAX_OTHERS + 1} people in one sign-up</p>
        <ul role="radiogroup" onKeyDown={moveInGroup} aria-labelledby="who-q" className="mt-3 space-y-2">
          {whoOptions.map((o, oi) => {
            const chosen = signing === o.id;
            return (
              <li key={o.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  tabIndex={rovingStop(chosen, oi, whoOptions.some((x) => x.id === signing))}
                  aria-disabled={o.off ? true : undefined}
                  aria-describedby={o.off ? `why-${o.id}` : undefined}
                  onClick={() => (o.off ? undefined : chosen ? closeWho() : choose(o.id))}
                  className={`flex min-h-16 w-full items-center gap-3 rounded-lg border px-4 py-3 text-left ${
                    o.off
                      ? "cursor-not-allowed border-border bg-background"
                      : chosen
                        ? "border-2 border-brand bg-brand-soft"
                        : "border-field-border bg-surface hover:border-brand"
                  }`}
                >
                  {o.off ? (
                    <span aria-hidden className="size-5 shrink-0" />
                  ) : (
                    <span aria-hidden className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${chosen ? "border-brand" : "border-field-border"}`}>
                      {chosen && <span className="size-2.5 rounded-full bg-brand" />}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{SIGNING_LABEL[o.id]}</span>
                    <span id={o.off ? `why-${o.id}` : undefined} className="block text-sm text-muted">
                      {o.off ?? o.hint}
                    </span>
                  </span>
                </button>
                {/* T7 (owner: keep it simple): "Just me" removes the person right here, indented under its reason (round 5). */}
                {o.id === "me" && o.off && people.length === 1 && (
                  <p className="-mt-1" style={{ paddingLeft: 52 }}>
                    <button
                      type="button"
                      onClick={() => {
                        setPeople([]);
                        setSigning("me");
                        setWhoOpen(false);
                        requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-who-change]")?.focus());
                      }}
                      className={QUIET_DANGER}
                    >
                      Remove {firstName(0)}
                    </button>
                  </p>
                )}
                {/* Round 5: "Only my child or children" does the same for the parent's own shift. */}
                {o.id === "children" && o.off && ownShift && people.length > 0 && people.every((p) => p.minor) && (
                  <p className="-mt-1" style={{ paddingLeft: 52 }}>
                    <button
                      type="button"
                      onClick={() => {
                        // Items to bring stay the parent's ("You and Sam"), as a move to the child keeps them.
                        setMine([]);
                        setSigning("children");
                        setWhoOpen(false);
                        requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-who-change]")?.focus());
                      }}
                      className={QUIET_DANGER}
                    >
                      Remove your {mine.length === 1 ? "shift" : "shifts"}
                    </button>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-1">
          <button type="button" onClick={closeWho} className={BLINK}>
            Cancel
          </button>
        </p>
      </div>
    );
    const openWho = () => {
      setWhoOpen(true);
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-who-q]")?.focus());
    };
    // (signup start, R5, R22) one who line on every step, with its link. "Just me" says what the link is for ("Add a
    // child or others", no "Tap"); once anyone else is in it, "Change". The choice opens under the line, which stays.
    // (signup start, T5) the line names people: "Your child" before a name, then names, with "You" whenever the
    // parent has a shift or an item of her own.
    const parentHas = mine.length > 0 || pickedItems.size > 0;
    const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
    const whoLabel =
      people.length > 0
        ? childOnly && !parentHas
          ? cap(namesNow)
          : `You and ${namesNow}`
        : childOnly
          ? parentHas
            ? "You and your child"
            : "Your child or children"
          : SIGNING_LABEL[signing ?? "me"];
    const justMe = signing === "me" && people.length === 0;
    const signingLine =
      signing && asks ? (
        <div>
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <span role="status">
              Signing up: <span className="font-semibold">{whoLabel}</span>
            </span>
            {!whoOpen && (
              <span aria-hidden className="text-muted">
                ·
              </span>
            )}
            <button
              type="button"
              hidden={whoOpen}
              data-who-change
              aria-expanded={whoOpen}
              aria-controls="who-choices"
              onClick={() => (whoOpen ? closeWho() : openWho())}
              className={`${BLINK} px-1`}
            >
              {justMe ? "Add a child or others" : "Change"}
            </button>
          </p>
          {whoOpen && whoChoices}
        </div>
      ) : null;
    // The bar (severity 1): one pattern. Unnamed: "Nothing picked yet", "1 shift picked". Named: "You: 1 shift · Sam:
    // nothing yet". A shift still to sort out counts nowhere (SS6).
    const short = (sh: number, it: number) => [sh ? shiftWords(sh) : "", it ? `${it} ${it === 1 ? "item" : "items"}` : ""].filter(Boolean).join(", ") || "nothing yet";
    const unsorted = (j: number) => {
      const p = people[j];
      return p && p.minor && p.age.trim() && ageLeftKeys.has(p.key) ? p.shifts.filter((id) => blockedFor(id, j)) : [];
    };
    const countOf = (j: number) => (people[j]?.shifts.length ?? 0) - unsorted(j).length;
    const barWords = () => {
      if (!people.length && !carry.length && linkFull && childOnly && !mine.length && !pickedItems.size) return "Your child: nothing yet · 1 shift to pick";
      if (!people.length && !carry.length)
        return signing === "others" ? (mine.length || pickedItems.size ? `You: ${short(mine.length, pickedItems.size)}` : "You: no shift yet (that's OK)") : picksOf(BOOKER);
      const parts: string[] = [];
      if (carry.length && !people.length) {
        if (mine.length || pickedItems.size) parts.push(`You: ${short(mine.length, pickedItems.size)}`);
        parts.push(`Your child: ${shiftWords(carry.length)}`);
        return parts.join(" · ");
      }
      const loose = people.reduce((n, _, j) => n + unsorted(j).length, 0);
      // (signup start, T16) past two people the bar counts instead of naming everyone.
      const heads = people.length + (!childOnly || pickedItems.size ? 1 : 0);
      if (heads > 2) {
        const total = mine.length + people.reduce((n, _, j) => n + countOf(j), 0);
        parts.push(`${heads} people`, total ? shiftWords(total) : "no shifts yet");
        if (loose) parts.push(`${shiftWords(loose)} needs a choice`);
        return parts.join(" · ");
      }
      if (!childOnly || pickedItems.size) parts.push(`You: ${short(mine.length, pickedItems.size)}`);
      people.forEach((p, j) => parts.push(`${firstName(j)}: ${short(countOf(j), 0)}`));
      if (loose) parts.push(`${shiftWords(loose)} needs a choice`);
      return parts.join(" · ");
    };
    const mostNote = people.length >= MAX_OTHERS && (
      <p className="mt-3 text-sm text-muted">
        That&apos;s the most for one sign-up: {childOnly ? `${MAX_OTHERS} people` : `you and ${MAX_OTHERS} others`}. To sign up more people, start a new
        sign-up after this one.
      </p>
    );
    // "Next: your details": with nothing picked, the bar says so (28). An adult signing up others can go on with none.
    const toDetails = () => {
      if (signing !== "others" && people.length === 0 && mine.length === 0 && pickedItems.size === 0) return setProblem(pickFirst);
      clear();
      setStep({ kind: "you" });
    };
    // "Save and pick more" (VS8): an event with both parts goes back to "How would you like to help?", else the list.
    const pickMore = (who: number, part: Part) => {
      clear();
      goBack(who === BOOKER && both ? { kind: "help" } : { kind: "list", i: who, part });
    };
    const toggleShift = (who: number, id: string) => {
      setProblem(null);
      if (who === BOOKER) setMine((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
      else {
        const theirs = shiftsOf(who);
        setPerson(who, { shifts: theirs.includes(id) ? theirs.filter((x) => x !== id) : [...theirs, id] });
      }
    };
    const toggleItem = (id: string) => {
      setProblem(null);
      setPickedItems((prev) => {
        const next = new Map(prev);
        if (next.has(id)) next.delete(id);
        else next.set(id, "");
        return next;
      });
    };
    // "Next: your details" waits for a pick (polish), except for an adult signing up others.
    const nothingYet = signing !== "others" && people.length === 0 && mine.length === 0 && pickedItems.size === 0 && carry.length === 0;
    const filled = (label: string, onClick: () => void, off = false) => (
      <button type="button" onClick={onClick} disabled={disabled || off} className={`${FILLED} shrink-0 px-3`}>
        {label}
      </button>
    );
    // (signup start, R7, R16) with nothing picked, "Next: your details" is the house "not ready" button: still pressable,
    // and the bar says why. "Me and others" needs no pick of your own: "Next: add someone", ready.
    const nextMain = () =>
      nothingYet ? (
        <button type="button" onClick={() => setProblem(pickFirst)} disabled={disabled} className={`${NOT_READY} shrink-0 px-3`}>
          Next: your details
        </button>
      ) : (
        filled("Next: your details", toDetails)
      );
    const startStatus = () => problem ?? (nothingYet ? "Nothing picked yet" : barWords());
    // One banner (R12): what just changed, with Undo on the right when it can be undone.
    const banner = clearedNote ? <Note text={clearedNote} onUndo={snap ? undoMove : undefined} tone={noteTone} /> : null;
    // Boxes the browser found empty after a tap on the way on: the bar counts them (28b), once (L29).
    const missingProps = {
      onInvalidCapture: (e: React.FormEvent<HTMLFormElement>) => {
        const form = e.currentTarget;
        requestAnimationFrame(() => setMissing(countInvalid(form)));
      },
      onChange: (e: React.FormEvent<HTMLFormElement>) => {
        if (missing) setMissing(countInvalid(e.currentTarget));
      },
    };

    // ---- Who are you signing up? (20) ----
    if (step.kind === "who") {
      const teen = me.minor && minorChecked;
      const options: { id: Signing; hint: string; off?: string }[] = [
        { id: "me", hint: "What you'll do, then your details" },
        { id: "others", hint: `Your shifts, then each person's, up to ${MAX_OTHERS} more` },
        {
          id: "children",
          hint: "You don't take a shift. Your details, then each child's shifts",
          off: teen ? "You're under 18, so you need a shift of your own" : undefined,
        },
      ];
      const carried = linkShift ? shiftById.get(linkShift) : undefined;
      return (
        <>
          <section aria-labelledby="who" className="space-y-4">
            <div>
              <h2 id="who" data-step-heading tabIndex={-1} className="text-xl font-semibold outline-none">
                Who are you signing up?
              </h2>
              <p className="mt-1 text-sm text-muted">Up to {MAX_OTHERS + 1} people in one sign-up.</p>
              {carried && (
                <p className="mt-2 text-sm">
                  <span className="font-semibold">From your link:</span> {carried.station.name}, {carried.when}. It stays picked whichever you choose.
                </p>
              )}
            </div>
            <ul role="radiogroup" onKeyDown={moveInGroup} aria-labelledby="who" className="space-y-3">
              {options.map((o, oi) => {
                const chosen = signing === o.id;
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={chosen}
                      tabIndex={rovingStop(chosen, oi, options.some((x) => x.id === signing))}
                      aria-disabled={o.off ? true : undefined}
                      aria-describedby={o.off ? `why-${o.id}` : undefined}
                      onClick={() => (o.off ? undefined : choose(o.id))}
                      className={`flex min-h-16 w-full items-center gap-3 rounded-lg border px-4 py-3 text-left ${
                        o.off
                          ? "cursor-not-allowed border-dashed border-field-border text-disabled"
                          : chosen
                            ? "border-2 border-brand bg-brand-soft"
                            : "border-field-border bg-surface hover:border-brand"
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${chosen ? "border-brand dark:border-foreground" : "border-field-border"}`}
                      >
                        {chosen && <span className="size-2.5 rounded-full bg-brand dark:bg-foreground" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{SIGNING_LABEL[o.id]}</span>
                        <span className="block text-sm text-muted">{o.hint}</span>
                      </span>
                    </button>
                    {o.off && (
                      <p id={`why-${o.id}`} className="mt-1 px-1 text-sm font-medium">
                        {o.off}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
          {below}
        </>
      );
    }

    // (signup start, R1, SS6, R13, R22) a moved shift the child can't take, from every rule the server checks (age,
    // spots held for adults, overlap), worked out once the age box is left. Until the parent chooses, it counts nowhere,
    // and Review comes back here. "I'll work it myself" makes it "Me and others", with Undo.
    const keepAsMine = (who: number, ids: string[]) => {
      setSnap(takeSnap());
      setPerson(who, { shifts: shiftsOf(who).filter((x) => !ids.includes(x)) });
      setMine((prev) => [...new Set([...prev, ...ids])]);
      setSigning("others");
      setCarry((prev) => prev.filter((x) => !ids.includes(x)));
      setSortTried(false);
      setProblem(null);
      // T3: what's true now, nothing saved.
      const sh = shiftById.get(ids[0]);
      setClearedNote(sh ? `You'll work ${sh.station.name}, ${shortWhen(sh.when)}` : "You'll work it yourself");
      setNoteOn(step.kind);
    };
    const pickAnother = (who: number, ids: string[]) => {
      setPerson(who, { shifts: shiftsOf(who).filter((x) => !ids.includes(x)) });
      setCarry((prev) => prev.filter((x) => !ids.includes(x)));
      setSortTried(false);
      setProblem(null);
      setStep({ kind: "list", i: who, part: "shifts" });
    };
    const letGo = (who: number, ids: string[]) => {
      setPerson(who, { shifts: shiftsOf(who).filter((x) => !ids.includes(x)) });
      setCarry((prev) => prev.filter((x) => !ids.includes(x)));
      setSortTried(false);
      setProblem(null);
    };
    const sortWords = (who: number) => {
      const sh = shiftById.get(unsorted(who)[0] ?? "");
      return `Choose what happens to ${sh?.station.name ?? "the shift"} first`;
    };
    // (signup start, T15) the box words every rule the server checks (whyNot and same-time), not only age.
    const ruleWhy = (rule: string) =>
      rule.startsWith("Ages")
        ? `is for ${lower(rule)}`
        : rule === "Adults only"
          ? "is for adults only"
          : rule.startsWith("Open spots")
            ? "has only spots kept for adults left"
            : rule.startsWith("Same time")
              ? `is at the ${lower(rule)}`
              : `can't be theirs: ${lower(rule)}`;
    const movedRuledOut = (who: number, ids: string[]) => {
      const n = firstName(who);
      return (
        <div role="status" data-sort-box tabIndex={-1} className="scroll-mt-24 rounded-lg border border-warning border-l-4 bg-warning-soft px-4 py-3 outline-none">
          {ids.map((id) => {
            const sh = shiftById.get(id)!;
            const why = ruleWhy(blockedFor(id, who) ?? "");
            return (
              <p key={id} className="text-sm">
                <span className="font-semibold">Not for {n}:</span> {sh.station.name}, {shortWhen(sh.when)} {why}
              </p>
            );
          })}
          {sortTried && <p className="mt-1 text-sm font-semibold text-danger">{sortWords(who)}</p>}
          {/* Round 5: three equal buttons, stacked full width. "Let it go" drops the shift and stays here. */}
          <div className="mt-3 grid grid-cols-1 gap-2">
            <button type="button" onClick={() => keepAsMine(who, ids)} className={`${OUTLINE} px-2`}>
              I&apos;ll work it myself
            </button>
            <button type="button" onClick={() => pickAnother(who, ids)} className={`${OUTLINE} px-2`}>
              Let it go and pick another for {n}
            </button>
            <button type="button" onClick={() => letGo(who, ids)} className={`${OUTLINE} px-2`}>
              Let it go
            </button>
          </div>
        </div>
      );
    };

    // ---- How would you like to help? (21, VS8-VS9) ----
    if (step.kind === "help") {
      const open = stations.reduce((n, st) => n + openFor(st, BOOKER), 0);
      const lists = stations.filter((st) => st.items.length > 0);
      const needed = lists.reduce((n, st) => n + itemsLeft(st), 0);
      // (signup start, R5) picks grouped by person once anyone else is in the sign-up.
      const line = (id: string) => {
        const sh = shiftById.get(id);
        return sh ? `${sh.station.name} · ${shortWhen(sh.when)}` : "";
      };
      // (signup start, T16) one line per person; a person with more than one shift gets a count.
      const perPerson = (who: string, ids: string[]) => (ids.length === 1 ? `${who}: ${line(ids[0])}` : `${who}: ${shiftWords(ids.length)}`);
      const shiftPicks = people.length
        ? [...(mine.length ? [perPerson("You", mine)] : []), ...people.filter((p) => p.shifts.length).map((p) => perPerson(firstName(people.indexOf(p)), p.shifts))]
        : mine.length > 1
          ? [shiftWords(mine.length)]
          : mine.map(line);
      const itemPicks = stations.flatMap((st) => st.items.filter((it) => pickedItems.has(it.id)).map((it) => it.name));
      return (
        <>
          {signingLine}
          {banner}
          <section className="mt-4">
            {heading("How would you like to help?")}
            <p className="mt-1 text-sm text-muted">You can do both. Start with either.</p>
            <ul className="mt-4 space-y-3">
              <HelpChoice
                title="Work a shift"
                icon="timer"
                line={open > 0 ? `${open} open ${open === 1 ? "spot" : "spots"}` : "Every shift is full"}
                picks={shiftPicks}
                moreLabel="Pick more shifts"
                onOpen={() => {
                  clear();
                  setStep({ kind: "list", i: BOOKER, part: "shifts" });
                }}
              />
              <HelpChoice
                title="Bring something"
                icon="bag"
                line={needed > 0 ? `${lists.length === 1 ? `${lists[0].name} · ` : ""}${needed} ${needed === 1 ? "item" : "items"} still needed` : "All covered"}
                picks={itemPicks}
                moreLabel="Pick more items"
                onOpen={() => {
                  clear();
                  setStep({ kind: "list", i: BOOKER, part: "items" });
                }}
              />
            </ul>
          </section>
          {below}
          {/* (SS11) no bar on this first page until something is picked: the two choices are the way on. */}
          {!nothingYet && <StepBar status={startStatus()} tone={tone} main={nextMain()} />}
        </>
      );
    }

    // ---- A person's job list (22, 23, 26, 32), one row per job in the organizer's order; full ones fold ----
    if (step.kind === "list") {
      const i = step.i;
      const part = step.part;
      const p = i === BOOKER ? null : people[i];
      const name = firstName(i);
      const rules = { minor: minorOf(i), age: ageOf(i) };
      const openJob = (st: PublicStation) => {
        clear();
        setStep({ kind: "job", i, id: st.id });
      };
      const rows = stations
        .filter((st) => (part === "items" ? st.items.length > 0 : st.shifts.length > 0))
        .map((st) => {
          if (part === "items") {
            const left = itemsLeft(st);
            const n = st.items.filter((it) => pickedItems.has(it.id)).length;
            return {
              full: left <= 0,
              el: (
                <JobRow
                  key={st.id}
                  name={st.name}
                  where={st.location ? `${st.placeLabel ?? "Drop-off"}: ${st.location}` : ""}
                  count={left <= 0 ? "All covered" : `${left} still needed`}
                  full={left <= 0}
                  needs={false}
                  tags={st.adults_only ? ["Adults only (18+)"] : []}
                  ruledOut={me.minor && st.adults_only && n === 0 ? "Not for you: adults only" : null}
                  mine={n ? `✓ ${n} ${n === 1 ? "item" : "items"} picked` : null}
                  onOpen={() => openJob(st)}
                />
              ),
            };
          }
          const open = openFor(st, i);
          // A moved shift still to sort out (SS6) isn't counted as picked: the row looks as any ruled-out row does.
          const loose = i === BOOKER ? [] : unsorted(i);
          const n = st.shifts.filter((sh) => shiftsOf(i).includes(sh.id) && !loose.includes(sh.id)).length;
          // Every shift ruled out by this person's age (today's grayed rows): the job can't be opened, and says why (L33).
          const reasons = st.shifts.map((sh) => ineligibleReason(rules, sh));
          const ruled = n === 0 && reasons.every(Boolean) ? `Not for ${name}: ${lower(reasons[0]!)}` : null;
          return {
            full: open <= 0,
            el: (
              <JobRow
                key={st.id}
                name={st.name}
                where={jobHours(st.shifts, tz)}
                count={open <= 0 ? "Full" : `${open} open ${open === 1 ? "spot" : "spots"}`}
                full={open <= 0}
                needs={!kiosk && open > 0 && needsPeople(st)}
                tags={ageTags(st)}
                ruledOut={ruled}
                mine={n ? `✓ ${n} ${n === 1 ? "shift" : "shifts"} picked` : null}
                onOpen={() => openJob(st)}
              />
            ),
          };
        });
      const open = rows.filter((r) => !r.full);
      const full = rows.filter((r) => r.full);
      const foldLabel =
        part === "items" ? `${full.length} ${full.length === 1 ? "list" : "lists"} all covered` : `${full.length} full ${full.length === 1 ? "job" : "jobs"}`;
      const list = (
        <>
          <ul className="mt-2 space-y-2">{open.map((r) => r.el)}</ul>
          {full.length > 0 && <FullJobs label={foldLabel}>{full.map((r) => r.el)}</FullJobs>}
        </>
      );
      if (p) {
        // Someone being added: today's per-person step (their shifts only; items go on the booker's list).
        const sameBlocked = mine.map((id) => whyNot(id, i) ?? (spotsFor(id, i) <= 0 ? "Full" : null)).find(Boolean) ?? null;
        const same = mine.length > 0 && p.shifts.length === mine.length && mine.every((id) => p.shifts.includes(id));
        const ageLimited = shiftList.some((s) => ineligibleReason(rules, s));
        const canAdd = people.length < MAX_OTHERS && signing !== "me";
        return (
          <>
            <div className="space-y-4">
              {signingLine}
              {banner}
              <div>
                {heading(<>{p.name.trim() ? name : "Their"}&apos;s shifts</>)}
                {/* Severity 1: two lines at most on a phone. */}
                <p className="mt-1 text-sm text-muted">
                  {ageLimited
                    ? `${name} is ${p.age || "under 18"}, so some jobs say "Not for ${name}."`
                    : `Pick as many as ${p.name.trim() ? `${name} likes` : "they like"}, as long as the times don't overlap.`}
                  {hasItems && " Items to bring go under your name. Add them on the review step."}
                </p>
              </div>
              {unsorted(i).length > 0 && movedRuledOut(i, unsorted(i))}
              {mine.length > 0 && (
                <label
                  className={`flex min-h-14 items-start gap-3 rounded-lg border border-dashed px-3 py-3 ${
                    sameBlocked && !same
                      ? "cursor-not-allowed border-border bg-transparent"
                      : same
                        ? "border-brand bg-brand-soft"
                        : "cursor-pointer border-field-border bg-surface hover:border-brand"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={same}
                    disabled={Boolean(sameBlocked) && !same}
                    onChange={() => {
                      setProblem(null);
                      setPerson(i, { shifts: same ? [] : [...mine] });
                    }}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold">Same shifts as you</span>
                    <span className="block text-sm text-muted">
                      {mine.map((id) => `${shiftById.get(id)?.station.name}, ${shiftById.get(id)?.when}`).join("; ")}
                    </span>
                    {sameBlocked && !same && (
                      <span className="block text-sm font-medium">
                        Not available for {name}: {sameBlocked === "Full" ? "a shift is full" : sameBlocked.toLowerCase()}
                      </span>
                    )}
                  </span>
                </label>
              )}
              {mine.length > 0 && <p className="text-sm font-semibold text-muted">Or pick a job</p>}
            </div>
            <section aria-label="Jobs" className="mt-1">
              {list}
              {canAdd && (
                <p className="mt-4">
                  <button type="button" onClick={() => advance(i, "add")} disabled={disabled} className={BLINK}>
                    {addLabel}
                  </button>
                </p>
              )}
              {mostNote}
              {/* Today's quiet way out for someone being added, so their list isn't a trap. */}
              <p className={canAdd ? "" : "mt-4"}>
                <button type="button" onClick={() => removePerson(i)} className={QUIET_DANGER}>
                  Remove {firstName(i)}
                </button>
              </p>
            </section>
            {below}
            <StepBar
              status={problem ?? barWords()}
              tone={tone}
              main={
                <button type="button" onClick={() => advance(i, "finish")} disabled={disabled} className={`${unsorted(i).length || !countOf(i) ? NOT_READY : FILLED} shrink-0 px-3`}>
                  Review and confirm
                </button>
              }
            />
          </>
        );
      }
      return (
        <>
          {signingLine}
          {both && <BackLink onClick={() => goBack({ kind: "help" })}>Shifts and items</BackLink>}
          {banner}
          <section className="mt-3">
            {heading(part === "items" ? "Pick something to bring" : "Pick a job")}
            {part === "shifts" && (
              <p className="mt-1 text-sm text-muted">Open one to see its shifts.{zone ? ` All times are ${zone}.` : ""}</p>
            )}
            {list}
          </section>
          {below}
          <StepBar status={startStatus()} tone={tone} main={nextMain()} />
        </>
      );
    }

    // ---- One job's page (24, 25, 26b, 32b): its description, where to report, and today's rows with their rules ----
    if (step.kind === "job") {
      const i = step.i;
      const st = stations.find((x) => x.id === step.id) ?? stations[0];
      const isItems = st.items.length > 0;
      const tags = isItems ? (st.adults_only ? ["Adults only (18+)"] : []) : ageTags(st);
      const onlyHere = i === BOOKER && onlyJob(isItems ? "items" : "shifts")?.id === st.id;
      // Today's firstFull: the first full shift on the sheet (not picked) points down to "More ways to help".
      const firstFull =
        i === BOOKER && moreBelow ? stations.flatMap((x) => x.shifts).find((sh) => spotsFor(sh.id, BOOKER) <= 0 && !mine.includes(sh.id))?.id : undefined;
      return (
        <>
          {/* A form only so the keyboard's Done on the "What you're bringing" box closes the keyboard. */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              (document.activeElement as HTMLElement | null)?.blur();
            }}
          >
            {/* The only job of its part (VS13): no list to go back to, so "How would you like to help?", or, with nothing
                before it, the list's "Signing up:" line. */}
            {/* (signup start) a shared shift link starts here, so the line above the shifts is here too. */}
            {i === BOOKER && !onlyHere && signingLine}
            {i !== BOOKER && signingLine}
            {onlyHere ? (
              both ? (
                <BackLink onClick={() => goBack({ kind: "help" })}>Shifts and items</BackLink>
              ) : (
                <div className="mb-3">{signingLine}</div>
              )
            ) : (
              <BackLink onClick={() => goBack({ kind: "list", i, part: isItems ? "items" : "shifts" })}>
                {i !== BOOKER ? `${firstName(i)}'s jobs` : isItems ? "Things to bring" : "All jobs"}
              </BackLink>
            )}
            {i === BOOKER && banner && <div className="mb-3">{banner}</div>}
            <Card className="p-4 sm:p-6">
              <h2 data-step-heading tabIndex={-1} className="text-2xl font-semibold leading-tight outline-none">
                {st.name}
                {tags.map((t) => (
                  <span key={t} className="ml-2 align-middle">
                    <Tag>{t}</Tag>
                  </span>
                ))}
              </h2>
              {st.minAdults ? <p className="text-sm text-muted">{adultsKeptLine(st.minAdults)}</p> : null}
              {st.location && (
                <p className="mt-1 text-sm">
                  <span className="font-semibold">{st.placeLabel ?? (isItems ? "Drop-off" : "Report to")}:</span> {st.location}
                </p>
              )}
              {st.instructions && (
                <p className="mt-1 text-sm whitespace-pre-line text-muted">
                  <NoteText text={st.instructions} />
                </p>
              )}
              {kiosk && <EmailedNote items={isItems} />}
              {isItems ? (
                <ul className="mt-3 space-y-2">
                  {st.items.map((it) => {
                    const isPicked = pickedItems.has(it.id);
                    const covered = it.left <= 0 && !isPicked;
                    const adultsOnly = st.adults_only && me.minor && !isPicked;
                    const off = covered || adultsOnly;
                    return (
                      <li
                        key={it.id}
                        className={`rounded-lg border px-3 py-2.5 ${isPicked ? "border-2 border-brand bg-brand-soft" : off ? "border-border bg-background" : "border-field-border bg-surface"}`}
                      >
                        <label className={`flex min-h-11 items-center gap-3 ${off ? "cursor-not-allowed has-[:disabled]:opacity-60" : "cursor-pointer"}`}>
                          <input
                            type="checkbox"
                            checked={isPicked}
                            disabled={off || disabled}
                            onChange={() => toggleItem(it.id)}
                            className="h-5 w-5 shrink-0 accent-[var(--brand)]"
                          />
                          <span className="min-w-0 flex-1 font-medium">{it.name}</span>
                          <span className="shrink-0 text-sm font-medium">
                            {isPicked ? "Picked" : it.left <= 0 ? "Covered" : `${it.left} of ${it.needed} still needed`}
                          </span>
                        </label>
                        {it.note && (
                          <p className="pl-8 text-sm text-muted">
                            <NoteText text={it.note} />
                          </p>
                        )}
                        {isPicked && (
                          <div className="mt-2 pl-8">
                            <Field label="What you're bringing (optional)" hint="Only the event team sees this note.">
                              <Input
                                value={pickedItems.get(it.id) ?? ""}
                                onChange={(e) => setPickedItems((prev) => new Map(prev).set(it.id, e.target.value))}
                                maxLength={200}
                                autoComplete="off"
                                enterKeyHint="done"
                              />
                            </Field>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <>
                  <p className="mt-3 text-sm font-semibold">Pick any shifts that don&apos;t overlap</p>
                  <ShiftChoices
                    shifts={st.shifts}
                    chosen={shiftsOf(i)}
                    onToggle={(id) => toggleShift(i, id)}
                    spotsFor={(id) => spotsFor(id, i)}
                    whyNot={(id) => blockedFor(id, i)}
                    disabled={disabled}
                    fullNoteOn={firstFull}
                    vol
                    stepped
                    pickedFor={i === BOOKER ? "you" : firstName(i)}
                  />
                </>
              )}
            </Card>
          </form>
          {below}
          <StepBar
            status={problem ?? barWords()}
            tone={tone}
            more={
              // With one part and one job, there's nothing more to go to: every pick is on this page.
              onlyHere && !both ? undefined : (
                <button type="button" onClick={() => pickMore(i, isItems ? "items" : "shifts")} className={`${OUTLINE} px-2`}>
                  Save and pick more
                </button>
              )
            }
            main={
              <button
                type="button"
                onClick={i === BOOKER ? toDetails : () => advance(i, "finish")}
                disabled={disabled}
                className={`${FILLED} px-2`}
              >
                {i === BOOKER ? "Next: your details" : "Review and confirm"}
              </button>
            }
          />
        </>
      );
    }

    // ---- Your details (27, 27b, 27c, 27d, 28b, 20b): today's boxes, on their own screen after the picks ----
    if (step.kind === "you") {
      // (signup start, owner SS2) "Who's working these shifts?" first, in place of the "I'm under 18" box, whenever the
      // booker has picked shifts (wherever they are now: theirs, or waiting for the child).
      const own = shiftList.map((x) => x.id).filter((id) => mine.includes(id) || carry.includes(id));
      // (signup start, SS5) asked once. No question when "Only my child or children" was chosen on the who line (or
      // the child link); the banner and its Undo say where the shift goes.
      const showQ = asks && own.length > 0 && people.length === 0 && (!childOnly || byQuestion);
      const asParent = childOnly || answer === "child";
      const addFirst = signing === "others" && people.length === 0 && carry.length === 0;
      const canAdd = hasShifts && people.length < MAX_OTHERS && signing !== "me";
      const tooYoung = bookerTooYoung && ageLeft;
      const plural = own.length > 1;
      const qMissing = showQ && !answer && asked;
      const qWords = `Choose who ${plural ? "these shifts are" : "this shift is"} for`;
      const notReady = showQ && !answer;
      const status = qMissing ? qWords : childOnly && !people.length && !carry.length ? (linkFull ? "Your child: nothing yet · 1 shift to pick" : "Your child: nothing yet") : barWords();
      const quiet = `inline-flex min-h-11 items-center px-2 text-sm font-semibold text-brand underline underline-offset-4 disabled:opacity-50`;
      const pick = (a: Answer) => {
        setAsked(false);
        setProblem(null);
        setByQuestion(true);
        if (a === "child") {
          if (answer !== "child") moveToChild(mine);
          return;
        }
        if (carry.length) takeBack(snap?.signing && snap.signing !== "children" ? snap.signing : "me");
        setAnswer(a);
        setMe((prev) => ({ ...prev, minor: a === "teen", age: a === "teen" ? prev.age : "" }));
        setMinorChecked(a === "teen");
      };
      const option = (a: Answer, label: string) => {
        const chosen = answer === a;
        return (
          <label
            className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 ${chosen ? "border-2 border-brand bg-brand-soft" : qMissing ? "border-danger" : "border-field-border bg-surface"}`}
          >
            {/* Each radio says it's in error, so a screen reader hears it on the one it lands on (R17). */}
            {/* eslint-disable-next-line jsx-a11y/role-supports-aria-props */}
            <input
              type="radio"
              name="who-works"
              checked={chosen}
              onChange={() => pick(a)}
              required={showQ}
              aria-invalid={qMissing || undefined}
              className={RADIO}
            />
            <span className="font-medium">{label}</span>
          </label>
        );
      };
      const mainLabel = asParent ? (people.length ? "Review and confirm" : "Next: your child") : addFirst ? addLabel : "Review and confirm";
      return (
        <>
          <div data-bar-says-missing>
            <form
              data-you-form
              ref={watchForm}
              onInputCapture={(e) => watchForm(e.currentTarget)}
              noValidate={notReady}
              onSubmit={(e) => {
                if (notReady) {
                  e.preventDefault();
                  setAsked(true);
                  requestAnimationFrame(() => {
                    const r = document.querySelector<HTMLElement>("input[name=who-works]");
                    r?.scrollIntoView({ block: "center" });
                    r?.focus({ preventScroll: true });
                  });
                  return;
                }
                setMissing(0);
                if (answer === "child" && people.length === 0) {
                  e.preventDefault();
                  if (bookerTooYoung) return;
                  addPerson(signing, carry);
                  return;
                }
                onPicked(BOOKER)(e);
              }}
              {...ENTER}
              {...missingProps}
            >
              {/* R5: the who line, then the back link, then at most one banner. R20: no "Your picks" in child-only mode. */}
              {signingLine}
              {!childOnly && <BackLink onClick={() => goBack(startFor(signing))}>Your picks</BackLink>}
              {/* T8: with the question on screen, the banner sits under the answers, so nothing jumps under a finger. */}
              {clearedNote && !showQ && <Note text={clearedNote} onUndo={snap ? undoMove : undefined} tone={noteTone} />}
              <section className="mt-3">
                {heading(asParent ? "Your details (parent or guardian)" : "Your details")}
                {asParent && <p className="mt-1 text-sm text-muted">You&apos;re the contact for each child you add</p>}
                {kiosk && (
                  <p className="mt-1 flex gap-2 text-sm text-muted">
                    <LineIcon name="lock" className="mt-0.5 size-4" />
                    <span>Shared sign-up device. We&apos;ll email your sign-up with all its notes, and this device won&apos;t remember you.</span>
                  </p>
                )}
                {showQ && (
                  <div className="mt-3 rounded-lg border border-border bg-surface p-4 shadow-card sm:p-5">
                  <fieldset aria-describedby={qMissing ? "who-works-error" : undefined} className="m-0 min-w-0 border-0 p-0">
                    {/* T6: the question names the shift; both "Yes" answers sit together. */}
                    <legend className="mb-3 p-0 font-semibold">
                      {plural ? `Are these ${own.length} shifts for you?` : `Is ${shiftById.get(own[0])?.station.name}, ${shortWhen(shiftById.get(own[0])?.when ?? "")} for you?`}
                    </legend>
                    {plural && (
                      <ul className="-mt-2 mb-3 text-sm text-muted">
                        {own.map((id) => (
                          <li key={id}>
                            {shiftById.get(id)?.station.name}, {shortWhen(shiftById.get(id)?.when ?? "")}
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="space-y-2">
                      {option("me", "Yes, for me (18 or older)")}
                      {option("teen", "Yes, for me (under 18)")}
                      {option("child", "No, for my child")}
                    </div>
                    {qMissing && (
                      <p id="who-works-error" role="alert" className="mt-2 text-sm font-semibold text-danger">
                        {qWords}
                      </p>
                    )}
                  </fieldset>
                  </div>
                )}
                {clearedNote && showQ && <Note text={clearedNote} onUndo={snap ? undoMove : undefined} tone={noteTone} />}
                <Card key={asParent ? "parent" : "self"} className="mt-3 space-y-4 p-4 sm:p-5">
                  <DetailsFields
                    prefill={prefill}
                    childOnly={asParent}
                    vol={vol}
                    hasShifts={hasShifts}
                    me={me}
                    set={(change) => setMe((prev) => ({ ...prev, ...change }))}
                    onCheckMinor={() => setMinorChecked(true)}
                    tooYoung={tooYoung}
                    onAgeFocus={() => setAgeLeft(false)}
                    onAgeLeft={() => setAgeLeft(true)}
                    pageLink={pathname}
                    usesPhoneOnFile={usesPhoneOnFile}
                    onTypePhone={() => setPhoneOnFile(false)}
                    grouped={people.length > 0}
                    asked={showQ || childOnly}
                    shiftsForLink={[...mine, ...carry]}
                    onParent={() => {
                      // "I'm Sam's parent: sign Sam up here" (SS8): what was typed becomes the child's name and age; the
                      // parent email and phone the child typed stay as the parent's (R24); the shifts go to the child.
                      const child: Person = { key: nextKey, name: me.name, minor: true, age: me.age, email: "", phone: "", shifts: [...mine, ...carry] };
                      setSnap(takeSnap());
                      setPeople([child]);
                      setSavedKeys(new Set([nextKey]));
                      setAgeLeftKeys((prev) => new Set(prev).add(nextKey));
                      setNextKey((n) => n + 1);
                      setMine([]);
                      setCarry([]);
                      setSigning("children");
                      setAnswer("child");
                      setByQuestion(false);
                      setMe((prev) => ({ ...prev, name: "", minor: false, age: "" }));
                      setMinorChecked(false);
                      setAgeLeft(false);
                      const first = child.name.trim().split(/\s+/)[0] || "Your child";
                      setClearedNote(`${first} is added with the ${child.shifts.length === 1 ? "shift" : "shifts"} picked. Check the email and phone ${first} typed, and add your name.`);
                      setNoteOn("you");
                      setChildKeys((prev) => new Set(prev).add(child.key));
                    }}
                  />
                </Card>
              </section>
              {mostNote}
              {!tooYoung && (
                <StepBar
                  status={problem ?? missingWords ?? status}
                  shortStatus={problem || missingWords || asParent ? undefined : `${shiftWords(mine.length)} picked`}
                  tone={tone ?? (qMissing ? "danger" : undefined)}
                  main={
                    <button
                      type="submit"
                      name="next"
                      value={!asParent && addFirst ? "add" : "finish"}
                      disabled={disabled}
                      data-enter-main={!addFirst || asParent || undefined}
                      data-solid
                      className={`${notReady || formBad ? NOT_READY : FILLED} shrink-0 px-3`}
                    >
                      {mainLabel}
                    </button>
                  }
                  link={
                    asParent ? undefined : addFirst ? (
                      <button type="submit" name="next" value="finish" disabled={disabled} data-enter-main data-solid className={quiet}>
                        Review and confirm
                      </button>
                    ) : canAdd ? (
                      <button type="submit" name="next" value="add" disabled={disabled} data-solid className={quiet}>
                        {addLabel}
                      </button>
                    ) : undefined
                  }
                />
              )}
            </form>
          </div>
          {below}
        </>
      );
    }

    // ---- Someone being added: who they are (30, 31) ----
    if (step.kind === "details") {
      const i = step.i;
      const p = people[i];
      const emailNeeded = me.minor && p.minor;
      const unsaved = !savedKeys.has(p.key);
      const first = p.name.trim().split(/\s+/)[0];
      const backTo: Step = reviewed ? { kind: "review" } : i === 0 ? { kind: "you" } : { kind: "list", i: i - 1, part: "shifts" };
      const back = () => {
        clear();
        setSortTried(false);
        if (unsaved) setPeople((prev) => prev.filter((_, j) => j !== i));
        goBack(backTo);
      };
      // (signup start, R1, SS6) the moved-shift check runs once the age box is left, with every rule the server uses.
      const ruledMoved = unsorted(i);
      const left = ageLeftKeys.has(p.key);
      const ageNum = Number(p.age);
      const tooLittle = p.minor && left && p.age.trim() !== "" && ageNum < 5;
      const adultNow = !p.minor && (childOnly || carry.length > 0) && p.age.trim() !== "" && ageNum >= 18;
      const leaveAge = () => {
        setAgeLeftKeys((prev) => new Set(prev).add(p.key));
        // R18: 18 or older signs up as an added adult; the server takes ages 5 to 17 for anyone under 18.
        if (Number(p.age) >= 18) setPerson(i, { minor: false });
      };
      const childWords = childOnly || carry.length > 0 || childKeys.has(p.key);
      const status = missingWords ?? (ruledMoved.length ? `Adding ${first || "your child"} · ${shiftWords(ruledMoved.length)} needs a choice` : `Adding ${first || (childWords ? "your child" : "someone")}${p.shifts.length ? ` · ${shiftWords(p.shifts.length)}` : ""}`);
      return (
        <>
          <div data-bar-says-missing>
            <form
              className="space-y-4"
              ref={watchForm}
              onInputCapture={(e) => watchForm(e.currentTarget)}
              {...ENTER}
              {...missingProps}
              onSubmit={(e) => {
                e.preventDefault();
                setMissing(0);
                if (me.minor && p.minor && needsAdult(p.age)) return setProblem(addedTooYoung(p.name));
                // The same age rules as leaving the box, in case Enter was pressed in it.
                leaveAge();
                if (p.minor && p.age.trim() !== "" && Number(p.age) < 5) return;
                setProblem(null);
                setStep({ kind: "list", i, part: "shifts" });
              }}
            >
              <div>
                {signingLine}
                <BackLink onClick={back}>{reviewed ? "Check and confirm" : i === 0 ? "Your details" : `${firstName(i - 1)}'s shifts`}</BackLink>
                {clearedNote && <Note text={clearedNote} onUndo={snap ? undoMove : undefined} tone={noteTone} />}
              </div>
              <Card className="space-y-4 p-4 sm:p-5">
                {heading(childWords ? "Your child" : "Who are you adding?")}
                {!childWords && (
                  <label className="flex min-h-11 items-center gap-3 text-sm">
                    <input type="checkbox" checked={p.minor} onChange={(e) => setPerson(i, { minor: e.target.checked })} className="h-5 w-5 accent-[var(--brand)]" />
                    Under 18
                  </label>
                )}
                <Field label={p.minor ? "First name and last initial" : "Full name"} hint={p.minor ? "For example, Jordan T. We only keep their last initial." : undefined}>
                  <Input value={p.name} onChange={(e) => setPerson(i, { name: e.target.value })} required maxLength={200} autoComplete="off" />
                </Field>
                {p.minor && (
                  <Field
                    label="How old are they?"
                    hint={tooLittle ? undefined : "Some shifts have a minimum age."}
                    error={problem && me.minor && needsAdult(p.age) ? problem : tooLittle ? "Please enter an age from 5 to 17 for anyone under 18." : undefined}
                    errorId={`age-error-${p.key}`}
                  >
                    <div className="w-24">
                      <NumberInput
                        value={p.age}
                        onChange={(e) => setPerson(i, { age: e.target.value })}
                        onBlur={leaveAge}
                        required
                        maxLength={2}
                        aria-invalid={Boolean((problem && me.minor && needsAdult(p.age)) || tooLittle) || undefined}
                        aria-describedby={(problem && me.minor && needsAdult(p.age)) || tooLittle ? `age-error-${p.key}` : undefined}
                      />
                    </div>
                  </Field>
                )}
                {adultNow && (
                  <p role="status" className="text-sm">
                    <span className="font-semibold">
                      {first ? `${first} is ${p.age}, so ${first} signs up as an adult: full name, and no permission needed.` : `They're ${p.age}, so they sign up as an adult: full name, and no permission needed.`}
                    </span>{" "}
                    <button type="button" onClick={() => setPerson(i, { minor: true, age: "" })} className={BLINK}>
                      Change the age
                    </button>
                  </p>
                )}
                {/* T8: a short line here; the full box waits for their jobs, so nothing jumps under a finger. */}
                {ruledMoved.length > 0 && (
                  <p role="status" className="text-sm">
                    <span className="font-semibold">
                      {shiftById.get(ruledMoved[0])?.station.name} {ruleWhy(blockedFor(ruledMoved[0], i) ?? "")}.
                    </span>{" "}
                    You&apos;ll choose what happens to it on the next step.
                  </p>
                )}
                {!emailNeeded && p.minor ? (
                  <InfoField
                    label="Their email (optional)"
                    hint="Leave it blank to get their emails yourself"
                    moreName="About their email"
                    more="With an email here, their confirmation and reminder go to them, and you won't see their shift on My volunteering."
                  >
                    {(describedBy) => (
                      <Input type="email" inputMode="email" value={p.email} onChange={(e) => setPerson(i, { email: e.target.value })} autoComplete="off" aria-describedby={describedBy} />
                    )}
                  </InfoField>
                ) : (
                  <Field
                    label={emailNeeded ? "Their email" : "Their email (optional)"}
                    hint={
                      emailNeeded
                        ? "Anyone under 18 you add needs their own email. Their confirmation and reminder go to them."
                        : "We'll send them their own confirmation, with a link to change or cancel their spot"
                    }
                  >
                    <Input type="email" inputMode="email" value={p.email} onChange={(e) => setPerson(i, { email: e.target.value })} autoComplete="off" required={emailNeeded} />
                  </Field>
                )}
                <InfoField label="Their cell phone (optional)" hint="If blank, organizers get your number instead" moreName="Who sees their phone number" more={PHONE_SEEN_MORE}>
                  {(describedBy) => (
                    <Input type="tel" inputMode="tel" value={p.phone} onChange={(e) => setPerson(i, { phone: e.target.value })} autoComplete="off" aria-describedby={describedBy} />
                  )}
                </InfoField>
              </Card>
              <StepBar
                status={status}
                tone={missingWords ? "danger" : undefined}
                main={
                  <button type="submit" data-enter-main data-solid className={`${formBad || tooLittle ? NOT_READY : FILLED} shrink-0 px-3`}>
                    Next: pick {first ? `${first}'s` : "their"} shifts
                  </button>
                }
              />
            </form>
          </div>
          {below}
        </>
      );
    }

    // ---- Review and confirm (33-38): today's rows, permission, fine print, and disabled Confirm, with Confirm in the bar ----
    const { flags, meToo, everyone, blocked, consentWords, payload } = reviewFacts();
    const minorsAdded = people.filter((p) => p.minor);
    const consentTitle = !me.minor && minorsAdded.length ? `Permission for ${firstNames(minorsAdded.map((p) => p.name))}` : null;
    const hint =
      everyone === 0
        ? "Pick a shift for yourself, or add someone, to confirm."
        : !latest
          ? "Checking open spots…"
          : flags.size > 0
            ? "Pick a new shift for anyone flagged above to confirm."
            : anyMinor && !consent
              ? `${volWords(vol).Tick} the box above to confirm.`
              : undefined;
    const row = (who: number) => {
      const p = who === BOOKER ? null : people[who];
      const theirFlags = flags.get(who) ?? [];
      return (
        <li key={p?.key ?? "me"} id={`row-${p?.key ?? "me"}`} className="scroll-mt-4 space-y-1 px-4 pt-3 pb-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="font-semibold">
              {who === BOOKER ? `${me.name} (you)` : p!.name}
              {minorOf(who) && (
                <span className="ml-2 align-middle">
                  <Badge tone="neutral">Under 18</Badge>
                </span>
              )}
            </p>
            {p?.email.trim() && <p className="text-sm text-muted [overflow-wrap:anywhere]">{p.email.trim()}</p>}
          </div>
          {who === BOOKER && (!meToo || (childOnly && mine.length === 0)) && (
            <p className="text-sm text-muted">
              {childOnly ? "Parent or guardian, no shift" : "No shift. You're the contact for everyone you add"}
            </p>
          )}
          <ul className="text-sm">
            {shiftsOf(who).map((id) => (
              <li key={id}>
                <span className="font-medium">{shiftById.get(id)?.station.name}</span> <span className="text-muted">· {shortWhen(shiftById.get(id)?.when ?? "")}</span>
              </li>
            ))}
            {who === BOOKER &&
              stations
                .flatMap((st) => st.items.filter((it) => pickedItems.has(it.id)).map((it) => ({ st, it })))
                .map(({ st, it }) => (
                  <li key={it.id}>
                    <span className="font-medium">Bringing {it.name}</span>{" "}
                    <span className="text-muted">· {[st.name, pickedItems.get(it.id)].filter(Boolean).join(": ")}</span>
                  </li>
                ))}
          </ul>
          {theirFlags.map((id) => (
            <p key={id} className="rounded-md border border-danger/30 bg-danger/5 px-2 py-1.5 text-sm font-medium text-danger">
              {whyNot(id, who)
                ? `${shiftById.get(id)?.station.name} is ${whyNot(id, who)!.toLowerCase()}. Pick another shift for ${firstName(who)}.`
                : `${shiftById.get(id)?.station.name} (${shortWhen(shiftById.get(id)?.when ?? "")}) just filled up. Pick another shift for ${firstName(who)}.`}
            </p>
          ))}
          <p className="!mt-0 flex flex-wrap gap-x-5">
            {/* The step-through keeps picks and details on separate steps, so each has its own link (the parent's too). */}
            {!(who === BOOKER && childOnly && !theirFlags.length) && (
              <button type="button" className={BLINK} onClick={() => setStep({ kind: "pick", i: who })}>
                {theirFlags.length ? "Pick another shift" : "Change shifts"}
              </button>
            )}
            <button type="button" className={BLINK} onClick={() => setStep(who === BOOKER ? { kind: "you" } : { kind: "details", i: who })}>
              Change details
            </button>
            {who === BOOKER && childOnly && (
              <button type="button" className={BLINK} onClick={takeShiftToo}>
                Take a shift or bring something too
              </button>
            )}
          </p>
          {who !== BOOKER && (
            <p className="!mt-0 border-t border-border">
              <button type="button" className={QUIET_DANGER} onClick={() => removePerson(who)}>
                Remove {firstName(who)}
              </button>
            </p>
          )}
        </li>
      );
    };
    return (
      <>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!pending) void sendChecked(e.currentTarget);
          }}
        >
          <ActionPendingContext value={pending}>
            <input type="hidden" name="startedAt" value={startedAt} />
            <input type="hidden" name="payload" value={JSON.stringify(payload)} />
            {via ? <input type="hidden" name="via" value={via} /> : null}
            {/* Bot trap: hidden from people, tempting to scripts. */}
            <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
              <label>
                Website <input name="website" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            <div className="space-y-3">
              {/* The kiosk offline (15): what they typed stays, and Confirm comes back by itself. */}
              {kiosk && !kiosk.online && (
                <p role="status" className="sticky top-0 z-10 flex gap-2 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2.5 text-sm font-medium">
                  <LineIcon name="warning" className="mt-0.5 size-5" />
                  <span>Offline. What you typed is still here. Confirm works again once the connection is back.</span>
                </p>
              )}
              {signingLine}
              <div>
                {heading("Last step: check and confirm")}
                <p className="mt-1 text-sm text-muted">Nothing is saved until you confirm.</p>
              </div>
              <div className="rounded-lg border border-border bg-surface shadow-card">
                <ul className="divide-y divide-border">{[BOOKER, ...people.map((_, j) => j)].map(row)}</ul>
              </div>
              {people.length < MAX_OTHERS ? (
                <button
                  type="button"
                  className={`${OUTLINE} w-full`}
                  onClick={() => {
                    // "Just me", then adding someone after all: it's "Me and others" now.
                    const mode = signing === "me" ? "others" : signing;
                    if (mode !== signing) setSigning(mode);
                    addPerson(mode);
                  }}
                >
                  {childOnly ? "+ Add another child" : "+ Add another person"}
                </button>
              ) : (
                <p className="text-sm text-muted">
                  That&apos;s the most for one sign-up: {childOnly ? `${MAX_OTHERS} people` : `you and ${MAX_OTHERS} others`}.
                </p>
              )}
              {anyMinor && (
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-field-border bg-surface p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    required
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
                  />
                  <span>
                    {consentTitle && <span className="block font-semibold">{consentTitle}</span>}
                    <span className={consentTitle ? "mt-1 block" : "block"}>{consentWords}</span>
                    <span className="mt-1 block text-muted">We keep your check, as proof of permission.</span>
                  </span>
                </label>
              )}
              {/* Eager: the review's first tap is often Confirm, so the check starts when the review opens. */}
              {!kiosk && <BotCheck eager />}
              <FormMessage error={state.error} />
              {/* T13: one short footer; the rest behind ⓘ. */}
              <div className="text-sm text-muted">
                <Hint
                  name="How long details are kept"
                  more={retentionLine(keepsHistory, anyMinor)}
                >
                  Organizers see contact details, and helpers on event day. {keepsHistory ? "Phone numbers deleted" : "Deleted"} {PHONE_DAYS} days after the event
                </Hint>
              </div>
            </div>
            {/* R7, R15: not ready is the house muted button, still pressable (it says what's missing); at desktop the
                status sits on the left and the button on the right, as on every other step. */}
            <StepBar
              stack
              main={(() => {
                const label =
                  childOnly && !meToo && people.length
                    ? `Confirm sign-up for ${firstNames(people.map((p) => p.name))}`
                    : everyone <= 1
                      ? "Confirm sign-up"
                      : `Confirm sign-up for ${everyone} people`;
                const waiting = disabled || blocked || (anyMinor && !consent);
                return (
                  <div className="space-y-1 sm:flex sm:flex-row-reverse sm:items-center sm:justify-between sm:gap-4 sm:space-y-0">
                    {kiosk && !kiosk.online ? (
                      <button type="button" aria-disabled className={`${NOT_READY} w-full text-base sm:w-auto sm:min-w-72`}>
                        Waiting for the connection…
                      </button>
                    ) : waiting ? (
                      <button
                        type="button"
                        onClick={() => {
                          setProblem(hint ?? null);
                          document.querySelector<HTMLElement>("input[required][type=checkbox]")?.focus();
                        }}
                        className={`${NOT_READY} w-full text-base sm:w-auto sm:min-w-72`}
                      >
                        {label}
                      </button>
                    ) : (
                      <SubmitButton className="w-full text-base sm:w-auto sm:min-w-72" pendingText="Signing everyone up…">
                        {kiosk && state.error === KIOSK_DIDNT_SAVE ? "Try again" : label}
                      </SubmitButton>
                    )}
                    {hint && (
                      <p role="status" className={`text-center text-sm sm:text-left ${problem ? "font-semibold text-danger" : "text-muted"}`}>
                        {hint}
                      </p>
                    )}
                  </div>
                );
              })()}
            />
          </ActionPendingContext>
        </form>
        {below}
      </>
    );
  }

  // -------------------------------------------------------------------------
  // A person's details (someone being added).
  if (step.kind === "details") {
    const i = step.i;
    const p = people[i];
    // Someone under 18 adding another person under 18 gives that person's own email (the database checks it too).
    const emailNeeded = me.minor && p.minor;
    // Before the review: back to the step before (dropping this person if their shifts aren't picked yet). After it:
    // back to the review.
    const unsaved = !savedKeys.has(p.key);
    const back = () => {
      setProblem(null);
      if (unsaved) setPeople((prev) => prev.filter((_, j) => j !== i));
      setStep(reviewed ? { kind: "review" } : { kind: "pick", i: i === 0 ? BOOKER : i - 1 });
    };
    return (
      <>
      <form
        className="space-y-6"
        {...ENTER}
        onSubmit={(e) => {
          e.preventDefault();
          if (me.minor && p.minor && needsAdult(p.age)) return setProblem(addedTooYoung(p.name));
          setProblem(null);
          setStep({ kind: "pick", i });
        }}
      >
        {progress}
        <Card className="space-y-4 p-4 sm:p-5">
          <h2 className="text-xl font-semibold">{childOnly ? "2. Your child" : "Who are you adding?"}</h2>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={p.minor}
              onChange={(e) => setPerson(i, { minor: e.target.checked })}
              className="h-5 w-5 accent-[var(--brand)]"
            />
            Under 18
          </label>
          <Field label={p.minor ? "First name and last initial" : "Full name"} hint={p.minor ? "For example, Maya O. We only keep their last initial." : undefined}>
            <Input value={p.name} onChange={(e) => setPerson(i, { name: e.target.value })} required maxLength={200} autoComplete="off" />
          </Field>
          {p.minor && (
            <Field
              label="How old are they?"
              hint="Some shifts have a minimum age."
              error={problem && me.minor && needsAdult(p.age) ? problem : undefined}
              errorId={`age-error-${p.key}`}
            >
              <div className="w-24">
                <NumberInput
                  value={p.age}
                  onChange={(e) => setPerson(i, { age: e.target.value })}
                  required
                  maxLength={2}
                  aria-invalid={Boolean(problem && me.minor && needsAdult(p.age)) || undefined}
                  aria-describedby={problem && me.minor && needsAdult(p.age) ? `age-error-${p.key}` : undefined}
                />
              </div>
            </Field>
          )}
          <Field
            label={emailNeeded ? "Their email" : "Their email (optional)"}
            hint={
              emailNeeded
                ? "Anyone under 18 you add needs their own email. Their confirmation and reminder go to them."
                : p.minor
                  ? "Only if they read their own email. With an email here, their confirmation and reminder go to them, and you won't see their shift on My volunteering. Leave it blank to get them yourself."
                  : "We'll send them their own confirmation, with a link to change or cancel their spot."
            }
          >
            <Input type="email" inputMode="email" value={p.email} onChange={(e) => setPerson(i, { email: e.target.value })} autoComplete="off" required={emailNeeded} />
          </Field>
          <Field label="Their cell phone (optional)" hint={`Without one, organizers get your number. ${PHONE_SEEN_MORE}`}>
            <Input type="tel" inputMode="tel" value={p.phone} onChange={(e) => setPerson(i, { phone: e.target.value })} autoComplete="off" />
          </Field>
        </Card>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" data-enter-main>Next: pick {p.name.trim() ? `${p.name.trim().split(/\s+/)[0]}'s` : "their"} shifts</Button>
          <Button type="button" variant="ghost" onClick={back}>
            {reviewed ? "Back to review" : i === 0 ? "Back to your details" : `Back to ${firstName(i - 1)}'s shifts`}
          </Button>
        </div>
      </form>
      {below}
      </>
    );
  }

  // -------------------------------------------------------------------------
  // Someone else's shifts.
  if (step.kind === "pick" && step.i !== BOOKER) {
    const i = step.i;
    const p = people[i];
    const name = firstName(i);
    const sameBlocked = mine.map((id) => whyNot(id, i) ?? (spotsFor(id, i) <= 0 ? "Full" : null)).find(Boolean) ?? null;
    const same = mine.length > 0 && p.shifts.length === mine.length && mine.every((id) => p.shifts.includes(id));
    const toggle = (id: string) =>
      setPerson(i, { shifts: p.shifts.includes(id) ? p.shifts.filter((x) => x !== id) : [...p.shifts, id] });
    // The age line only when their age actually rules a shift out.
    const ageLimited = shiftList.some((s) => ineligibleReason({ minor: p.minor, age: ageOf(i) }, s));
    return (
      <>
      <form className="space-y-6" onSubmit={onPicked(i)}>
        {progress}
        <div>
          <h2 className="text-xl font-semibold">
            {childOnly ? "2. " : ""}
            {p.name.trim() || "Their"}&apos;s shifts
          </h2>
          <p className="mt-1 text-sm text-muted">
            {ageLimited
              ? `${name} is ${p.age || "under 18"}, so shifts for older volunteers are grayed out.`
              : `Pick as many as ${p.name.trim() ? `${name} likes` : "they like"}, as long as the times don't overlap.`}
            {hasItems &&
              (childOnly
                ? ` ${volWords(vol).BringList} are picked by adults: you can add one on the review step.`
                : ` ${volWords(vol).BringList} go on your own list, not theirs.`)}
          </p>
        </div>
        {mine.length > 0 && (
          <label
            className={`flex min-h-14 items-start gap-3 rounded-lg border border-dashed px-3 py-3 ${
              sameBlocked && !same ? "cursor-not-allowed border-border bg-background opacity-60" : same ? "border-brand bg-brand-soft" : "cursor-pointer border-border hover:border-brand"
            }`}
          >
            <input
              type="checkbox"
              checked={same}
              disabled={Boolean(sameBlocked) && !same}
              onChange={() => setPerson(i, { shifts: same ? [] : [...mine] })}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
            />
            <span className="min-w-0">
              <span className="block font-semibold">Same shifts as you</span>
              <span className="block text-sm text-muted">
                {mine.map((id) => `${shiftById.get(id)?.station.name}, ${shiftById.get(id)?.when}`).join("; ")}
              </span>
              {sameBlocked && !same && (
                <span className="block text-sm font-medium">
                  Not available for {name}: {sameBlocked === "Full" ? "a shift is full" : sameBlocked.toLowerCase()}
                </span>
              )}
            </span>
          </label>
        )}
        {mine.length > 0 && <p className="text-xs font-semibold uppercase tracking-wide text-muted">Or pick different shifts</p>}
        {stations
          .filter((st) => st.shifts.length > 0)
          .map((st) => (
            <Card key={st.id} className="p-4 sm:p-5">
              <h3 className="font-semibold">{st.name}</h3>
              {st.location && <p className="text-sm text-muted">{st.location}</p>}
              <ShiftChoices shifts={st.shifts} chosen={p.shifts} onToggle={toggle} spotsFor={(id) => spotsFor(id, i)} whyNot={(id) => blockedFor(id, i)} disabled={disabled} />
            </Card>
          ))}
        <FormMessage error={problem} />
        {nextButtons(i)}
      </form>
      {below}
      </>
    );
  }

  // -------------------------------------------------------------------------
  // The review: everyone, before anything is saved.
  if (step.kind === "review") {
    const { flags, meToo, everyone, blocked, consentWords, payload } = reviewFacts();
    const row = (who: number) => {
      const p = who === BOOKER ? null : people[who];
      const theirFlags = flags.get(who) ?? [];
      return (
        <li key={p?.key ?? "me"} className="space-y-1 px-4 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="font-semibold">
              {who === BOOKER ? `${me.name} (you)` : p!.name}
              {minorOf(who) && (
                <span className="ml-2 align-middle">
                  <Badge tone="warning">Under 18</Badge>
                </span>
              )}
            </p>
            {p?.email.trim() && <p className="text-sm text-muted">{p.email.trim()}</p>}
          </div>
          {who === BOOKER && !meToo && (
            <p className="text-sm text-muted">
              {childOnly
                ? "Parent or guardian, not taking a shift. You're the contact for each child."
                : "Not taking a shift. You're the contact for everyone you add."}
            </p>
          )}
          <ul className="text-sm">
            {shiftsOf(who).map((id) => (
              <li key={id}>
                <span className="font-medium">{shiftById.get(id)?.station.name}</span>{" "}
                <span className="text-muted">· {shiftById.get(id)?.when}</span>
              </li>
            ))}
            {who === BOOKER &&
              stations
                .flatMap((st) => st.items.filter((it) => pickedItems.has(it.id)).map((it) => ({ st, it })))
                .map(({ st, it }) => (
                  <li key={it.id}>
                    <span className="font-medium">Bringing {it.name}</span>{" "}
                    <span className="text-muted">· {[st.name, pickedItems.get(it.id)].filter(Boolean).join(": ")}</span>
                  </li>
                ))}
          </ul>
          {theirFlags.map((id) => (
            <p key={id} className="rounded-md bg-danger/5 px-2 py-1 text-sm font-medium text-danger">
              {whyNot(id, who)
                ? `${shiftById.get(id)?.station.name} is ${whyNot(id, who)!.toLowerCase()}. Pick another shift for ${firstName(who)}.`
                : `${shiftById.get(id)?.station.name} (${shiftById.get(id)?.when}) just filled up. Pick another shift for ${firstName(who)}.`}
            </p>
          ))}
          <p className="flex flex-wrap gap-x-5 text-sm font-medium">
            <button type="button" className={`${reviewLink} text-brand`} onClick={() => setStep({ kind: "pick", i: who })}>
              {theirFlags.length ? "Pick another shift" : who !== BOOKER ? "Change shifts" : childOnly ? "Change details" : "Change shifts or details"}
            </button>
            {who !== BOOKER && (
              <button type="button" className={`${reviewLink} text-brand`} onClick={() => setStep({ kind: "details", i: who })}>
                Change details
              </button>
            )}
            {who !== BOOKER && (
              <button type="button" className={`${reviewLink} text-danger`} onClick={() => removePerson(who)}>
                Remove {firstName(who)}
              </button>
            )}
            {/* Only children, and the parent wants a shift or something to bring after all: no starting over. */}
            {who === BOOKER && childOnly && (
              <button type="button" className={`${reviewLink} text-brand`} onClick={takeShiftToo}>
                Take a shift or bring something too
              </button>
            )}
          </p>
        </li>
      );
    };
    return (
      <>
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pending) void sendChecked(e.currentTarget);
        }}
      >
        <ActionPendingContext value={pending}>
          <input type="hidden" name="startedAt" value={startedAt} />
          <input type="hidden" name="payload" value={JSON.stringify(payload)} />
          {via ? <input type="hidden" name="via" value={via} /> : null}
          {/* Bot trap: hidden from people, tempting to scripts. */}
          <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
            <label>
              Website <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          {progress}
          <div>
            <h2 className="text-xl font-semibold">
              {childOnly ? "3. Check and confirm" : people.length ? "Last step: check everyone and confirm" : "Last step: check and confirm"}
            </h2>
            <p className="mt-1 text-sm text-muted">Nothing is saved until you confirm.</p>
          </div>
          {/* The card's look without its padding: each row has its own (no double padding). */}
          <div className="rounded-lg border border-border bg-surface shadow-card">
            <ul className="divide-y divide-border">{[BOOKER, ...people.map((_, j) => j)].map(row)}</ul>
          </div>
          {people.length < MAX_OTHERS ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                // "Just me", then adding someone after all: it's "Me and others" now.
                const mode = signing === "me" ? "others" : signing;
                if (mode !== signing) setSigning(mode);
                addPerson(mode);
              }}
            >
              {childOnly ? "+ Add another child" : "+ Add another person"}
            </Button>
          ) : (
            <p className="text-sm text-muted">
              That&apos;s the most for one sign-up: {childOnly ? `${MAX_OTHERS} people` : `you and ${MAX_OTHERS} others`}.
            </p>
          )}
          {anyMinor && (
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-surface p-3 text-sm">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                required
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
              />
              <span>
                {consentWords}
                <span className="mt-1 block text-muted">We keep a record of this permanently, as proof of permission.</span>
              </span>
            </label>
          )}
          {!kiosk && <BotCheck eager />}
          <FormMessage error={state.error} />
          <SubmitButton className="w-full text-base" disabled={disabled || blocked || (anyMinor && !consent)} pendingText="Signing everyone up…">
            {/* Only children: "Sign up Riley", "Sign up Riley and Sam". */}
            {childOnly && !meToo && people.length
              ? `Sign up ${firstNames(people.map((p) => p.name))}`
              : everyone <= 1
                ? "Confirm sign-up"
                : `Confirm sign-up for ${everyone} people`}
          </SubmitButton>
          {everyone === 0 ? (
            <p className="text-center text-sm text-muted">Pick a shift for yourself, or add someone, to confirm.</p>
          ) : !latest ? (
            <p className="text-center text-sm text-muted">Checking open spots…</p>
          ) : flags.size > 0 ? (
            <p className="text-center text-sm text-muted">Pick a new shift for anyone flagged above to confirm.</p>
          ) : anyMinor && !consent ? (
            <p className="text-center text-sm text-muted">{volWords(vol).Tick} the box above to confirm.</p>
          ) : null}
          <p className="text-sm text-muted">
            Contact details are shared only with the event team.{" "}
            {retentionLine(keepsHistory, anyMinor)}
          </p>
        </ActionPendingContext>
      </form>
      {below}
      </>
    );
  }

  // -------------------------------------------------------------------------
  // First: who this sign-up is for. One tap moves on; the answer stays chosen when they come back.
  if (step.kind === "who") {
    // Under 18, checked on this page: they take a shift of their own, so "Only my child or children" isn't for them. The
    // reason sits outside the card, and the card stays focusable, so it's heard as well as seen. Arriving with the box
    // already checked (the confirm step's link), it's still a choice, and choosing it clears the box.
    const teen = me.minor && minorChecked;
    const options: { id: Signing; hint: string; off?: string }[] = [
      { id: "me", hint: "Pick your shifts, then add your details" },
      { id: "others", hint: `Pick your shifts, then add each person and their shifts, up to ${MAX_OTHERS} people` },
      {
        id: "children",
        hint: "You're the contact and don't take a shift. Add your details, then each child and their shifts",
        off: teen ? "You're under 18, so you need a shift of your own" : undefined,
      },
    ];
    const carried = linkShift ? shiftById.get(linkShift) : undefined;
    return (
      <>
        <section aria-labelledby="who" className="space-y-4">
          <div>
            <h2 id="who" className="text-xl font-semibold">
              Who are you signing up?
            </h2>
            <p className="mt-1 text-sm text-muted">Up to {MAX_OTHERS + 1} people in one sign-up.</p>
            {carried && (
              <p className="mt-2 text-sm">
                <span className="font-semibold">From your link:</span> {carried.station.name}, {carried.when}. It stays picked whichever you choose.
              </p>
            )}
          </div>
          <ul role="radiogroup" onKeyDown={moveInGroup} aria-labelledby="who" className="space-y-3">
            {options.map((o, oi) => {
              const chosen = signing === o.id;
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    tabIndex={rovingStop(chosen, oi, options.some((x) => x.id === signing))}
                    aria-disabled={o.off ? true : undefined}
                    aria-describedby={o.off ? `why-${o.id}` : undefined}
                    onClick={() => (o.off ? undefined : choose(o.id))}
                    className={`flex min-h-14 w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition ${
                      o.off
                        ? "cursor-not-allowed border-dashed border-field-border text-disabled"
                        : chosen
                          ? "border-2 border-brand bg-brand-soft"
                          : "border-field-border bg-surface hover:border-brand"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{SIGNING_LABEL[o.id]}</span>
                      <span className="block text-sm text-muted">{o.hint}</span>
                    </span>
                    {chosen && <span className="shrink-0 text-sm font-semibold text-brand">Your choice</span>}
                  </button>
                  {o.off && (
                    <p id={`why-${o.id}`} className="mt-1 px-1 text-sm font-medium">
                      {o.off}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
        {below}
      </>
    );
  }

  // -------------------------------------------------------------------------
  // The booker: their shifts (and items), and their details. Only children: just the parent's details.
  return (
    <>
    <BookerStep
      stations={stations}
      hasItems={hasItems}
      hasShifts={hasShifts}
      vol={vol}
      mine={mine}
      setMine={setMine}
      pickedItems={pickedItems}
      setPickedItems={setPickedItems}
      me={me}
      setMe={setMe}
      spotsFor={(id) => spotsFor(id, BOOKER)}
      whyNot={(id) => blockedFor(id, BOOKER)}
      progress={progress}
      problem={problem}
      onSubmit={onPicked(BOOKER)}
      buttons={nextButtons(BOOKER)}
      disabled={disabled}
      waiting={opensOn}
      grouped={people.length > 0}
      moreBelow={moreBelow}
      prefill={prefill}
      usesPhoneOnFile={usesPhoneOnFile}
      onTypePhone={() => setPhoneOnFile(false)}
      tooYoung={bookerTooYoung && ageLeft}
      onAgeLeft={() => setAgeLeft(true)}
      onAgeFocus={() => setAgeLeft(false)}
      pageLink={pathname}
      asked={asks}
      childOnly={childOnly}
      signing={signing}
      onChangeSigning={asks && people.length === 0 ? () => setStep({ kind: "who" }) : undefined}
      added={people.length}
      onCheckMinor={() => setMinorChecked(true)}
      note={clearedNote}
    />
    {below}
    </>
  );
}

function BookerStep({
  stations,
  hasItems,
  hasShifts,
  vol,
  mine,
  setMine,
  pickedItems,
  setPickedItems,
  me,
  setMe,
  spotsFor,
  whyNot,
  progress,
  problem,
  onSubmit,
  buttons,
  disabled,
  waiting,
  grouped,
  moreBelow,
  prefill,
  usesPhoneOnFile,
  onTypePhone,
  tooYoung,
  onAgeLeft,
  onAgeFocus,
  pageLink,
  asked,
  childOnly,
  signing,
  onChangeSigning,
  added,
  onCheckMinor,
  note,
}: {
  stations: PublicStation[];
  hasItems: boolean;
  hasShifts: boolean;
  vol: boolean;
  mine: string[];
  setMine: (fn: (prev: string[]) => string[]) => void;
  pickedItems: Map<string, string>;
  setPickedItems: (fn: (prev: Map<string, string>) => Map<string, string>) => void;
  me: { name: string; email: string; phone: string; minor: boolean; age: string };
  setMe: (fn: (prev: { name: string; email: string; phone: string; minor: boolean; age: string }) => typeof prev) => void;
  spotsFor: (shiftId: string) => number;
  whyNot: (shiftId: string) => string | null;
  progress: React.ReactNode;
  problem: string | null;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  buttons: React.ReactNode;
  disabled?: boolean;
  /** Sign-up opens that day ("Mon, Jan 4"): read-only until then. */
  waiting?: string;
  grouped: boolean;
  moreBelow?: boolean;
  prefill?: { name: string; email: string; phoneEnding: string | null; differentHref: string };
  usesPhoneOnFile: boolean;
  onTypePhone: () => void;
  /** They're under 18, said they're under 13, and have left the age box: a parent or guardian signs them up. */
  tooYoung: boolean;
  onAgeLeft: () => void;
  /** Back in the age box: the message waits until they leave it again. */
  onAgeFocus: () => void;
  /** This sign-up page's address (no query), for the parent or guardian. */
  pageLink: string;
  /** "Who are you signing up?" was asked first (so the line about adding people is said there, not here). */
  asked: boolean;
  /** Only my child or children: no shifts for the parent, just their details as the parent or guardian. */
  childOnly: boolean;
  signing: Signing | null;
  /** Back to "Who are you signing up?" (only before anyone's been added). */
  onChangeSigning?: () => void;
  /** How many people have been added so far. */
  added: number;
  /** They checked or unchecked "I'm under 18" themselves. */
  onCheckMinor: () => void;
  /** Picks dropped by choosing only children ("Your 2 picks were cleared…"). */
  note: string | null;
}) {
  const [activeId, setActiveId] = useState(stations[0]?.id);
  // Tabs only once there are six or more jobs; up to five sit one under the other, so none hides.
  const tabbed = !vol && stations.length > 5;
  const toggle = (id: string) => setMine((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleItem = (id: string) =>
    setPickedItems((prev) => {
      const next = new Map(prev);
      if (next.has(id)) next.delete(id);
      else next.set(id, "");
      return next;
    });
  const set = (change: Partial<typeof me>) => setMe((prev) => ({ ...prev, ...change }));
  // The first full shift points down to "More ways to help" (once, not under every full row).
  const firstFull = moreBelow && !waiting ? stations.flatMap((st) => st.shifts).find((sh) => spotsFor(sh.id) <= 0 && !mine.includes(sh.id))?.id : undefined;

  return (
    <form onSubmit={onSubmit} {...ENTER} className={vol ? "space-y-6 sm:space-y-8" : "space-y-8"}>
      {signing && onChangeSigning ? (
        <p className="flex flex-wrap items-center gap-x-3 text-sm">
          <span>
            Signing up: <span className="font-semibold">{SIGNING_LABEL[signing]}</span>
          </span>
          <button type="button" onClick={onChangeSigning} className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4">
            Change who you&apos;re signing up
          </button>
        </p>
      ) : (
        hasShifts &&
        !asked && (
          <p className="text-sm">
            {waiting ? "When sign-up opens, you" : "You"} can sign up yourself and up to {MAX_OTHERS} other people.
          </p>
        )
      )}
      {note && (
        <p role="status" className="rounded-md bg-brand-soft px-3 py-2 text-sm font-medium">
          {note}
        </p>
      )}
      {progress}
      {!childOnly && (
      <section aria-labelledby="pick">
        <h2 id="pick" className="text-xl font-semibold">
          {waiting
            ? hasItems
              ? hasShifts
                ? volWords(vol).ShiftsAndBring
                : volWords(vol).BringList
              : "Shifts"
            : hasItems
              ? hasShifts
                ? "1. Pick what you'll do"
                : vol ? "1. Pick an item to bring" : "1. Pick what you'll bring"
              : "1. Pick your shifts"}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {waiting
            ? "What's still needed right now."
            : (
              <>
                {!vol ? (
                  <>
                    {hasShifts && "Choose as many shifts as you like, as long as the times don't overlap."}
                    {hasShifts && hasItems && " "}
                    {hasItems && "Pick something to bring. Everyone can see what's still needed."}
                  </>
                ) : hasShifts && hasItems
                  ? "Pick any shifts that don't overlap, and items to bring"
                  : hasShifts
                    ? "Choose as many shifts as you like, as long as the times don't overlap."
                    : "Everyone sees what's still needed"}
              </>
            )}
        </p>

        {tabbed && (
          // Wider screens: a tab per station. Phones list every sign-up instead, so none hide off the edge.
          <div role="group" aria-label="Jobs" className="relative mt-4 hidden overflow-x-auto pt-1 sm:block">
            <div className={folderTabRow}>
              {stations.map((st) => {
                const active = st.id === activeId;
                const open = st.shifts.reduce((n, sh) => n + Math.max(sh.spotsLeft, 0), 0) + st.items.reduce((n, it) => n + Math.max(it.left, 0), 0);
                const picked = st.shifts.filter((sh) => mine.includes(sh.id)).length + st.items.filter((it) => pickedItems.has(it.id)).length;
                return (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveId(st.id)}
                    className={folderTab(active)}
                  >
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      {st.name}
                      {picked > 0 && <span className="rounded-full bg-brand px-1.5 text-xs font-semibold text-brand-foreground">{picked}</span>}
                    </span>
                    <span className={folderTabNote()}>
                      {open > 0 ? (st.items.length ? `${open} still needed` : `${open} open spot${open === 1 ? "" : "s"}`) : st.items.length ? "All covered" : "Full"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* On phones every sign-up is shown, so none hide behind a tab. */}
        {stations.map((st) => (
          <Card
            key={st.id}
            id={`panel-${st.id}`}
            className={`mt-4 p-4 sm:p-5 ${tabbed && st.id !== activeId ? "sm:hidden" : ""}`}
          >
            <h3 className="font-semibold">
              {st.name}
              {st.adults_only && (
                <span className="ml-2 rounded-full bg-background px-2 py-0.5 text-xs font-semibold ring-1 ring-border">Adults only (18+)</span>
              )}
            </h3>
            {vol && st.minAdults ? <p className="text-sm text-muted">{adultsKeptLine(st.minAdults)}</p> : null}
            {st.location &&
              (vol && st.placeLabel ? (
                <p className="mt-1 text-sm">
                  <span className="font-semibold">{st.placeLabel}:</span> {st.location}
                </p>
              ) : (
                <p className="text-sm text-muted">{st.location}</p>
              ))}
            {st.instructions &&
              (vol ? (
                <Clamped text={st.instructions} />
              ) : (
                <p className="mt-2 text-sm leading-6 text-muted">{st.instructions}</p>
              ))}
            {st.items.length > 0 && (
              <ul className="mt-3 space-y-2">
                {st.items.map((it) => {
                  const isPicked = pickedItems.has(it.id);
                  const covered = it.left <= 0 && !isPicked;
                  const adultsOnly = st.adults_only && me.minor && !isPicked;
                  return (
                    <li key={it.id} className={`rounded-lg border px-3 py-2.5 ${isPicked ? "border-brand bg-brand-soft" : "border-border"}`}>
                      {waiting ? (
                        <p className="flex min-h-11 items-center gap-3">
                          <span className="min-w-0 flex-1 font-medium">{it.name}</span>
                          <span className="shrink-0 text-sm font-medium">{it.left <= 0 ? "Covered" : `${it.left} of ${it.needed} still needed`}</span>
                        </p>
                      ) : (
                      <label className={`flex min-h-11 items-center gap-3 ${covered || adultsOnly ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
                        <input
                          type="checkbox"
                          checked={isPicked}
                          disabled={covered || adultsOnly || disabled}
                          onChange={() => toggleItem(it.id)}
                          className="h-5 w-5 shrink-0 accent-[var(--brand)]"
                        />
                        <span className="min-w-0 flex-1 font-medium">{it.name}</span>
                        <span className="shrink-0 text-sm font-medium">{it.left <= 0 ? "Covered" : `${it.left} of ${it.needed} still needed`}</span>
                      </label>
                      )}
                      {vol && it.note && (
                        <p className="pl-8 text-sm text-muted">
                          <NoteText text={it.note} />
                        </p>
                      )}
                      {isPicked && (
                        <Input
                          value={pickedItems.get(it.id) ?? ""}
                          onChange={(e) => setPickedItems((prev) => new Map(prev).set(it.id, e.target.value))}
                          placeholder="What are you bringing? (optional)"
                          aria-label={`What are you bringing for ${it.name}?`}
                          maxLength={200}
                          autoComplete="off"
                          className="mt-2"
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {st.shifts.length > 0 && (
              <ShiftChoices
                shifts={st.shifts}
                chosen={mine}
                onToggle={toggle}
                spotsFor={spotsFor}
                whyNot={whyNot}
                disabled={disabled}
                readOnly={Boolean(waiting)}
                fullNoteOn={firstFull}
                vol={vol}
              />
            )}
          </Card>
        ))}
      </section>
      )}

      {waiting ? (
        // Before the day: no details to fill in and no buttons that can't send, just when to come back.
        <div className="rounded-lg border border-brand/25 bg-brand-soft px-4 py-4">
          <p className="font-semibold">Sign-up opens {waiting}. Come back then to pick a shift</p>
        </div>
      ) : (
      <>

      <section aria-labelledby="you">
        <h2 id="you" className="text-xl font-semibold">
          {childOnly ? "1. Your details (parent or guardian)" : "2. Your details"}
        </h2>
        {childOnly && (
          <p className="mt-1 text-sm text-muted">
            You&apos;re the contact for each child you add, and you don&apos;t take a shift. Next, you&apos;ll add your child and pick their shifts.
          </p>
        )}
        <Card className="mt-4 space-y-4 p-4 sm:p-5">
          <DetailsFields
            prefill={prefill}
            childOnly={childOnly}
            vol={vol}
            hasShifts={hasShifts}
            me={me}
            set={set}
            onCheckMinor={onCheckMinor}
            tooYoung={tooYoung}
            onAgeFocus={onAgeFocus}
            onAgeLeft={onAgeLeft}
            pageLink={pageLink}
            usesPhoneOnFile={usesPhoneOnFile}
            onTypePhone={onTypePhone}
            grouped={grouped}
          />
        </Card>
      </section>

      {!tooYoung && (
        <div className="space-y-3">
          <FormMessage error={problem} />
          {childOnly ? (
            <Button type="submit" disabled={disabled} data-enter-main>
              {added ? "Review and confirm" : "Next: add your child"}
            </Button>
          ) : (
            buttons
          )}
        </div>
      )}
      </>
      )}
    </form>
  );
}

type Me = { name: string; email: string; phone: string; minor: boolean; age: string };

/** The booker's details: today's boxes, hints, and order (the sheet's own screen on a volunteer event, VS5). */
function DetailsFields({
  prefill,
  childOnly,
  vol,
  hasShifts,
  me,
  set,
  onCheckMinor,
  tooYoung,
  onAgeFocus,
  onAgeLeft,
  pageLink,
  usesPhoneOnFile,
  onTypePhone,
  grouped,
  asked = false,
  shiftsForLink,
  onParent,
}: {
  /** (signup start) "Who's working these shifts?" was asked above, so no "I'm under 18" box here. */
  asked?: boolean;
  shiftsForLink?: string[];
  onParent?: () => void;
  prefill?: { name: string; email: string; phoneEnding: string | null; differentHref: string };
  childOnly: boolean;
  vol: boolean;
  hasShifts: boolean;
  me: Me;
  set: (change: Partial<Me>) => void;
  onCheckMinor: () => void;
  tooYoung: boolean;
  onAgeFocus: () => void;
  onAgeLeft: () => void;
  pageLink: string;
  usesPhoneOnFile: boolean;
  onTypePhone: () => void;
  grouped: boolean;
}) {
  return (
    <>
      {prefill && (
        <p className={`text-sm ${vol ? "" : "leading-6"}`}>
          <span className="font-semibold">Signing up as {prefill.name}.</span>{" "}
          <span className="text-muted">Filled in from your sign-up on this device.</span>{" "}
          <Link href={prefill.differentHref} className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4">
            Not {prefill.name.trim().split(/\s+/)[0]}? Use different details
          </Link>
        </p>
      )}
      {asked ? null : childOnly ? (
        <p className="text-sm text-muted">You need to be 18 or older to sign up only your child.</p>
      ) : vol && !hasShifts ? (
        // Items are picked by adults (spec 2026-12-07, screen 21): no under-18 box.
        <p className="text-sm text-muted">You must be 18 or older to sign up</p>
      ) : (
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={me.minor}
          onChange={(e) => {
            set({ minor: e.target.checked });
            onCheckMinor();
          }}
          className="h-5 w-5 accent-[var(--brand)]"
        />
        I&apos;m under 18
      </label>
      )}
      <Field label={me.minor ? "First name and last initial" : "Full name"} hint={me.minor ? "For example, Jordan T. We only keep your last initial." : undefined}>
        <Input value={me.name} onChange={(e) => set({ name: e.target.value })} autoComplete={me.minor ? "off" : "name"} required maxLength={200} />
      </Field>
      {me.minor && (
        <Field label="How old are you?" hint={tooYoung ? undefined : `Under ${ADULT_SIGNS_UP_UNDER}? A parent or guardian needs to sign you up.`}>
          <div className="w-24">
            {/* The message shows once they leave the box, not while they type (a "1" on the way to "15"). */}
            <NumberInput value={me.age} onChange={(e) => set({ age: e.target.value })} onFocus={onAgeFocus} onBlur={onAgeLeft} required maxLength={2} />
          </div>
        </Field>
      )}
      {tooYoung && <AskAnAdult pageLink={pageLink} vol={vol} shifts={shiftsForLink} onParent={onParent} child={me.name.trim().split(/\s+/)[0]} />}
      {!tooYoung && (
      <>
      {/* One form of the words everywhere, no period; the ⓘ only where there's more to say. */}
      {childOnly ? (
        <InfoField label={me.minor ? "Parent or guardian's email" : "Email"} hint="We'll send the confirmation here" moreName="About your email" more="And the reminder for any child without their own email.">
          {(describedBy) => (
            <Input type="email" inputMode="email" autoComplete="email" required value={me.email} onChange={(e) => set({ email: e.target.value })} aria-describedby={describedBy} />
          )}
        </InfoField>
      ) : (
        <Field label={me.minor ? "Parent or guardian's email" : "Email"} hint="We'll send the confirmation here">
          <Input type="email" inputMode="email" autoComplete="email" required value={me.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
      )}
      {usesPhoneOnFile ? (
        // Not a <label>: the button inside would take every tap on the words.
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Cell phone</span>
          <p className={`flex flex-wrap items-center gap-x-3 ${vol ? "" : "leading-7"}`}>
            <span>Phone ending {prefill?.phoneEnding}</span>
            <button type="button" onClick={onTypePhone} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4">
              Use a different number
            </button>
          </p>
          <span className="text-sm text-muted">
            <Hint name="Who sees your phone number" more={`From your sign-up on this device. ${PHONE_SEEN_MORE}`}>
              {PHONE_SEEN_BY}
            </Hint>
          </span>
        </div>
      ) : (
      <InfoField
        label={me.minor ? "Parent or guardian's cell phone" : hasShifts || !vol ? "Cell phone" : "Cell phone (optional)"}
        hint={PHONE_SEEN_BY}
        moreName="Who sees your phone number"
        more={`${childOnly ? "Also used for each child you add without their own number. " : grouped ? "Also used for anyone you add without their own number. " : ""}${PHONE_SEEN_MORE}`}
      >
        {(describedBy) => (
          <Input type="tel" inputMode="tel" autoComplete="tel" required={hasShifts || !vol} value={me.phone} onChange={(e) => set({ phone: e.target.value })} aria-describedby={describedBy} />
        )}
      </InfoField>
      )}
      </>
      )}
    </>
  );
}

/** Under 18 and adding someone under 13: only an adult can sign them up. */
function addedTooYoung(name: string) {
  const first = name.trim().split(/\s+/)[0];
  return `Only an adult can sign up someone under ${ADULT_SIGNS_UP_UNDER}. Ask a parent or guardian to sign up ${first || "them"} with this page's link.`;
}

/** (signup start, polish) the first child's count says the limit plainly instead of "room for 6". */
function groupWords(saved: number, withMe: boolean, adding: boolean) {
  return groupProgress(saved, withMe, adding).replace(/room for (\d+)$/, "up to $1 children");
}

/** (signup start) a hint in one line, the rest behind an ⓘ that opens in place (L37). */
function Hint({ name, more, children }: { name: string; more: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = `hint-${useId()}`;
  return (
    <span className="block">
      <span className="flex min-h-6 items-center">
        <span className="min-w-0">{children}</span>
        <InfoButton name={name} open={open} controls={id} onClick={() => setOpen(!open)} brandInDark />
      </span>
      {open && (
        <InfoPanel id={id}>
          <p>{more}</p>
        </InfoPanel>
      )}
    </span>
  );
}

/**
 * A field whose hint has an ⓘ: the ⓘ and its panel sit outside the <label> (so they aren't part of the box's name, and
 * tapping the explanation doesn't open the keyboard), and the box is described by the short line only (built check).
 */
function InfoField({
  label,
  hint,
  more,
  moreName,
  children,
}: {
  label: string;
  hint: ReactNode;
  more: ReactNode;
  moreName: string;
  children: (describedBy: string) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex flex-col gap-1.5">
        <span data-field-label className="text-sm font-semibold">
          {label}
        </span>
        {children(`${id}-hint`)}
      </label>
      <span className="flex min-h-6 items-center text-sm text-muted">
        <span id={`${id}-hint`} className="min-w-0">
          {hint}
        </span>
        <InfoButton name={moreName} open={open} controls={`${id}-more`} onClick={() => setOpen(!open)} brandInDark />
      </span>
      {open && (
        <InfoPanel id={`${id}-more`}>
          <p>{more}</p>
        </InfoPanel>
      )}
    </div>
  );
}

/**
 * Someone under 18 says they're under 13: they can't go on. (signup start, finding 5) the parent who is typing can
 * take over here, and the link to pass on opens "Only my child or children" with the shift.
 */
function AskAnAdult({ pageLink, vol, shifts = [], onParent, child }: { pageLink: string; vol?: boolean; shifts?: string[]; onParent?: () => void; child?: string }) {
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  // The phone's share sheet, where there is one ("Text this to a parent"); found after the page has loaded.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);
  // The link opens "Only my child or children" with the shift picked (`?who=children&shift=`); nothing typed goes in it.
  const query = new URLSearchParams({ who: "children" });
  for (const id of shifts.slice(0, LINK_SHIFTS_MAX)) query.append("shift", id);
  const path = `${pageLink}?${query}`;
  const link = typeof window === "undefined" ? path : `${window.location.origin}${path}`;
  const copyWords = copied === "yes" ? "Send it to your parent or guardian." : copied === "failed" ? "Couldn't copy. Show this screen to your parent or guardian." : "";
  // The kiosk (09): no link to send from a shared device. The parent can take over here, or an organizer helps.
  const kiosk = useKiosk();
  if (kiosk)
    return (
      <div role="status" className="rounded-lg border border-brand/25 bg-brand-soft p-4">
        <p className="font-semibold">A parent or guardian needs to sign you up</p>
        {onParent && (
          <button type="button" onClick={onParent} className={`${FILLED} mt-3 w-full px-4`}>
            {child ? `I'm ${child}'s parent: sign ${child} up here` : "I'm their parent: sign them up here"}
          </button>
        )}
        <p className="mt-3 text-sm">Parent not here? Ask an organizer for help. Nothing was saved.</p>
        <button type="button" onClick={kiosk.restart} className={`${OUTLINE} mt-3 w-full px-4`}>
          Start a new sign-up
        </button>
      </div>
    );
  return (
    <div role="status" className="rounded-lg border border-brand/25 bg-brand-soft p-4">
      <p className="font-semibold">A parent or guardian needs to sign you up</p>
      {onParent && (
        <button type="button" onClick={onParent} className={`${FILLED} mt-3 w-full px-4`}>
          {child ? `I'm ${child}'s parent: sign ${child} up here` : "I'm their parent: sign them up here"}
        </button>
      )}
      <p className="mt-3 text-sm">Or send a parent or guardian a link. It includes the {shifts.length > 1 ? "shifts" : "shift"} you picked. Nothing is saved yet.</p>
      {/* The phone's share sheet first, Copy link second; the address itself isn't shown. */}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {canShare && (
          <button
            type="button"
            onClick={() => void navigator.share({ url: link }).catch(() => {})}
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand hover:bg-background"
          >
            Text this to a parent
          </button>
        )}
        {vol ? (
          <VolunteerCopyButton
            url={link}
            label="Copy link"
            copiedWords="Link copied"
            onCopied={() => setCopied("yes")}
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand hover:bg-background"
          />
        ) : (
          <Button
            type="button"
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied("yes");
              } catch {
                setCopied("failed");
              }
            }}
          >
            {copied === "yes" ? "Link copied" : "Copy link"}
          </Button>
        )}
        <span aria-live="polite" className="text-sm text-muted">
          {copyWords}
        </span>
      </div>
    </div>
  );
}

/** One sign-up's shifts to check, with what's full or not allowed grayed out and why. */
function ShiftChoices({
  shifts,
  chosen,
  onToggle,
  spotsFor,
  whyNot,
  disabled,
  readOnly = false,
  fullNoteOn,
  vol = false,
  stepped = false,
  pickedFor,
}: {
  /** (signup start) whose pick a checked row is ("Picked for you", "Picked for Sam"). */
  pickedFor?: string;
  /** A volunteer event: "1 spot left · for an adult" when the open spots are all kept for adults (L42). */
  vol?: boolean;
  /** A job's own page in the step-through (24): the time first and larger, and "Picked" on a picked row. */
  stepped?: boolean;
  shifts: PublicShift[];
  chosen: string[];
  onToggle: (id: string) => void;
  spotsFor: (id: string) => number;
  whyNot: (id: string) => string | null;
  disabled?: boolean;
  /** Before sign-up opens: each shift with what's left, and nothing to check. */
  readOnly?: boolean;
  /** The full shift that points down to "More ways to help". */
  fullNoteOn?: string;
}) {
  if (readOnly)
    return (
      <ul className="mt-2 space-y-2">
        {shifts.map((s) => (
          <li key={s.id} className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{s.when}</span>
              <span className="block text-sm text-muted">
                {s.title}
                {s.description ? ` · ${s.description}` : ""}
              </span>
            </span>
            <span className="shrink-0 text-sm font-medium">{s.spotsLeft <= 0 ? "Full" : vol ? `${s.spotsLeft} ${s.spotsLeft === 1 ? "spot" : "spots"} left` : `${s.spotsLeft} left`}</span>
          </li>
        ))}
      </ul>
    );
  return (
    <ul className="mt-3 space-y-2">
      {shifts.map((s) => {
        const isChosen = chosen.includes(s.id);
        const left = spotsFor(s.id);
        const full = left <= 0 && !isChosen;
        const reason = isChosen ? null : whyNot(s.id);
        const off = full || Boolean(reason);
        return (
          <li key={s.id}>
            <label
              className={`flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 transition ${
                off
                  ? "cursor-not-allowed border-border bg-background opacity-60"
                  : isChosen
                    ? `cursor-pointer border-brand bg-brand-soft ${stepped ? "border-2" : ""}`
                    : stepped
                      ? "cursor-pointer border-field-border bg-surface hover:border-brand"
                      : "cursor-pointer border-border hover:border-brand"
              }`}
            >
              <input
                type="checkbox"
                checked={isChosen}
                disabled={off || disabled}
                onChange={() => onToggle(s.id)}
                className="h-5 w-5 shrink-0 accent-[var(--brand)]"
              />
              {/* The time stays on one line; when the row is too narrow, the status moves under it (built check). */}
              <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3">
              <span className="min-w-0">
                <span className={stepped ? "block font-semibold whitespace-nowrap tabular-nums" : "block font-medium"}>{stepped ? shortWhen(s.when) : s.when}</span>
                <span className="block text-sm text-muted">
                  {s.title}
                  {s.description ? ` · ${s.description}` : ""}
                </span>
                {reason && <span className="block text-sm font-semibold">{reason}</span>}
                {!reason && s.adultsNeeded > 0 && left > 0 && !(vol && left <= s.adultsNeeded) && (
                  <span className="block text-sm font-medium">
                    {Math.min(s.adultsNeeded, left)} of these saved for adults (18+)
                  </span>
                )}
              </span>
              <span className="text-sm font-medium">
                {stepped && isChosen ? (
                  <span className="font-semibold">{pickedFor ? `Picked for ${pickedFor}` : "Picked"}</span>
                ) : left <= 0 && !isChosen
                  ? "Full"
                  : vol && left > 0 && left <= s.adultsNeeded
                    ? `${left} ${left === 1 ? "spot" : "spots"} left · for ${left === 1 ? "an adult" : "adults"}`
                    : vol ? `${Math.max(left, 0)} ${Math.max(left, 0) === 1 ? "spot" : "spots"} left` : `${Math.max(left, 0)} left`}
              </span>
              </span>
            </label>
            {s.id === fullNoteOn && (
              <p className="mt-1 px-1 text-sm">
                This shift is full. Pick another time, or{" "}
                <a
                  href="#more"
                  // The step-through: scroll there without a history entry, so the step and its Back stay as they are.
                  onClick={
                    stepped
                      ? (e) => {
                          const more = document.getElementById("more");
                          if (!more) return;
                          e.preventDefault();
                          more.scrollIntoView({ block: "start" });
                          more.querySelector<HTMLElement>("h2, h3, [tabindex]")?.focus({ preventScroll: true });
                        }
                      : undefined
                  }
                  className="font-semibold text-brand underline underline-offset-4"
                >
                  see more ways to help below
                </a>
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** A volunteer event's instructions: three lines, then Show more, which opens the rest in place (12e). */
function Clamped({ text }: { text: string }) {
  const [all, setAll] = useState(false);
  const long = text.length > 180 || text.split("\n").length > 3;
  return (
    <div className="mt-1">
      <p className={`text-sm whitespace-pre-line text-muted ${all || !long ? "" : "line-clamp-3"}`}>
        <NoteText text={text} />
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4"
        >
          {all ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}

/** A booked shift on the done screen: the job, day and time, where to report, and calendar links. */
function ShiftLine({ s }: { s: NonNullable<SignupState["confirmed"]>["shifts"][number] }) {
  return (
    <>
      <p className="font-medium">{s.title}</p>
      <p className="text-sm text-muted">{s.detail}</p>
      {s.reportTo && (
        <p className="text-sm">
          <span className="font-medium">Report to:</span> {s.reportTo}
        </p>
      )}
      <p className="mt-1 flex flex-wrap gap-x-4 text-sm">
        <a href={s.googleUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline">
          Add to Google Calendar
        </a>
        <a href={s.icsUrl} className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline">
          Apple / Outlook calendar
        </a>
      </p>
    </>
  );
}

/** A booked shift's calendar buttons on a volunteer event's confirmation: 44 px, side by side (spec 40). */
function CalButtons({ s }: { s: NonNullable<SignupState["confirmed"]>["shifts"][number] }) {
  return (
    <div className="mt-2">
      <p className="text-sm text-muted">Add to calendar</p>
      <div className="mt-1 grid grid-cols-2 gap-2">
        <a href={s.googleUrl} target="_blank" rel="noreferrer" aria-label={`Google Calendar, ${s.title}, opens in a new tab`} className={`${OUTLINE} px-2`}>
          Google
        </a>
        <a href={s.icsUrl} aria-label={`Apple or Outlook calendar, ${s.title}`} className={`${OUTLINE} px-2`}>
          Apple / Outlook
        </a>
      </div>
    </div>
  );
}

/** One booked shift on a volunteer event's confirmation: the job, day and time, where to report, and calendar buttons. */
function BookedShift({ s, calendar = true }: { s: NonNullable<SignupState["confirmed"]>["shifts"][number]; calendar?: boolean }) {
  return (
    <div className="mt-2 first:mt-0">
      <p className="font-medium">{s.title}</p>
      <p className="text-sm text-muted">{s.detail}</p>
      {s.reportTo && (
        <p className="text-sm">
          <span className="font-medium">Report to:</span> {s.reportTo}
        </p>
      )}
      {calendar && <CalButtons s={s} />}
    </div>
  );
}

export function Confirmed({
  confirmed: c,
  pathname,
  vol = false,
  bookerName,
}: {
  confirmed: NonNullable<SignupState["confirmed"]>;
  pathname: string;
  /** A volunteer event (spec 40, 41): one block per person, the email line first, and 44 px buttons. */
  vol?: boolean;
  /** The booker's name as typed, for their block ("Maya Brooks (you)"). */
  bookerName?: string;
}) {
  const onlyOthers = c.people.length > 0 && c.shifts.length === 0 && c.items.length === 0;
  // People with no email of their own: this device and the booker's link look after their shifts.
  const theirs = c.people.filter((p) => !p.emailed);
  const title = onlyOthers
    ? c.people.length === 1
      ? `${firstNames(c.people.map((p) => p.name))}'s signed up`
      : `${firstNames(c.people.map((p) => p.name))} are signed up`
    : c.people.length
      ? "Everyone's signed up"
      : "You're signed up";
  if (vol)
    return (
      <Card className="space-y-4" role="status">
        <div>
          <h2 id="signed-up" tabIndex={-1} className="flex items-center gap-2 text-2xl font-semibold outline-none">
            <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-success text-base text-success-foreground">
              ✓
            </span>
            {title}
          </h2>
          <p className={`mt-2 text-muted ${vol ? "" : "leading-7"}`}>
            {c.emailSent ? (
              <>
                We emailed a confirmation{c.shifts.length ? " with calendar invites" : ""} to{" "}
                <strong className="text-foreground [overflow-wrap:anywhere]">{c.email}</strong>.
              </>
            ) : c.shifts.length === 0 && c.items.length === 0 && c.people.length === 0 ? (
              <>Your confirmation email went out when you first signed up.</>
            ) : (
              <>Save this page or take a screenshot so you have your sign-up.</>
            )}
          </p>
        </div>
        {(c.shifts.length > 0 || c.items.length > 0) && (
          <section aria-labelledby="booked-you" className="rounded-lg border border-border px-4 py-3">
            <h3 id="booked-you" className="font-semibold">
              {bookerName?.trim() ? `${bookerName.trim()} (you)` : "You"}
            </h3>
            {c.shifts.map((s) => (
              <BookedShift key={s.title + s.detail} s={s} />
            ))}
            {c.items.map((it) => (
              <div key={it.station + it.name} className={c.shifts.length ? "mt-2 border-t border-border pt-2" : "mt-2"}>
                <p className="font-medium">Bringing {it.name}</p>
                <p className="text-sm text-muted">{[it.station, it.note].filter(Boolean).join(" · ")}</p>
              </div>
            ))}
          </section>
        )}
        {c.people.map((p, n) => (
          <section key={p.name + n} aria-labelledby={`booked-${n}`} className="rounded-lg border border-border px-4 py-3">
            <h3 id={`booked-${n}`} className="font-semibold">
              {p.name}
            </h3>
            {p.shifts.map((s) => (
              // Someone with their own email gets their own invite; the booker keeps these for everyone else.
              <BookedShift key={s.title + s.detail} s={s} calendar={!p.emailed} />
            ))}
            <p className="mt-2 text-sm">
              {p.emailed
                ? `We emailed ${p.emailed} their own confirmation, with a link to change or cancel.`
                : `No email for ${p.name.trim().split(/\s+/)[0]}, so their reminder comes to you. You can change or cancel their shifts from My volunteering.`}
            </p>
          </section>
        ))}
        {c.alreadySignedUp > 0 && (
          <p className="text-sm text-muted">
            {c.alreadySignedUp === 1 ? "One shift was" : `${c.alreadySignedUp} shifts were`} already booked under this email, so we left{" "}
            {c.alreadySignedUp === 1 ? "it" : "them"} as is.
          </p>
        )}
        <p className={`text-sm text-muted ${vol ? "" : "leading-6"}`}>
          {onlyOthers && theirs.length
            ? `This device will remember ${firstNames(theirs.map((p) => p.name))}'s shifts, so you can come back to change or cancel them. No login needed.`
            : "This device will remember your sign-up, so you can come back to view or cancel it. No login needed."}
        </p>
        <div className="space-y-2">
          <Link href={`/my?as=${encodeURIComponent(c.email)}`} className={`${FILLED} w-full text-base`}>
            Go to My volunteering
          </Link>
          {/* A full reload brings back a fresh form with up-to-date open spots. */}
          <a href={pathname} className={`${OUTLINE} w-full`}>
            {onlyOthers ? "Sign up for more" : "Sign up for another shift"}
          </a>
        </div>
      </Card>
    );
  return (
    <Card className="space-y-4" role="status">
      <h2 className="text-xl font-semibold">
        {/* Only people they added (a parent signing up their child): name them, "Riley's signed up". */}
        {onlyOthers
          ? c.people.length === 1
            ? `${firstNames(c.people.map((p) => p.name))}'s signed up`
            : `${firstNames(c.people.map((p) => p.name))} are signed up`
          : c.people.length
            ? "Everyone's signed up"
            : "You're signed up"}
      </h2>
      {c.items.length > 0 && (
        <div>
          <p className="text-sm font-semibold">You&apos;re bringing</p>
          <ul className="mt-1 divide-y divide-border rounded-lg border border-border">
            {c.items.map((it) => (
              <li key={it.station + it.name} className="px-4 py-3">
                <p className="font-medium">{it.name}</p>
                <p className="text-sm text-muted">{[it.station, it.note].filter(Boolean).join(" · ")}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {c.shifts.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {c.shifts.map((s) => (
            <li key={s.title + s.detail} className="px-4 py-3">
              <ShiftLine s={s} />
            </li>
          ))}
        </ul>
      )}
      {c.people.length > 0 && (
        <div>
          <p className="text-sm font-semibold">{c.shifts.length || c.items.length ? "Also signed up" : "Signed up"}</p>
          <ul className="mt-1 divide-y divide-border rounded-lg border border-border">
            {c.people.map((p) => (
              <li key={p.name} className="space-y-2 px-4 py-3">
                <p className="font-semibold">{p.name}</p>
                {p.shifts.map((s) =>
                  // Someone with their own email gets their own invite; the booker keeps these for everyone else.
                  p.emailed ? (
                    <p key={s.title + s.detail} className="text-sm text-muted">
                      {s.title} · {s.detail}
                    </p>
                  ) : (
                    <div key={s.title + s.detail}>
                      <ShiftLine s={s} />
                    </div>
                  ),
                )}
                <p className="text-sm">
                  {p.emailed
                    ? `We emailed ${p.emailed} their own confirmation, with a link to change or cancel.`
                    : "No email for them, so their reminder comes to you. You can change or cancel their shifts from My volunteering."}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {c.alreadySignedUp > 0 && (
        <p className="text-sm text-muted">
          {c.alreadySignedUp === 1 ? "One shift was" : `${c.alreadySignedUp} shifts were`} already booked under this email, so we left{" "}
          {c.alreadySignedUp === 1 ? "it" : "them"} as is.
        </p>
      )}
      <p className={`text-muted ${vol ? "" : "leading-7"}`}>
        {c.emailSent ? (
          <>
            We emailed a confirmation{c.shifts.length ? " with calendar invites" : ""} to <strong className="text-foreground">{c.email}</strong>.
          </>
        ) : c.shifts.length === 0 && c.items.length === 0 && c.people.length === 0 ? (
          <>Your confirmation email went out when you first signed up.</>
        ) : (
          <>Save this page or take a screenshot so you have your sign-up.</>
        )}{" "}
        {onlyOthers && theirs.length
          ? `This device will remember ${firstNames(theirs.map((p) => p.name))}'s shifts, so you can come back to change or cancel them. No login needed.`
          : "This device will remember your sign-up, so you can come back to view or cancel it. No login needed."}
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href={`/my?as=${encodeURIComponent(c.email)}`}
          className="inline-flex min-h-11 items-center rounded-md bg-brand px-4 text-sm font-medium text-brand-foreground hover:bg-brand-hover"
        >
          Go to My volunteering
        </Link>
        {/* A full reload brings back a fresh form with up-to-date open spots. */}
        <a href={pathname} className="inline-flex min-h-11 items-center rounded-md border border-brand px-4 text-sm font-medium text-brand hover:bg-brand-soft">
          {onlyOthers ? "Sign up for more" : "Sign up for another shift"}
        </a>
      </div>
    </Card>
  );
}

/**
 * (signup start, R14) a job row as step-parts' JobRow, except a ruled-out row keeps readable text: muted words on the
 * page's background fill with a hairline edge and no chevron, never faded.
 */
function JobRow({
  name,
  where,
  count,
  full,
  needs,
  tags,
  ruledOut,
  mine,
  onOpen,
}: {
  name: string;
  where: string;
  count: string;
  full: boolean;
  needs: boolean;
  tags: string[];
  ruledOut?: string | null;
  mine?: string | null;
  onOpen: () => void;
}) {
  const label = [name, where, count, needs ? "Needs people" : "", ...tags, ruledOut ?? "", mine ? mine.replace(/^✓ /, "") : ""].filter(Boolean).join(", ");
  return (
    <li>
      <button
        type="button"
        aria-label={label}
        aria-disabled={ruledOut ? true : undefined}
        onClick={ruledOut ? undefined : onOpen}
        className={`flex min-h-11 w-full items-center gap-3 rounded-lg border px-4 py-2 text-left ${
          ruledOut ? "cursor-not-allowed border-border bg-transparent" : `bg-surface hover:border-brand ${mine ? "border-2 border-brand" : "border-field-border"}`
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold">{name}</span>
            {needs && !ruledOut && <Tag>Needs people</Tag>}
            {ruledOut && <Tag>{ruledOut.split(":")[0]}</Tag>}
            {tags.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </span>
          <span className={`block text-sm tabular-nums ${full || ruledOut ? "text-muted" : ""}`}>
            {where ? `${where} · ` : ""}
            <span className={full || ruledOut ? "" : "font-medium"}>{count}</span>
          </span>
          {mine && <span className="mt-0.5 block text-sm font-semibold text-brand">{mine}</span>}
        </span>
        {!ruledOut && (
          <span aria-hidden className="text-xl text-muted">
            ›
          </span>
        )}
      </button>
    </li>
  );
}

/** (signup start, R12) the one banner on a step: the message on the left, Undo on the right as a 44 px button. */
function Note({ text, onUndo, tone }: { text: ReactNode; onUndo?: () => void; tone?: "danger" | "warning" }) {
  return (
    <div role="status" className={`mt-3 flex flex-wrap items-center justify-between gap-x-3 rounded-md px-3 py-1 text-sm font-medium ${tone === "danger" ? "border border-danger/40 bg-danger/5 text-danger" : tone === "warning" ? "border border-warning border-l-4 bg-warning-soft" : "bg-brand-soft"}`}>
      <span className="min-w-0 flex-1 py-2.5">{text}</span>
      {onUndo && (
        <button type="button" onClick={onUndo} className={`${BLINK} px-2`}>
          Undo
        </button>
      )}
    </div>
  );
}
