import { hasConferences, hasEnsembles, groupWords } from "./event-types.ts";

/** The kinds of email an event sends its organizers (20261230000000_notification_recipients.sql). */
export type NotifyKind = "bookings" | "band_registered" | "band_withdrew" | "volunteer_digest";

/** The most other addresses an event's notifications can go to (the database checks too). */
export const MAX_EXTRA_EMAILS = 5;

/** Each kind this event sends, with how it reads in Email settings. */
export function notifyKinds(eventType: string | null | undefined): { kind: NotifyKind; label: string; hint: string }[] {
  if (hasConferences(eventType)) {
    return [{ kind: "bookings", label: "Bookings", hint: "Each booking, change, and cancellation, with a calendar invite" }];
  }
  const w = groupWords(eventType);
  return [
    ...(hasEnsembles(eventType)
      ? [
          { kind: "band_registered" as const, label: `${w.One} registrations`, hint: `When a ${w.one} registers` },
          { kind: "band_withdrew" as const, label: `${w.One} withdrawals`, hint: `When a ${w.one} withdraws` },
        ]
      : []),
    { kind: "volunteer_digest", label: "Volunteer sign-ups", hint: "A daily summary of new sign-ups, changes, and cancellations, on days with any" },
  ];
}

/** What a daily volunteer summary can include; each person picks (volunteer_digest_prefs). */
export const DIGEST_PARTS = [
  { key: "new_bookings", label: "New bookings" },
  { key: "changes", label: "Changes (station or time swaps)" },
  { key: "cancellations", label: "Cancellations" },
] as const;
export type DigestPart = (typeof DIGEST_PARTS)[number]["key"];

/**
 * The parts in an event's own words (spec 2026-12-08, 12c): a volunteer event says "New sign-ups" and "Changes (job or
 * time swaps)"; every other kind keeps today's words (owner row 46).
 */
export function digestParts(eventType: string | null | undefined): { key: DigestPart; label: string }[] {
  if (eventType !== "volunteer") return DIGEST_PARTS.map((p) => ({ key: p.key, label: p.label }));
  const vol: Record<DigestPart, string> = { new_bookings: "New sign-ups", changes: "Changes (job or time swaps)", cancellations: "Cancellations" };
  return DIGEST_PARTS.map((p) => ({ key: p.key, label: vol[p.key] }));
}

/** "new sign-ups, changes, and cancellations": what a summary includes, in a line (the event page's row). */
export function digestLine(eventType: string | null | undefined, prefs: Record<DigestPart, boolean>): string {
  const parts = digestParts(eventType)
    .filter((p) => prefs[p.key])
    .map((p) => p.label.replace(/ \(.*\)$/, "").toLowerCase());
  if (parts.length <= 1) return parts.join("");
  return parts.length === 2 ? parts.join(" and ") : `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}
export type DigestPrefs = Record<DigestPart, boolean>;
export const ALL_DIGEST: DigestPrefs = { new_bookings: true, changes: true, cancellations: true };
