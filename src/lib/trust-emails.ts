import { brand } from "@/lib/brand";
import type { TrustFooter } from "@/lib/email";
import { DIRECTOR_KEEP_YEARS, INFO_PATH, KEEP_DAYS, deletedOn, directorDeletedOn, longDay, plusDays } from "@/lib/trust";

// The trust lines at the end of each confirmation email (trust signals, 2026-12-17): what else we'll send, when the
// details are deleted, and the way to "How we handle your info". Facts, not wording an admin edits: the dates and
// rules must match what the app does.

/** "How we handle your info", with "Back to" the event. */
export const infoLink = (origin: string, slug?: string | null) => ({
  label: "How we handle your info",
  url: `${origin}${INFO_PATH}${slug ? `?${new URLSearchParams({ from: slug })}` : ""}`,
});

/** Volunteers: `firstDay` is the day of their first shift (YYYY-MM-DD) for the day-before reminder. */
export function volunteerTrust(o: {
  origin: string;
  slug?: string | null;
  organizer: string;
  firstDay: string;
  lastDay: string;
  keepsHistory: boolean;
  items?: boolean;
}): TrustFooter {
  const on = deletedOn(o.lastDay, KEEP_DAYS.volunteers);
  return {
    send: `a reminder on ${longDay(plusDays(o.firstDay, -1))}, the day before. Another email only if your ${
      o.items ? "sign-up" : "shift"
    } changes, or ${o.organizer} shares a file or sends urgent news.`,
    kept: [
      o.keepsHistory
        ? `Your phone number is kept for ${KEEP_DAYS.volunteers} days after the event ends, then deleted on ${on}. ${o.organizer} keeps your name, email, and shift count for 2 years.`
        : `Your details are kept for ${KEEP_DAYS.volunteers} days after the event ends, then deleted on ${on}.`,
    ],
    links: [infoLink(o.origin, o.slug)],
  };
}

export function parentTrust(o: { origin: string; slug?: string | null; startsOn: string; endsOn: string }): TrustFooter {
  return {
    send: `a reminder on ${longDay(plusDays(o.startsOn, -1))}, the day before. Nothing else unless you change or cancel your registration.`,
    kept: [`Your family's details are kept for ${KEEP_DAYS.schoolVisit} days after the visit, then deleted on ${deletedOn(o.endsOn, KEEP_DAYS.schoolVisit)}.`],
    links: [infoLink(o.origin, o.slug)],
  };
}

/** Conferences and meetings: `meetingDay` is the booked day; weekly hours are kept from it. */
export function bookingTrust(o: { origin: string; slug?: string | null; meetingDay: string; endsOn: string; weekly: boolean }): TrustFooter {
  const kept = o.weekly
    ? `Your booking is kept for ${KEEP_DAYS.conference} days after your meeting, then deleted on ${deletedOn(o.meetingDay, KEEP_DAYS.conference)}, or right away if you cancel.`
    : `Your booking is kept for ${KEEP_DAYS.conference} days after the conference ends, then deleted on ${deletedOn(o.endsOn, KEEP_DAYS.conference)}, or right away if you cancel.`;
  return {
    send: `a reminder on ${longDay(plusDays(o.meetingDay, -1))}, the day before. Another email only if your time changes or the meeting is canceled.`,
    kept: [kept],
    links: [infoLink(o.origin, o.slug)],
  };
}

/** Directors: `choiceUrl` is the private link that changes "Don't keep my details" (src/app/e/[slug]/details/[token]). */
export function directorTrust(o: {
  origin: string;
  slug?: string | null;
  organizer: string;
  lastDay: string;
  forget: boolean;
  word: string;
  choiceUrl: string | null;
}): TrustFooter {
  const on = directorDeletedOn(o.lastDay, o.forget);
  return {
    send: `your performance time and room once they're posted, any changes, files, and urgent messages${
      o.forget ? "" : `, and an invitation to their next ${o.word}`
    }.`,
    kept: [
      o.forget
        ? `You asked us not to keep your details. They're kept for ${KEEP_DAYS.directorForget} days after the ${o.word}, then deleted on ${on}, and your account access to this registration ends then too.`
        : `Your contact details are kept for ${DIRECTOR_KEEP_YEARS} years after the ${o.word}, then deleted on ${on}, so ${o.organizer} can invite you back.`,
    ],
    links: [
      ...(o.choiceUrl ? [{ label: o.forget ? "Keep my details" : `Delete my details after this ${o.word}`, url: o.choiceUrl }] : []),
      infoLink(o.origin, o.slug),
    ],
  };
}

/** Never the product's name as the organizer: the event's name stands in when the group has none. */
export const organizerOr = (group: string | null | undefined, fallback: string) =>
  group?.trim() && group.trim().toLowerCase() !== brand.name.toLowerCase() ? group.trim() : fallback;
