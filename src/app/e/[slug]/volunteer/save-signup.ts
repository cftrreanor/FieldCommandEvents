import "server-only";
import { after } from "next/server";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { eventPhase } from "@/lib/contest-day";
import { getOrigin } from "@/lib/data";
import { hasBooths } from "@/lib/event-types";
import type { HelpLinkSource } from "@/lib/help-link-source";
import { MAX_OTHERS, PHONE_ON_FILE, consentWording, needsAdult } from "@/lib/group-signup";
import { googleCalendarUrl } from "@/lib/ics";
import { KIOSK_OVERLAP } from "@/lib/kiosk-rules";
import { volWords } from "@/lib/kind-words";
import { normalizePhone } from "@/lib/phone";
import { isSchemaError } from "@/lib/schema-check";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDate, formatTimeRange, utcToZonedDate } from "@/lib/time";
import {
  icsDownloadUrl,
  loadCalendarEntries,
  sendAddedToGroup,
  sendSignupConfirmation,
  toIcsEvent,
  type CalendarEntry,
  type GroupLine,
  type ItemLine,
  jobAndShift,
} from "@/lib/volunteer-emails";

// The volunteer sign-up's checks and save, shared by the public sign-up page (actions.ts) and the sign-up kiosk
// (src/app/kiosk/actions.ts). Not a server action file: nothing here can be called from a browser. Remembering the
// device (the volunteer pass) is the public page's own step, passed in as `remember`; the kiosk never passes one.

/** One shift on the confirmation screen: the job, its day and time, where to report, and calendar links. */
export type ConfirmedShift = { title: string; detail: string; reportTo: string | null; googleUrl: string; icsUrl: string };

/** One added person on the confirmation screen, each shift in full (like the booker's own). */
export type GroupConfirmation = { name: string; shifts: ConfirmedShift[]; emailed: string | null };

export type SignupState = ActionState & {
  confirmed?: {
    email: string;
    emailSent: boolean;
    shifts: ConfirmedShift[];
    alreadySignedUp: number;
    /** What they're bringing. */
    items: ItemLine[];
    /** Everyone they added, each with their own shifts. */
    people: GroupConfirmation[];
    /** When the shifts just booked run, so "More from [Org]" leaves out anything at the same time. */
    booked: { startsAt: string; endsAt: string }[];
    /** An adult booked: their details carry over to another sign-up from this device. */
    carriesOver: boolean;
  };
  /** The kiosk's answer (src/app/kiosk/actions.ts): only the first name, the masked email, and whether the email went. */
  kiosk?: { firstName: string; email: string; emailFailed: boolean };
  /** The kiosk has ended (03c), or its event's sign-up closed (17). */
  kioskStop?: "ended" | "closed";
};

export const uuid = z.string().regex(/^[0-9a-f-]{36}$/i);
const age = z.number().int().min(5, "Please enter an age from 5 to 17 for anyone under 18.").max(17, "Please enter an age from 5 to 17 for anyone under 18.");

export const payloadSchema = z.object({
  booker: z.object({
    name: z.string().trim().min(2, "Please enter your first and last name.").max(200),
    email: z.string().trim().toLowerCase().email("Please enter a valid email address."),
    // Optional when only items are picked (owner row 30); a shift still needs it (checked below).
    phone: z.string().trim().max(40, "Please enter a 10-digit cell phone number."),
    minor: z.boolean(),
    age: age.nullable(),
  }),
  shiftIds: z.array(uuid).max(12, "Please pick 12 shifts or fewer."),
  // As many items as someone likes; this only stops a script sending thousands.
  items: z.array(z.object({ item: uuid, note: z.string().trim().max(200) })).max(200),
  people: z
    .array(
      z.object({
        name: z.string().trim().min(1, "Please enter a name for everyone you're adding.").max(200),
        minor: z.boolean(),
        age: age.nullable(),
        email: z.string().trim().toLowerCase().email("Please check the email for everyone you're adding, or leave it blank.").or(z.literal("")),
        phone: z.string().trim().max(40, "Please enter a 10-digit cell phone number."),
        shiftIds: z.array(uuid).min(1, "Pick at least one shift for everyone you're adding.").max(12, "Please pick 12 shifts or fewer."),
      }),
    )
    .max(MAX_OTHERS, `You can sign up yourself and up to ${MAX_OTHERS} other people.`),
  consent: z.boolean(),
});
export type SignupPayload = z.infer<typeof payloadSchema>;

