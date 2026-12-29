import { signupWhen } from "@/lib/volunteer-signup";
import {
  bandRegistrationMissing,
  emptyJobsNote,
  festivalRegistrationMissing,
  festivalRoomsMissing,
  festivalRoomsToFix,
  type SetupFacts,
} from "@/lib/setup-checklist";
import { SETUP_STEPS, volunteerSkips, type SetupStepFacts, type StepsKind } from "@/lib/setup-steps";
import { hasConferences, hasParents, hasRooms } from "@/lib/event-types";

/**
 * The step bar's facts for an event being set up, from its setup facts. Shared by the event's pages (the step bar)
 * and My events (each draft's "Step 2 of 3: Jobs and shifts"), so both always say the same thing.
 */

/** Which steps an unpublished event has (none once it's published, or for kinds not set up in steps). */
export function stepsKindFor(facts: SetupFacts | null): StepsKind | null {
  if (!facts || facts.published) return null;
  if (facts.eventType === "volunteer") return "volunteer";
  if (facts.eventType === "band_contest") return "band";
  if (hasRooms(facts.eventType)) return "festival";
  if (hasConferences(facts.eventType)) return "meeting";
  if (hasParents(facts.eventType)) return "visitor";
  return null;
}

export function setupStepFacts(kind: StepsKind, f: SetupFacts): SetupStepFacts {
  return kind === "volunteer" ? volunteerSteps(f) : kind === "band" ? bandSteps(f) : kind === "festival" ? festivalSteps(f) : kind === "visitor" ? visitorSteps(f) : meetingSteps(f);
}

/**
 * Where a draft stands, in the step bar's own words: the first step that still needs work ("Step 2 of 3: Jobs and
 * shifts") and what it needs, or Publish once every step is done. Optional steps never count as the step to do.
 */
export function draftStep(kind: StepsKind, facts: SetupStepFacts): { n: number; of: number; label: string; note: string | null; ready: boolean } {
  // A volunteer draft with nothing checked on Details: only Details is known yet.
  if (facts.needs && !facts.needs.shifts && !facts.needs.items) return { n: 1, of: 0, label: "Details", note: "Check what you need help with", ready: false };
  const steps = SETUP_STEPS[kind].filter((s) => !facts.skip?.includes(s.key) && (s.key !== "sponsors" || facts.sponsorsOn));
  const last = steps.length - 1;
  const done = (key: string, i: number) =>
    i === 0 ? (facts.done?.[key] ?? true) : (facts.done?.[key] ?? (key === "volunteers" ? Boolean(facts.volunteersDone) : facts.middleDone));
  // Items to bring blocks only an items-only event (with jobs too, it never stops publishing).
  const blocks = (key: string) => key !== "things" || Boolean(facts.itemsBlock);
  const i = steps.findIndex((s, idx) => idx < last && !s.optional && blocks(s.key) && !done(s.key, idx));
  if (i < 0) return { n: steps.length, of: steps.length, label: steps[last].label, note: null, ready: true };
  const key = steps[i].key;
  return { n: i + 1, of: steps.length, label: steps[i].label, note: facts.notes?.[key] ?? facts.middleNote, ready: false };
}

function volunteerSteps(f: SetupFacts): SetupStepFacts {
  // Items to bring are their own step now: Jobs and shifts counts and flags shift jobs only.
  const empty = (f.emptyJobs ?? []).filter((j) => !j.items);
  const shiftJobs = f.shiftJobs ?? f.stations;
  const middleDone = readyShiftJobs(f) > 0 && empty.length === 0;
  const extra = f.volunteer;
  const needs = f.needs ?? { shifts: true, items: true };
  const things = extra?.things ?? 0;
  // Step 1 saves from a name and a date. Its times and place are flagged once the next step has been started (a job
  // or an item added), not while the organizer is still on step 1 for the first time.
  const started = (needs.shifts ? shiftJobs : 0) + (needs.items ? things : 0) > 0;
  const details = f.detailsMissing ? (started ? f.detailsMissing : null) : undefined;
  // Items to bring: done once it has an item. Only an items-only event needs one to publish (owner row 22); with
  // both, it still says "Add an item" but never blocks.
  const itemsOnly = needs.items && !needs.shifts;
  return {
    middleDone: needs.shifts ? middleDone : things > 0,
    middleNote: needs.shifts
      ? middleDone ? null : shiftJobs <= 0 ? "Add a job" : empty.length === 1 ? `${empty[0].name} needs a shift` : `${empty.length} jobs need a shift`
      : things > 0 ? null : "Add an item",
    count: needs.shifts ? (shiftJobs > 0 ? `${shiftJobs} ${shiftJobs === 1 ? "job" : "jobs"}` : null) : things > 0 ? `${things} ${things === 1 ? "item" : "items"}` : null,
    done: {
      ...(details !== undefined ? { details: false } : {}),
      things: things > 0,
      // Done once every job has a Coordinator; until then it says how many do ("Optional · 1 of 9 jobs").
      coords: shiftJobs > 0 && (extra?.coordinated ?? 0) >= shiftJobs,
    },
    notes: {
      ...(details !== undefined ? { details } : {}),
      things: things > 0 ? null : "Add an item",
      coords: extra?.coordsOff
        ? "Not in your package"
        : (extra?.coordinated ?? 0) > 0
          ? `Optional · ${extra?.coordinated} of ${shiftJobs} ${shiftJobs === 1 ? "job" : "jobs"}`
          : "Optional",
    },
    needs: f.needs ?? null,
    itemsBlock: itemsOnly,
    skip: f.needs ? volunteerSkips(f.needs) : undefined,
    // Sign-up set to open on a later day: the Publish step says when, as the Publish page does.
    publishNote: f.volunteerSignupOpen && f.volunteerSignupOpensOn ? `Sign-up opens ${signupWhen({ timezone: f.timezone ?? "America/Chicago", volunteer_signup_opens_on: f.volunteerSignupOpensOn, volunteer_signup_opens_at: f.volunteerSignupOpensAt }, { short: true })}` : null,
  };
}

