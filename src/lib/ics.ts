import { brand } from "./brand.ts";
import { zonedStamp } from "./time.ts";

// iCalendar (RFC 5545) files for volunteer shifts, and the all-day invite for what someone is bringing (owner II1). Email apps recognize these
// as calendar events: Gmail, Apple Mail and Outlook show "Add to calendar".
//
// METHOD:REQUEST makes it an invitation, so later emails with the same UID and
// a higher SEQUENCE update the event in the volunteer's calendar, and
// METHOD:CANCEL removes it. METHOD:PUBLISH is a plain "add this" download.

/** When it happens: a start and end time, or a whole day (YYYY-MM-DD, the event's own date, no time zone). */
export type IcsTiming = { start: Date; end: Date; allDay?: undefined } | { allDay: string; start?: undefined; end?: undefined };

export type IcsEvent = IcsTiming & {
  uid: string;
  /** The event's IANA time zone, e.g. America/Chicago. Times are written in it. */
  timezone: string;
  sequence: number;
  summary: string;
  location?: string;
  description?: string;
  url?: string;
  attendee?: { name: string; email: string };
  /** Reminder text shown an hour before (an all-day event: at 6 PM the evening before). False for no reminder. */
  alarm?: string | false;
  /** How many minutes before a timed event the reminder shows. An hour, unless this says otherwise. */
  alarmMinutes?: number;
};

/**
 * A SEQUENCE that only goes up, with nothing stored: seconds since 2026-12-01 UTC. Each later email about the same
 * invite carries a higher number, so calendars apply it (fits a 32-bit number until 2094).
 */
export function sequenceNow(now = Date.now()) {
  return Math.max(0, Math.floor((now - Date.UTC(2026, 11, 1)) / 1000));
}

/** "2027-01-10" → "20270110"; with `plusDays`, that many days later (an all-day event ends the next day). */
export function dateStamp(day: string, plusDays = 0) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + plusDays);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

export type IcsMethod = "REQUEST" | "CANCEL" | "PUBLISH";

const ORGANIZER_EMAIL = "no-reply@fieldcommandevents.com";

// Time zone definitions embedded in each file, so every calendar app reads
// "7:00 AM Central" exactly as the host set it, whatever the phone's own
// setting. US daylight saving rules (since 2007): 2nd Sunday of March to
// 1st Sunday of November.
const US_ZONES: Record<string, { std: [string, string]; dst?: [string, string] }> = {
  "America/New_York": { std: ["-0500", "EST"], dst: ["-0400", "EDT"] },
  "America/Chicago": { std: ["-0600", "CST"], dst: ["-0500", "CDT"] },
  "America/Denver": { std: ["-0700", "MST"], dst: ["-0600", "MDT"] },
  "America/Phoenix": { std: ["-0700", "MST"] },
  "America/Los_Angeles": { std: ["-0800", "PST"], dst: ["-0700", "PDT"] },
  "America/Anchorage": { std: ["-0900", "AKST"], dst: ["-0800", "AKDT"] },
  "Pacific/Honolulu": { std: ["-1000", "HST"] },
};

