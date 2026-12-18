import { brand } from "./brand.ts";
import {
  DIRECTOR_KEEP_YEARS,
  HISTORY_YEARS,
  INFO_PATH,
  KEEP_DAYS,
  bookingWhoSees,
  deletedOn,
  directorDeletedOn,
  doorDays,
  possessive,
} from "./trust.ts";

// "How we handle your info" (design review 2026-12-18-your-info-by-event): four answers for one event, from its real
// rules, and the same four for each task on the full page. Every date comes from src/lib/trust.ts, the one source the
// sign-up pages and emails use too. Keep in step with docs/DATA-PRIVACY.md.

/** Who the person is at the event: what they did there. */
export type InfoRole = "signup" | "visit" | "booking" | "band";
export const INFO_ROLES: readonly InfoRole[] = ["signup", "visit", "booking", "band"];
export const isInfoRole = (v: unknown): v is InfoRole => INFO_ROLES.includes(v as InfoRole);

/** The full page's section for each role, so the event view's "other people" leaves the person's own out. */
export const ROLE_SECTION: Record<InfoRole, string> = {
  signup: "signing-up",
  visit: "school-visit",
  booking: "booking",
  band: "band",
};

/** A role from the event's kind, for links that don't say (a band contest's own link is the directors'). */
export function roleForKind(kind: string): InfoRole {
  if (kind === "school_visit") return "visit";
  if (kind === "conference" || kind === "meeting") return "booking";
  if (kind === "band_contest" || kind === "group_event") return "band";
  return "signup";
}

/**
 * The role a link asked for, if this kind of event can have it; otherwise the kind's own. With no role asked on a band
 * contest or festival (its main page has both bands and volunteers), null: the full page, not directors' answers.
 */
export function roleForEvent(kind: string, asked: InfoRole | null | undefined): InfoRole | null {
  const own = roleForKind(kind);
  if (!asked) return own === "band" ? null : own;
  if (asked === "booking" || asked === "visit" || asked === "band") return asked === own ? asked : own;
  return own === "booking" ? own : "signup";
}

/** One answer. `strong` is the deletion date, shown bold inside `text` where `{date}` stands. */
export type Answer = { label: string; text: string; strong?: string };

export type EventFacts =
  | {
      role: "signup";
      organizer: string;
      lastDay: string;
      /** The account keeps volunteer history, and the event has shifts (history is for shifts only). */
      keepsHistory: boolean;
      hasShifts: boolean;
      hasItems: boolean;
      /** Some job lets under-18s sign up. */
      minors: boolean;
      /** The organizer sends the daily list of sign-ups to other addresses too. */
      dailyList: boolean;
    }
  | { role: "visit"; organizer: string; startsOn: string; endsOn: string }
  | {
      role: "booking";
      organizer: string | null;
      teacher: string;
      shared: boolean;
      conference: boolean;
      weekly: boolean;
      endsOn: string;
    }
  | { role: "band"; organizer: string; lastDay: string; word: string };

