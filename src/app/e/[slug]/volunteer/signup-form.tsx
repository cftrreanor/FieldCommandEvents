"use client";

import { adultsKeptLine } from "@/lib/report-to";
import { Linkified } from "@/components/linkified";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { ActionPendingContext } from "@/components/action-form";
import { BotCheck } from "@/components/bot-check";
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
  consentWording,
  firstNames,
  groupProgress,
  ineligibleReason,
  needsAdult,
  shiftsOverlap,
} from "@/lib/group-signup";
import type { SignupPayload, SignupState } from "./actions";
import { folderTab, folderTabNote, folderTabRow } from "@/components/folder-tabs";
import { SignedUpContext } from "./more-ways-block";
import { volWords } from "@/lib/kind-words";
import { setSheetHeadingCompact } from "./sheet-heading";
import {
  BackLink,
  FILLED,
  FullJobs,
  GroupLine,
  HelpChoice,
  JobRow,
  LINK,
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
  /** "Sam (Brownies)", first names only. */
  coming: string[];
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
  constructor(first: Step) {
    this.trail = [first];
  }
  /** Record a step: a new entry, or this one replaced. Returns the entry's index. */
  record(to: Step, replace: boolean) {
    const swap = replace || this.replaceNext;
    this.replaceNext = false;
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
  setFlags(flags: Partial<Pick<StepHistory, "done" | "recheck" | "replaceNext">>) {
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
  prefill,
  startMinor = false,
  footer,
  vol = false,
  tz = "America/Chicago",
  zone,
}: {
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
  const [state, formAction, pending] = useActionState(action, {});
  const pathname = usePathname();
  const [startedAt] = useState(() => Date.now());
  // "I'm under 18" checked by them on this page (not arriving checked from the confirm step's link).
  const [minorChecked, setMinorChecked] = useState(false);
  // The review has been reached once: "Back to review" means something from then on.
  const [reviewed, setReviewed] = useState(false);
  // People whose shifts are picked: only they count as added (the one being filled in is "adding").
  const [savedKeys, setSavedKeys] = useState<Set<number>>(new Set());
  // Picks dropped by choosing "Only my child or children" ("Your 2 picks were cleared…").
  const [clearedNote, setClearedNote] = useState<string | null>(null);
  const hasItems = stations.some((st) => st.items.length > 0);
  const hasShifts = stations.some((st) => st.shifts.length > 0);
  // Who it's for is asked first while sign-up is open and there are shifts to pick (people added need a shift).
  const asks = hasShifts && !opensOn && !disabled;
  const [signing, setSigning] = useState<Signing | null>(null);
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
  const [initialStep] = useState<Step>(() => (asks ? { kind: "who" } : stepped ? startFor(null) : { kind: "pick", i: BOOKER }));
  const [step, setStepNow] = useState<Step>(initialStep);
  const [problem, setProblem] = useState<string | null>(null);
  // How many boxes the browser found empty after a tap on the way on (the step-through's bar counts them).
  const [missing, setMissing] = useState(0);
  // The booker.
  const [me, setMe] = useState({ name: prefill?.name ?? "", email: prefill?.email ?? "", phone: "", minor: startMinor, age: "" });
  // The remembered phone ("Phone ending 0142") until they choose to type another, for an adult only.
  const [phoneOnFile, setPhoneOnFile] = useState(Boolean(prefill?.phoneEnding));
  // Only while the email is still the remembered one (the server checks the same).
  const usesPhoneOnFile =
    phoneOnFile && !me.minor && Boolean(prefill?.phoneEnding) && me.email.trim().toLowerCase() === (prefill?.email ?? "").trim().toLowerCase();
  // A shift picked from a shared link ("?shift="): checked for the booker, or for the first child when it's only children.
  const [linkShift] = useState(() =>
    initialShift && stations.some((st) => st.shifts.some((sh) => sh.id === initialShift && sh.spotsLeft > 0)) ? initialShift : null,
  );
  const [mine, setMine] = useState<string[]>(linkShift ? [linkShift] : []);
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
  });
  useEffect(() => {
    if (!stepped) return;
    // This page's first entry is its first step. A reload on a later step starts there again, without the old ?step=
    // (the picks lived in the page).
    const url = new URL(window.location.href);
    url.searchParams.delete("step");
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
      (step.kind === "who" || step.kind === "help" || (step.kind === "you" && childOnly) || JSON.stringify(step) === JSON.stringify(initialStep));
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
    live.current = { people, savedKeys, reviewed, signing, gate: reviewGate, step };
  });
  // Signing up only children: each one starts as under 18, and the first gets the shared link's shift.
  const addPerson = (mode: Signing | null = signing) => {
    const kids = mode === "children";
    const carry = kids && people.length === 0 && linkShift ? [linkShift] : [];
    setPeople((prev) => [...prev, { key: nextKey, name: "", minor: kids, age: "", email: "", phone: "", shifts: carry }]);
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
  const choose = (mode: Signing) => {
    setSigning(mode);
    setProblem(null);
    setClearedNote(null);
    if (mode === "children") {
      // The shared link's shift moves to the first child; anything else they'd picked for themselves is dropped.
      const dropped = mine.filter((id) => id !== linkShift).length + pickedItems.size;
      if (dropped) setClearedNote(`Your ${dropped === 1 ? "pick was" : `${dropped} picks were`} cleared because you're not taking a shift.`);
      // "I'm under 18" arrived checked (the confirm step's link) or was checked here: only children means an adult.
      setMe((prev) => ({ ...prev, minor: false, age: "" }));
      setMinorChecked(false);
      setMine([]);
      setPickedItems(new Map());
    } else if (linkShift && mine.length === 0 && people.length === 0) {
      setMine([linkShift]);
    }
    setStep({ kind: "pick", i: BOOKER }, mode);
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
      {groupProgress(saved, !childOnly, adding)}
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
            className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-brand underline underline-offset-4 disabled:opacity-50 dark:text-foreground"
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
    // The permission words shown here are the words saved (the server picks the same version).
    const consentWords = consentWording(me.minor, people.some((p) => p.minor));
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
    const signingLine =
      signing && asks && people.length === 0 ? (
        <p className="flex flex-wrap items-center gap-x-3 text-sm">
          <span>
            Signing up: <span className="font-semibold">{SIGNING_LABEL[signing]}</span>
          </span>
          <button type="button" onClick={() => setStep({ kind: "who" })} className={LINK}>
            Change who you&apos;re signing up
          </button>
        </p>
      ) : null;
    const groupLine = people.length > 0 && <GroupLine text={groupProgress(saved, !childOnly, adding)} />;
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
    const filled = (label: string, onClick: () => void) => (
      <button type="button" onClick={onClick} disabled={disabled} className={`${FILLED} shrink-0 px-3`}>
        {label}
      </button>
    );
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
        { id: "me", hint: "Your shifts, then your details" },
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
            <ul role="radiogroup" aria-labelledby="who" className="space-y-3">
              {options.map((o) => {
                const chosen = signing === o.id;
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={chosen}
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

    // ---- How would you like to help? (21, VS8-VS9) ----
    if (step.kind === "help") {
      const open = stations.reduce((n, st) => n + openFor(st, BOOKER), 0);
      const lists = stations.filter((st) => st.items.length > 0);
      const needed = lists.reduce((n, st) => n + itemsLeft(st), 0);
      const shiftPicks = mine.flatMap((id) => {
        const sh = shiftById.get(id);
        return sh ? [`${sh.station.name} · ${shortWhen(sh.when)}`] : [];
      });
      const itemPicks = stations.flatMap((st) => st.items.filter((it) => pickedItems.has(it.id)).map((it) => it.name));
      return (
        <>
          {signingLine}
          <section className="mt-4">
            {heading("How would you like to help?")}
            <p className="mt-1 text-sm text-muted">You can do both. Pick one now, and switch to the other after.</p>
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
          <StepBar status={problem ?? picksOf(BOOKER)} tone={tone} main={filled("Next: your details", toDetails)} />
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
          const n = st.shifts.filter((sh) => shiftsOf(i).includes(sh.id)).length;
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
                needs={open > 0 && needsPeople(st)}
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
              {groupLine}
              <div>
                {heading(
                  <>
                    {childOnly ? "2. " : ""}
                    {p.name.trim() || "Their"}&apos;s shifts
                  </>,
                )}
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
                    sameBlocked && !same
                      ? "cursor-not-allowed border-border bg-background has-[:disabled]:opacity-60"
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
              {mine.length > 0 && <p className="text-xs font-semibold tracking-wide text-muted uppercase">Or pick a job</p>}
            </div>
            <section aria-label="Jobs" className="mt-1">
              {list}
              {canAdd && (
                <p className="mt-4">
                  <button type="button" onClick={() => advance(i, "add")} disabled={disabled} className={LINK}>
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
            <StepBar status={problem ?? picksOf(i)} tone={tone} main={filled("Review and confirm", () => advance(i, "finish"))} />
          </>
        );
      }
      return (
        <>
          {signingLine}
          {both && <BackLink onClick={() => goBack({ kind: "help" })}>How would you like to help?</BackLink>}
          <section className="mt-3">
            {heading(part === "items" ? "Pick something to bring" : "Pick a job")}
            {part === "shifts" && (
              <p className="mt-1 text-sm text-muted">Open one to see its shifts.{zone ? ` All times are ${zone}.` : ""}</p>
            )}
            {list}
          </section>
          {below}
          <StepBar status={problem ?? picksOf(BOOKER)} tone={tone} main={filled("Next: your details", toDetails)} />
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
            {onlyHere ? (
              both ? (
                <BackLink onClick={() => goBack({ kind: "help" })}>How would you like to help?</BackLink>
              ) : (
                <div className="mb-3">{signingLine}</div>
              )
            ) : (
              <BackLink onClick={() => goBack({ kind: "list", i, part: isItems ? "items" : "shifts" })}>
                {i !== BOOKER ? `${firstName(i)}'s jobs` : isItems ? "Things to bring" : "All jobs"}
              </BackLink>
            )}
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
                  <Linkified text={st.instructions} />
                </p>
              )}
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
                            <Linkified text={it.note} />
                          </p>
                        )}
                        {isPicked && (
                          <div className="mt-2 pl-8">
                            <Field label="What you're bringing (optional)" hint={me.minor ? undefined : "Others see your first name and this note."}>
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
                        {it.coming.length > 0 && (
                          <p className="mt-1 pl-8 text-sm text-muted">
                            {volWords(vol).Bringing}: {it.coming.join(", ")}
                          </p>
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
                  />
                </>
              )}
            </Card>
          </form>
          {below}
          <StepBar
            status={problem ?? picksOf(i)}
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
      const addFirst = signing === "others" && people.length === 0;
      const canAdd = hasShifts && people.length < MAX_OTHERS && signing !== "me";
      const tooYoung = bookerTooYoung && ageLeft;
      const status = childOnly
        ? people.length
          ? `${people.length} ${people.length === 1 ? "child" : "children"} added`
          : "No one added yet"
        : picksOf(BOOKER);
      const quiet = `inline-flex min-h-11 items-center px-2 text-sm font-semibold text-brand underline underline-offset-4 disabled:opacity-50 dark:text-foreground`;
      return (
        <>
          <div data-bar-says-missing>
            <form data-you-form onSubmit={(e) => (setMissing(0), onPicked(BOOKER)(e))} {...ENTER} {...missingProps}>
              {childOnly ? signingLine : <BackLink onClick={() => goBack(startFor(signing))}>Your picks</BackLink>}
              {clearedNote && (
                <p role="status" className="mt-3 rounded-md bg-brand-soft px-3 py-2 text-sm font-medium">
                  {clearedNote}
                </p>
              )}
              {groupLine && <div className="mt-3">{groupLine}</div>}
              <section className={childOnly ? "mt-6" : "mt-2"}>
                {heading(childOnly ? "1. Your details (parent or guardian)" : "Your details")}
                {childOnly && (
                  <p className="mt-1 text-sm text-muted">
                    You&apos;re the contact for each child you add, and you don&apos;t take a shift. Next, you&apos;ll add your child and pick their shifts.
                  </p>
                )}
                <Card className="mt-3 space-y-4 p-4 sm:p-5">
                  <DetailsFields
                    prefill={prefill}
                    childOnly={childOnly}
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
                  />
                </Card>
              </section>
              {mostNote}
              {!tooYoung && (
                <StepBar
                  status={problem ?? missingWords ?? status}
                  shortStatus={problem || missingWords || childOnly ? undefined : `${mine.length + pickedItems.size} picked`}
                  tone={tone}
                  main={
                    childOnly ? (
                      <button type="submit" disabled={disabled} data-enter-main data-solid className={`${FILLED} shrink-0 px-3`}>
                        {people.length ? "Review and confirm" : "Next: add your child"}
                      </button>
                    ) : addFirst ? (
                      <button type="submit" name="next" value="add" disabled={disabled} data-solid className={`${FILLED} shrink-0 px-3`}>
                        {addLabel}
                      </button>
                    ) : (
                      <button type="submit" name="next" value="finish" disabled={disabled} data-enter-main data-solid className={`${FILLED} shrink-0 px-3`}>
                        Review and confirm
                      </button>
                    )
                  }
                  link={
                    childOnly ? undefined : addFirst ? (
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
        if (unsaved) setPeople((prev) => prev.filter((_, j) => j !== i));
        goBack(backTo);
      };
      return (
        <>
          <div data-bar-says-missing>
            <form
              className="space-y-4"
              {...ENTER}
              {...missingProps}
              onSubmit={(e) => {
                e.preventDefault();
                setMissing(0);
                if (me.minor && p.minor && needsAdult(p.age)) return setProblem(addedTooYoung(p.name));
                setProblem(null);
                setStep({ kind: "list", i, part: "shifts" });
              }}
            >
              {groupLine}
              <Card className="space-y-4 p-4 sm:p-5">
                {heading(childOnly ? "2. Your child" : "Who are you adding?")}
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input type="checkbox" checked={p.minor} onChange={(e) => setPerson(i, { minor: e.target.checked })} className="h-5 w-5 accent-[var(--brand)]" />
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
                <Field label="Their cell phone (optional)" hint={`Without one, the people running their shift get your number. ${PHONE_SEEN_BY}`}>
                  <Input type="tel" inputMode="tel" value={p.phone} onChange={(e) => setPerson(i, { phone: e.target.value })} autoComplete="off" />
                </Field>
              </Card>
              <p>
                <button type="button" onClick={back} className={LINK}>
                  {reviewed ? "Back to review" : i === 0 ? "Back to your details" : `Back to ${firstName(i - 1)}'s shifts`}
                </button>
              </p>
              <StepBar
                status={missingWords ?? `Adding ${first || (childOnly ? "your child" : "someone")}`}
                tone={missingWords ? "danger" : undefined}
                main={
                  <button type="submit" data-enter-main data-solid className={`${FILLED} shrink-0 px-3`}>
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
          {who === BOOKER && !meToo && (
            <p className="text-sm text-muted">
              {childOnly ? "Parent or guardian, not taking a shift. You're the contact for each child." : "Not taking a shift. You're the contact for everyone you add."}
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
              <button type="button" className={LINK} onClick={() => setStep({ kind: "pick", i: who })}>
                {theirFlags.length ? "Pick another shift" : "Change shifts"}
              </button>
            )}
            <button type="button" className={LINK} onClick={() => setStep(who === BOOKER ? { kind: "you" } : { kind: "details", i: who })}>
              Change details
            </button>
            {who === BOOKER && childOnly && (
              <button type="button" className={LINK} onClick={takeShiftToo}>
                Take a shift or bring something too
              </button>
            )}
          </p>
          {who !== BOOKER && (
            <p className="!mt-0 border-t border-border text-right">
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
            const data = new FormData(e.currentTarget);
            startTransition(() => formAction(data));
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
              {groupLine}
              <div>
                {heading(childOnly ? "3. Check and confirm" : people.length ? "Last step: check everyone and confirm" : "Last step: check and confirm")}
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
                    <span className="mt-1 block text-muted">We keep a record of this permanently, as proof of permission.</span>
                  </span>
                </label>
              )}
              <BotCheck />
              <FormMessage error={state.error} />
              <p className="text-sm text-muted">
                Contact details are shared only with the event team.
                {pickedItems.size > 0 ? " If you bring something, others see your first name (never for anyone under 18) and what you're bringing." : ""}{" "}
                {retentionLine(keepsHistory, anyMinor)}
              </p>
            </div>
            <StepBar
              stack
              status={hint}
              main={
                <SubmitButton className="w-full text-base" disabled={disabled || blocked || (anyMinor && !consent)} pendingText="Signing everyone up…">
                  {childOnly && !meToo && people.length
                    ? `Sign up ${firstNames(people.map((p) => p.name))}`
                    : everyone <= 1
                      ? "Confirm sign-up"
                      : `Confirm sign-up for ${everyone} people`}
                </SubmitButton>
              }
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
          <Field label="Their cell phone (optional)" hint={`Without one, the people running their shift get your number. ${PHONE_SEEN_BY}`}>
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
          const data = new FormData(e.currentTarget);
          startTransition(() => formAction(data));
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
          <BotCheck />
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
            Contact details are shared only with the event team.
            {pickedItems.size > 0 ? " If you bring something, others see your first name (never for anyone under 18) and what you're bringing." : ""}{" "}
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
          <ul role="radiogroup" aria-labelledby="who" className="space-y-3">
            {options.map((o) => {
              const chosen = signing === o.id;
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={chosen}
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
                          <Linkified text={it.note} />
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
                      {it.coming.length > 0 && <p className="mt-1 text-sm text-muted">{volWords(vol).Bringing}: {it.coming.join(", ")}</p>}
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
}: {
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
      {childOnly ? (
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
      <Field label={me.minor ? "First name and last initial" : "Full name"} hint={me.minor ? "For example, Emma R. We only keep your last initial." : undefined}>
        <Input value={me.name} onChange={(e) => set({ name: e.target.value })} autoComplete={me.minor ? "off" : "name"} required maxLength={200} />
      </Field>
      {me.minor && (
        <Field label="How old are you?" hint={tooYoung ? undefined : `Under ${ADULT_SIGNS_UP_UNDER}? A parent or guardian needs to sign you up. Some shifts have a minimum age.`}>
          <div className="w-24">
            {/* The message shows once they leave the box, not while they type (a "1" on the way to "15"). */}
            <NumberInput value={me.age} onChange={(e) => set({ age: e.target.value })} onFocus={onAgeFocus} onBlur={onAgeLeft} required maxLength={2} />
          </div>
        </Field>
      )}
      {tooYoung && <AskAnAdult pageLink={pageLink} vol={vol} />}
      {!tooYoung && (
      <>
      <Field
        label={me.minor ? "Parent or guardian's email" : "Email"}
        hint={childOnly ? "We'll send the confirmation here, and the reminder for any child without their own email." : "We'll send the confirmation here."}
      >
        <Input type="email" inputMode="email" autoComplete="email" required value={me.email} onChange={(e) => set({ email: e.target.value })} />
      </Field>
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
          <span className="text-sm text-muted">From your sign-up on this device. {PHONE_SEEN_BY}</span>
        </div>
      ) : (
      <Field
        label={me.minor ? "Parent or guardian's cell phone" : hasShifts || !vol ? "Cell phone" : "Cell phone (optional)"}
        hint={
          childOnly
            ? `Also used for each child you add without their own number. ${PHONE_SEEN_BY}`
            : grouped
              ? `Also used for anyone you add without their own number. ${PHONE_SEEN_BY}`
              : PHONE_SEEN_BY
        }
      >
        <Input type="tel" inputMode="tel" autoComplete="tel" required={hasShifts || !vol} value={me.phone} onChange={(e) => set({ phone: e.target.value })} />
      </Field>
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

/**
 * Someone under 18 says they're under 13: they can't go on. Nothing is saved; the page's link is there to pass on to a
 * parent or guardian, who signs them up (as an adult adding a child).
 */
function AskAnAdult({ pageLink, vol }: { pageLink: string; vol?: boolean }) {
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  const link = typeof window === "undefined" ? pageLink : `${window.location.origin}${pageLink}`;
  return (
    <div role="status" className="rounded-lg border border-brand/25 bg-brand-soft p-4">
      <p className="font-semibold">A parent or guardian needs to sign you up</p>
      <p className={`mt-1 text-sm ${vol ? "" : "leading-6"}`}>
        Ask them to open this link and choose &ldquo;Only my child or children.&rdquo; They don&apos;t need a shift of their own. Shifts can fill up,
        so ask soon. Nothing was saved.
      </p>
      <p className="mt-3 break-all rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium">{link}</p>
      {vol ? (
        // A volunteer event: the same "✓ Copied" and blocked box as the organizer's copy buttons (spec 2026-12-08 B5),
        // with its own label and follow-up line, since this link is for the parent.
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <VolunteerCopyButton
            url={link}
            label="Copy link"
            copiedWords="Link copied"
            onCopied={() => setCopied("yes")}
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand hover:bg-background"
          />
          <span className="text-sm text-muted">{copied === "yes" ? "Send it to your parent or guardian." : ""}</span>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3">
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
          <span aria-live="polite" className="text-sm text-muted">
            {copied === "yes"
              ? "Send it to your parent or guardian."
              : copied === "failed"
                ? "Couldn't copy. Copy the link yourself, or show this screen to your parent or guardian."
                : ""}
          </span>
        </div>
      )}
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
}: {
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
              <span className="min-w-0 flex-1">
                <span className={stepped ? "block font-semibold tabular-nums" : "block font-medium"}>{stepped ? shortWhen(s.when) : s.when}</span>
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
              <span className="shrink-0 text-right text-sm font-medium">
                {stepped && isChosen ? (
                  <span className="font-semibold">Picked</span>
                ) : left <= 0 && !isChosen
                  ? "Full"
                  : vol && left > 0 && left <= s.adultsNeeded
                    ? `${left} ${left === 1 ? "spot" : "spots"} left · for ${left === 1 ? "an adult" : "adults"}`
                    : vol ? `${Math.max(left, 0)} ${Math.max(left, 0) === 1 ? "spot" : "spots"} left` : `${Math.max(left, 0)} left`}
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
                  className={`font-semibold text-brand underline underline-offset-4 ${vol ? "dark:text-foreground" : ""}`}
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
        <Linkified text={text} />
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground"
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
