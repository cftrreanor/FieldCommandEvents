import { timingSafeEqual } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { NextResponse, type NextRequest } from "next/server";
import { sendBoothDayEmail } from "@/lib/booth-day-email";
import { getOrigin } from "@/lib/data";
import { pause, sendEmail } from "@/lib/email";
import { settleAll } from "@/lib/billing-run";
import { bookingEmail, bookingLink, withCallPhone, type Booking } from "@/lib/conference-bookings";
import { loadConferenceSettings } from "@/lib/conference-settings";
import { ADULTS, otherAdultNames, parentEmail, parentLink, type Child } from "@/lib/parents";
import { runRetention } from "@/lib/retention";
import { runVideoMeetings } from "@/lib/video-meetings";
import { createAdminClient } from "@/lib/supabase/server";
import { isSchemaError } from "@/lib/schema-check";
import { loadCalendarEntries, sendContactReminder, sendItemsReminder, sendShiftReminder } from "@/lib/volunteer-emails";
import { sendVolunteerDigests } from "@/lib/volunteer-digest";
import { sendEventCancelEmails } from "@/lib/event-cancel-emails";
import { sendSignupChangeEmails } from "@/lib/signup-change-emails";
import { utcToZonedDate, utcToZonedTime } from "@/lib/time";
import { displayTime } from "@/lib/schedule";
import { listAnd } from "@/lib/duplicate-words";
import { notificationEmails } from "@/lib/notify-recipients";
import { ownLinksFor } from "@/lib/video-own-links";
import { emailLinksMissing } from "@/lib/video-broken";
import { registrationIsOpen } from "@/lib/bands";
import { deliverBandInvites, type InviteEvent } from "@/lib/band-invite-send";
import { sendVisitorReportEmails } from "@/lib/visitor-report-emails";
import { flushCampaignDigests, sendCampaignReminders } from "@/lib/campaign-server";
import { sendFreePeriodReminders } from "@/lib/free-period-reminder";
import { sendKioskPinOffEmails } from "@/lib/kiosk";

// Once a day (vercel.json): email Hosts and Co-hosts to save a school visitor
// event's check-in report (lib/visitor-report-emails), remind parents to bring their photo ID the day
// before a school visitor event, email each Account Host two weeks before their free period ends
// (lib/free-period-reminder), remind volunteers of their shifts (and what they're
// bringing) the day before, erase parent registrations 30 days after
// their event, volunteers 10 days after theirs, and old admin email records,
// and run the rest of the privacy policy's deletion schedule (lib/retention).
// Vercel calls it with the CRON_SECRET environment variable.

export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  // Compared in constant time, so response timing can't reveal the secret bit by bit.
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  // Sentry expects a check-in every day and alerts if the job fails or never runs.
  return Sentry.withMonitor("daily-job", runDailyJob, {
    schedule: { type: "crontab", value: "0 15 * * *" },
    timezone: "UTC",
    checkinMargin: 60,
    maxRuntime: 10,
  });
}