/** Shift jobs volunteers can see that have a shift (readyJobs counts item lists with a thing too). */
function readyShiftJobs(f: SetupFacts) {
  return f.readyShiftJobs ?? f.readyJobs ?? 0;
}

function bandSteps(f: SetupFacts): SetupStepFacts {
  const missing = bandRegistrationMissing(f);
  const empty = f.emptyJobs ?? [];
  return {
    middleDone: missing === null,
    middleNote: missing,
    count: null,
    // Optional: done once there's a job volunteers can see, and every job has something to sign up for.
    volunteersDone: (f.readyJobs ?? 0) > 0 && empty.length === 0,
    volunteersNote: empty.length ? `Optional · ${emptyJobsNote(empty)}` : "Optional",
    ...sponsorsStep(f),
  };
}

/** The optional Sponsors step (accounts with the add-on only): done once there's a sponsor; never blocks. */
function sponsorsStep(f: SetupFacts): Pick<SetupStepFacts, "sponsorsOn" | "done"> {
  return { sponsorsOn: Boolean(f.sponsors?.on), done: { sponsors: (f.sponsors?.count ?? 0) > 0 } };
}

/**
 * A festival: Rooms and schedule needs a room in the rotation, Registration needs a deadline (the database checks
 * both before publishing); Volunteers never blocks.
 */
function festivalSteps(f: SetupFacts): SetupStepFacts {
  // A room that would hold two groups at once isn't "all set", though it doesn't stop publishing.
  const rooms = festivalRoomsMissing(f) ?? festivalRoomsToFix(f);
  const registration = festivalRegistrationMissing(f);
  const empty = f.emptyJobs ?? [];
  return {
    middleDone: !rooms,
    middleNote: rooms,
    count: f.rooms ? `${f.rooms} ${f.rooms === 1 ? "room" : "rooms"}` : null,
    done: { rooms: !rooms, registration: !registration, sponsors: (f.sponsors?.count ?? 0) > 0 },
    notes: { rooms, registration },
    volunteersDone: (f.readyJobs ?? 0) > 0 && empty.length === 0,
    volunteersNote: empty.length ? `Optional · ${emptyJobsNote(empty)}` : "Optional",
    sponsorsOn: Boolean(f.sponsors?.on),
  };
}

/** Meetings and conferences: Meeting times and Where you'll meet each say what they still need; More options never blocks. */
function meetingSteps(f: SetupFacts): SetupStepFacts {
  const times = f.conferenceTimesMissing ?? null;
  const place = f.conferencePlaceMissing ?? null;
  return {
    middleDone: !times,
    middleNote: times,
    count: null,
    done: { times: !times, place: !place, options: false },
    // R7: one phrase per step, "Choose how you'll meet" (placeMissing's words, without the period).
    notes: { times, place: place?.replace(/\.$/, "") ?? null, options: "Optional" },
    // One day: no More options step; its one setting (the contact email) is on Publish (owner, 2026-11-09).
    skip: f.conferenceWeekly ? undefined : ["options"],
    // Steps holding something saved count as reached on the step bar (spec 2026-12-10, 3.1).
    saved: [...(f.conferenceTimesSaved ? ["times"] : []), ...(f.conferencePlaceChosen ? ["place"] : [])],
  };
}

/**
 * A visitor check-in event: only Event details is needed to publish. Parent registration is done once it has a closing
 * time (it's fine without one), and Jobs and shifts once a job volunteers can see has something to sign up for.
 */
function visitorSteps(f: SetupFacts): SetupStepFacts {
  const empty = f.emptyJobs ?? [];
  return {
    middleDone: true,
    middleNote: null,
    count: null,
    done: { registration: f.parentClosesAt, volunteers: (f.readyJobs ?? 0) > 0 && empty.length === 0 },
    notes: { registration: "Optional", volunteers: empty.length ? `Optional · ${emptyJobsNote(empty)}` : "Optional" },
  };
}