export type EventView = {
  answers: Answer[];
  /** The line in the light panel: directors have a sign-in, so "No password". */
  promise: string;
  /** Who to ask, in "Questions? Ask …". */
  askWho: string;
};

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The four answers for one event. */
export function eventView(f: EventFacts): EventView {
  if (f.role === "signup") {
    const picks = f.hasShifts && f.hasItems ? "the jobs and items you pick" : f.hasItems ? "the items you pick" : "the jobs you pick";
    const phone = f.hasShifts ? "and phone" : "and any phone you gave";
    const who = [
      `${possessive(f.organizer)} organizers and lead volunteers.`,
      f.hasShifts ? "Helpers running your job see your email and phone only on the day of your shift. People on your shift see your name." : "",
      f.dailyList ? `${f.organizer} also sends a daily list of sign-ups to a few people it chooses.` : "",
    ];
    const on = deletedOn(f.lastDay, KEEP_DAYS.volunteers);
    const deleted = f.keepsHistory
      ? `Your phone and sign-ups are kept ${KEEP_DAYS.volunteers} days after the event ends, then deleted on {date}, or the day you cancel everything. ${f.organizer} keeps your name, email, and how often you've helped for ${HISTORY_YEARS} years after your last event.`
      : `Your details are kept ${KEEP_DAYS.volunteers} days after the event ends, then deleted on {date}. Cancel everything and it's deleted that day, except the organizer's note that you canceled.`;
    return {
      answers: [
        {
          label: "What we have",
          text: `Your name, email, ${phone}, and ${picks}.${f.minors ? " For a volunteer under 18: their name, age, and the adult who signed them up." : ""}`,
        },
        { label: "Who sees it", text: who.filter(Boolean).join(" ") },
        {
          label: "When it's deleted",
          text: `${deleted}${f.minors ? " The permission you give for a volunteer under 18 is kept as a permanent record." : ""}`,
          strong: on,
        },
        {
          label: "What we email you",
          text: `Your confirmation, a reminder the day before, and any change, file, or urgent news.${
            f.keepsHistory ? ` ${f.organizer} may thank you or invite you back.` : ""
          }`,
        },
      ],
      promise: "No account, no ads, and we never sell your info",
      askWho: f.organizer,
    };
  }
  if (f.role === "visit") {
    return {
      answers: [
        {
          label: "What we have",
          text: "Each adult's name and check-in time, your email and any phone you gave, and each child's name, teacher, and grade.",
        },
        {
          label: "Who sees it",
          text: `${possessive(f.organizer)} organizers, and door staff on ${doorDays(f.startsOn, f.endsOn)}. The school may copy your names, phones, and emails into its own visitor system, and keeps that copy under its own rules.`,
        },
        {
          label: "When it's deleted",
          text: `Kept ${KEEP_DAYS.schoolVisit} days after the visit, then deleted on {date}. Cancel and it's deleted right away, and the school is told so it can remove any copy. Once someone is sent to the front office, ask the school to cancel.`,
          strong: deletedOn(f.endsOn, KEEP_DAYS.schoolVisit),
        },
        { label: "What we email you", text: "Your confirmation, a reminder the day before, and a note if you change or cancel." },
      ],
      promise: "No account, no ads, and we never sell your info",
      askWho: f.organizer,
    };
  }
  if (f.role === "booking") {
    const after = f.conference ? "the conference ends" : "the last meeting day";
    return {
      answers: [
        {
          label: "What we have",
          text: `Names and emails for the people you book for, with any phones you gave, and the number to call for a phone meeting.${
            f.conference ? " Your child's name and any note to the teacher." : ""
          }`,
        },
        { label: "Who sees it", text: `${sentence(bookingWhoSees(f.teacher, f.organizer, f.shared))}.` },
        f.weekly
          ? {
              label: "When it's deleted",
              text: `Kept ${KEEP_DAYS.conference} days after your meeting, then deleted. Cancel and it's deleted right away.`,
            }
          : {
              label: "When it's deleted",
              text: `Kept ${KEEP_DAYS.conference} days after ${after}, then deleted on {date}. Cancel and it's deleted right away.`,
              strong: deletedOn(f.endsOn, KEEP_DAYS.conference),
            },
        { label: "What we email you", text: "Your confirmation with a calendar invite, a reminder the day before, and any change to your time." },
      ],
      promise: "No account, no ads, and we never sell your info",
      askWho: f.organizer && f.organizer !== f.teacher ? f.organizer : f.teacher,
    };
  }
  return {
    answers: [
      {
        label: "What we have",
        text: "Your band and school, the directors' names and contact details, headcounts, meal orders, and any accessibility or staging needs. No students' names.",
      },
      {
        label: "Who sees it",
        text: `Only ${possessive(f.organizer)} organizers, never other schools. Your band's name and times are public once posted.`,
      },
      {
        label: "When it's deleted",
        text: `Kept ${DIRECTOR_KEEP_YEARS} years after the ${f.word}, then deleted on {date}, so ${f.organizer} can invite you back. Your sign-in goes then too, unless you also help run an event.`,
        strong: directorDeletedOn(f.lastDay, false),
      },
      {
        label: "What we email you",
        text: `Your sign-in code, confirmation, times and rooms, any change, file, or urgent message, and invitations to ${possessive(f.organizer)} future ${f.word}s.`,
      },
    ],
    promise: "No password, no ads, and we never sell your info",
    askWho: f.organizer,
  };
}

/** A section of the full page, by task. */
export type InfoSection = { id: string; title: string; who: string; answers: Answer[] };

