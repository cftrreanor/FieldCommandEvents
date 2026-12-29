import type { PublishPay } from "./account-payment.ts";
import { groupWords, hasBooths, hasConferences, hasEnsembles, hasParents, hasRooms, isMeeting } from "@/lib/event-types";
import { jobHref } from "./volunteer-links";
import { formatDate } from "@/lib/time";
import { signupOpensClock, signupWhen } from "@/lib/volunteer-signup";
import { NOBODY_EMAILED_SHOWN } from "@/lib/org-page-words";
import { volWords } from "@/lib/kind-words";

/**
 * The host's setup checklist for one event: what to do before publishing,
 * the publish step itself, and what to open once it's live. Each step is
 * checked from the event's real data, so it can't drift from what's set up.
 */
export type SetupStep = {
  id: string;
  label: string;
  /** One line on why, or what "done" means. */
  hint: string;
  href: string;
  done: boolean;
  /** Recommended before publishing (otherwise optional). */
  required: boolean;
  /** Started but not finished (something's saved): how far along, and what's there so far. */
  partial?: { fraction: number; note: string };
  /** Has a due date: shown as its tag ("Due Sep 25") instead of "Optional". */
  due?: string;
};

export type SetupFacts = {
  eventId: string;
  /** Volunteer events and fairs: it will be shown on the account's organization page (page on, event switched on). */
  orgPageShown?: boolean;
  eventType: string;
  published: boolean;
  /** What Details still needs before publishing ("Add the times", "Add the place"), or null. */
  detailsMissing?: string | null;
  stations: number;
  shifts: number;
  /** Volunteer jobs with a shift or an item to bring (what publishing a volunteer event needs). */
  readyJobs?: number;
  /** Volunteer events: jobs with shifts (not things-to-bring lists), and those volunteers can see with a shift. */
  shiftJobs?: number;
  readyShiftJobs?: number;
  /** Volunteer jobs with neither yet: volunteers won't see them on the sign-up page. */
  emptyJobs?: { id: string; name: string; items: boolean }[];
  /** Stations marked as check-in stops (band contests). */
  checkInStops: number;
  /** Band invitations sent (or waiting for registration's opening day). */
  directorInvites?: number;
  /** People who've joined the event's team (co-hosts and leads). */
  team: number;
  /** Team invitations sent but not accepted yet. */
  invitesPending: number;
  files: number;
  volunteerSignupOpen: boolean;
  /** The day volunteer sign-up opens by itself, when it's still to come (null: no day, or it's here). */
  volunteerSignupOpensOn?: string | null;
  /** Its time on that day ("19:00"), or null for the start of the day. */
  volunteerSignupOpensAt?: string | null;
  /** The event's time zone (the "12:00 AM Central Time" sign-up opens). */
  timezone?: string;
  bandRegistrationOpen: boolean;
  scheduleShared: boolean;
  /** Band contests: finals times exist, are published, and finalist names are revealed. */
  finalsSlots: number;
  finalsPublished: boolean;
  finalistsRevealed: boolean;
  directorInfo: boolean;
  /** Band contests: a registration deadline is set, and how many classifications there are. */
  registrationDeadline?: boolean;
  /** The registration deadline itself (YYYY-MM-DD), for saying when registration closes. */
  registrationDeadlineOn?: string | null;
  /** A draft band contest's deadline has already passed: it needs a new one before publishing. */
  registrationDeadlinePast?: boolean;
  /** The day band registration opens (null: when the event is published). */
  registrationOpensOn?: string | null;
  /** The event's first day (YYYY-MM-DD). */
  startsOn?: string;
  classifications?: number;
  pathRooms: number;
  /** Group events: every room, on the path or not. */
  rooms: number;
  /** Group events: a room on the path longer than the time between groups (it would have two groups at once). */
  roomTwoAtOnce?: string | null;
  /** Performance (or room) times built, published or not. */
  scheduleSlots: number;
  /** Conferences: meeting times saved (the place may still be missing). */
  conferenceTimesSaved?: boolean;
  /** Meetings with weekly hours: their More options step (days off, booking window). One-day events have none. */
  conferenceWeekly?: boolean;
  booths: number;
  parentRegistrationOpen: boolean;
  /** Families registered or imported (registration has been opened, even if it's closed now). */
  parentFamilies?: number;
  parentClosesAt: boolean;
  /** When it closes, as people read it ("Wed, Mar 10, 5:00 PM"), and whether that time has already passed. */
  parentClosesLabel?: string | null;
  parentClosesPast?: boolean;
  /** Conferences: what's still needed before publishing (null when ready). */
  conferenceMissing?: string | null;
  conferenceTimesMissing?: string | null;
  conferencePlaceMissing?: string | null;
  /** A way to meet is saved (the step bar counts Where you'll meet as reached). */
  conferencePlaceChosen?: boolean;
  /**
   * Why the account's plan won't let it publish (20261223000000_packages.sql), and for
   * "one at a time", the event already published. Null when the plan allows it.
   */
  planBlock?: {
    reason: string;
    other: { id: string; name: string } | null;
    /** For the pass or package that lets it publish (08a): this kind of event ("band contests"), the package it's on
     * now, and whether that package includes this kind. `pay` is null while card payment is off. */
    types?: string;
    now?: string;
    included?: boolean;
    pay?: PublishPay | null;
  } | null;
  /** A volunteer event's optional steps (Items to bring, Coordinators). */
  volunteer?: { things: number; coordinated: number; coordsOff: boolean } | null;
  /** A volunteer event's answer to "What do you need help with?" (null for other kinds). */
  needs?: { shifts: boolean; items: boolean } | null;
  /**
   * Band contests, festivals, and fairs on accounts with the Sponsors add-on (on: false with it off): how many
   * sponsors are kept, how many show, and the Presented by sponsor if it shows. For the optional Sponsors step and
   * "When you publish".
   */
  sponsors?: { on: boolean; count: number; showing: number; presentedBy: string | null } | null;
};