export type SaveArgs = {
  booker: { name: string; email: string; phone: string | null; minor: boolean; age: number | null };
  shiftIds: string[];
  items: SignupPayload["items"];
  people: SignupPayload["people"];
  others: Other[];
  /** The permission words shown, or null when no one is under 18. */
  consent: string | null;
};

/**
 * The sign-up's own checks (names, phone, ages, permission), before the bot check and the save. `carried` is the phone
 * this device remembers for the same adult ("Phone ending 0142"), read on the server; the kiosk never has one.
 */
export async function checkSignup(eventId: string, payload: SignupPayload, carried: string | null): Promise<{ error: string } | { args: SaveArgs }> {
  const { booker, shiftIds, items, people, consent } = payload;
  if (booker.phone === PHONE_ON_FILE && !carried) return { error: "Please enter your cell phone number." };
  // Only volunteer events have the new words and the optional phone; other kinds keep main's (owner row 46).
  const { data: kindRow } = await createAdminClient().from("events").select("event_type").eq("id", eventId).maybeSingle();
  const vol = kindRow?.event_type === "volunteer";
  // Someone only bringing items can leave the phone blank (R3-B12); a shift, or anyone added, needs it.
  const itemsOnly = vol && shiftIds.length === 0 && people.length === 0;
  const typed = carried ?? booker.phone;
  if (!typed && !itemsOnly) return { error: "Please enter your mobile phone number." };
  const phone = typed ? normalizePhone(typed) : null;
  if (typed && !phone) return { error: "Please enter a 10-digit cell phone number." };
  if (booker.minor && booker.age == null) return { error: "Please enter your age." };
  // Only an adult can sign up a volunteer under 13 (sign_up_volunteer and sign_up_group refuse it too, in the same words).
  if (booker.minor && needsAdult(booker.age)) return { error: UNDER_13 };
  if (booker.minor) {
    const young = people.find((p) => p.minor && needsAdult(p.age));
    if (young) return { error: addedUnder13(young.name) };
    // Someone under 18 adding another person under 18 gives that person's own email (sign_up_group refuses it too).
    const noEmail = people.find((p) => p.minor && !p.email);
    if (noEmail) return { error: addedNeedsEmail(noEmail.name) };
  }
  const others = [];
  for (const p of people) {
    if (p.minor && p.age == null) return { error: `Please enter ${p.name}'s age.` };
    const theirPhone = p.phone ? normalizePhone(p.phone) : null;
    if (p.phone && !theirPhone) return { error: `Please enter a 10-digit cell phone for ${p.name}, or leave it blank.` };
    others.push({ name: p.name, minor: p.minor, age: p.minor ? p.age : null, email: p.email, phone: theirPhone ?? "", shift_ids: p.shiftIds });
  }
  // An adult can sign up just the people they add (a parent signing up only their child); everyone else picks something.
  if (shiftIds.length === 0 && items.length === 0) {
    if (people.length === 0) return { error: "Pick at least one shift or item above." };
    if (booker.minor) return { error: "Pick a shift for yourself first. Then you can add other people." };
  }
  const anyMinor = booker.minor || people.some((p) => p.minor);
  if (anyMinor && !consent) return { error: `Please ${volWords(vol).tick} the box to confirm permission for everyone under 18.` };
  return {
    args: {
      booker: { name: booker.name, email: booker.email, phone, minor: booker.minor, age: booker.minor ? booker.age : null },
      shiftIds,
      items,
      people,
      others,
      // The words shown at the permission box, saved word for word with each permission record.
      consent: consentWording(booker.minor, people.some((p) => p.minor), people.filter((p) => p.minor).map((p) => p.name)),
    },
  };
}

type Other = { name: string; minor: boolean; age: number | null; email: string; phone: string; shift_ids: string[] };

/** The under-13 refusal, the same words as the form and the database (sign_up_volunteer). */
export const UNDER_13 = "A parent or guardian needs to sign you up. Ask them to open this sign-up page's link and choose “Only my child or children.”";
const addedUnder13 = (name: string) =>
  `A parent or guardian needs to sign up ${name}. Ask them to open this sign-up page's link and choose “Only my child or children.”`;
const addedNeedsEmail = (name: string) => `Please enter ${name}'s own email. Anyone under 18 you add needs one.`;

