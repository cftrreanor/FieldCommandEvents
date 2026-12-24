/**
 * The setup steps of an event before it's published, shared by the server layout (which pages hide
 * the setup strip) and the steps along the top (a client component).
 */

/** Each kind of event's setup steps, and where each one lives under the event. */
export const SETUP_STEPS = {
  volunteer: [
    { key: "details", label: "Details", path: "/edit", optional: false },
    { key: "jobs", label: "Jobs and shifts", path: "/volunteering", optional: false },
    // Coordinators run jobs, so they come right after them (owner row 27). Optional: never blocks publishing.
    { key: "coords", label: "Coordinators", path: "/coordinators", optional: true },
    // What the organizer checked on Details, so never marked Optional (spec 2026-12-07, R2). Only an items-only event
    // needs an item to publish.
    { key: "things", label: "Items to bring", path: "/things", optional: false },
    { key: "publish", label: "Publish", path: "", optional: false },
  ],
  // A band contest: what directors need to register, volunteers if it has them (never blocks), then publishing opens registration.
  band: [
    { key: "details", label: "Details", path: "/edit", optional: false },
    { key: "registration", label: "Band registration", path: "/bands", optional: false },
    { key: "volunteers", label: "Jobs and shifts", path: "/volunteering", optional: true },
    // Only on accounts with the Sponsors add-on (skipped otherwise): never blocks (owner, 2026-11-12).
    { key: "sponsors", label: "Sponsors", path: "/sponsors", optional: true },
    { key: "publish", label: "Publish", path: "", optional: false },
  ],
  // A choir, orchestra, or group festival: the rooms groups move through, what directors fill in to register, volunteers if
  // it has them (never blocks), then publishing opens registration (owner decisions, 2026-11-11).
  festival: [
    { key: "details", label: "Details", path: "/edit", optional: false },
    { key: "rooms", label: "Rooms and schedule", path: "/rooms", optional: false },
    { key: "registration", label: "Registration", path: "/bands", optional: false },
    { key: "volunteers", label: "Volunteers", path: "/volunteering", optional: true },
    { key: "sponsors", label: "Sponsors", path: "/sponsors", optional: true },
    { key: "publish", label: "Publish", path: "", optional: false },
  ],
  // Meetings and parent-teacher conferences: the basics are enough to publish; the extras (every
  // week, phone calls, breaks, time between meetings) wait in an optional step (decisions 2026-11-07).
  meeting: [
    { key: "details", label: "Details", path: "/edit", optional: false },
    { key: "times", label: "Meeting times", path: "/conferences/times", optional: false },
    { key: "place", label: "Where you'll meet", path: "/conferences/place", optional: false },
    { key: "options", label: "More options", path: "/conferences/options", optional: true },
    { key: "publish", label: "Publish", path: "", optional: false },
  ],
  // A visitor check-in event: Event details are enough to publish, which also opens parent registration (owner, 2026-12-24).
  visitor: [
    { key: "details", label: "Event details", path: "/edit", optional: false },
    { key: "registration", label: "Parent registration", path: "/parents", optional: true },
    { key: "volunteers", label: "Jobs and shifts", path: "/volunteering", optional: true },
    { key: "publish", label: "Publish", path: "", optional: false },
  ],
} as const;
export type StepsKind = keyof typeof SETUP_STEPS;

/** The pages that show the steps (every other page keeps the setup strip). */
export const STEP_PATHS: Record<StepsKind, string[]> = {
  volunteer: SETUP_STEPS.volunteer.map((s) => s.path),
  band: SETUP_STEPS.band.map((s) => s.path),
  festival: SETUP_STEPS.festival.map((s) => s.path),
  meeting: SETUP_STEPS.meeting.map((s) => s.path),
  visitor: SETUP_STEPS.visitor.map((s) => s.path),
};

/**
 * A volunteer event's steps follow "What do you need help with?" on Details (owner rows 22, 25, 27): Jobs and shifts
 * and Coordinators with People to work jobs and shifts, Items to bring with Items to bring. Nothing checked yet: only
 * Details is known. One rule for the step bar, See all steps, Publish, My events, and the setup checklist.
 */