export type SetupChecklist = {
  eventId: string;
  before: SetupStep[];
  publish: SetupStep;
  after: SetupStep[];
  /** Recommended steps still to do before publishing. */
  remaining: SetupStep[];
  doneCount: number;
  total: number;
  /** The one step to do next (none when everything's done). */
  next: SetupStep | null;
  /** A step that's started but not finished: where to pick up after stepping away. */
  inProgress: SetupStep | null;
  /** One segment per counted step, for the progress line. */
  segments: { id: string; state: "done" | "partial" | "todo"; fraction: number }[];
  /**
   * What the progress line counts: before publishing, only what's needed to
   * publish; once live, the steps that come after. Optional steps never count.
   */
  progress: { label: string; done: number; of: number };
  /** Live, and every after-publish step done: the checklist can step aside. */
  complete: boolean;
};

// Same order as the sections on the event page: what people sign up for, the schedule, volunteers, the day, team, maps.
const BEFORE_ORDER = ["details", "registration", "director-info", "booths", "conference-times", "conference-place", "parents-close", "rooms", "shifts", "sponsors", "team", "files"];

/**
 * A volunteer event's jobs: done once a job has a shift or an item to bring
 * (the database won't publish without one).
 */
function jobsStep(f: SetupFacts, base: string): SetupStep {
  const ready = f.readyJobs ?? (f.stations > 0 && f.shifts > 0 ? 1 : 0);
  const empty = f.emptyJobs ?? [];
  // Done only when every job has something to sign up for: an empty one never reaches the sign-up page.
  return {
    id: "shifts",
    label: "Add volunteer jobs and shifts",
    hint: "What volunteers sign up for.",
    // The first job that needs a shift opens on its own page with Add shifts (a volunteer event), or today's tab.
    href: jobHref({ id: base.split("/").pop() ?? "", event_type: f.eventType }, empty[0] ?? null, empty[0] && !empty[0].items ? "add-shifts" : "job"),
    done: ready > 0 && empty.length === 0,
    required: true,
    partial: f.stations > 0 && (ready === 0 || empty.length > 0) ? { fraction: 0.5, note: emptyJobsNote(empty, f.eventType === "volunteer") } : undefined,
  };
}

