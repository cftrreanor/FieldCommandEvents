import type { TrustFooter } from "@/lib/email";
import { infoLink, organizerOr, volunteerTrust } from "@/lib/trust-emails";
import "server-only";
import { brand } from "@/lib/brand";
import { emailLayout, pause, sendEmail, withLinks, type CalendarInvite } from "@/lib/email";
import { buildIcs, googleCalendarUrl, type IcsEvent } from "@/lib/ics";
import { toItemIcsEvent, type ItemInvite, type ItemInviteLine } from "@/lib/item-invite";
import { firstNames } from "@/lib/group-signup";
import { words } from "@/lib/kind-words";
import { formatPhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/server";
import { customWords, loadSystemEmail, partWords } from "@/lib/system-email-overrides";
import { CAL_ONE, GROUP_NOTE_EMAILED, groupNoteNotEmailed, ITEMS_CALENDAR_TIP } from "@/lib/system-emails";
import { formatDate, formatTime, formatTimeRange, utcToZonedDate, zoneName } from "@/lib/time";

/** One signup, with everything needed for its email and calendar invite. */
export type CalendarEntry = {
  assignment_id: string;
  manage_token: string;
  access_token: string;
  calendar_sequence: number;
  volunteer_name: string;
  volunteer_email: string;
  event_name: string;
  timezone: string;
  venue_name: string | null;
  venue_address: string;
  station_name: string;
  station_location: string | null;
  instructions: string | null;
  shift_title: string;
  shift_description: string | null;
  starts_at: string;
  ends_at: string;
  lead_name: string | null;
  lead_phone: string | null;
  /** Missing before the 20261212000000 database update. */
  event_id?: string;
  /** The event's kind, for "Coordinator:" or "Lead:" (BC3). Missing before the 20270226000000 database update. */
  event_type?: string | null;
};

/**
 * Load signups for emailing. With bump, they're marked as a new calendar version first. With everyone, people with no
 * email of their own are included too (their volunteer_email is empty).
 */
export async function loadCalendarEntries(assignmentIds: string[], bump = false, everyone = false): Promise<CalendarEntry[]> {
  if (assignmentIds.length === 0) return [];
  const { data, error } = await createAdminClient().rpc("calendar_entries", {
    p_assignment_ids: assignmentIds,
    p_bump: bump,
  });
  if (error) {
    console.error("calendar_entries failed", error);
    return [];
  }
  // Walk-ups added at the desk have no email, so there's nothing to send them.
  return ((data ?? []) as CalendarEntry[]).filter((e) => everyone || e.volunteer_email);
}

export const manageUrl = (origin: string, e: { access_token: string }) => `${origin}/pass/${e.access_token}`;
export const icsDownloadUrl = (origin: string, manageToken: string) => `${origin}/cal/${manageToken}`;

export function toIcsEvent(e: CalendarEntry, origin: string): IcsEvent {
  const lead = e.lead_name ? `${words(e.event_type).leadLabel} ${e.lead_name}${e.lead_phone ? `, ${formatPhone(e.lead_phone)}` : ""}` : null;
  return {
    uid: `${e.assignment_id}@fieldcommandevents.com`,
    timezone: e.timezone,
    sequence: e.calendar_sequence,
    start: new Date(e.starts_at),
    end: new Date(e.ends_at),
    summary: `Volunteer: ${e.station_name} (${e.event_name})`,
    location: [e.venue_name, e.venue_address].filter(Boolean).join(", "),
    description: [
      jobAndShift(e.station_name, e.shift_title),
      `When: ${formatDate(utcToZonedDate(e.starts_at, e.timezone))}, ${formatTimeRange(e.starts_at, e.ends_at, e.timezone)} (${zoneName(e.timezone)})`,
      e.station_location ? `Report to: ${e.station_location}` : null,
      e.shift_description,
      e.instructions,
      lead,
      `Manage or cancel: ${manageUrl(origin, e)}`,
    ]
      .filter(Boolean)
      .join("\n"),
    url: manageUrl(origin, e),
    attendee: { name: e.volunteer_name, email: e.volunteer_email },
  };
}

function invite(method: "REQUEST" | "CANCEL", e: CalendarEntry, origin: string): CalendarInvite {
  return { method, content: buildIcs(method, toIcsEvent(e, origin)) };
}

/** "Cashier", or "Ticket booth: Early shift": the job and the shift's own name, said once when they're the same. */
export const jobAndShift = (station: string, title: string | null | undefined) =>
  !title?.trim() || title.trim().toLowerCase() === station.trim().toLowerCase() ? station : `${station}: ${title}`;

// The per-shift invite emails' note: the same words as the Signed up email's built-in one-shift note.
const CALENDAR_TIP = CAL_ONE;

function shiftRow(e: CalendarEntry, tz: string, origin: string, multiDay: boolean) {
  return {
    title: jobAndShift(e.station_name, e.shift_title),
    // One block in one order, as the sign-up page and My sign-ups (12e): when, Where, Report to, what they do, Coordinator.
    detail: [
      `${multiDay ? formatDate(utcToZonedDate(e.starts_at, tz), { year: undefined }) : formatDate(utcToZonedDate(e.starts_at, tz))} · ${formatTimeRange(e.starts_at, e.ends_at, tz)}`,
      e.venue_name || e.venue_address ? `Where: ${[e.venue_name, e.venue_address].filter(Boolean).join(", ")}` : null,
      e.station_location ? `Report to: ${e.station_location}` : null,
      [e.shift_description, e.instructions].filter(Boolean).join(" ") || null,
      e.lead_name ? `${words(e.event_type).leadLabel} ${e.lead_name}` : null,
    ]
      .filter(Boolean)
      .join("\n"),
    // Copies, for other calendars: they don't update, so they say so plainly (built check).
    linksLabel: "Add to another calendar (it won't change if the shift does):",
    links: [
      { label: "Google", url: googleCalendarUrl(toIcsEvent(e, origin)) },
      { label: "Apple or Outlook", url: icsDownloadUrl(origin, e.manage_token) },
    ],
  };
}

/**
 * Something they signed up to bring: its list, the organizer's note (links tappable in the HTML mail), and where to drop
 * it off (the list's place, More options 12e). Everything they're bringing shares one all-day calendar invite on the
 * event's first day (owner II1, src/lib/item-invite.ts).
 */
export type ItemLine = ItemInviteLine;

const itemRow = (it: ItemLine) => ({
  title: `Bringing: ${it.name}`,
  detail: [it.station, it.dropOff ? `Drop-off: ${it.dropOff}` : null, it.note].filter(Boolean).join(" · "),
  // The organizer's note can hold a link (owner row 12); the volunteer's own note never becomes one.
  hostNote: it.hostNote ?? null,
});

/** Their items, with the calendar copies ("Add to another calendar") once, under the last one, as a shift row has them. */
function itemRows(items: ItemLine[], inv: LoadedItemInvite | null, origin: string) {
  return items.map((it, i) => ({
    ...itemRow(it),
    ...(inv && inv.items.length && i === items.length - 1
      ? {
          linksLabel: "Add to another calendar (it won't change if what you're bringing does):",
          links: [
            { label: "Google", url: googleCalendarUrl(toItemIcsEvent(inv)) },
            ...(inv.manageToken ? [{ label: "Apple or Outlook", url: icsDownloadUrl(origin, inv.manageToken) }] : []),
          ],
        }
      : {}),
  }));
}

/** Everything someone is bringing to an event, for their invite, and one of their item tokens for the .ics download. */
export type LoadedItemInvite = ItemInvite & { manageToken: string | null; eventType: string | null };

/**
 * Everything this person is bringing, for their one all-day invite (owner II1). Null when the person or their event is
 * gone. `items` is empty once they've canceled everything (the invite is then canceled). With everyone, a record with
 * no email of its own comes back too (for the .ics download).
 */
export async function loadItemInvite(volunteerId: string, origin: string, everyone = false): Promise<LoadedItemInvite | null> {
  const admin = createAdminClient();
  const [{ data: v, error: vError }, { data: rows, error }] = await Promise.all([
    // Every column: contact_email arrives with the 20270212000000 update.
    admin.from("volunteers").select("*, events(id, name, timezone, starts_on, venue_name, venue_address, event_type)").eq("id", volunteerId).maybeSingle(),
    admin
      .from("item_signups")
      .select("note, manage_token, created_at, station_items(name, host_note, stations(name, location))")
      .eq("volunteer_id", volunteerId)
      .order("created_at"),
  ]);
  if (vError || error) {
    console.error("Loading an item invite failed", vError ?? error);
    return null;
  }
  const person = v as {
    id: string;
    full_name: string;
    email: string | null;
    contact_email?: string | null;
    access_token: string;
    events: { id: string; name: string; timezone: string; starts_on: string; venue_name: string | null; venue_address: string | null; event_type: string | null } | null;
  } | null;
  const ev = person?.events;
  if (!person || !ev) return null;
  // A teen's own record with a parent's email is reached at that address.
  const email = person.email ?? person.contact_email ?? "";
  if (!email && !everyone) return null;
  const brought = (rows ?? []) as unknown as {
    note: string | null;
    manage_token: string;
    station_items: { name: string; host_note?: string | null; stations: { name: string; location?: string | null } | null } | null;
  }[];
  return {
    volunteerId: person.id,
    eventId: ev.id,
    eventName: ev.name,
    timezone: ev.timezone,
    day: ev.starts_on,
    venueName: ev.venue_name,
    venueAddress: ev.venue_address,
    volunteerName: person.full_name,
    volunteerEmail: email,
    manageUrl: manageUrl(origin, person),
    eventType: ev.event_type,
    manageToken: brought[0]?.manage_token ?? null,
    items: brought.map((b) => ({
      name: b.station_items?.name ?? "An item",
      station: b.station_items?.stations?.name ?? "",
      note: b.note,
      hostNote: b.station_items?.host_note ?? null,
      // As the confirmation email: a volunteer event's lists carry their drop-off place (12e).
      dropOff: ev.event_type === "volunteer" ? b.station_items?.stations?.location?.trim() || null : null,
    })),
  };
}

/**
 * The invite for everything they're bringing: REQUEST while anything is left (a later one replaces it), CANCEL when
 * nothing is (`gone`: what was canceled, for the canceled event's title). The SEQUENCE is the time it's sent.
 */
export function itemInvite(inv: LoadedItemInvite, gone: string[] = []): CalendarInvite {
  if (inv.items.length) return { method: "REQUEST", content: buildIcs("REQUEST", toItemIcsEvent(inv)) };
  const shown = { ...inv, items: gone.map((name) => ({ name, station: "", note: null })) };
  return { method: "CANCEL", content: buildIcs("CANCEL", toItemIcsEvent(shown)) };
}

/** "Saturday, January 10" */
const longDay = (day: string) => formatDate(day, { weekday: "long", month: "long", year: undefined });

// The calendar notes and other sentences an admin can reword live in src/lib/system-emails.ts (owner EE1). The items
// note says only what's true (light check, Content 1): it updates when they add or cancel an item, the organizer takes
// them off one or hides or changes a list (with its email), or the organizer changes the event's day or place.

/**
 * Someone the booker signed up, with their shifts ("Concessions: 6:00 PM – 8:00 PM CDT"). `emailed`: they gave an email
 * and get their own confirmation; without one, the booker gets their reminder and can change or cancel their shifts,
 * so each shift is listed in full (`entries`: date, time, where to report, and calendar links), like the booker's own.
 */
export type GroupLine = { name: string; shifts: string[]; emailed: boolean; entries?: CalendarEntry[] };

/** Who gets what, for everyone the booker added. */
const groupNotes = (group: GroupLine[]) => [
  ...(group.some((g) => g.emailed) ? [GROUP_NOTE_EMAILED] : []),
  ...(group.some((g) => !g.emailed) ? [groupNoteNotEmailed(group.some((g) => g.emailed))] : []),
];
/** "1 other person" or "2 other people". */
const otherPeople = (group: GroupLine[]) => (group.length === 1 ? "1 other person" : `${group.length} other people`);
/** "You also signed up 2 other people." (`lead`: the email's own words for it, "" to leave it out), then who gets what. */
const groupParagraph = (group: GroupLine[], lead: string) => (group.length ? [...(lead ? [lead] : []), ...groupNotes(group)] : []);

/** Each shift of someone with no email of their own, in full ("Riley E.: Setup crew"), with calendar links. */
const theirShiftRow = (name: string, e: CalendarEntry, tz: string, origin: string, multiDay: boolean) => ({
  ...shiftRow(e, tz, origin, multiDay),
  title: `${name} · ${jobAndShift(e.station_name, e.shift_title)}`,
  linksLabel: "Add to calendar:",
});
const groupRows = (group: GroupLine[], tz: string, origin: string, multiDay: boolean) =>
  group.flatMap((g) =>
    !g.emailed && g.entries?.length
      ? g.entries.map((e) => theirShiftRow(g.name, e, tz, origin, multiDay))
      : [{ title: g.name, detail: g.shifts.join("; ") }],
  );

/** Who signed up, for a confirmation with only items (no shifts to read it from). */
export type SignupPerson = {
  name: string;
  email: string;
  accessToken: string;
  eventId: string;
  eventName: string;
  venueName: string | null;
  /** Their record, for the calendar invite covering everything they're bringing (owner II1). */
  volunteerId?: string;
  /** Signed up on a sign-up kiosk (issue 491): the email says it was a shared device, and is the only way back. */
  sharedDevice?: boolean;
};

/** A reminder's "How we handle your info" link, with the event attached. Nothing when the event can't be read. */
async function signupInfo(eventId: string | undefined, origin: string) {
  if (!eventId) return undefined;
  const { data } = await createAdminClient().from("events").select("slug").eq("id", eventId).maybeSingle();
  return data?.slug ? infoLink(origin, data.slug, "signup") : undefined;
}

/**
 * A confirmation's trust lines (trust signals, 2026-12-17): the group, the event's last day, and whether this person
 * signed up while the account kept history (volunteers.history_ok, what the page told them). `firstDay`: their first
 * shift's day, or the event's first day. Nothing when the event can't be read.
 */
async function volunteerFine(eventId: string, email: string, origin: string, firstDay: string | null, items = false): Promise<TrustFooter | undefined> {
  const admin = createAdminClient();
  const [{ data: event }, { data: kept }] = await Promise.all([
    admin.from("events").select("slug, starts_on, ends_on, organizations(name)").eq("id", eventId).maybeSingle(),
    admin.from("volunteers").select("history_ok").eq("event_id", eventId).ilike("email", email.replace(/[%_\\]/g, "\\$&")).limit(1),
  ]);
  if (!event) return undefined;
  const group = (event.organizations as { name?: string | null } | null)?.name;
  return volunteerTrust({
    origin,
    slug: event.slug,
    organizer: organizerOr(group, "The organizer"),
    firstDay: firstDay ?? event.starts_on,
    lastDay: event.ends_on,
    keepsHistory: !items && Boolean((kept?.[0] as { history_ok?: boolean } | undefined)?.history_ok),
    items,
  });
}

/**
 * The confirmation when someone signed up only to bring things, or only signed up other people this time (a parent
 * signing up just their child: "You signed up Maya for Fall Fair"), with each child's day, time, where to report, and
 * calendar links.
 */
async function sendItemsConfirmation(items: ItemLine[], person: SignupPerson, origin: string, group: GroupLine[] = [], tz: string, multiDay: boolean) {
  const inv = items.length && person.volunteerId ? await loadItemInvite(person.volunteerId, origin) : null;
  const first = person.name.split(" ")[0];
  const saved = items.length ? await loadSystemEmail("volunteer_items_signup") : null;
  const vars = { first_name: first, event_name: person.eventName, to_venue: person.venueName ? `to ${person.venueName}` : "", other_people: otherPeople(group) };
  const custom = items.length ? customWords("volunteer_items_signup", saved, vars) : null;
  const part = (k: string) => partWords("volunteer_items_signup", saved, k, vars);
  const firstDay = inv?.day ?? group.flatMap((g) => g.entries ?? []).map((e) => utcToZonedDate(e.starts_at, tz)).sort()[0] ?? null;
  const trust = await volunteerFine(person.eventId, person.email, origin, firstDay, items.length > 0 && !group.length);
  const email = composeItemsConfirmation(items, person, origin, group, tz, multiDay, inv, custom, {
    group: part("group"),
    calendar: part("calendar"),
    footer: part("footer"),
    shared: person.sharedDevice ? part("shared_device") : "",
  }, trust);
  return sendEmail({ to: person.email, eventId: person.eventId, fromGroup: true, ...email });
}

/**
 * The words of the items-only confirmation, with its all-day invite (`inv`: everything they're bringing, so a second
 * sign-up's invite still lists the first one's items). Exported for the sample render.
 */
export function composeItemsConfirmation(
  items: ItemLine[],
  person: SignupPerson,
  origin: string,
  group: GroupLine[],
  tz: string,
  multiDay: boolean,
  inv: LoadedItemInvite | null,
  /** An admin's saved wording (volunteer_items_signup), for someone bringing things. */
  custom: ReturnType<typeof customWords> = null,
  /** Its sentences added when they apply, and its footer (src/lib/system-emails.ts); the built-in words when left out. */
  parts: { group: string; calendar: string; footer: string; shared?: string } = {
    group: group.length ? `You also signed up ${otherPeople(group)}.` : "",
    calendar: ITEMS_CALENDAR_TIP,
    footer: `You're receiving this because you signed up to bring an item through ${brand.name}.`,
  },
  /** The trust lines (src/lib/trust-emails.ts), above the footer. */
  trust?: TrustFooter,
) {
  const withInvite = Boolean(inv?.items.length) && items.length > 0;
  const first = person.name.split(" ")[0];
  const onlyOthers = items.length === 0;
  const who = firstNames(group.map((g) => g.name));
  const link = manageUrl(origin, { access_token: person.accessToken });
  // "for Sunday, December 20, at Maple Street Park Pavilion": the day when every shift is on one day.
  const theirEntries = group.flatMap((g) => g.entries ?? []);
  const days = [...new Set(theirEntries.map((e) => utcToZonedDate(e.starts_at, tz)))];
  const day = days.length === 1 ? formatDate(days[0], { weekday: "long", month: "long", year: undefined }) : null;
  // The venue's name, or its address when it has no name of its own.
  const venue = person.venueName || theirEntries[0]?.venue_address || null;
  const where = day ? ` for ${day}${venue ? `, at ${venue}` : ""}` : venue ? ` to help at ${venue}` : "";
  const { html, text } = emailLayout({
    heading: onlyOthers ? `You signed up ${who} for ${person.eventName}` : custom?.heading || `You're signed up for ${person.eventName}`,
    paragraphs: onlyOthers
      ? [`Thanks, ${first}. Here's who you signed up${where}.`, ...groupNotes(group), ...(parts.shared ? [parts.shared] : [])]
      : custom
        ? [
            ...custom.paragraphs,
            ...groupParagraph(group, parts.group),
            ...(withInvite && parts.calendar ? [parts.calendar] : []),
            ...(parts.shared ? [parts.shared] : []),
          ]
        : [
            `Thanks, ${first}. Here's what you're bringing${person.venueName ? ` to ${person.venueName}` : ""}.`,
            ...groupParagraph(group, parts.group),
            "We'll send a reminder the day before.",
            ...(withInvite && parts.calendar ? [parts.calendar] : []),
            ...(parts.shared ? [parts.shared] : []),
          ],
    rows: [...itemRows(items, withInvite ? inv : null, origin), ...groupRows(group, tz, origin, multiDay)],
    trust,
    // With only people who have their own email, this link holds nothing of theirs: no button.
    ...(onlyOthers && group.every((g) => g.emailed)
      ? {}
      : { button: { label: onlyOthers ? "Change or cancel their shifts" : custom?.button || "View or cancel my sign-ups", url: link } }),
    footer: onlyOthers
      ? `You're receiving this because you signed up ${who} to volunteer through ${brand.name}. This link is just for you; anyone you forward it to can change and cancel these shifts.`
      : // Someone who only picked items (spec 2026-12-07, screen 12): they didn't sign up to volunteer for a shift.
        `${parts.footer} Keep this link private. Anyone who has it can change your sign-ups.`.trim(),
  });
  return {
    subject: onlyOthers ? `You signed up ${who}: ${person.eventName}` : custom?.subject || `You're signed up: ${person.eventName}`,
    html,
    text,
    ...(withInvite && inv ? { invite: itemInvite(inv) } : {}),
  };
}

/** The day before: what someone signed up to bring. */
export async function sendItemsReminder(items: ItemLine[], person: SignupPerson, origin: string) {
  const saved = await loadSystemEmail("volunteer_items_reminder");
  const vars = { first_name: person.name.split(" ")[0], event_name: person.eventName, to_venue: person.venueName ? `to ${person.venueName}` : "" };
  const custom = customWords("volunteer_items_reminder", saved, vars);
  const { html, text } = emailLayout({
    heading: custom?.heading || `See you tomorrow at ${person.eventName}`,
    paragraphs: custom?.paragraphs ?? [
      `Hi ${person.name.split(" ")[0]}, a reminder of what you're bringing tomorrow${person.venueName ? ` to ${person.venueName}` : ""}.`,
      "Can't bring it anymore? Please cancel below so someone else can sign up.",
    ],
    rows: items.map(itemRow),
    button: { label: custom?.button || "View or cancel my sign-ups", url: manageUrl(origin, { access_token: person.accessToken }) },
    footer: partWords("volunteer_items_reminder", saved, "footer", vars),
    info: await signupInfo(person.eventId, origin),
  });
  return sendEmail({ to: person.email, eventId: person.eventId, subject: custom?.subject || `Tomorrow: what you're bringing to ${person.eventName}`, html, text });
}

/**
 * The signup confirmation. Each email can carry one calendar invite, so a
 * single shift rides in the confirmation itself; with several shifts, the
 * confirmation lists them and each shift gets its own short invite email.
 */
export async function sendSignupConfirmation(
  entries: CalendarEntry[],
  tz: string,
  origin: string,
  multiDay: boolean,
  /** Other people signed up on the same shifts. */
  others: string[] = [],
  /** Things they signed up to bring, listed with the shifts. */
  items: ItemLine[] = [],
  /** Who signed up, for a confirmation with only items. */
  person?: SignupPerson,
  /** Everyone else they signed up, each on their own shifts. */
  group: GroupLine[] = [],
) {
  if (entries.length === 0) return (items.length || group.length) && person ? sendItemsConfirmation(items, person, origin, group, tz, multiDay) : false;
  const first = entries[0];
  const single = entries.length === 1;
  // What they're bringing has its own all-day invite. An email carries one invite, so it comes in its own short email
  // after the confirmation, as each shift does when there are several.
  const inv = items.length && person?.volunteerId ? await loadItemInvite(person.volunteerId, origin) : null;
  const itemsInvite = Boolean(inv?.items.length);
  const saved = await loadSystemEmail("volunteer_signup");
  const vars = {
    ...volunteerVars(first),
    is_your_shift: items.length ? "is your sign-up" : single ? "is your shift" : "are your shifts",
    shifts: items.length ? "sign-up" : "shifts",
    this_shift: single ? "this shift" : "these shifts",
    others: others.join(", "),
    other_people: otherPeople(group),
  };
  const custom = customWords("volunteer_signup", saved, vars);
  const part = (k: string) => partWords("volunteer_signup", saved, k, vars);
  const calendarNote = part(itemsInvite ? (single ? "cal_one_items" : "cal_several_items") : single ? "cal_one" : "cal_several");
  const { html, text } = emailLayout({
    heading: custom?.heading || `You're signed up for ${first.event_name}`,
    paragraphs: [
      ...(custom?.paragraphs ?? [
        // With items to bring too, it's more than shifts (built check).
        items.length
          ? `Thanks, ${first.volunteer_name.split(" ")[0]}. Here's what you signed up for${first.venue_name ? ` at ${first.venue_name}` : ""}.`
          : `Thanks, ${first.volunteer_name.split(" ")[0]}. Here ${single ? "is your shift" : "are your shifts"}${first.venue_name ? ` at ${first.venue_name}` : ""}.`,
      ]),
      ...(others.length && part("others") ? [part("others")] : []),
      ...groupParagraph(group, part("group")),
      ...(calendarNote ? [calendarNote] : []),
      // Signed up on a sign-up kiosk: nothing was kept on that device, so this email is the way back (issue 491).
      ...(person?.sharedDevice && part("shared_device") ? [part("shared_device")] : []),
    ],
    rows: [...entries.map((e) => shiftRow(e, tz, origin, multiDay)), ...itemRows(items, itemsInvite ? inv : null, origin), ...groupRows(group, tz, origin, multiDay)],
    button: { label: custom?.button || (items.length ? "View or cancel my sign-up" : "View or cancel my shifts"), url: manageUrl(origin, first) },
    footer: `${part("footer")} This link is just for you; anyone you forward it to can view and cancel your ${items.length ? "sign-up" : "shifts"}.`.trim(),
    trust: first.event_id
      ? await volunteerFine(first.event_id, first.volunteer_email, origin, entries.map((e) => utcToZonedDate(e.starts_at, tz)).sort()[0])
      : undefined,
  });
  const sent = await sendEmail({
    to: first.volunteer_email,
    eventId: first.event_id,
    fromGroup: true,
    subject: custom?.subject || `You're signed up: ${first.event_name}`,
    html,
    text,
    ...(single ? { invite: invite("REQUEST", first, origin) } : {}),
  });
  if (!single) {
    for (const e of entries) {
      await pause();
      const when = `${formatDate(utcToZonedDate(e.starts_at, tz), { year: undefined })}, ${formatTimeRange(e.starts_at, e.ends_at, tz)}`;
      const msg = emailLayout({
        heading: `Calendar invite: ${e.station_name}`,
        paragraphs: [`${e.event_name} · ${when}`, CALENDAR_TIP],
        button: { label: "View or cancel my shifts", url: manageUrl(origin, e) },
      });
      await sendEmail({
        to: e.volunteer_email,
        eventId: e.event_id,
        subject: `Calendar invite: ${e.station_name}, ${when}`,
        html: msg.html,
        text: msg.text,
        invite: invite("REQUEST", e, origin),
      });
    }
  }
  if (inv && itemsInvite) {
    await pause();
    await sendItemsInviteEmail(inv);
  }
  return sent;
}

/** The short email that carries the all-day invite for what they're bringing, after a confirmation with shifts. */
async function sendItemsInviteEmail(inv: LoadedItemInvite) {
  const day = formatDate(inv.day, { year: undefined });
  const saved = await loadSystemEmail("volunteer_items_invite");
  const vars = { first_name: inv.volunteerName.split(" ")[0], event_name: inv.eventName, event_day: day };
  const custom = customWords("volunteer_items_invite", saved, vars);
  const msg = emailLayout({
    heading: custom?.heading || "Calendar invite: what you're bringing",
    paragraphs: [...(custom?.paragraphs ?? [`${inv.eventName} · ${day}`]), partWords("volunteer_items_invite", saved, "calendar", vars)].filter(Boolean),
    rows: inv.items.map(itemRow),
    button: { label: custom?.button || "View or cancel my sign-ups", url: inv.manageUrl },
  });
  return sendEmail({
    to: inv.volunteerEmail,
    eventId: inv.eventId,
    subject: custom?.subject || `Calendar invite: what you're bringing, ${day}`,
    html: msg.html,
    text: msg.text,
    invite: itemInvite(inv),
  });
}

/**
 * They canceled something they were bringing (My volunteering), or the organizer took them off it (`by`, owner II3):
 * the calendar invite now lists what's left, or is removed when nothing is. `gone`: the item's name. `signupUrl`: the
 * sign-up page while it's open.
 */
export async function sendItemCanceled(
  volunteerId: string,
  gone: string,
  origin: string,
  signupUrl: string | null = null,
  by: "self" | "organizer" = "self",
  /** Read before the cancel: someone who canceled their last sign-up is deleted with it (2026-12-18). */
  before: LoadedItemInvite | null = null,
) {
  const now = await loadItemInvite(volunteerId, origin);
  // Deleted: what they were bringing, less this item, and no link to a page that's gone.
  const inv = now ?? (before ? { ...before, items: before.items.filter((i) => i.name !== gone) } : null);
  if (!inv) return false;
  const left = inv.items.length > 0;
  const firstName = inv.volunteerName.split(" ")[0];
  const happened =
    by === "organizer"
      ? `the organizer of ${inv.eventName} took you off ${gone}, so you don't need to bring it`
      : `thanks for letting the organizers of ${inv.eventName} know`;
  const saved = await loadSystemEmail("volunteer_item_canceled");
  const vars = { first_name: firstName, event_name: inv.eventName, item: gone, what_happened: happened };
  const custom = customWords("volunteer_item_canceled", saved, vars);
  const part = (k: string) => partWords("volunteer_item_canceled", saved, k, vars);
  const { html, text } = emailLayout({
    heading: custom?.heading || (by === "organizer" ? `You're no longer bringing ${gone} for ${inv.eventName}` : `You're no longer bringing ${gone}`),
    paragraphs: [
      ...(custom?.paragraphs ?? [`Hi ${firstName}, ${happened}.`]),
      ...(left && part("still_bringing") ? [part("still_bringing")] : []),
      ...[part(left ? "cal_updated" : "cal_removed")].filter(Boolean),
    ],
    rows: inv.items.map(itemRow),
    ...(!left && signupUrl
      ? { button: { label: "See what's still needed", url: signupUrl } }
      : now
        ? { button: { label: custom?.button || "View my sign-ups", url: inv.manageUrl } }
        : {}),
  });
  return sendEmail({
    to: inv.volunteerEmail,
    eventId: inv.eventId,
    subject: custom?.subject || (by === "organizer" ? `You're no longer bringing ${gone}: ${inv.eventName}` : `Canceled: ${gone} for ${inv.eventName}`),
    html,
    text,
    invite: itemInvite(inv, [gone]),
  });
}

/**
 * The event's day, place, or name changed (Event settings): everyone bringing something gets their invite again, like
 * shifts' updated invites (sendShiftUpdates).
 */
export async function sendItemInviteUpdates(eventId: string, origin: string) {
  const { data, error } = await createAdminClient().from("item_signups").select("volunteer_id").eq("event_id", eventId);
  if (error) {
    console.error("Reading who's bringing items failed", error);
    return;
  }
  const saved = await loadSystemEmail("volunteer_items_updated");
  for (const volunteerId of new Set((data ?? []).map((r) => r.volunteer_id as string))) {
    const inv = await loadItemInvite(volunteerId, origin);
    if (!inv?.items.length) continue;
    const where = [inv.venueName, inv.venueAddress].filter(Boolean)[0];
    const vars = { first_name: inv.volunteerName.split(" ")[0], event_name: inv.eventName, event_day: longDay(inv.day), at_place: where ? `at ${where}` : "" };
    const custom = customWords("volunteer_items_updated", saved, vars);
    const { html, text } = emailLayout({
      heading: custom?.heading || "Your event changed",
      paragraphs: [
        ...(custom?.paragraphs ?? [
          `Hi ${inv.volunteerName.split(" ")[0]}, the organizers of ${inv.eventName} updated the event. It's on ${longDay(inv.day)}${where ? `, at ${where}` : ""}.`,
        ]),
        ...[partWords("volunteer_items_updated", saved, "calendar", vars)].filter(Boolean),
      ],
      rows: inv.items.map(itemRow),
      button: { label: custom?.button || "View or cancel my sign-ups", url: inv.manageUrl },
    });
    await sendEmail({
      to: inv.volunteerEmail,
      eventId: inv.eventId,
      subject: custom?.subject || `Updated: what you're bringing to ${inv.eventName}`,
      html,
      text,
      invite: itemInvite(inv),
    });
    await pause();
  }
}

/**
 * For an organizer's change email (src/lib/signup-change-emails.ts) to someone who signs up with this email: their
 * items invite, canceled when their items were (items_hidden), or updated when a list they bring to changed
 * (details_changed, `listName`). Null when there's no invite to send.
 */
export async function itemInviteForChange(
  eventId: string,
  email: string,
  origin: string,
  change: { kind: "items_hidden"; gone: string[] } | { kind: "details_changed"; listName: string | null },
): Promise<CalendarInvite | null> {
  const admin = createAdminClient();
  // Their own record first, then a teen's record reached at this address.
  const find = (column: "email" | "contact_email") => admin.from("volunteers").select("id").eq("event_id", eventId).eq(column, email).limit(5);
  const [own, reached] = await Promise.all([find("email"), find("contact_email")]);
  const ids = [...new Set([...(own.data ?? []), ...(reached.data ?? [])].map((r) => r.id as string))];
  // Once items are hidden, nobody here has any left, so which record had them can't be told apart. Only the one
  // record reached at this address is canceled (it's the one whose items went: this email exists because of them).
  // With two or more (a parent and a teen reached at their email), none is, so no CANCEL goes out for an invite that
  // never existed (light check, Engineer 2).
  if (change.kind === "items_hidden" && ids.length !== 1) return null;
  for (const id of ids) {
    const inv = await loadItemInvite(id, origin);
    if (!inv) continue;
    if (change.kind === "items_hidden" && !inv.items.length) return itemInvite(inv, change.gone);
    if (change.kind === "details_changed" && change.listName && inv.items.some((it) => it.station === change.listName)) return itemInvite(inv);
  }
  return null;
}

/**
 * To someone the booker signed up: "Hi Bob, Judy signed you up to help with
 * Setting Up Chairs at 5:00 PM on Saturday, November 14." Their own private
 * link lets them see, switch, or cancel only their own shifts. One shift
 * rides with its calendar invite.
 */
export async function sendAddedToGroup(entries: CalendarEntry[], bookerFirstName: string, tz: string, origin: string) {
  const mine = entries.filter((e) => e.volunteer_email);
  if (!mine.length) return false;
  const first = mine[0];
  const day = formatDate(utcToZonedDate(first.starts_at, tz), { weekday: "long", month: "long", year: undefined });
  const what =
    mine.length === 1
      ? `${first.station_name} at ${formatTime(first.starts_at, tz)} on ${day}`
      : `${mine.length} shifts at ${first.event_name}, starting with ${first.station_name} at ${formatTime(first.starts_at, tz)} on ${day}`;
  const link = manageUrl(origin, first);
  const saved = await loadSystemEmail("volunteer_added_by_someone");
  const vars = { first_name: first.volunteer_name.split(" ")[0], booker: bookerFirstName, event_name: first.event_name, what };
  const custom = customWords("volunteer_added_by_someone", saved, vars);
  const { html, text } = emailLayout({
    heading: custom?.heading || `You're signed up for ${first.event_name}`,
    paragraphs: custom?.paragraphs ?? [
      `Hi ${first.volunteer_name.split(" ")[0]}, ${bookerFirstName} signed you up to help with ${what}.`,
      "Can't make it, or need a different time? Use the links below. Only you can change or cancel your spot with them.",
    ],
    rows: mine.map((e) => ({
      ...shiftRow(e, tz, origin, true),
      linksLabel: undefined,
      links: [
        { label: "Change my sign-up", url: `${link}?go=change` },
        { label: "Cancel my sign-up", url: `${link}?go=cancel` },
      ],
    })),
    button: { label: custom?.button || "View my sign-up", url: link },
    footer: `${partWords("volunteer_added_by_someone", saved, "footer", vars)} This link is just for you; anyone you forward it to can change and cancel your sign-up.`.trim(),
  });
  return sendEmail({
    to: first.volunteer_email,
    eventId: first.event_id,
    subject: custom?.subject || `${bookerFirstName} signed you up: ${first.event_name}`,
    html,
    text,
    ...(mine.length === 1 ? { invite: invite("REQUEST", first, origin) } : {}),
  });
}

/** A volunteer switched one of their shifts: the new details, and their calendar invite moves with it. */
export async function sendShiftSwitched(e: CalendarEntry, tz: string, origin: string) {
  const saved = await loadSystemEmail("volunteer_shift_switched");
  const vars = { ...volunteerVars(e), station: e.station_name };
  const custom = customWords("volunteer_shift_switched", saved, vars);
  const { html, text } = emailLayout({
    heading: custom?.heading || "You switched shifts",
    paragraphs: [
      ...(custom?.paragraphs ?? [`Hi ${e.volunteer_name.split(" ")[0]}, you're now signed up for ${e.station_name} at ${e.event_name}.`]),
      ...[partWords("volunteer_shift_switched", saved, "calendar", vars)].filter(Boolean),
    ],
    rows: [shiftRow(e, tz, origin, false)],
    button: { label: custom?.button || "View or change my shifts", url: manageUrl(origin, e) },
  });
  return sendEmail({
    to: e.volunteer_email,
    eventId: e.event_id,
    subject: custom?.subject || `Switched: your shift at ${e.event_name}`,
    html,
    text,
    invite: invite("REQUEST", e, origin),
  });
}

/** To the booker, when someone they signed up switches or cancels a shift. */
export async function sendBookerHeadsUp(
  booker: { name: string; email: string },
  who: string,
  change: { kind: "switched"; from: string; to: string } | { kind: "canceled"; shift: string },
  event: { id: string; name: string },
) {
  const first = booker.name.split(/\s+/)[0];
  const did = change.kind === "switched" ? "switched shifts" : "canceled a shift";
  const whatChanged = change.kind === "switched" ? `switched from ${change.from} to ${change.to}` : `is no longer signed up for ${change.shift}`;
  const saved = await loadSystemEmail("volunteer_booker_heads_up");
  const vars = { first_name: first, who, event_name: event.name, did, what_changed: whatChanged };
  const custom = customWords("volunteer_booker_heads_up", saved, vars);
  const { html, text } = emailLayout({
    heading: custom?.heading || `${who} ${did}`,
    paragraphs: custom?.paragraphs ?? [
      `Hi ${first}, ${who}, who you signed up for ${event.name}, ${whatChanged}.`,
      "Just letting you know. There's nothing you need to do.",
    ],
    footer: partWords("volunteer_booker_heads_up", saved, "footer", vars),
  });
  return sendEmail({
    to: booker.email,
    eventId: event.id,
    // Not their name: subjects are kept in the sent-email log, and it's often a child's.
    subject: custom?.subject || `Someone you signed up ${did}: ${event.name}`,
    html,
    text,
  });
}

/**
 * The day before: a volunteer's shifts tomorrow, where to report and who their lead is. `theirs`: shifts tomorrow for
 * people they signed up with no email of their own (a parent's child), folded into this one email rather than a second.
 */
export async function sendShiftReminder(entries: CalendarEntry[], tz: string, origin: string, theirs: CalendarEntry[] = []) {
  if (entries.length === 0) return false;
  const first = entries[0];
  const single = entries.length === 1;
  const everyone = [...entries, ...theirs];
  const leads = [...new Set(everyone.filter((e) => e.lead_name).map((e) => `${e.lead_name}${e.lead_phone ? ` at ${formatPhone(e.lead_phone)}` : ""}`))];
  const theirNames = [...new Set(theirs.map((e) => e.volunteer_name))];
  const saved = await loadSystemEmail("volunteer_reminder");
  const vars = {
    ...volunteerVars(first),
    is_your_shift: single ? "is your shift" : "are your shifts",
    their_names: firstNames(theirNames),
    their_shifts: theirs.length === 1 ? "shift" : "shifts",
    it_or_them: theirs.length === 1 ? "it" : "them",
    your_lead_is: `${theirs.length ? "The" : "Your"} ${leads.length === 1 ? words(first.event_type).leadIs : words(first.event_type).leadsAre}`,
    leads: leads.join(" and "),
  };
  const part = (k: string) => partWords("volunteer_reminder", saved, k, vars);
  const details = [
    ...(theirs.length && part("theirs") ? [part("theirs")] : []),
    ...everyone.filter((e) => e.instructions).map((e) => withLinks(`${e.station_name}: ${e.instructions}`)),
    ...(leads.length && part("leads") ? [part("leads")] : []),
  ];
  const custom = customWords("volunteer_reminder", saved, vars);
  const { html, text } = emailLayout({
    heading: custom?.heading || `See you tomorrow at ${first.event_name}`,
    paragraphs: [
      ...(custom?.paragraphs ?? [
        `Hi ${first.volunteer_name.split(" ")[0]}, a reminder that you're volunteering tomorrow${first.venue_name ? ` at ${first.venue_name}` : ""}. Here ${single ? "is your shift" : "are your shifts"}.`,
      ]),
      ...details,
      ...[part("cancel")].filter(Boolean),
    ],
    rows: [
      ...entries.map((e) => shiftRow(e, tz, origin, false)),
      ...theirs.map((e) => ({ ...shiftRow(e, tz, origin, false), title: `${e.volunteer_name} · ${jobAndShift(e.station_name, e.shift_title)}` })),
    ],
    button: { label: custom?.button || (theirs.length ? "View or cancel shifts" : "View or cancel my shifts"), url: manageUrl(origin, first) },
    footer: part("footer"),
    info: await signupInfo(first.event_id, origin),
  });
  return sendEmail({
    to: first.volunteer_email,
    eventId: first.event_id,
    subject: custom?.subject || `Tomorrow: your volunteer shift at ${first.event_name}`,
    html,
    text,
  });
}

/**
 * The day before, to whoever signed up people with no email of their own (a parent who signed up their child): one
 * email with everyone's shifts tomorrow, and the parent's own link to view or cancel them.
 */
export async function sendContactReminder(
  contact: { name: string; email: string; accessToken: string },
  entries: CalendarEntry[],
  tz: string,
  origin: string,
) {
  if (entries.length === 0) return false;
  const first = entries[0];
  const names = [...new Set(entries.map((e) => e.volunteer_name))];
  const who = firstNames(names);
  const leads = [...new Set(entries.filter((e) => e.lead_name).map((e) => `${e.lead_name}${e.lead_phone ? ` at ${formatPhone(e.lead_phone)}` : ""}`))];
  const saved = await loadSystemEmail("volunteer_contact_reminder");
  const vars = {
    first_name: contact.name.split(" ")[0],
    who,
    event_name: first.event_name,
    at_venue: first.venue_name ? `at ${first.venue_name}` : "",
    is_or_are: names.length === 1 ? "is" : "are",
    is_the_shift: entries.length === 1 ? "is the shift" : "are the shifts",
    shifts: entries.length === 1 ? "shift" : "shifts",
    the_lead_is: `The ${leads.length === 1 ? words(first.event_type).leadIs : words(first.event_type).leadsAre}`,
    leads: leads.join(" and "),
  };
  const custom = customWords("volunteer_contact_reminder", saved, vars);
  const part = (k: string) => partWords("volunteer_contact_reminder", saved, k, vars);
  const { html, text } = emailLayout({
    heading: custom?.heading || `See you tomorrow at ${first.event_name}`,
    paragraphs: [
      ...(custom?.paragraphs ?? [
        `Hi ${contact.name.split(" ")[0]}, a reminder that ${who} ${names.length === 1 ? "is" : "are"} volunteering tomorrow${first.venue_name ? ` at ${first.venue_name}` : ""}. Here ${entries.length === 1 ? "is the shift" : "are the shifts"}.`,
      ]),
      ...entries.filter((e) => e.instructions).map((e) => withLinks(`${e.station_name}: ${e.instructions}`)),
      ...(leads.length && part("leads") ? [part("leads")] : []),
      ...[part("cancel")].filter(Boolean),
    ],
    rows: entries.map((e) => ({ ...shiftRow(e, tz, origin, false), title: `${e.volunteer_name} · ${jobAndShift(e.station_name, e.shift_title)}` })),
    button: { label: custom?.button || "Change or cancel their shifts", url: manageUrl(origin, { access_token: contact.accessToken }) },
    footer: part("footer"),
    info: await signupInfo(first.event_id, origin),
  });
  // "Tomorrow: their shift at Spring Potluck": not the names, which are often a child's (subjects are kept in the
  // sent-email log).
  const subject = custom?.subject || `Tomorrow: their ${entries.length === 1 ? "shift" : "shifts"} at ${first.event_name}`;
  return sendEmail({ to: contact.email, eventId: first.event_id, subject, html, text });
}

/** Tell each volunteer their shift changed and update their calendar. */
export async function sendShiftUpdates(entries: CalendarEntry[], tz: string, origin: string) {
  const saved = await loadSystemEmail("volunteer_shift_changed");
  for (const e of entries) {
    const custom = customWords("volunteer_shift_changed", saved, volunteerVars(e));
    const calendar = partWords("volunteer_shift_changed", saved, "calendar", volunteerVars(e));
    const { html, text } = emailLayout({
      heading: custom?.heading || "Your volunteer shift changed",
      paragraphs: [
        ...(custom?.paragraphs ?? [`Hi ${e.volunteer_name.split(" ")[0]}, the organizers of ${e.event_name} updated your shift. Here are the new details.`]),
        ...(calendar ? [calendar] : []),
      ],
      rows: [shiftRow(e, tz, origin, false)],
      button: { label: custom?.button || "View or cancel my shifts", url: manageUrl(origin, e) },
    });
    await sendEmail({
      to: e.volunteer_email,
      eventId: e.event_id,
      subject: custom?.subject || `Updated: your shift at ${e.event_name}`,
      html,
      text,
      invite: invite("REQUEST", e, origin),
    });
    await pause();
  }
}

/** Confirm a cancellation and remove the event from their calendar. */
/** The person's record is still there (they have another sign-up, or signed someone else up). */
async function stillSignedUp(accessToken: string) {
  const { data } = await createAdminClient().from("volunteers").select("id").eq("access_token", accessToken).maybeSingle();
  return Boolean(data);
}

export async function sendCancellation(e: CalendarEntry, tz: string, origin: string, signupUrl: string | null = null) {
  const saved = await loadSystemEmail("volunteer_shift_canceled");
  const vars = { ...volunteerVars(e), station: e.station_name, time: formatTimeRange(e.starts_at, e.ends_at, tz) };
  const custom = customWords("volunteer_shift_canceled", saved, vars);
  const part = (k: string) => partWords("volunteer_shift_canceled", saved, k, vars);
  const { html, text } = emailLayout({
    heading: custom?.heading || "Your shift was canceled",
    paragraphs: [
      ...(custom?.paragraphs ?? [
        `Hi ${e.volunteer_name.split(" ")[0]}, you're no longer signed up for ${e.station_name} (${formatTimeRange(e.starts_at, e.ends_at, tz)}) at ${e.event_name}.`,
      ]),
      ...[part("calendar"), part(signupUrl ? "still_open" : "closed")].filter(Boolean),
    ],
    // Someone who canceled their last sign-up is deleted with it (2026-12-18): no link to a page that's gone.
    ...(signupUrl
      ? { button: { label: "Sign up for more shifts", url: signupUrl } }
      : (await stillSignedUp(e.access_token))
        ? { button: { label: "View my other shifts", url: manageUrl(origin, e) } }
        : {}),
  });
  return sendEmail({
    to: e.volunteer_email,
    eventId: e.event_id,
    subject: custom?.subject || `Canceled: your shift at ${e.event_name}`,
    html,
    text,
    invite: invite("CANCEL", { ...e, calendar_sequence: e.calendar_sequence + 1 }, origin),
  });
}

/** The fields every volunteer email fills in (src/lib/system-emails.ts). */
const volunteerVars = (e: CalendarEntry) => ({
  first_name: e.volunteer_name.split(" ")[0],
  event_name: e.event_name,
  at_venue: e.venue_name ? `at ${e.venue_name}` : "",
});