async function runDailyJob() {
  const admin = createAdminClient();
  const started = Date.now();

  // Families' details 30 days after the event (names-free totals are kept first).
  const { data: purged, error: purgeError } = await admin.rpc("purge_parent_registrations");
  if (purgeError) console.error("purge_parent_registrations failed", purgeError);
  // Practice check-ins (the day before) don't count once an event's first day starts.
  const { error: practiceError } = await admin.rpc("clear_all_practice_parent_check_ins");
  if (practiceError && !isSchemaError(practiceError)) console.error("clear_all_practice_parent_check_ins failed", practiceError);
  // Conference bookings (children's names, parents' notes) 30 days after the conference.
  const { data: bookingsPurged, error: bookingPurgeError } = await admin.rpc("purge_conference_bookings");
  if (bookingPurgeError && !isSchemaError(bookingPurgeError)) console.error("purge_conference_bookings failed", bookingPurgeError);
  // Volunteers' details (and under-18 helpers) are deleted 10 days after the event,
  // after each adult's shift counts go into the account's volunteer history.
  const { data: volunteersPurged, error: volunteerPurgeError } = await admin.rpc("purge_volunteers");
  if (volunteerPurgeError) console.error("purge_volunteers failed", volunteerPurgeError);
  // The admin email log: 14 days for people without an account, 180 for everyone.
  const { data: emailsPurged, error: adminPurgeError } = await admin.rpc("purge_admin_records");
  if (adminPurgeError) console.error("purge_admin_records failed", adminPurgeError);
  const retention = await runRetention(admin);
  // Each booking's own video meeting: removes the ones the purge above let go of, and backs up the every-few-minutes
  // sweep (/api/cron/video).
  const video = await runVideoMeetings({ limit: 200 }).catch((e) => {
    if (!isSchemaError(e)) console.error("Video meetings in the daily job failed", e);
    return null;
  });
  // Payments due today, as a backstop for the same sweep.
  await settleAll(Date.now() + 30_000);
  // Invitation send records (for the hourly limit) after a day.
  const { error: sendsPurgeError } = await admin.rpc("purge_invitation_sends");
  if (sendsPurgeError && !isSchemaError(sendsPurgeError)) console.error("purge_invitation_sends failed", sendsPurgeError);

  // Vercel sets this to the site's main address (the custom domain, once there is one).
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const origin = production ? `https://${production}` : await getOrigin();

  // Visitor check-in report emails to Hosts and Co-hosts (the morning after, Co-hosts' access, a week before deletion),
  // after the clean-up so a deleted report is never offered. No family names in them.
  const report = await sendVisitorReportEmails(admin, origin, started + 120_000);
  if (report.unsent) console.error(`Daily job: ${report.unsent} visitor report email(s) not sent`);

  // Two weeks before an account's free pilot or trial ends, its Account Host hears (the website promises it).
  const freePeriod = await sendFreePeriodReminders(admin, origin, started + 150_000);
  if (freePeriod.unsent) console.error(`Daily job: ${freePeriod.unsent} free period reminder(s) not sent`);
  // A sign-up kiosk whose PIN stopped working: the organizer's email, if it didn't go out at the time.
  const kioskPinEmails = await sendKioskPinOffEmails(origin);

  // Events starting tomorrow in their own time zone (look a day either side, then check).
  const shift = (days: number) => new Date(started + days * 86_400_000).toISOString().slice(0, 10);
  const { data: events, error: eventsError } = await admin
    .from("events")
    .select("id, slug, name, starts_on, ends_on, window_start, window_end, timezone, venue_name, venue_address")
    .eq("event_type", "school_visit")
    .eq("status", "published")
    .gte("starts_on", shift(0))
    .lte("starts_on", shift(2));
  if (eventsError) console.error("Daily job: events lookup failed", eventsError);
  const tomorrow = (events ?? []).filter((e) => {
    const local = utcToZonedDate(new Date(started).toISOString(), e.timezone);
    const next = new Date(`${local}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return e.starts_on === next.toISOString().slice(0, 10);
  });

  let reminded = 0;
  let unsent = 0;
  for (const event of tomorrow) {
    const { data: regs } = await admin
      .from("parent_registrations")
      .select(`id, parent_name, email, children, access_token, calendar_sequence, ${ADULTS}`)
      .eq("event_id", event.id)
      .is("reminded_at", null);
    for (const r of regs ?? []) {
      // Leave time to finish; whoever's left is counted as unsent.
      if (Date.now() - started > 270_000) {
        unsent++;
        continue;
      }
      const { subject, html, text } = await parentEmail(
        "reminder",
        { ...r, children: r.children as Child[], other_adults: otherAdultNames(r.adults) },
        event,
        parentLink(origin, event.slug, r.access_token),
      );
      if (await sendEmail({ to: r.email, subject, html, text, eventId: event.id })) {
        await admin.from("parent_registrations").update({ reminded_at: new Date().toISOString() }).eq("id", r.id);
        reminded++;
      } else {
        unsent++;
      }
      await pause();
    }
  }
  if (unsent) console.error(`Daily job: ${unsent} parent reminder(s) not sent`);

  // Parent-teacher conferences: remind every parent on each meeting that's
  // tomorrow in the conference's time zone (a conference day, or any day of
  // weekly hours).
  let conferencesReminded = 0;
  let conferencesUnsent = 0;
  const { data: confEvents } = await admin
    .from("events")
    .select("id, slug, name, event_type, starts_on, ends_on, timezone, venue_name, venue_address, created_by")
    .in("event_type", ["conference", "meeting"])
    .eq("status", "published")
    .lte("starts_on", shift(2))
    .gte("ends_on", shift(0));
  for (const event of confEvents ?? []) {
    const local = utcToZonedDate(new Date(started).toISOString(), event.timezone);
    const next = new Date(`${local}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const tomorrow = next.toISOString().slice(0, 10);
    const { data: due } = await withCallPhone((columns) =>
      admin
        .from("conference_bookings")
        .select(`${columns}, access_token`)
        .eq("event_id", event.id)
        .is("reminded_at", null)
        .gte("starts_at", new Date(started).toISOString())
        .lte("starts_at", new Date(started + 2 * 86_400_000).toISOString()),
    );
    const bookings = ((due ?? []) as unknown as (Booking & { access_token: string })[]).filter(
      (b) => utcToZonedDate(b.starts_at, event.timezone) === tomorrow,
    );
    if (!bookings.length) continue;
    const [{ settings: s }, { data: teacherRow }] = await Promise.all([
      loadConferenceSettings(admin, event.id),
      event.created_by ? admin.from("profiles").select("full_name, email").eq("id", event.created_by).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const teacher = { name: teacherRow?.full_name?.trim() || (event.event_type === "meeting" ? "Your organizer" : "Your teacher"), email: teacherRow?.email ?? null };
    // Each person's own video link, where the event makes one (their reminder carries it, or says the organizer will
    // send it), and the organizer told once about any still missing (decision V1).
    const ownProvider = s.video_join === "zoom" || s.video_join === "google" ? s.video_join : null;
    const own = ownProvider ? await ownLinksFor(bookings.filter((b) => b.meeting_mode === "video").map((b) => b.id)) : new Map();
    const noLink = ownProvider ? bookings.filter((b) => b.meeting_mode === "video" && !own.get(b.id)?.link) : [];
    if (ownProvider && noLink.length) {
      const who = listAnd(
        noLink.map((b) => `${b.child_name ? `${b.child_name}'s family` : (b.parents[0]?.name ?? "Someone")} (${displayTime(utcToZonedTime(b.starts_at, event.timezone))})`),
      );
      const to = await notificationEmails(event.id, "bookings", () => (teacher.email ? [teacher.email] : []));
      for (const email of to) {
        await emailLinksMissing({
          to: email,
          provider: ownProvider,
          who,
          kind: event.event_type === "meeting" ? "meeting" : "conference",
          eventName: event.name,
          meetingsUrl: `${origin}/dashboard/events/${event.id}/conferences/meetings`,
          eventId: event.id,
        });
      }
    }
    for (const b0 of bookings) {
      const b = own.has(b0.id) ? { ...b0, own_link: own.get(b0.id) } : ownProvider && b0.meeting_mode === "video" ? { ...b0, own_link: null } : b0;
      if (Date.now() - started > 270_000) {
        conferencesUnsent++;
        continue;
      }
      let all = true;
      for (const p of b.parents) {
        const message = await bookingEmail("reminder", b, event, s, teacher, bookingLink(origin, event.slug, b.access_token), p);
        all = (await sendEmail({ to: p.email, ...message, eventId: event.id })) && all;
        await pause();
      }
      if (all) {
        await admin.from("conference_bookings").update({ reminded_at: new Date().toISOString() }).eq("id", b.id);
        conferencesReminded++;
      } else {
        conferencesUnsent++;
      }
    }
  }
  if (conferencesUnsent) console.error(`Daily job: ${conferencesUnsent} conference reminder(s) not sent`);

  // Volunteers: shifts that start tomorrow in their event's time zone, at published events.
  let volunteersReminded = 0;
  let volunteersUnsent = 0;
  const { data: soon, error: shiftsError } = await admin
    .from("shifts")
    .select("id, starts_at, events!inner(timezone, status)")
    .eq("events.status", "published")
    .gte("starts_at", new Date(started).toISOString())
    .lte("starts_at", new Date(started + 2 * 86_400_000).toISOString());
  if (shiftsError) console.error("Daily job: shifts lookup failed", shiftsError);
  const tomorrowShifts = ((soon ?? []) as unknown as { id: string; starts_at: string; events: { timezone: string } }[]).filter((sh) => {
    const tz = sh.events.timezone;
    const local = utcToZonedDate(new Date(started).toISOString(), tz);
    const next = new Date(`${local}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return utcToZonedDate(sh.starts_at, tz) === next.toISOString().slice(0, 10);
  });
  if (tomorrowShifts.length) {
    const { data: due, error: dueError } = await admin
      .from("volunteer_assignments")
      .select("id")
      .in("shift_id", tomorrowShifts.map((sh) => sh.id))
      .is("reminded_at", null);
    // Before 20261116000000_volunteer_reminders.sql there's nothing to track reminders with.
    if (dueError && !isSchemaError(dueError)) console.error("Daily job: volunteer lookup failed", dueError);
    const everyone = await loadCalendarEntries((due ?? []).map((a) => a.id), false, true);
    const entries = everyone.filter((e) => e.volunteer_email);

    // People with no email of their own who someone signed up on the sign-up page (a parent signing up their child):
    // their shifts go to that person, one email for everyone they signed up. People the event's team added with
    // someone (the walk-up desk, a spreadsheet import; added_on_form false) don't reach that person's inbox.
    const noEmail = everyone.filter((e) => !e.volunteer_email);
    type Contact = { id: string; full_name: string; email: string | null; contact_email?: string | null; access_token: string };
    const theirs = new Map<string, { contact: Contact; list: typeof everyone }>();
    if (noEmail.length) {
      // volunteers(*): added_on_form arrives with the 20270212000000 update (before it, no one is reached this way).
      const { data: links } = await admin
        .from("volunteer_assignments")
        .select("id, volunteers(*)")
        .in("id", noEmail.map((e) => e.assignment_id));
      const contactOf = new Map(
        ((links ?? []) as unknown as { id: string; volunteers: { contact_id: string | null; added_on_form?: boolean } | null }[]).map((l) => [
          l.id,
          l.volunteers?.added_on_form ? (l.volunteers.contact_id ?? null) : null,
        ]),
      );
      const contactIds = [...new Set([...contactOf.values()].filter((id): id is string => Boolean(id)))];
      // Every column: contact_email (a teen's own record, reached at a parent's email) arrives with the 20270212000000 update.
      const { data: contacts } = contactIds.length ? await admin.from("volunteers").select("*").in("id", contactIds) : { data: [] };
      for (const c of (contacts ?? []) as Contact[]) {
        const list = noEmail.filter((e) => contactOf.get(e.assignment_id) === c.id).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
        if (list.length && (c.email ?? c.contact_email)) theirs.set(c.access_token, { contact: c, list });
      }
    }

    const byPerson = new Map<string, typeof entries>();
    for (const e of entries) {
      // One reminder per volunteer record: a teen who used a parent's email gets their own, greeted by name.
      const key = e.access_token;
      byPerson.set(key, [...(byPerson.get(key) ?? []), e]);
    }
    for (const [key, list] of byPerson) {
      // Someone volunteering tomorrow who also signed up a child: one email with both.
      const folded = theirs.get(key)?.list ?? [];
      theirs.delete(key);
      if (Date.now() - started > 270_000) {
        volunteersUnsent += list.length + folded.length;
        continue;
      }
      list.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
      if (await sendShiftReminder(list, list[0].timezone, origin, folded)) {
        await admin
          .from("volunteer_assignments")
          .update({ reminded_at: new Date().toISOString() })
          .in("id", [...list, ...folded].map((e) => e.assignment_id));
        volunteersReminded++;
      } else {
        volunteersUnsent++;
      }
      await pause();
    }
    // Everyone else's children: their own email to the person who signed them up.
    for (const { contact: c, list } of theirs.values()) {
      if (Date.now() - started > 270_000) {
        volunteersUnsent += list.length;
        continue;
      }
      const to = (c.email ?? c.contact_email)!;
      if (await sendContactReminder({ name: c.full_name, email: to, accessToken: c.access_token }, list, list[0].timezone, origin)) {
        await admin
          .from("volunteer_assignments")
          .update({ reminded_at: new Date().toISOString() })
          .in("id", list.map((e) => e.assignment_id));
        volunteersReminded++;
      } else {
        volunteersUnsent++;
      }
      await pause();
    }
  }
  if (volunteersUnsent) console.error(`Daily job: ${volunteersUnsent} volunteer reminder(s) not sent`);

  // Items to bring: one reminder per person for published events that start tomorrow.
  let itemsReminded = 0;
  const today = new Date(started).toISOString().slice(0, 10);
  const { data: itemsDue, error: itemsError } = await admin
    .from("item_signups")
    .select(
      // volunteers(*): contact_email (a teen's own record, reached at a parent's email) arrives with the 20270212000000 update.
      "id, note, volunteer_id, station_items(name, stations(name)), volunteers(*), events!inner(id, name, venue_name, timezone, starts_on, status)",
    )
    .eq("events.status", "published")
    .gte("events.starts_on", today)
    .lte("events.starts_on", new Date(started + 2 * 86_400_000).toISOString().slice(0, 10))
    .is("reminded_at", null);
  // Before 20261231000000_items_to_bring.sql there are no items.
  if (itemsError && !isSchemaError(itemsError)) console.error("Daily job: items lookup failed", itemsError);
  type ItemDue = {
    id: string;
    note: string | null;
    volunteer_id: string;
    station_items: { name: string; stations: { name: string } | null } | null;
    volunteers: { full_name: string; email: string | null; contact_email?: string | null; access_token: string } | null;
    events: { id: string; name: string; venue_name: string | null; timezone: string; starts_on: string };
  };
  const itemsByPerson = new Map<string, ItemDue[]>();
  for (const r of (itemsDue ?? []) as unknown as ItemDue[]) {
    const local = utcToZonedDate(new Date(started).toISOString(), r.events.timezone);
    const next = new Date(`${local}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    if (r.events.starts_on !== next.toISOString().slice(0, 10) || !(r.volunteers?.email ?? r.volunteers?.contact_email)) continue;
    itemsByPerson.set(r.volunteer_id, [...(itemsByPerson.get(r.volunteer_id) ?? []), r]);
  }
  for (const list of itemsByPerson.values()) {
    if (Date.now() - started > 270_000) break;
    const { volunteers: v, events: ev } = list[0];
    const ok = await sendItemsReminder(
      list.map((r) => ({ name: r.station_items?.name ?? "An item", station: r.station_items?.stations?.name ?? "", note: r.note })),
      { name: v!.full_name, email: (v!.email ?? v!.contact_email)!, accessToken: v!.access_token, eventId: ev.id, eventName: ev.name, venueName: ev.venue_name },
      origin,
    );
    if (ok) {
      await admin
        .from("item_signups")
        .update({ reminded_at: new Date().toISOString() })
        .in("id", list.map((r) => r.id));
      itemsReminded++;
    }
    await pause();
  }

  // Band invitations that waited for registration's opening day: sent once it's open.
  const bandInvitesSent = Date.now() - started < 240_000 ? await sendScheduledBandInvites(admin, origin, started + 250_000) : 0;

  // Emails about sign-ups canceled when an organizer hid a part (20270220000000) that failed or stopped partway: the
  // sweep claims each once (rooms' rule: failed, claimed over 10 minutes ago, or waiting over 2 minutes).
  const signupChangesSent = Date.now() - started < 260_000 ? await sendSignupChangeEmails(null, Math.max(0, 265_000 - (Date.now() - started)), origin).catch((e) => (console.error("Sending sign-up change emails failed", e), 0)) : 0;

  // Emails about canceled events that failed or stopped partway (20270323000000); the video job sends them too.
  const eventCancelsSent = Date.now() - started < 260_000 ? await sendEventCancelEmails(null, Math.max(0, 265_000 - (Date.now() - started))).catch((e) => (console.error("Sending emails about canceled events failed", e), 0)) : 0;

  // Volunteer sign-up summaries for the people each event's hosts picked, then forget dropped sign-ups after a week.
  const volunteerSummaries = Date.now() - started < 270_000 ? await sendVolunteerDigests(admin, origin, started) : 0;
  const { error: droppedPurgeError } = await admin.rpc("purge_dropped_shifts");
  if (droppedPurgeError && !isSchemaError(droppedPurgeError)) console.error("purge_dropped_shifts failed", droppedPurgeError);

  // Sign-up offers: any requests no digest has covered yet (a request sends one at most hourly; this catches the rest), and the one reminder a month before a campaign
  // account's free period ends (June 1 for July 31). Other free-period reminders skip accounts with a campaign, so
  // nobody gets two.
  // The booth's email after closing, if the every-few-minutes job didn't send it.
  await sendBoothDayEmail(origin);
  const offerDigests = Date.now() - started < 280_000 ? await flushCampaignDigests(origin) : 0;
  const offerReminders = Date.now() - started < 280_000 ? await sendCampaignReminders(origin, started + 285_000) : 0;

  return NextResponse.json({
    purged: purged ?? 0,
    bookingsPurged: bookingsPurged ?? 0,
    conferencesReminded,
    conferencesUnsent,
    volunteersPurged: volunteersPurged ?? 0,
    emailsPurged: emailsPurged ?? 0,
    ...retention,
    videoMeetings: video,
    reminded,
    unsent,
    volunteersReminded,
    volunteersUnsent,
    itemsReminded,
    volunteerSummaries,
    signupChangesSent,
    eventCancelsSent,
    bandInvitesSent,
    reportEmailsSent: report.sent,
    reportEmailsUnsent: report.unsent,
    offerDigests,
    offerReminders,
    freePeriodRemindersSent: freePeriod.sent,
    kioskPinEmailsSent: kioskPinEmails,
    freePeriodRemindersUnsent: freePeriod.unsent,
  });
}

/** Invitations a host chose before registration opened: each event's, once its registration is open. */
async function sendScheduledBandInvites(admin: ReturnType<typeof createAdminClient>, origin: string, deadline: number) {
  const { data: waiting, error } = await admin
    .from("band_invitations")
    .select("email, invited_by, events(id, slug, name, status, event_type, timezone, starts_on, ends_on, venue_name, band_registration_open, band_registration_deadline, band_registration_opens_on)")
    .is("sent_at", null)
    .is("replaced_by", null)
    // Whatever day they were scheduled for: registration being open is what counts (it may have opened early).
    .not("scheduled_for", "is", null);
  if (error) {
    if (!isSchemaError(error)) console.error("Daily job: waiting band invitations lookup failed", error);
    return 0;
  }
  type Ev = InviteEvent & Parameters<typeof registrationIsOpen>[0];
  const byEvent = new Map<string, { event: Ev; emails: string[]; invitedBy: string | null }>();
  for (const row of (waiting ?? []) as unknown as { email: string; invited_by: string | null; events: Ev | null }[]) {
    if (!row.events || !registrationIsOpen(row.events)) continue;
    const entry = byEvent.get(row.events.id) ?? { event: row.events, emails: [], invitedBy: row.invited_by };
    entry.emails.push(row.email);
    byEvent.set(row.events.id, entry);
  }
  let sent = 0;
  for (const { event, emails, invitedBy } of byEvent.values()) {
    const { data: host } = invitedBy ? await admin.from("profiles").select("full_name").eq("id", invitedBy).maybeSingle() : { data: null };
    sent += await deliverBandInvites({ event, emails, reminder: false, host: host?.full_name ?? "The organizer", origin, stopAt: deadline });
  }
  return sent;
}