/** "Litter pickup needs a shift" / "2 jobs need a shift or an item to bring". */
/** What a band contest still needs before directors can register ("Add a deadline"), or null. */
export function bandRegistrationMissing(f: Pick<SetupFacts, "registrationDeadline" | "classifications" | "registrationDeadlinePast" | "published">) {
  const cls = (f.classifications ?? 0) > 0;
  if (f.registrationDeadlinePast && !f.published) return cls ? "Pick a new deadline: it has passed" : "Add a classification and pick a new deadline";
  if (!f.registrationDeadline && !cls) return "Add a classification and a deadline";
  if (!f.registrationDeadline) return "Add a deadline";
  if (!cls) return "Add a classification";
  return null;
}

/**
 * What a festival's Registration step still needs before publishing ("Add a deadline"), or null. Only the
 * deadline: classifications are optional (owner, 2026-11-11). The database checks it too.
 */
export function festivalRegistrationMissing(f: Pick<SetupFacts, "registrationDeadline" | "registrationDeadlinePast" | "published">) {
  if (f.registrationDeadlinePast && !f.published) return "Pick a new deadline: it has passed";
  if (!f.registrationDeadline) return "Add a deadline";
  return null;
}

/** What a festival's Rooms and schedule step still needs before publishing ("Add a room"), or null. */
export function festivalRoomsMissing(f: Pick<SetupFacts, "pathRooms" | "rooms">) {
  if (f.pathRooms > 0) return null;
  return f.rooms > 0 ? "Put a room in the rotation" : "Add a room";
}

/**
 * What a festival's Rooms and schedule step needs fixed, though it doesn't stop publishing: a room that would hold
 * two groups at once ("Fix Performance hall's time"). Posting the schedule waits for it. Null when there's none.
 */
export function festivalRoomsToFix(f: Pick<SetupFacts, "roomTwoAtOnce">) {
  return f.roomTwoAtOnce ? `Fix ${f.roomTwoAtOnce}'s time` : null;
}

export function emptyJobsNote(empty: { name: string; items: boolean }[], vol = false) {
  // A volunteer event says "item to bring"; band contests and group events keep "thing to bring".
  const thing = volWords(vol).aBring;
  if (empty.length === 1) return `${empty[0].name} needs ${empty[0].items ? thing : "a shift"}`;
  return `${empty.length} jobs need a shift or ${thing}`;
}

