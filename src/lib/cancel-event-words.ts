// The "Cancel {event}?" window (approved mock-ups 3a to 3c, docs/design-reviews/2026-12-31-refund-list): who signed up,
// who we email, and who they tell themselves. The same window is in Event settings, without the refund lines (RL8).
// The counts come from the database (event_cancel_preview). `npm test` runs this.

import { listAnd } from "./list-words.ts";
import { day, money } from "./order.ts";

type Count = { people: number; reached: number };
export type CancelPreview = {
  id: string;
  name: string;
  type: string;
  starts_on: string;
  ends_on: string;
  no: "draft" | "started" | "canceled" | null;
  volunteers: Count & { invited: number; no_email: string[] };
  bands: Count;
  families: Count;
  bookings: Count;
  booths: number;
  team: { name: string; role: "host" | "co_host" | "lead" | "coordinator" }[];
};
/** What canceling it opens up, from the refund list. */
export type RefundNext = { target: "package" | "next" | "pass"; says: string; total: number; others: string[] } | null;

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const some = (names: string[]) => (names.length > 3 ? `${names.slice(0, 2).join(", ")}, and ${names.length - 2} others` : listAnd(names));

function teamLine(team: CancelPreview["team"]) {
  if (!team.length) return "";
  if (team.length > 3) return `We tell the ${team.length} other people on your team.`;
  const names = listAnd(team.map((t) => t.name));
  const roles = new Set(team.map((t) => t.role));
  if (roles.size > 1 || roles.has("host")) return `We tell ${names} on your team.`;
  const word = roles.has("co_host") ? "Co-host" : roles.has("lead") ? "Volunteer Lead" : "Coordinator";
  return `We tell your ${word}${team.length === 1 ? "" : "s"}, ${names}.`;
}

export function cancelEventWords(p: CancelPreview, email: boolean, refund: RefundNext) {
  const meeting = p.type !== "conference";
  const groupWord = p.type === "band_contest" ? ["band", "bands"] : ["group", "groups"];
  const said = [
    p.bands.people ? `${n(p.bands.people, groupWord[0], groupWord[1])} registered` : null,
    p.families.people ? `${n(p.families.people, "family", "families")} registered` : null,
    p.bookings.people ? `${n(p.bookings.people, meeting ? "meeting is" : "conference is", meeting ? "meetings are" : "conferences are")} booked` : null,
    p.volunteers.people ? `${n(p.volunteers.people, "volunteer", "volunteers")} signed up` : null,
  ].filter((x): x is string => x !== null);
  const groups = [
    p.bands.reached ? n(p.bands.reached, "director", "directors") : null,
    p.families.reached ? n(p.families.reached, "family", "families") : null,
    p.bookings.reached ? n(p.bookings.reached, "person with a booking", "people with bookings") : null,
    p.volunteers.reached ? n(p.volunteers.reached, "volunteer", "volunteers") : null,
  ].filter((x): x is string => x !== null);
  const reached = p.bands.reached + p.families.reached + p.bookings.reached + p.volunteers.reached;
  const only = groups.length === 1 && p.volunteers.reached > 0;
  const signed = said.length > 1 ? `${said.slice(0, -1).join(", ")}, and ${said.at(-1)}.` : said.length ? `${said[0]}.` : "Nobody has signed up yet.";
  const noEmail = p.volunteers.no_email;
  const unreachedFamilies = p.families.people - p.families.reached;
  const rest = [
    noEmail.length ? `${some(noEmail)} ${noEmail.length === 1 ? "has" : "have"} no email address${email ? `, so let them know yourself` : ""}.` : "",
    unreachedFamilies > 0 ? `${n(unreachedFamilies, "family has", "families have")} no email address${email ? ", so let them know yourself" : ""}.` : "",
    p.booths ? `We don't email your ${n(p.booths, "booth or partner", "booths and partners")}, so let them know yourself.` : "",
    teamLine(p.team),
  ].filter(Boolean);
  const invited = p.volunteers.invited > 0 || p.families.reached > 0 || p.bookings.reached > 0;
  const directors = p.bands.reached > 0;
  const sub = email
    ? directors
      ? `${invited ? "Volunteers' calendar invites come off too. " : ""}Directors who added it to their own calendar need to take it off.`
      : invited
        ? "The calendar invites we sent come off too."
        : ""
    : `${only ? (p.volunteers.people === 1 ? "Let them know yourself." : `Let all ${p.volunteers.people} know yourself.`) : "Let everyone know yourself."}${
        invited ? ` ${only && p.volunteers.invited === p.volunteers.reached && p.volunteers.reached > 1 && p.volunteers.reached < p.volunteers.people ? `Those ${p.volunteers.reached} still get` : directors ? "Volunteers still get" : p.volunteers.reached === 1 && only ? "They still get" : "People we sent a calendar invite still get"} a short calendar email that takes it off their ${only && reached === 1 ? "calendar" : "calendars"}.` : ""
      }`;
  return {
    title: `Cancel ${p.name}?`,
    day: p.starts_on === p.ends_on ? day(p.starts_on) : `${day(p.starts_on)} to ${day(p.ends_on)}`,
    what: "Its page will say it's canceled, sign-up closes, and reminders stop. This can't be undone.",
    signed,
    rest: rest.join(" "),
    check: reached ? { label: only ? (reached === 1 ? `Email ${p.volunteers.people === 1 ? "them" : "the other volunteer"} that it's canceled` : `Email ${noEmail.length ? "the other" : "all"} ${reached} that it's canceled`) : `Email ${listAnd(groups)}`, sub } : null,
    refund: !refund
      ? null
      : refund.others.length
        ? `This doesn't refund you yet. To get ${money(refund.total)} back, cancel ${listAnd(refund.others)} next.`
        : refund.target === "pass"
          ? `This doesn't refund you yet. Next, you can get ${money(refund.total)} back for ${refund.says}.`
          : `This doesn't refund you yet. Next, cancel ${refund.says} to get ${money(refund.total)} back.`,
    go: reached && email ? `Cancel event and email ${reached === 1 ? "1 person" : `${reached} people`}` : "Cancel event",
    stay: `Keep ${p.name}`,
  };
}

/** Right after: who hears from us, and who doesn't. */
export function eventCanceledWords(p: CancelPreview, emailed: boolean) {
  const groups = [
    p.bands.reached ? n(p.bands.reached, "director", "directors") : null,
    p.families.reached ? n(p.families.reached, "family", "families") : null,
    p.bookings.reached ? n(p.bookings.reached, "person with a booking", "people with bookings") : null,
    p.volunteers.reached ? n(p.volunteers.reached, "volunteer", "volunteers") : null,
  ].filter((x): x is string => x !== null);
  const signed = p.bands.people + p.families.people + p.bookings.people + p.volunteers.people > 0;
  const own = emailed ? [...(p.volunteers.no_email.length ? [some(p.volunteers.no_email)] : []), ...(p.families.people > p.families.reached ? ["families with no email address"] : []), ...(p.booths ? ["your booths and partners"] : [])] : [];
  const text = emailed
    ? [groups.length ? `We're emailing ${listAnd(groups)}.` : "", own.length ? `Let ${listAnd(own)} know yourself.` : ""]
    : [signed || p.booths ? "Let the people who signed up know yourself." : ""];
  return { title: `${p.name} is canceled`, text: text.filter(Boolean).join(" ") };
}

export const CANT_CANCEL = {
  draft: "This event was never published, so there's nothing to cancel. You can delete it instead.",
  started: "This event has started, so it can't be canceled.",
  canceled: "This event is canceled already.",
} as const;