function vtimezone(tz: string) {
  const z = US_ZONES[tz];
  if (!z) return [];
  const [stdOffset, stdName] = z.std;
  if (!z.dst) {
    return [
      "BEGIN:VTIMEZONE",
      `TZID:${tz}`,
      "BEGIN:STANDARD",
      `TZOFFSETFROM:${stdOffset}`,
      `TZOFFSETTO:${stdOffset}`,
      `TZNAME:${stdName}`,
      "DTSTART:19700101T000000",
      "END:STANDARD",
      "END:VTIMEZONE",
    ];
  }
  const [dstOffset, dstName] = z.dst;
  return [
    "BEGIN:VTIMEZONE",
    `TZID:${tz}`,
    "BEGIN:DAYLIGHT",
    `TZOFFSETFROM:${stdOffset}`,
    `TZOFFSETTO:${dstOffset}`,
    `TZNAME:${dstName}`,
    "DTSTART:19700308T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
    "END:DAYLIGHT",
    "BEGIN:STANDARD",
    `TZOFFSETFROM:${dstOffset}`,
    `TZOFFSETTO:${stdOffset}`,
    `TZNAME:${stdName}`,
    "DTSTART:19701101T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];
}

function stamp(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function escapeText(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
}

/** Parameter values (like CN=) are quoted, not backslash-escaped. */
function param(s: string) {
  return `"${s.replace(/"/g, "'").replace(/[\r\n]/g, " ")}"`;
}

/** Lines longer than 75 bytes must be folded (continued with a leading space). */
function fold(line: string) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const len = new TextEncoder().encode(ch).length;
    if (size + len > (out.length ? 74 : 75)) {
      out.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += len;
  }
  out.push(current);
  return out.join("\r\n ");
}

function when(event: IcsEvent) {
  // A whole day: the date itself (DTEND is the next day, not included), the same day wherever the phone is.
  if (event.allDay !== undefined) return [`DTSTART;VALUE=DATE:${dateStamp(event.allDay)}`, `DTEND;VALUE=DATE:${dateStamp(event.allDay, 1)}`];
  return US_ZONES[event.timezone]
    ? [
        `DTSTART;TZID=${event.timezone}:${zonedStamp(event.start, event.timezone)}`,
        `DTEND;TZID=${event.timezone}:${zonedStamp(event.end, event.timezone)}`,
      ]
    : [`DTSTART:${stamp(event.start)}`, `DTEND:${stamp(event.end)}`];
}

/** One calendar file: one event, or several in the same time zone (only for PUBLISH: an invitation holds one). */
export function buildIcs(method: IcsMethod, event: IcsEvent | [IcsEvent, ...IcsEvent[]], organizerName = brand.name) {
  const events = Array.isArray(event) ? event : [event];
  const { timezone } = events[0];
  const lines = [
    "BEGIN:VCALENDAR",
    "PRODID:-//FieldCommand//Volunteer Shifts//EN",
    "VERSION:2.0",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    `X-WR-TIMEZONE:${timezone}`,
    ...(events.every((e) => e.allDay !== undefined) ? [] : vtimezone(timezone)),
    ...events.flatMap((e) => vevent(method, e, organizerName)),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

function vevent(method: IcsMethod, event: IcsEvent, organizerName: string) {
  const allDay = event.allDay !== undefined;
  return [
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `SEQUENCE:${event.sequence}`,
    `DTSTAMP:${stamp(new Date())}`,
    ...when(event),
    `SUMMARY:${escapeText(event.summary)}`,
    ...(event.location ? [`LOCATION:${escapeText(event.location)}`] : []),
    ...(event.description ? [`DESCRIPTION:${escapeText(event.description)}`] : []),
    ...(event.url ? [`URL:${event.url}`] : []),
    `STATUS:${method === "CANCEL" ? "CANCELLED" : "CONFIRMED"}`,
    // A reminder for the whole day doesn't mark them busy all day.
    `TRANSP:${allDay ? "TRANSPARENT" : "OPAQUE"}`,
    ...(method === "PUBLISH"
      ? []
      : [
          `ORGANIZER;CN=${param(organizerName)}:mailto:${ORGANIZER_EMAIL}`,
          ...(event.attendee
            ? [
                // Already accepted and no reply wanted, so apps don't nag for an RSVP.
                `ATTENDEE;CN=${param(event.attendee.name)};ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:${event.attendee.email}`,
              ]
            : []),
        ]),
    ...(method === "CANCEL" || event.alarm === false
      ? []
      : ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(event.alarm ?? "Volunteer shift")}`, `TRIGGER:${allDay ? "-PT6H" : event.alarmMinutes ? `-PT${event.alarmMinutes}M` : "-PT1H"}`, "END:VALARM"]),
    "END:VEVENT",
  ];
}

/**
 * The invite with replies going to `email` instead of our no-reply address.
 * Calendar apps show Yes / No buttons whatever RSVP says, and those answers go
 * to the ORGANIZER: to no-reply they bounce back as an error.
 */
export function withOrganizerEmail(content: string, email: string) {
  if (!/^[^\s@:;,]+@[^\s@:;,]+\.[^\s@:;,]+$/.test(email)) return content;
  const lines = content.replace(/\r\n[ \t]/g, "").split("\r\n");
  return lines.map((l) => (l.startsWith("ORGANIZER") ? fold(l.replace(/mailto:.*$/, `mailto:${email}`)) : fold(l))).join("\r\n");
}

/** "Add to Google Calendar" link for one event, pinned to the event's time zone (a whole day: its date, YYYYMMDD/YYYYMMDD). */
export function googleCalendarUrl(event: IcsTiming & Pick<IcsEvent, "summary" | "location" | "description" | "timezone">) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.summary,
    ...(event.allDay !== undefined
      ? { dates: `${dateStamp(event.allDay)}/${dateStamp(event.allDay, 1)}` }
      : { dates: `${zonedStamp(event.start, event.timezone)}/${zonedStamp(event.end, event.timezone)}`, ctz: event.timezone }),
    ...(event.location ? { location: event.location } : {}),
    ...(event.description ? { details: event.description } : {}),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}