export function setupChecklist(f: SetupFacts): SetupChecklist {
  const base = `/dashboard/events/${f.eventId}`;
  const groups = hasEnsembles(f.eventType);
  const words = groupWords(f.eventType);
  const volunteerEvent = f.eventType === "volunteer";
  const hasShifts = f.stations > 0 && f.shifts > 0;

  const before: SetupStep[] = [
    {
      id: "details",
      label: "Add the date, time, and place",
      hint: "Shown on your public page. You can change them later.",
      href: `${base}/edit`,
      done: !f.detailsMissing,
      required: true,
    },
  ];
  if (hasRooms(f.eventType)) {
    // The same two required steps as the step bar along the top (Rooms and schedule, Registration).
    const regMissing = festivalRegistrationMissing(f);
    before.push(
      {
        id: "rooms",
        label: "Add a room",
        hint: "In Rooms and schedule: the rooms groups move through. Each group's times are worked out from them.",
        href: `${base}/rooms`,
        done: f.pathRooms > 0,
        required: true,
        partial: f.rooms > 0 ? { fraction: 0.5, note: `${f.rooms} room${f.rooms === 1 ? "" : "s"}, none in the rotation yet` } : undefined,
      },
      {
        id: "registration",
        label: "Set up registration",
        hint: "A deadline is all publishing needs. Classifications and questions are optional.",
        href: `${base}/bands`,
        done: regMissing === null,
        required: true,
        partial: regMissing && f.registrationDeadline ? { fraction: 0.5, note: regMissing } : undefined,
      },
    );
  }
  if (f.eventType === "band_contest") {
    const missing = bandRegistrationMissing(f);
    before.push(
      {
        id: "registration",
        label: "Set up band registration",
        hint: "Classifications and a deadline: what directors need to register.",
        href: `${base}/bands`,
        done: missing === null,
        required: true,
        partial: missing && (f.registrationDeadline || (f.classifications ?? 0) > 0) ? { fraction: 0.5, note: missing } : undefined,
      },
    );
  }
  if (hasBooths(f.eventType)) {
    before.push({
      id: "booths",
      label: "Add booths and partners",
      hint: "Booths you list publicly appear on your event page.",
      href: `${base}/booths`,
      done: f.booths > 0,
      required: true,
    });
  }
  if (hasConferences(f.eventType)) {
    // The same two required steps as the step bar along the top (Meeting times, Where you'll meet), so every
    // page counts what's left the same way (light check, 2026-11-08).
    before.push(
      {
        id: "conference-times",
        label: "Set your meeting times",
        hint: f.conferenceTimesMissing ?? "The day or weekly hours, and how long each meeting is.",
        href: `${base}/conferences/times`,
        done: !f.conferenceTimesMissing,
        required: true,
      },
      {
        id: "conference-place",
        label: "Choose where you'll meet",
        hint: f.conferencePlaceMissing ?? "In person, video, or phone calls.",
        href: `${base}/conferences/place`,
        done: !f.conferencePlaceMissing,
        required: true,
      },
    );
  }
  if (hasParents(f.eventType)) {
    before.push({
      id: "parents-close",
      label: "Choose when parent registration closes",
      hint: "Or close it by hand when you're ready.",
      // A draft's step has the settings on the page; once live they're in a window.
      href: f.published ? `${base}/parents?open=settings` : `${base}/parents`,
      done: f.parentClosesAt,
      required: false,
    });
  }
  // A teacher's conference (or someone's meetings) is just them: no volunteers, team or documents.
  if (!hasConferences(f.eventType)) {
    before.push(
      volunteerEvent
        ? jobsStep(f, base)
        : f.eventType === "band_contest" || hasRooms(f.eventType) || hasParents(f.eventType)
          ? // A band contest's (and a festival's and a visitor event's) jobs work the same way, but publishing doesn't need them. (Once live, unfinished jobs move after publishing.)
            { ...jobsStep(f, base), hint: "Only if you need volunteers.", required: false }
          : {
        id: "shifts",
        label: "Add volunteer sign-ups and shifts",
        hint: "Only if you need volunteers.",
        href: `${base}/volunteering`,
        done: hasShifts,
        required: false,
        partial: f.stations > 0 ? { fraction: 0.5, note: `${f.stations} sign-up${f.stations === 1 ? "" : "s"}, no shifts yet` } : undefined,
      },
      {
        id: "team",
        label: "Invite your team",
        hint: "Co-hosts and leads who help you run the day.",
        href: `${base}/edit?section=team`,
        done: f.team > 0,
        required: false,
        partial:
          f.invitesPending > 0
            ? { fraction: 0.5, note: `${f.invitesPending} invitation${f.invitesPending === 1 ? "" : "s"} waiting to be accepted` }
            : undefined,
      },
      {
        id: "files",
        label: "Add maps or documents",
        hint: "Parking maps, packets, schedules.",
        href: `${base}/edit?section=files`,
        done: f.files > 0,
        required: false,
      },
    );
  }

  // The optional Sponsors step, as along the step bar (band contests and festivals, add-on on, before publishing).
  if (f.sponsors?.on && !f.published && (f.eventType === "band_contest" || hasRooms(f.eventType))) {
    before.push({
      id: "sponsors",
      label: "Add sponsors",
      hint: "Only if you have sponsors to thank on your public page.",
      href: `${base}/sponsors`,
      done: f.sponsors.count > 0,
      required: false,
    });
  }

  const bandContest = f.eventType === "band_contest";
  const publish: SetupStep = {
    id: "publish",
    // A band contest's (and a festival's) publishing is what opens registration.
    label: "Publish your event",
    hint: bandContest
      ? f.registrationOpensOn
        ? `Puts your contest page online. Directors can register from ${formatDate(f.registrationOpensOn, { year: undefined })}.`
        : "Puts your contest page online, and directors can register."
      : hasRooms(f.eventType)
        ? "Puts your festival page online, and group directors can register."
        : hasParents(f.eventType)
          ? "Puts your event page online, and parents can register."
        : "Puts your public page online. You can unpublish at any time.",
    href: `${base}#publish`,
    done: f.published,
    required: true,
  };

  const after: SetupStep[] = [];
  if ((hasShifts || volunteerEvent) && !hasConferences(f.eventType)) {
    after.push({
      id: "signup",
      label: "Open volunteer sign-up",
      hint:
        f.published && f.volunteerSignupOpen && f.volunteerSignupOpensOn
          ? `Opens ${signupWhen({ timezone: f.timezone ?? "America/Chicago", volunteer_signup_opens_on: f.volunteerSignupOpensOn, volunteer_signup_opens_at: f.volunteerSignupOpensAt })}. Share the sign-up link or QR code now: until then, the page says when it opens.`
          : "Then share the sign-up link or QR code.",
      href: `${base}/volunteering`,
      done: f.published && f.volunteerSignupOpen,
      required: false,
    });
  }
  if (f.eventType === "band_contest") {
    // Right after publishing, the next job is telling directors. Before contest day: where bands check in.
    after.unshift({
      id: "invite",
      label: "Invite band directors",
      hint: "From your earlier contests or your own list.",
      href: `${base}/bands?tab=invite`,
      done: f.published && (f.directorInvites ?? 0) > 0,
      required: false,
    });
    after.push({
      id: "check-in",
      label: "Set your band check-in order",
      hint: "The stops bands go through, like parking, check-in, and the gate, so volunteers can be placed.",
      due: f.startsOn ? `Due ${formatDate(twoWeeksBefore(f.startsOn), { year: undefined })}` : undefined,
      // The stops are set in each job; their order has its own tab.
      href: `${base}/volunteering?station=order`,
      done: f.checkInStops > 0,
      required: false,
    });
  }
  if (groups) {
    // A band contest (and a festival) opens registration when it publishes: no separate step for it.
    if (f.eventType !== "band_contest" && !hasRooms(f.eventType))
      after.push({
        id: "registration",
        label: `Open ${words.one} registration`,
        hint: `So ${words.one} directors can register.`,
        href: `${base}/bands`,
        done: f.published && f.bandRegistrationOpen,
        required: false,
      });
    after.push(
      {
        id: "schedule",
        label: hasRooms(f.eventType) ? "Post the schedule" : "Build and publish the performance schedule",
        hint:
          f.eventType === "band_contest"
            ? "Directors are emailed their times when you publish it, so they can book buses."
            : hasRooms(f.eventType)
              ? "In Rooms and schedule, once registration closes. Posting emails each director their group's times."
              : "Directors are emailed their times when you publish the schedule.",
        due: f.eventType === "band_contest" && f.startsOn ? `Due ${formatDate(twoWeeksBefore(f.startsOn), { year: undefined })}` : undefined,
        href: hasRooms(f.eventType) ? `${base}/rooms` : `${base}/schedule`,
        done: f.scheduleShared,
        required: false,
        partial: f.scheduleSlots > 0 ? { fraction: 0.75, note: hasRooms(f.eventType) ? "Groups have times, not posted yet" : "Built, not published yet" } : undefined,
      },
    );
  }
  if (hasParents(f.eventType)) {
    after.push({
      id: "parents-open",
      // Publishing opens it (owner, 2026-12-24): this step is left for events published before that, or closed by hand.
      label: "Open parent registration",
      hint: "Then share the registration link or QR code with families.",
      href: `${base}/parents`,
      // Done once it's open, and still done after it closes (families have registered).
      done: f.published && (f.parentRegistrationOpen || (f.parentFamilies ?? 0) > 0),
      required: false,
    });
  }

  // A live band contest (or festival): volunteer jobs still being finished belong with the after-publishing steps,
  // just before opening sign-up; finished ones simply drop out of "before".
  if ((f.eventType === "band_contest" || hasRooms(f.eventType)) && f.published) {
    const jobs = before.findIndex((s) => s.id === "shifts");
    if (jobs >= 0) {
      const [step] = before.splice(jobs, 1);
      if (!step.done && f.stations > 0) {
        const at = after.findIndex((s) => s.id === "signup");
        after.splice(at < 0 ? 0 : at, 0, { ...step, label: "Finish volunteer jobs" });
      }
    }
  }
  // A festival's steps go Rooms and schedule, then Registration, as along the step bar.
  const order = hasRooms(f.eventType) ? ["details", "rooms", ...BEFORE_ORDER.filter((id) => id !== "details" && id !== "rooms")] : BEFORE_ORDER;
  before.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  // Only open steps can be part-way; a finished one just shows done.
  for (const st of [...before, ...after]) if (st.done) delete st.partial;
  const all = [...before, publish, ...after];
  const remaining = before.filter((s) => s.required && !s.done);
  const needed = [...before.filter((s) => s.required), publish];
  const afterDone = after.filter((s) => s.done).length;
  const next = !f.published ? (remaining[0] ?? publish) : (after.find((s) => !s.done) ?? null);
  const counted = f.published ? after : needed;
  // Before publishing, only a step publishing needs can be "in progress" ahead of Publish: an optional one never jumps the queue.
  const inProgress = (f.published ? after : before.filter((s) => s.required)).find((s) => !s.done && s.partial) ?? null;
  return {
    eventId: f.eventId,
    inProgress,
    // The line fills from the left (done first, then part-way), and fills up once everything needed is in place.
    segments: [...counted]
      .sort((a, b) => rank(a) - rank(b))
      .map((s) => {
        const full = s.done || (!f.published && remaining.length === 0);
        return { id: s.id, state: full ? "done" : s.partial ? "partial" : "todo", fraction: full ? 1 : (s.partial?.fraction ?? 0) };
      }),
    before,
    publish,
    after,
    remaining,
    doneCount: all.filter((s) => s.done).length,
    total: all.length,
    next,
    progress: f.published
      ? { label: after.length ? `Live · ${afterDone} of ${after.length} done` : "Live", done: afterDone, of: after.length || 1 }
      : remaining.length
        ? {
            label: `${needed.filter((s) => s.done).length} of ${needed.length} needed to publish`,
            done: needed.filter((s) => s.done).length,
            of: needed.length,
          }
        : // Everything needed is in place: a full line, with Publish as the next step.
          { label: "Ready to publish", done: 1, of: 1 },
    // A live event with a job volunteers can't see yet isn't finished: the event page says which.
    complete: f.published && afterDone === after.length && !(f.emptyJobs ?? []).length,
  };
}

