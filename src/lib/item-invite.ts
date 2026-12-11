import { sequenceNow, type IcsEvent } from "./ics.ts";

// The calendar invite for what someone is bringing (owner II1, docs/design-decisions/2026-12-10-item-invite.md): one
// all-day invite on the event's first day, covering everything they signed up to bring. Its UID is stable per person
// and event, so a later email updates it (REQUEST, higher SEQUENCE) or removes it (CANCEL once nothing is left).

/** One thing they're bringing, as the confirmation email lists it. */
export type ItemInviteLine = {
  name: string;
  /** The list (station) it's on. */
  station: string;
  /** Their own note. */
  note: string | null;
  /** The organizer's note on the item. */
  hostNote?: string | null;
  /** Where to drop it off (the list's place). */
  dropOff?: string | null;
};

export type ItemInvite = {
  volunteerId: string;
  eventId: string;
  eventName: string;
  timezone: string;
  /** The event's first day (events.starts_on). */
  day: string;
  venueName: string | null;
  venueAddress: string | null;
  volunteerName: string;
  volunteerEmail: string;
  /** Their private /pass link, the same one the email's button uses. */
  manageUrl: string;
  items: ItemInviteLine[];
};

export const itemInviteUid = (volunteerId: string, eventId: string) => `items-${volunteerId}-${eventId}@fieldcommandevents.com`;

/** Names said once each, in the order picked. */
const names = (items: Pick<ItemInviteLine, "name">[]) => [...new Set(items.map((i) => i.name.trim()).filter(Boolean))];

/**
 * "Bring: 5 lbs Clementines (Winter Carnival)", "Bring: Brownies, Clementines (Winter Carnival)". Kept short for a
 * calendar's day view: three or more say "Brownies, Clementines, and 2 more", and long names fall back to "3 items".
 */
export function itemInviteSummary(items: Pick<ItemInviteLine, "name">[], eventName: string) {
  const all = names(items);
  let what = all.length <= 2 ? all.join(", ") : `${all.slice(0, 2).join(", ")}, and ${all.length - 2} more`;
  if (!all.length) what = "Your items";
  else if (what.length > 60) what = all.length === 1 ? `${all[0].slice(0, 57)}…` : `${all.length} items`;
  return `Bring: ${what} (${eventName})`;
}

/** Each item with its list, drop-off place, and both notes, then the link to change or cancel. */
export function itemInviteDescription(invite: Pick<ItemInvite, "items" | "manageUrl">) {
  const blocks = invite.items.map((it) =>
    [
      `Bringing: ${it.name}${it.station ? ` (${it.station})` : ""}`,
      it.dropOff?.trim() ? `Drop-off: ${it.dropOff.trim()}` : null,
      it.note?.trim() ? `Your note: ${it.note.trim()}` : null,
      it.hostNote?.trim() ? `From the organizer: ${it.hostNote.trim()}` : null,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  return [...blocks, `Change or cancel: ${invite.manageUrl}`].join("\n\n");
}

/** The all-day calendar event. `sequence` defaults to now (sequenceNow), so each send goes up. */
export function toItemIcsEvent(invite: ItemInvite, sequence = sequenceNow()): IcsEvent {
  const summary = itemInviteSummary(invite.items, invite.eventName);
  return {
    uid: itemInviteUid(invite.volunteerId, invite.eventId),
    timezone: invite.timezone,
    sequence,
    allDay: invite.day,
    summary,
    location: [invite.venueName, invite.venueAddress].filter(Boolean).join(", "),
    description: itemInviteDescription(invite),
    url: invite.manageUrl,
    attendee: invite.volunteerEmail ? { name: invite.volunteerName, email: invite.volunteerEmail } : undefined,
    alarm: summary,
  };
}