export const SECTIONS: InfoSection[] = [
  {
    id: "signing-up",
    title: "Signing up for something",
    who: "Volunteer jobs, sign-up sheets, and items to bring",
    answers: [
      { label: "What we have", text: "Your name, email, and phone, and the jobs and items you pick. For a volunteer under 18: their name, age, and the adult who signed them up." },
      {
        label: "Who sees it",
        text: "The group's organizers and lead volunteers. Helpers running your job see your email and phone only on the day of your shift. People on your shift see your name. Some groups send a daily list of sign-ups to a few people they choose.",
      },
      {
        label: "When it's deleted",
        text: `Kept ${KEEP_DAYS.volunteers} days after the event ends, then deleted. If you cancel everything, it's deleted that day, once anyone you signed up has canceled too, apart from your name on the organizer's list of changes for a week. Groups that keep volunteer history keep adults' names, emails, and how many times they've helped for ${HISTORY_YEARS} years after their last event with the group. The permission you give for a volunteer under 18 is kept as a permanent record.`,
      },
      {
        label: "What we email you",
        text: "Your confirmation, a reminder the day before, and any change, file, or urgent news about the event. Groups that keep volunteer history may thank you or invite you back.",
      },
    ],
  },
  {
    id: "booking",
    title: "Booking a conference or meeting",
    who: "Parent-teacher conferences and meetings with a teacher or organizer",
    answers: [
      {
        label: "What we have",
        text: "Names and emails for the people you book for, with optional phones, and the number to call for a phone meeting. For a conference: your child's name and an optional note to the teacher.",
      },
      { label: "Who sees it", text: "The teacher or person you're meeting, the school or group's organizers, and anyone they chose to get booking emails." },
      {
        label: "When it's deleted",
        text: `Kept ${KEEP_DAYS.conference} days after the conference ends, or ${KEEP_DAYS.conference} days after your meeting when you book a weekly time, then deleted. If you cancel, it's deleted right away.`,
      },
      { label: "What we email you", text: "Your confirmation with a calendar invite, a reminder the day before, and any change to your time." },
    ],
  },
  {
    id: "school-visit",
    title: "Registering for a school visit",
    who: "Visitor days like Grandparents Day or a class lunch",
    answers: [
      { label: "What we have", text: "Each adult's name and check-in time, your email and any phone you gave, and each child's name, teacher, and grade." },
      {
        label: "Who sees it",
        text: "The school's organizers, and door staff from the day before the visit through the visit. The school may copy your names, phones, and emails into its own visitor system, and keeps that copy under its own rules.",
      },
      {
        label: "When it's deleted",
        text: `Kept ${KEEP_DAYS.schoolVisit} days after the visit, then deleted. If you cancel, it's deleted right away, and the school is told so it can remove any copy. On the day, once door staff send someone to the front office, ask the school to cancel. The school keeps a count of visitors, with no names.`,
      },
      { label: "What we email you", text: "Your confirmation, a reminder the day before, and a note if you change or cancel." },
    ],
  },
  {
    id: "band",
    title: "Registering a band or group",
    who: "Contests and festivals, for directors",
    answers: [
      {
        label: "What we have",
        text: "Your band and school, the directors' names, the head director's email and phone, the school's address and contact email, headcounts, meal orders, and any accessibility or staging needs. No students' names.",
      },
      {
        label: "Who sees it",
        text: "Only the contest's organizers. Other schools never see your contact details. Anyone can see your band's name and times once the schedule is posted.",
      },
      {
        label: "When it's deleted",
        text: `Kept ${DIRECTOR_KEEP_YEARS} years after the contest, so the organizer can invite you back, then deleted. We delete your sign-in then too, unless you also help run an event.`,
      },
      {
        label: "What we email you",
        text: "Your sign-in code, your confirmation, your times and rooms once they're posted, any change, file, or urgent message, and invitations to the organizer's future contests.",
      },
    ],
  },
  {
    id: "helping",
    title: "Helping run an event",
    who: "Lead volunteers, helpers who run a job, and door staff",
    answers: [
      { label: "What we have", text: "Your name, email, optional phone, and when you sign in." },
      { label: "Who sees it", text: "The group's organizers and the rest of your event's team. Volunteers you're helping see your name." },
      { label: "When it's deleted", text: "90 days after the group closes its account, or sooner if you ask us." },
      { label: "What we email you", text: "Your invitation, and the emails the organizer picks for you, like booking notices or a daily list of sign-ups." },
    ],
  },
  {
    id: "organizing",
    title: "Organizing events",
    who: "The people who run a group's account",
    answers: [
      { label: "What we have", text: "Your name, email, optional phone, and when you sign in, plus your account, its package, and everything people give your events." },
      { label: "Who sees it", text: "You and your fellow organizers. A few of our staff can open your account to help you, and every change they make is logged." },
      {
        label: "When it's deleted",
        text: "People's details follow the rules above. Your account and everything in it are deleted 90 days after you close it, except permission records for volunteers under 18.",
      },
      { label: "What we email you", text: "Sign-in links, team invitations, notices about your package, and the event emails you choose in Email settings. No marketing." },
    ],
  },
];

export const INFO_INTRO = `${brand.name} runs sign-ups and registration for the groups that use it. We never show ads, and we never sell your info. Here's what happens to it, by what you're doing.`;
export const STORAGE_LINE = "We store your info in the United States on behalf of the group running the event.";
/**
 * The formal privacy policy: a placeholder until the attorney's page is approved (owner, 2026-12-18). Points at the
 * Data privacy page for now (STUDENT_PRIVACY_PAGE in src/lib/audiences.ts, written out: that file reaches sponsor code).
 */
export const PRIVACY_POLICY_PATH = "/student-data-privacy";

/** The address of "How we handle your info" for one event and role (INFO_PATH in src/lib/trust.ts). */
export function infoHref(slug?: string | null, role?: InfoRole, origin = "") {
  const q = new URLSearchParams();
  if (slug) q.set("from", slug);
  if (slug && role) q.set("as", role);
  const s = q.toString();
  return `${origin}${INFO_PATH}${s ? `?${s}` : ""}`;
}