/**
 * Saves a checked sign-up (sign_up_group), then remembers this device, sends the confirmation emails, and counts
 * where it came from. Shared by the sign-up form and the confirm step. `code` is the database's refusal code
 * (P0002: the shift just filled up).
 */
export async function saveSignup(
  eventId: string,
  {
    booker,
    shiftIds,
    items,
    people,
    others,
    consent: anyMinor,
  }: {
    booker: { name: string; email: string; phone: string | null; minor: boolean; age: number | null };
    shiftIds: string[];
    items: SignupPayload["items"];
    people: SignupPayload["people"];
    others: Other[];
    /** The permission words shown, or null when no one is under 18. */
    consent: string | null;
  },
  source: HelpLinkSource,
  device: {
    /** The public page remembers the device (its volunteer pass) with these tokens. The kiosk never does. */
    remember?: (tokens: { a: string[]; e: string[] }) => Promise<void>;
    /** The kiosk run this sign-up happens on: tags everyone, paces the kiosk, and the email says it was a shared device. */
    kioskRun?: string;
  } = {},
): Promise<SignupState & { code?: string }> {
  const phone = booker.phone;
  const admin = createAdminClient();

  // Fairs close online sign-up on the day itself: helpers who show up go to the volunteer desk.
  const { data: ev } = await admin.from("events").select("event_type, timezone, starts_on, ends_on").eq("id", eventId).maybeSingle();
  if (ev && hasBooths(ev.event_type) && eventPhase(ev, new Date()) === "day") {
    return { error: "Online sign-up is closed on fair day. Find the volunteer desk at the fair to help today." };
  }

  // Sign-ups this email already had: the confirmation screen must not hand this browser control over signups someone
  // else may have made. Every record the email reaches counts (a teen who used a parent's email has their own record,
  // reached at that address through contact_email, which arrives with 20270212000000_privacy_live_fixes.sql).
  // People this email signed up before with no email of their own count too: only shifts this sign-up adds for them
  // join this device's pass.
  type Before = { id: string; volunteer_assignments: { id: string }[]; item_signups?: { id: string }[] };
  const beforeQuery = (column: "email" | "contact_email") =>
    admin.from("volunteers").select("id, volunteer_assignments(id), item_signups(id)").eq("event_id", eventId).eq(column, booker.email);
  const [byEmail, byContact] = await Promise.all([beforeQuery("email"), beforeQuery("contact_email")]);
  const mineBefore = [...((byEmail.data ?? []) as Before[]), ...((byContact.data ?? []) as Before[])];
  const { data: addedBefore } = mineBefore.length
    ? await admin.from("volunteers").select("id, volunteer_assignments(id)").in("contact_id", mineBefore.map((v) => v.id)).is("email", null)
    : { data: [] };
  const before = [...mineBefore, ...((addedBefore ?? []) as Before[])];
  const alreadyHad = new Set(before.flatMap((v) => v.volunteer_assignments ?? []).map((a) => a.id));
  const itemsHad = new Set(before.flatMap((v) => v.item_signups ?? []).map((i) => i.id));

  const { data: result, error } = await admin.rpc("sign_up_group", {
    p_event_id: eventId,
    p_full_name: booker.name,
    p_email: booker.email,
    p_phone: phone,
    p_shift_ids: shiftIds,
    p_minor: booker.minor,
    p_age: booker.minor ? booker.age : null,
    p_items: items,
    p_people: others,
    p_consent: anyMinor,
    ...(device.kioskRun ? { p_kiosk_run: device.kioskRun } : {}),
  });
  if (error) {
    // On the kiosk, an overlap says nothing about which shift: typing someone else's email must reveal nothing about them.
    if (device.kioskRun && error.code === "P0003") return { error: KIOSK_OVERLAP, code: error.code };
    // P0007: the kiosk has ended. P0008: the kiosk's pace (one sign-up every 20 seconds, 60 an hour).
    if (["P0001", "P0002", "P0003", "P0005", "P0006", "P0007", "P0008"].includes(error.code ?? "")) return { error: error.message, code: error.code };
    if (isSchemaError(error)) {
      return { error: "Sign-up isn't available right now while the organizers finish an update. Please try again later." };
    }
    console.error("sign_up_group failed", error);
    return { error: "We couldn't save your sign-up. Please try again." };
  }
  const volunteerId = (result as { booker: string }).booker;
  const addedIds = ((result as { people: string[] }).people ?? []).filter(Boolean);
  // The shifts this sign-up booked (sign_up_group, from the 20270212000000 update), so nothing someone else booked at the
  // same moment joins this device. Before that update, what the email held before stands in.
  const bookedNow = (result as { assignments?: string[] }).assignments;
  const isNew = (id: string) => (bookedNow ? bookedNow.includes(id) : !alreadyHad.has(id));

  const [{ data: event }, { data: assignments }, { data: itemRows }, { data: person }, { data: addedRows }] = await Promise.all([
    admin.from("events").select("slug, name, venue_name, timezone, starts_on, ends_on").eq("id", eventId).single(),
    shiftIds.length
      ? admin.from("volunteer_assignments").select("id, shift_id, manage_token").eq("volunteer_id", volunteerId).in("shift_id", shiftIds)
      : Promise.resolve({ data: [] }),
    items.length
      ? admin
          .from("item_signups")
          .select("id, item_id, note, manage_token, station_items(name, host_note, stations(name, location))")
          .eq("volunteer_id", volunteerId)
          .in("item_id", items.map((p) => p.item))
      : Promise.resolve({ data: [] }),
    // Every column: contact_email arrives with the 20270212000000 update.
    admin.from("volunteers").select("*").eq("id", volunteerId).single(),
    addedIds.length
      ? admin.from("volunteers").select("id, full_name, email, volunteer_assignments(id, shift_id, manage_token)").in("id", addedIds)
      : Promise.resolve({ data: [] }),
  ]);
  const brought = (itemRows ?? []) as unknown as {
    id: string;
    item_id: string;
    note: string | null;
    manage_token: string;
    station_items: { name: string; host_note?: string | null; stations: { name: string; location?: string | null } | null } | null;
  }[];
  const freshItems = brought.filter((b) => !itemsHad.has(b.id));
  const itemLines: ItemLine[] = freshItems.map((b) => ({
    name: b.station_items?.name ?? "An item",
    station: b.station_items?.stations?.name ?? "",
    note: b.note,
    hostNote: b.station_items?.host_note ?? null,
    // A volunteer event's lists carry their drop-off place into the email (12e); other kinds' email is as before.
    dropOff: ev?.event_type === "volunteer" ? b.station_items?.stations?.location?.trim() || null : null,
  }));
  const booked = (assignments ?? []) as { id: string; shift_id: string; manage_token: string }[];
  const fresh = booked.filter((a) => isNew(a.id));

  // Remember this device: it may see and cancel the booker's own shifts, and this sign-up's shifts for anyone added
  // with no email of their own (a parent signing up their child). Everyone added with an email gets their own link.
  type Added = { id: string; full_name: string; email: string | null; volunteer_assignments: { id: string; shift_id: string; manage_token: string }[] };
  const added = ((addedRows ?? []) as Added[]).sort((a, b) => addedIds.indexOf(a.id) - addedIds.indexOf(b.id));
  const theirTokens = added
    .filter((p) => !p.email)
    .flatMap((p) => {
      const wanted = new Set(people[addedIds.indexOf(p.id)]?.shiftIds ?? []);
      return p.volunteer_assignments.filter((a) => wanted.has(a.shift_id) && isNew(a.id)).map((a) => a.manage_token);
    });
  await device.remember?.({
    a: [...fresh.map((a) => a.manage_token), ...freshItems.map((b) => b.manage_token), ...theirTokens],
    e: event?.slug ? [event.slug] : [],
  });

  const origin = await getOrigin();
  const tz = event?.timezone ?? "America/Chicago";
  const multiDay = Boolean(event && event.starts_on !== event.ends_on);
  const when = (e: { starts_at: string; ends_at: string }) =>
    [multiDay ? formatDate(utcToZonedDate(e.starts_at, tz), { year: undefined }) : null, formatTimeRange(e.starts_at, e.ends_at, tz)]
      .filter(Boolean)
      .join(" · ");
  // A shift on the done screen, like the confirmation email: the day, the time, where to report, calendar links.
  const confirmedShift = (e: CalendarEntry): ConfirmedShift => {
    const ics = toIcsEvent(e, origin);
    return {
      title: jobAndShift(e.station_name, e.shift_title),
      detail: [formatDate(utcToZonedDate(e.starts_at, tz), { year: undefined }), formatTimeRange(e.starts_at, e.ends_at, tz)].join(" · "),
      reportTo: e.station_location,
      googleUrl: googleCalendarUrl(ics),
      icsUrl: icsDownloadUrl(origin, e.manage_token),
    };
  };

  // Everyone added, with only the shifts this sign-up gave them (someone already on the list keeps their others).
  const theirEntries = new Map<string, CalendarEntry[]>();
  const theirLines: GroupConfirmation[] = [];
  const addedEntries = await loadCalendarEntriesAll(
    added.flatMap((p) => {
      const wanted = new Set(people[addedIds.indexOf(p.id)]?.shiftIds ?? []);
      return p.volunteer_assignments.filter((a) => wanted.has(a.shift_id)).map((a) => a.id);
    }),
  );
  for (const p of added) {
    const wanted = new Set(people[addedIds.indexOf(p.id)]?.shiftIds ?? []);
    const mine = addedEntries.filter((e) => p.volunteer_assignments.some((a) => a.id === e.assignment_id && wanted.has(a.shift_id)));
    theirEntries.set(p.id, mine);
    theirLines.push({ name: p.full_name, shifts: mine.map(confirmedShift), emailed: p.email });
  }
  const groupLines: GroupLine[] = added.map((p) => {
    const mine = theirEntries.get(p.id) ?? [];
    return { name: p.full_name, shifts: mine.map((e) => `${e.station_name}: ${when(e)}`), emailed: Boolean(p.email), entries: mine };
  });

  const entries = await loadCalendarEntries(booked.map((a) => a.id));
  // The email goes to the inbox owner, so it covers every selected shift. Only
  // when something new was booked: sending the same form again (or a script
  // doing it) mustn't fill someone's inbox with copies.
  const emailSent =
    fresh.length + freshItems.length + added.length > 0 &&
    (await sendSignupConfirmation(
      fresh.length ? entries : [],
      tz,
      origin,
      multiDay,
      [],
      itemLines,
      person && event
        ? {
            name: person.full_name,
            // A teen's own record with a parent's email is reached at that address.
            email: person.email ?? (person as { contact_email?: string | null }).contact_email ?? booker.email,
            accessToken: person.access_token,
            eventId,
            eventName: event.name,
            venueName: event.venue_name,
            volunteerId,
            sharedDevice: Boolean(device.kioskRun),
          }
        : undefined,
      groupLines,
    ));

  // The names-free count of sign-ups by where they came from (a "More ways to help" link, the organization page,
  // or direct): one per sign-up that booked something new. Only the source and the day are kept.
  if (fresh.length + freshItems.length + added.length > 0) {
    after(async () => {
      const { error: countError } = await admin.rpc("bump_help_link_signup", { p_event: eventId, p_source: source });
      if (countError && !isSchemaError(countError)) console.error("Counting the sign-up failed", countError.message);
    });
  }

  // Each added person with an email hears from us, with their own private link.
  const bookerFirst = booker.name.split(/\s+/)[0];
  after(async () => {
    for (const p of added) {
      const mine = theirEntries.get(p.id) ?? [];
      if (p.email && mine.length) await sendAddedToGroup(mine, bookerFirst, tz, origin);
    }
  });

  const freshIds = new Set(fresh.map((a) => a.id));
  const rows = entries.filter((e) => freshIds.has(e.assignment_id)).map(confirmedShift);

  return {
    ok: true,
    confirmed: {
      email: booker.email,
      emailSent,
      shifts: rows,
      alreadySignedUp: booked.length - fresh.length,
      items: itemLines,
      people: theirLines,
      booked: entries.filter((e) => freshIds.has(e.assignment_id)).map((e) => ({ startsAt: e.starts_at, endsAt: e.ends_at })),
      carriesOver: !booker.minor,
    },
  };
}

/** Calendar details for every shift, emails or not (added minors may have none). */
async function loadCalendarEntriesAll(assignmentIds: string[]): Promise<CalendarEntry[]> {
  if (!assignmentIds.length) return [];
  const { data, error } = await createAdminClient().rpc("calendar_entries", { p_assignment_ids: assignmentIds, p_bump: false });
  if (error) {
    console.error("calendar_entries failed", error);
    return [];
  }
  return (data ?? []) as CalendarEntry[];
}