export function volunteerSkips(needs: { shifts: boolean; items: boolean }): string[] {
  if (!needs.shifts && !needs.items) return ["jobs", "coords", "things"];
  return [...(needs.shifts ? [] : ["jobs", "coords"]), ...(needs.items ? [] : ["things"])];
}

export type SetupStepFacts = {
  /** The middle step is done (a job volunteers can see; what directors need to register). */
  middleDone: boolean;
  /** A band contest's optional Volunteers step: done once a job volunteers can see has something to sign up for. */
  volunteersDone?: boolean;
  /** What the Volunteers step says when it isn't done ("Optional", "Check-in table needs a shift"). */
  volunteersNote?: string | null;
  /** What the middle step still needs, when it isn't done ("Litter pickup needs a shift"). */
  middleNote: string | null;
  /** Shown beside the middle step's name ("3 jobs"). */
  count: string | null;
  /** Shown beside a step's name, by key, when it isn't the middle one (an items-only event's "9 items"). */
  counts?: Partial<Record<string, string | null>>;
  /** A volunteer event's answer to "What do you need help with?" (null for other kinds). */
  needs?: { shifts: boolean; items: boolean } | null;
  /** Items to bring is the step publishing needs (an items-only volunteer event). Otherwise it never blocks. */
  itemsBlock?: boolean;
  /** Steps with more than one middle step (meetings): each step's own done and note, by key. */
  done?: Partial<Record<string, boolean>>;
  notes?: Partial<Record<string, string | null>>;
  /** The optional Sponsors step (band contests and festivals): skipped unless the account has the add-on. */
  sponsorsOn?: boolean;
  /** Said beside the Publish step's "Now" or "Not yet" (a volunteer event's "Sign-up opens Jan 4"). */
  publishNote?: string | null;
  /** Steps this event doesn't have (a one-day meetings event has no More options: owner, 2026-11-09). */
  skip?: string[];
  /**
   * A duplicated event's copied steps, by key: "copied" ("Copied: check it") until opened, then "opened" (checked
   * off, "Opened"). Duplicate event, 2026-11-20.
   */
  copied?: Partial<Record<string, "copied" | "opened">>;
  /** A duplicated event's "[new date]" markers left, by step key: "Add the new date" until they're filled in. */
  newDates?: Partial<Record<string, number>>;
  /** Where each such step's link goes: its first marker, with the field open (#new-date). */
  newDateHrefs?: Partial<Record<string, string>>;
  /** Meetings: steps that hold something saved (a day or weekly hours, a way to meet), so they count as reached. */
  saved?: string[];
};

/** A conference, meetings, or visitor event step's state on the step bar (spec 2026-12-10, section 3). */
export type MeetingStepState = "now" | "done" | "needs" | "not-yet" | "optional";

/**
 * Each conference or meetings step's state and what it needs (spec 2026-12-10, 3.1): the step you're on is "now"
 * whatever its save state; a required step still needing something is "needs" only once it's reached (before the step
 * you're on, on Publish, or holding something saved), and plain "not-yet" until then. `here` is -1 off the steps;
 * `preview` (the new-event form) has nothing to say yet. The last step is Publish.
 */
export function meetingStepStates(
  steps: readonly { key: string; optional: boolean }[],
  here: number,
  facts: SetupStepFacts,
  preview = false,
): { state: MeetingStepState; note: string | null; done: boolean }[] {
  const last = steps.length - 1;
  const onPublish = here === last;
  return steps.map((s, i) => {
    const done = preview ? false : i === 0 ? (facts.done?.[s.key] ?? true) : i === last ? false : (facts.done?.[s.key] ?? facts.middleDone);
    const note = facts.notes && s.key in facts.notes ? (facts.notes[s.key] ?? null) : i === 1 ? facts.middleNote : null;
    const reached = i < here || onPublish || Boolean(facts.saved?.includes(s.key));
    const state: MeetingStepState =
      i === here
        ? "now"
        : preview
          ? "not-yet"
          : done
            ? "done"
            : !s.optional && i < last && note && reached
              ? "needs"
              : s.optional
                ? "optional"
                : "not-yet";
    return { state, note, done };
  });
}