/** Two weeks before a day (YYYY-MM-DD): when a band contest's times and stops should be set. */
export function twoWeeksBefore(day: string) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 14);
  return d.toISOString().slice(0, 10);
}

function rank(s: SetupStep) {
  return s.done ? 0 : s.partial ? 1 : 2;
}

/** What publishing changes for this event, in plain words (shown next to the Publish button). */
export function publishEffects(f: SetupFacts): string[] {
  const lines = publishEffectsBase(f);
  const sponsors = sponsorsEffect(f);
  if (!sponsors) return lines;
  // Right after the line about the page going online.
  return [lines[0], sponsors, ...lines.slice(1)];
}

/** "Your 5 sponsors show on it: Presented by Cedar Music Co. under the festival's name, and the thank-you section." */
function sponsorsEffect(f: SetupFacts): string | null {
  const s = f.sponsors;
  if (!s?.on || s.showing === 0) return null;
  const what = f.eventType === "band_contest" ? "contest" : f.eventType === "fair" ? "fair" : "festival";
  const who = s.showing === 1 ? "Your 1 sponsor shows" : `Your ${s.showing} sponsors show`;
  return s.presentedBy
    ? `${who} on it: "Presented by ${s.presentedBy}" under the ${what}'s name, and the thank-you section.`
    : `${who} on it, in the thank-you section.`;
}

