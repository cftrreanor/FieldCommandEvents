/**
 * The words that differ by kind of event, in one place (re-check finding 5, engineering lesson E4). Volunteer events
 * have the volunteer setup's words (owner decisions 21, 43, and the 2026-12-07 rows); every other kind keeps main's
 * words until it moves to the same steps (owner row 46, docs/ROADMAP.md). Pure, no imports, so `npm test` covers it
 * (kind-words.test.ts) and the browser can use it.
 *
 * Add a word here, not as `kind === "volunteer" ? … : …` in a page.
 */

const VOLUNTEER = {
  /** One thing people sign up to bring. */
  thing: "item",
  things: "items",
  aThing: "an item",
  Things: "Items",
  /** "item to bring", "items to bring". */
  bringOne: "item to bring",
  bringMany: "items to bring",
  aBring: "an item to bring",
  /** The list's name, as on the step bar and the cards. */
  BringList: "Items to bring",
  /** Shifts and the list together. */
  ShiftsAndBring: "Shifts and items to bring",
  /** A checkbox. */
  tick: "check",
  Tick: "Check",
  ticked: "checked",
  NotTicked: "Not checked",
  /** Making another event from this one. */
  copy: { title: "Copy event", Verb: "Copy", verb: "copy", Past: "Copied", past: "copied", ing: "Copying…", toCopy: "Event to copy" },
  /** A copied Coordinator's note on Publish. */
  copiedCheck: "Copied: check",
  /** The dates on Details. */
  startDate: "First day",
  endDate: "Last day",
  multiDay: "Runs more than one day",
  endHint: "Starts as the first day. Pick the last day.",
  endBeforeStart: "The last day can't be before the first day",
  /** Details' description field. */
  descriptionLabel: "Description (optional)",
  descriptionHint: "Shown on your event page, under the name",
  /** The email section of Event settings. */
  emailsTab: "Emails and reminders",
  /** What a paid account buys. */
  plan: "package",
  /** American spelling on volunteer pages. */
  canceling: "Canceling…",
  /** The person in charge of a job, before their name in a volunteer's email, invite, and My sign-ups (owner BC3). */
  leadLabel: "Coordinator:",
  /** The volunteer reminder: "Questions on the day? Your Coordinator is …". */
  leadIs: "Coordinator is",
  leadsAre: "Coordinators are",
} as const;

const MAIN: { [K in keyof typeof VOLUNTEER]: K extends "copy" ? { [C in keyof typeof VOLUNTEER.copy]: string } : string } = {
  thing: "thing",
  things: "things",
  aThing: "a thing",
  Things: "Things",
  bringOne: "thing to bring",
  bringMany: "things to bring",
  aBring: "a thing to bring",
  BringList: "Things to bring",
  ShiftsAndBring: "Shifts and things to bring",
  tick: "tick",
  Tick: "Tick",
  ticked: "ticked",
  NotTicked: "Not ticked",
  copy: { title: "Duplicate event", Verb: "Duplicate", verb: "duplicate", Past: "Duplicated", past: "duplicated", ing: "Duplicating…", toCopy: "Event to duplicate" },
  copiedCheck: "Copied: check it",
  startDate: "Start date",
  endDate: "End date",
  multiDay: "Lasts more than one day",
  endHint: "Starts as the start date. Pick the last day.",
  endBeforeStart: "End date can't be before the start date",
  descriptionLabel: "Description",
  descriptionHint: "Optional. Shown on your public page.",
  emailsTab: "Email settings",
  plan: "plan",
  canceling: "Cancelling…",
  leadLabel: "Lead:",
  leadIs: "lead is",
  leadsAre: "leads are",
};

export type KindWords = typeof MAIN;

/**
 * Parent-teacher conferences, moved to the volunteer steps (spec docs/design-specs/2026-12-08-conference-setup.md):
 * main's words, with the brand voice's "check" and "package" (E9, CS3). Meetings moved to the same steps on
 * 2026-12-10 and take this set too (spec docs/design-specs/2026-12-10-meetings-setup.md, section 5).
 */
const CONFERENCE: KindWords = {
  ...MAIN,
  tick: "check",
  Tick: "Check",
  ticked: "checked",
  NotTicked: "Not checked",
  plan: "package",
  canceling: "Canceling…",
};

/** The words for a kind of event ("volunteer", "band_contest", "fair", "group_event", …). */
export function words(kind: string | null | undefined): KindWords {
  return kind === "volunteer" ? VOLUNTEER : kind === "conference" || kind === "meeting" ? CONFERENCE : MAIN;
}

/**
 * The words of the conference and meeting setup steps that differ by kind (spec 2026-12-10-meetings-setup.md, D1–D8):
 * "people" who book a meeting and "families" who book a conference, and each kind's own examples. Everything else on
 * those steps is the same for both.
 */
/**
 * Who sees bookings, one sentence for both kinds (spec 2026-12-10 R20): is_event_admin reads them (Hosts, and Co-hosts
 * until 10 days after; 20261228000000_reschedule_meetings.sql), and notification addresses get booking emails with
 * names (conference-bookings.ts, notificationEmails).
 */
const WHO_SEES = "Only your account's Hosts, this event's Co-hosts, and the people you've chosen to notify see who booked";

export function setupWords(kind: string | null | undefined) {
  return kind === "meeting"
    ? {
        booker: "person",
        bookers: "people",
        Bookers: "People",
        /** Step 1's title (D1: the event holds many meetings). */
        detailsTitle: "Event details",
        dayLabel: "Day",
        oneDaySub: "A single day of meetings",
        /** Every package with meetings has weekly hours (D5). */
        weeklyBadge: false,
        breakHint: "Like Lunch",
        inPersonSub: "People come to your office or room",
        waitOutside: "People meeting in person are asked to wait outside your room.",
        placeKind: "Place",
        placeExample: "For example, Main Street Office",
        callFrom: "a work phone",
        oneAtATime: "one meetings event at a time",
        OneAtATime: "One meetings event at a time",
        whoSees: WHO_SEES,
      }
    : {
        booker: "family",
        bookers: "families",
        Bookers: "Families",
        detailsTitle: "Conference details",
        dayLabel: "Conference day",
        oneDaySub: "Like fall or spring conferences",
        weeklyBadge: true,
        breakHint: "Like Dinner",
        inPersonSub: "Families come to your room",
        waitOutside: "In-person families are asked to wait outside your room.",
        placeKind: "School",
        placeExample: "For example, Cedar Ridge Elementary",
        callFrom: "a school phone",
        oneAtATime: "one conference at a time",
        OneAtATime: "One conference at a time",
        whoSees: WHO_SEES,
      };
}

export type SetupWords = ReturnType<typeof setupWords>;

/** "1 person", "4 people"; "1 family", "4 families". */
export const bookerCount = (w: Pick<SetupWords, "booker" | "bookers">, n: number) => (n === 1 ? `1 ${w.booker}` : `${n} ${w.bookers}`);

/** The same, where a page only knows whether it's a volunteer event. */
/** "Your lead:" before the name on My sign-ups (main's words; volunteer events say "Coordinator:" there too). */
export const yourLeadLabel = (kind: string | null | undefined) => (kind === "volunteer" ? VOLUNTEER.leadLabel : "Your lead:");

export const volWords = (vol: boolean | null | undefined): KindWords => (vol ? VOLUNTEER : MAIN);
