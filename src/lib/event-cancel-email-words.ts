// What a canceled event's emails hold besides their saved words (RL3, RL7): the calendar invite each one takes off, and
// what the person had. `npm test` runs it. The rows come from event_cancel_emails (20270323000000_cancel_events.sql).

import { listAnd } from "./list-words.ts";
import { buildIcs, type IcsEvent } from "./ics.ts";
import { itemInviteSummary } from "./item-invite.ts";
import { formatDate, formatTimeRange, utcToZonedDate } from "./time.ts";

export type CancelEmailRow = {
  id: string;
  event_id: string;
  kind: "volunteer" | "director" | "family" | "booking" | "team" | "calendar";
  to_email: string;
  greet_name: string | null;
  details: Detail[];
  invite: CancelInvite | null;
};
type Detail = { who?: string | null; shifts?: { name: string; starts: string; ends: string }[]; items?: string[]; starts?: string; ends?: string; role?: string };
type CancelInvite = { uid: string; sequence: number; title: string | null; items?: string[]; name: string | null } & ({ starts: string; ends: string; day?: undefined } | { day: string; starts?: undefined; ends?: undefined });
export type CanceledEvent = { name: string; timezone: string; starts_on: string; ends_on: string; meeting: boolean; emailed: boolean; note: string | null };

const at = (starts: string, ends: string, tz: string) => `${formatDate(utcToZonedDate(starts, tz), { year: undefined })}, ${formatTimeRange(starts, ends, tz)}`;
/** What the invite is called on their calendar. */
export const inviteTitle = (i: CancelInvite, event: string) => i.title ?? itemInviteSummary((i.items ?? []).map((name) => ({ name })), event);

/** The calendar file that takes the invite off: the same event, a higher number, canceled. */
export function cancelInvite(row: Pick<CancelEmailRow, "invite" | "to_email">, ev: Pick<CanceledEvent, "name" | "timezone">) {
  const i = row.invite;
  if (!i) return null;
  const base = { uid: i.uid, sequence: i.sequence, timezone: ev.timezone, summary: inviteTitle(i, ev.name), attendee: { name: i.name ?? row.to_email, email: row.to_email } };
  const event: IcsEvent = i.day !== undefined ? { ...base, allDay: i.day } : { ...base, start: new Date(i.starts), end: new Date(i.ends) };
  return { method: "CANCEL" as const, content: buildIcs("CANCEL", event) };
}

/** The fields its saved words can use. */
export function cancelVars(row: CancelEmailRow, ev: CanceledEvent, organizer: string): Record<string, string> {
  const many = row.details.length > 1;
  return {
    first_name: row.greet_name ?? "there",
    event_name: ev.name,
    event_when: ev.starts_on === ev.ends_on ? formatDate(ev.starts_on) : `${formatDate(ev.starts_on)} – ${formatDate(ev.ends_on)}`,
    organizer,
    groups: row.kind === "director" ? listAnd(row.details.map((d) => d.who ?? "").filter(Boolean)) : "",
    your_meetings: `${ev.meeting ? "meeting" : "conference"}${many ? "s are" : " is"}`,
    invite: row.invite ? inviteTitle(row.invite, ev.name) : "",
  };
}

/** What they had, as the email lists it. Named when one email covers several people. */
export function cancelRows(row: CancelEmailRow, tz: string): { title: string; detail: string; plain?: boolean }[] {
  const several = row.details.length > 1;
  if (row.kind === "volunteer")
    return row.details.flatMap((d) => [
      ...(d.shifts ?? []).map((s) => ({ title: several && d.who ? `${d.who}: ${s.name}` : s.name, detail: at(s.starts, s.ends, tz) })),
      ...(d.items?.length ? [{ title: several && d.who ? `${d.who} was bringing` : "You were bringing", detail: listAnd(d.items) }] : []),
    ]);
  if (row.kind === "booking") return row.details.flatMap((d) => (d.starts && d.ends ? [{ title: d.who?.trim() || "Your time", detail: at(d.starts, d.ends, tz) }] : []));
  return [];
}

/** The lines after its saved words. */
export function cancelLines(row: CancelEmailRow, ev: CanceledEvent, reply: string | null): string[] {
  const worded = row.kind !== "calendar";
  return [
    ...(worded && ev.note ? [`A note from the organizer: ${ev.note}`] : []),
    ...(row.kind === "team" ? [ev.emailed ? "We emailed the people who signed up." : "The people who signed up weren't emailed about it, so you may need to let them know."] : []),
    ...(worded && row.invite ? ["If you added our calendar invite, it will be removed from your calendar (in Gmail, you may need to open this email first)."] : []),
    ...(worded && row.kind === "volunteer" && row.details.reduce((n, d) => n + (d.shifts?.length ?? 0) + (d.items?.length ? 1 : 0), 0) > 1 && row.invite ? ["Your other calendar invites come off in their own short emails."] : []),
    ...(reply ? [`Questions? Reply to this email to reach ${reply}.`] : []),
  ];
}