function publishEffectsBase(f: SetupFacts): string[] {
  const words = groupWords(f.eventType);
  if (hasRooms(f.eventType)) {
    // A festival: what opens, through when, and what comes after (owner decisions and light check, 2026-11-11).
    const through = f.registrationDeadlineOn ? ` and stays open through ${formatDate(f.registrationDeadlineOn, { year: undefined })}` : "";
    return [
      "The festival page goes online for families and group directors.",
      f.registrationOpensOn
        ? `Group registration opens on ${formatDate(f.registrationOpensOn, { year: undefined })}${through}. Before then, the registration page says when it opens.`
        : `Group registration opens${through}.`,
      ...(f.stations > 0 ? [volunteerSignupEffect(f)] : []),
      "Nobody is emailed. Share the registration link with directors when you're ready.",
      "After registration closes, you set the groups' order and post the schedule.",
      "You can unpublish from Event settings.",
    ];
  }
  const lines = ["Your public page goes online, so anyone with the link can see it."];
  if (isMeeting(f.eventType)) {
    return [
      ...lines,
      // What opens, as the band contest list says (light check, 2026-11-08).
      "Booking opens, and people can pick a time.",
      "Nobody is emailed or notified. People only find out when you share your link.",
      "You can keep editing everything, and unpublish at any time.",
    ];
  }
  if (hasConferences(f.eventType)) {
    return [
      ...lines,
      "Booking opens, and families can pick a time.",
      "Nobody is emailed or notified. Families only find out when you share your link.",
      "You can keep editing everything, and unpublish at any time.",
    ];
  }
  if (f.stations > 0 || f.eventType === "volunteer") {
    lines.push(volunteerSignupEffect(f));
  }
  if (f.eventType === "band_contest") {
    lines.push(
      f.registrationOpensOn
        ? `Band registration opens on ${formatDate(f.registrationOpensOn)}, and directors can register until your deadline. Before then, the registration page says when it opens.`
        : "Band registration opens, and directors can register until your deadline.",
    );
  } else if (hasEnsembles(f.eventType)) {
    lines.push(
      f.bandRegistrationOpen
        ? `${words.One} registration opens right away (it was left on).`
        : `${words.One} registration stays closed until you open it.`,
    );
  }
  if (hasParents(f.eventType)) lines.push(`${parentsOpenEffect(f)}.`);
  if (hasBooths(f.eventType)) lines.push("Booths you've listed publicly appear on your event page.");
  // Once it's shown on the organization page, people find it there and on the account's other sign-up pages too.
  lines.push(f.orgPageShown ? NOBODY_EMAILED_SHOWN : "Nobody is emailed or notified. People only find out when you share your link.");
  lines.push("You can keep editing everything, and unpublish at any time.");
  return lines;
}

/** What publishing does to parent registration: it opens, until its closing time if it has one still to come. */
export function parentsOpenEffect(f: Pick<SetupFacts, "parentClosesLabel" | "parentClosesPast">): string {
  if (f.parentClosesPast) return `Parent registration stays closed. Its closing time, ${f.parentClosesLabel}, has passed`;
  return f.parentClosesLabel ? `Parent registration opens, and stays open until ${f.parentClosesLabel}` : "Parent registration opens, and stays open until you close it or the event ends";
}

/** What publishing does to volunteer sign-up: opens now, on its day, or stays closed. */
export function volunteerSignupEffect(f: Pick<SetupFacts, "volunteerSignupOpen" | "volunteerSignupOpensOn" | "volunteerSignupOpensAt" | "timezone">): string {
  if (f.volunteerSignupOpen && f.volunteerSignupOpensOn) return signupOpensOnEffect(f.volunteerSignupOpensOn, f.timezone, f.volunteerSignupOpensAt);
  return f.volunteerSignupOpen ? "Volunteer sign-up opens right away (it was left on)." : "Volunteer sign-up stays closed until you open it.";
}

/** The "When you publish" line for sign-up that opens on a set day. */
export const signupOpensOnEffect = (day: string, timezone = "America/Chicago", time?: string | null) =>
  `Volunteer sign-up opens on ${formatDate(day, { year: undefined })} at ${signupOpensClock(timezone, time)}. Before then, the sign-up page says when it opens.`;
