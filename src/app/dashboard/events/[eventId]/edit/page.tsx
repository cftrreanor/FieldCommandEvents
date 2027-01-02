import { volunteerLive } from "@/lib/volunteer-setup-data";
import { loadNewDatePlaces } from "@/lib/duplicate-event";
import { newDateSpotHref } from "@/lib/duplicate-words";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge, Card } from "@/components/ui";
import { SettingsNav, type SettingsSection } from "./settings-nav";
import { TeamRoles } from "../team/team-roles";
import { EVENT_TYPES, bookingWords, eventTypeLabel, groupWords, leadWords, hasBands, hasBooths, hasConferences, hasEnsembles, hasParents, hasRooms, isMeeting, usesJobs, volunteerAreaName } from "@/lib/event-types";
import { conferenceBookedCount } from "@/lib/conference-access";
import { ActionButton } from "../forms";
import { getEventAccess } from "@/lib/data";
import { isPlacesConfigured } from "@/lib/places";
import { missing } from "@/lib/schema-check";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { brand as product } from "@/lib/brand";
import { isSchemaError } from "@/lib/schema-check";
import { saveEmailSetup, saveReplies } from "../../../reply-actions";
import { RepliesForm } from "./replies-form";
import { senderName } from "@/lib/sender-name";
import { saveNotifyRecipients } from "../../../notify-actions";
import { NotifyForm, type TeamMember } from "./notify-form";
import { MAX_EXTRA_EMAILS, notifyKinds, type DigestPrefs, type NotifyKind } from "@/lib/notify-kinds";
import { AUDIENCES, fileHref, fileMeta, isShowing, uploadedLines, type EventFile } from "@/lib/event-files";
import { formatDate, formatDateRange, utcToZonedDate, utcToZonedTime, zoneName } from "@/lib/time";
import { deleteEvent, publishAndOpen, setEventPublished, setEventShowBrand, setEventType, setVolunteerSignupOpen, updateEvent } from "../../../actions";
import { DeleteEventButton } from "../delete-event";
import { CancelEventButton } from "@/components/cancel-event";
import { DuplicatePanel } from "./duplicate-panel";
import { PublishCopyLink } from "../copy-publish";
import { SignupOpensField } from "../signup-opens-field";
import { SuccessToast } from "@/components/toaster";
import { eventToday, signupBadge, signupDayHint, signupDayToast, signupLastDay, signupRangeMessage, signupState, signupWhen } from "@/lib/volunteer-signup";
import { isUnpublishedCopy } from "@/lib/duplicate-event";
import { reopenBandRegistration, setBandRegistrationOpen } from "../../../band-actions";
import { ReopenRegistration } from "../bands/reopen-registration";
import { DemoStart } from "@/components/demo-switcher";
import { personasFor } from "@/lib/demo";
import { isSponsorKind } from "@/lib/sponsors";
import { sponsorsEnabled } from "@/lib/sponsors-data";
import { requireUser } from "@/lib/auth";
import { loadAccountPlan } from "@/lib/plan";
import { deleteFile, prepareUpload, saveFile } from "../../../file-actions";
import { FilesManager } from "./files-manager";
import { asksChildName, loadConferenceSettings } from "@/lib/conference-settings";
import { weeklySummary } from "@/lib/conferences";
import { displayTime } from "@/lib/schedule";
import { EventForm } from "../../_components/event-form";
import { ConferenceDetailsForm } from "../conferences/conference-steps";
import { oneAtATime } from "../conferences/load";
import { SETUP_STEPS, SetupFooter, SetupHeader, setupHref } from "../../_components/setup-steps";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import type { ActionState } from "@/lib/action-state";
import { SavedBy } from "@/components/saved-by";
import { LogoForm } from "@/components/logo-form";
import { SetupLogo } from "../../_components/setup-logo";
import { VisitorDetailsForm } from "../../_components/visitor-details";
import { VolunteerStepOne } from "../../_components/volunteer-step-one";
import { NeedsField, NeedsNoteSlot } from "../../_components/need-boxes";
import { volunteerLimit } from "../../_components/volunteer-limit";
import { loadBrand } from "@/lib/badges";
import { OrgPageEventControl } from "@/components/org-page-switch";
import { loadEventOrgPage } from "@/lib/org-page-summary";
import { possessive } from "@/lib/org-page-words";
import { setupWords, words as kindWords } from "@/lib/kind-words";

export const metadata: Metadata = { title: "Event settings" };
// Step 1 saves as people type; a moved last day waits 30 seconds to settle before the Account Host is emailed. Unchecking
// a part of a live event emails everyone it canceled, all in one go (signup-change-emails), which can take minutes.
export const maxDuration = 300;

const TYPE_SUMMARY = {
  band_contest: "Bands register, get performance times, and are checked in on contest day, alongside your volunteers.",
  group_event: "Groups (choirs, orchestras, teams, and more) register and move through your rooms on a schedule worked out for them, alongside your volunteers.",
  volunteer: "Volunteers, shifts, check-in, and your team only. No band registration or performance schedule.",
  school_visit: "Parents register their children ahead and are checked in at the door with a photo ID, alongside your volunteers. Children's details are seen only by your team and permanently deleted 30 days after the event.",
  conference: "Families book a meeting time with you, in person, on video, or by phone.",
  meeting: "People book a time with you, in person, on video, or by phone, and can bring up to three others.",
};
// No pilot promise on the conference line: a free teacher account is always free, and other accounts' pilots end on
// their own dates (docs/design-decisions/2026-12-02-pilot-dates.md).

// What switching to each kind adds or removes.
const SWITCH_NOTE = {
  band_contest: "Band registration, the performance schedule, and contest day check-in are added.",
  group_event: "Group registration, rooms, and each group's room schedule are added; the single performance order and band check-in stops go away.",
  volunteer: "Band registration, parent registration, and the performance schedule go away; band check-in stops become ordinary sign-ups.",
  school_visit: "Parent registration and door check-in are added (children's details are deleted 30 days after the event); band registration and the performance schedule go away.",
  fair: "Booths and partners by zone, partner check-in, and the public \u201cWhat's at the event\u201d list are added; band registration and the performance schedule go away.",
};

/**
 * Set up or edit an event's global settings: a section menu with one panel at
 * a time (?section=details, files, team, or emails). Type-specific setup
 * (bands, stations, conference times) stays on its own pages. Old ?step=
 * links still land in the right section. A new event's guided setup
 * (?setup=1) walks through the same sections a step at a time.
 */
export default async function EditEventPage({ params, searchParams }: PageProps<"/dashboard/events/[eventId]/edit">) {
  const { eventId } = await params;
  const { step, section: sectionParam, tab, setup: setupParam, signupday } = await searchParams;
  const access = await getEventAccess(eventId);
  if (!access.isHost) redirect(`/dashboard/events/${eventId}`);

  const supabase = await createClient();
  const { data: event } = await supabase
    .from("events")
    .select(
      "id, slug, organization_id, name, status, event_type, created_by, timezone, starts_on, ends_on, window_start, window_end, venue_name, venue_address, venue_place_id, venue_lat, venue_lng, band_registration_open, band_registration_deadline, band_registration_opens_on, public_notes, volunteer_signup_open, volunteer_signup_opens_on, volunteer_signup_opens_at, uses_shifts, uses_items",
    )
    .eq("id", eventId)
    .maybeSingle();
  if (!event) missing();
  // Canceled for good: nothing left to set.
  if (event.status === "canceled") redirect(`/dashboard/events/${eventId}`);
  // Volunteer Leads and Coordinators in the package the account is on now (Free once its package or free period ended).
  const staffIncluded = (await loadAccountPlan(supabase, event.organization_id))?.event_staff !== false;
  const ALL_SECTIONS = ["details", "files", "team", "emails", "more"] as const;
  type Section = (typeof ALL_SECTIONS)[number];
  // Conferences and meetings share no maps or documents: their booking pages and emails have no place for them.
  const SECTIONS = ALL_SECTIONS.filter((x) => x !== "files" || !hasConferences(event.event_type));
  const fromStep: Record<string, Section> = { files: "files", kind: "details", replies: "emails", notifications: "emails" };
  const asked = ALL_SECTIONS.find((x) => x === sectionParam) ?? (typeof step === "string" ? fromStep[step] : undefined);
  const section: Section = asked && SECTIONS.includes(asked) ? asked : "details";
  // The guided setup, step by step (conferences and meetings have their own setup page instead).
  // Volunteer events and band contests set up in three steps (shown by the layout), not the guided Event settings.
  // The Details step of an event set up in steps (opened from the step bar, no section asked for): the step bar is
  // the one menu there. "Event settings" (?section=…) always shows every section, with its own list.
  const steppedSetup =
    hasConferences(event.event_type) || event.event_type === "volunteer" || event.event_type === "band_contest" || hasRooms(event.event_type) || hasParents(event.event_type);
  const stepOnly = steppedSetup && event.status !== "published" && !asked;
  const detailsPlaces = stepOnly ? await loadNewDatePlaces(eventId, "details") : [];
  // A volunteer draft's Details step (round 2, 2026-12-06): the form that saves itself from a name and a date. A copy's
  // "[new date]" places on Details keep today's form, which shows each one.
  // Not once people have signed up (live, though unpublished): then its changes save with Save, as Event settings do.
  if (stepOnly && event.event_type === "volunteer" && detailsPlaces.length === 0 && (await volunteerLive(supabase, eventId)).signedUp === 0) {
    const [viewer, logo] = await Promise.all([requireUser(), loadBrand(event.organization_id)]);
    const { data: isAdmin } = await supabase.rpc("is_org_admin", { org: event.organization_id });
    // A copy says where its checks came from (spec 2026-12-07, screen 04).
    // Only a note: if this read fails, the note is left off and the failure logged.
    const { data: copied, error: copiedError } = await supabase.from("event_copies").select("source_event_id, days_moved").eq("event_id", eventId).is("first_published_at", null).maybeSingle();
    const source = copied?.source_event_id ? await supabase.from("events").select("name").eq("id", copied.source_event_id).maybeSingle() : null;
    if (copiedError || source?.error) console.error("Reading where this copy came from failed", copiedError ?? source?.error);
    const from = (source?.data?.name as string | undefined) ?? undefined;
    // "Copied from Winter Carnival. Every shift moved to Sat, Dec 4, 2027" (built check, copied events).
    const copiedLine = from ? `Copied from ${from}.${copied?.days_moved ? ` Every shift moved to ${formatDate(event.starts_on)}` : ""}`.replace(/\.$/, "") : undefined;
    return (
      <div className="mx-auto max-w-5xl" data-required-marks>
        <VolunteerStepOne
          organizationId={event.organization_id}
          event={event}
          timezone={event.timezone}
          limit={await volunteerLimit(supabase, event.organization_id, viewer.id, eventId)}
          more={isAdmin ? <SetupLogo eventId={eventId} logo={logo.logo} color={logo.color} /> : undefined}
          from={from}
          copiedLine={copiedLine}
        />
      </div>
    );
  }
  // A parent-teacher conference's or meetings event's Details step, phone first (specs 2026-12-08 and 2026-12-10): the
  // name, time zone, and (conferences) child's name, saving as you go through updateEvent as today's form did. Its
  // description stays in Event settings (CB3, M2).
  if (stepOnly && hasConferences(event.event_type)) {
    const w = setupWords(event.event_type);
    const [askChild, one] = await Promise.all([asksChildName(supabase, eventId), oneAtATime(supabase, eventId, event.organization_id, event.event_type)]);
    return (
      // data-sp1: the spacing standard (2026-12-09, SP1): 16 px under the header bar on phones, 12 under the step bar.
      <div className="mx-auto flex min-h-[calc(100dvh-9rem)] max-w-5xl flex-col" data-required-marks data-bar-says-missing data-sp1>
        <h1 className="text-3xl font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{w.detailsTitle}</h1>
        <SavedBy eventId={eventId} area={["details", "files"]} className="mt-1" />
        <ConferenceDetailsForm
          action={updateEvent.bind(null, eventId)}
          organizationId={event.organization_id}
          eventType={event.event_type}
          autosave
          initial={{
            name: event.name,
            timezone: event.timezone,
            askChildName: askChild,
            startsOn: event.starts_on,
            endsOn: event.ends_on,
            startTime: event.window_start ? utcToZonedTime(event.window_start, event.timezone) : "",
            endTime: event.window_end ? utcToZonedTime(event.window_end, event.timezone) : "",
          }}
          next={{ href: `/dashboard/events/${eventId}/conferences/times`, label: "Meeting times" }}
          settingsHref={`/dashboard/events/${eventId}/edit?section=details`}
          oneAtATime={
            one
              ? {
                  line: `${one.pkg ? `Your ${one.pkg} package` : "Your package"} publishes ${w.oneAtATime}. ${one.other.name} is published until it ends ${formatDate(one.other.endsOn, { weekday: undefined, year: undefined })}`,
                  other: one.other.name,
                }
              : null
          }
        />
      </div>
    );
  }
  // A visitor check-in event's Event details step, phone first (owner, 2026-12-24): the name, day, hours, and place; the
  // rest waits under More details. Event settings keeps today's form.
  if (stepOnly && hasParents(event.event_type)) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-9rem)] max-w-5xl flex-col" data-required-marks data-bar-says-missing data-sp1>
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Event details</h1>
        <SavedBy eventId={eventId} area={["details", "files"]} className="mt-1" />
        <VisitorDetailsForm
          action={updateEvent.bind(null, eventId)}
          organizationId={event.organization_id}
          autosave
          venueSearchEnabled={isPlacesConfigured}
          initial={{
            name: event.name,
            timezone: event.timezone,
            startsOn: event.starts_on,
            endsOn: event.ends_on,
            startTime: event.window_start ? utcToZonedTime(event.window_start, event.timezone) : "",
            endTime: event.window_end ? utcToZonedTime(event.window_end, event.timezone) : "",
            description: event.public_notes ?? "",
            venue: { name: event.venue_name, address: event.venue_address ?? "", placeId: event.venue_place_id, lat: event.venue_lat, lng: event.venue_lng },
          }}
          next={{ href: `/dashboard/events/${eventId}/parents`, label: "Parent registration" }}
        />
      </div>
    );
  }
  const guided = setupParam === "1" && !steppedSetup;
  const at = SETUP_STEPS.findIndex((s) => s.id === section);
  const prevStep = guided && at > 0 ? setupHref(eventId, SETUP_STEPS[at - 1].id) : undefined;
  const nextStep = guided && at < SETUP_STEPS.length - 1 ? setupHref(eventId, SETUP_STEPS[at + 1].id) : undefined;
  const stepFooter = guided ? (
    <SetupFooter
      back={prevStep}
      skip={nextStep}
      next={nextStep ? { href: nextStep, label: "Continue" } : { href: `/dashboard/events/${eventId}`, label: "Go to my event" }}
    />
  ) : null;
  // The account's logo for volunteer badges lives with the other uploads, here.
  const badgesHere = !hasConferences(event.event_type);
  const askChildName = hasConferences(event.event_type) ? await asksChildName(supabase, eventId) : true;
  // Conferences and meetings: the day or weekly hours, as set in their setup page.
  const setup = hasConferences(event.event_type) ? (await loadConferenceSettings(supabase, eventId)).settings : null;
  // Only once the day and hours are picked: before that the event's dates are placeholders.
  const when = setup?.times_saved_at
    ? {
        summary: `${
          setup.schedule === "weekly"
            ? `Every week: ${weeklySummary(setup.weekly_hours)} · ${formatDateRange(event.starts_on, event.ends_on)}`
            : `${formatDate(event.starts_on)} · ${displayTime(utcToZonedTime(event.window_start, event.timezone))} – ${displayTime(utcToZonedTime(event.window_end, event.timezone))}`
        } · ${zoneName(event.timezone)}`,
        // Before publishing, the setup step; once published, Meeting setup (the same address takes you there).
        href: `/dashboard/events/${eventId}/conferences/times`,
        setupName: event.status !== "published" ? "Meeting times" : isMeeting(event.event_type) ? "Meeting setup" : "Conference setup",
      }
    : undefined;
  // One logo and color per account; each event can switch them off (true until the 20261220000000 update).
  const [brand, showBrand] = await Promise.all([
    loadBrand(event.organization_id),
    supabase
      .from("events")
      .select("show_brand")
      .eq("id", eventId)
      .maybeSingle()
      .then((r) => (r.data as { show_brand?: boolean } | null)?.show_brand !== false),
  ]);
  const hasBrand = Boolean(brand.logo || brand.color);
  const brandSwitch = hasBrand ? (
    <div className="mt-4 flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm">
        <span className="font-semibold">{showBrand ? "Shown on this event" : "Off for this event"}</span>
        <span className="block text-muted">
          {showBrand
            ? "This event's public pages show your logo and color."
            : "This event's public pages use the standard look, without your logo or color."}
        </span>
      </p>
      <ActionButton action={setEventShowBrand.bind(null, eventId, !showBrand)} variant="secondary">
        {showBrand ? "Hide on this event" : "Show on this event"}
      </ActionButton>
    </div>
  ) : null;
  const [{ count }, { data: fileData }, { count: bandCount }, { count: parentCount }, { count: boothCount }] = await Promise.all([
    supabase.from("shifts").select("id", { count: "exact", head: true }).eq("event_id", eventId),
    supabase
      .from("event_files")
      .select("id, event_id, label, path, file_name, content_type, size_bytes, audiences, visible_from, uploaded_by, uploaded_at")
      .eq("event_id", eventId)
      .order("created_at"),
    supabase.from("bands").select("id", { count: "exact", head: true }).eq("event_id", eventId),
    supabase.from("parent_registrations").select("id", { count: "exact", head: true }).eq("event_id", eventId),
    supabase.from("fair_booths").select("id", { count: "exact", head: true }).eq("event_id", eventId),
  ]);
  // Email settings: who the emails come from, and where replies go (lib/event-sender).
  const admin = createAdminClient();
  const [{ data: replyRow, error: replyError }, { data: creator }, { data: org }] = await Promise.all([
    supabase.from("event_email_settings").select("replies, reply_to, sender_id").eq("event_id", eventId).maybeSingle(),
    event.created_by ? admin.from("profiles").select("full_name, email").eq("id", event.created_by).maybeSingle() : Promise.resolve({ data: null }),
    // Read on the server: a co-host of one event can't read the account itself.
    admin.from("organizations").select("name, account_kind, school").eq("id", event.organization_id).maybeSingle(),
  ]);
  // Only the Account Host deletes events.
  const { data: isAccountHost } = await supabase.rpc("is_org_owner", { org: event.organization_id });
  const conference = hasConferences(event.event_type);
  // Notifications: each kind of email the event sends its organizers, and who gets it.
  const kinds = notifyKinds(event.event_type);
  const [{ data: memberRows }, { data: leadRows }, { data: notifyRows, error: notifyError }] = await Promise.all([
    admin.from("organization_members").select("user_id, role, profiles(full_name, email)").eq("organization_id", event.organization_id),
    admin
      .from("event_staff")
      .select("user_id, role, profiles(full_name, email)")
      .eq("event_id", eventId)
      .in("role", conference ? ["co_host"] : ["co_host", "volunteer_director"]),
    supabase.from("event_notification_recipients").select("kind, member_ids, extra_emails").eq("event_id", eventId),
  ]);
  type PersonRow = { user_id: string; role?: string; profiles: { full_name: string | null; email: string | null } | null };
  const person = (m: PersonRow, role: string): TeamMember => ({
    id: m.user_id,
    name: m.profiles?.full_name?.trim() || m.profiles?.email || "Someone on your team",
    email: m.profiles?.email ?? null,
    role,
  });
  const hostMembers = ((memberRows ?? []) as unknown as PersonRow[])
    .map((m) => person(m, m.role === "owner" ? "Account Host" : "Co-host"))
    .sort((a, b) => Number(b.role === "Account Host") - Number(a.role === "Account Host"));
  const members: TeamMember[] = [
    ...hostMembers,
    ...((leadRows ?? []) as unknown as PersonRow[])
      .filter((l) => !hostMembers.some((h) => h.id === l.user_id))
      .map((l) => person(l, l.role === "co_host" ? "Co-host" : "Volunteer Lead")),
  ];
  const savedKinds = new Map(
    ((notifyRows ?? []) as { kind: NotifyKind; member_ids: string[]; extra_emails: string[] }[]).map((r) => [r.kind, r]),
  );
  // Not saved yet: who gets each kind today (the teacher for bookings, every host for withdrawals, no one for the rest).
  const notifyPicked = Object.fromEntries(
    kinds.map(({ kind }) => [
      kind,
      savedKinds.get(kind)?.member_ids ??
        (kind === "bookings" ? hostMembers.filter((m) => m.id === event.created_by).map((m) => m.id) : kind === "band_withdrew" ? hostMembers.map((m) => m.id) : []),
    ]),
  ) as Partial<Record<NotifyKind, string[]>>;
  const notifyExtras = [...new Set([...savedKinds.values()].flatMap((r) => r.extra_emails))].map((email) => ({
    email,
    kinds: kinds.map((k) => k.kind).filter((k) => savedKinds.get(k)?.extra_emails.includes(email)),
  }));
  const notifySaved = savedKinds.size > 0;
  // What each person's daily volunteer summary includes (none saved before the 20270102000000 update).
  const [me, { data: digestRows }] = await Promise.all([
    requireUser(),
    supabase.from("volunteer_digest_prefs").select("user_id, new_bookings, changes, cancellations").eq("event_id", eventId),
  ]);
  const digestPrefs = Object.fromEntries(
    ((digestRows ?? []) as ({ user_id: string } & DigestPrefs)[]).map(({ user_id, ...p }) => [user_id, p]),
  );
  // Who emails can come from: the account's hosts, each with how the emails would show ("Becca Smith, Boosters via …").
  const senders = ((memberRows ?? []) as unknown as PersonRow[])
    .map((m) => {
      const shown = senderName({
        person: m.profiles?.full_name,
        organization: org?.name,
        school: org?.account_kind === "teacher" ? org.school : null,
      });
      return {
        id: m.user_id,
        label: `${m.profiles?.full_name?.trim() || m.profiles?.email || "Someone on your team"} (${m.role === "owner" ? "Account Host" : "Co-host"})`,
        email: m.profiles?.email ?? null,
        shownAs: `${shown ? `${shown} via ` : ""}${product.name}`,
        owner: m.role === "owner",
      };
    })
    .sort((a, b) => Number(b.owner) - Number(a.owner));
  // Not chosen yet: whoever created the event.
  const savedSender = (replyRow as { sender_id?: string | null } | null)?.sender_id;
  const sender = senders.find((x) => x.id === (savedSender ?? event.created_by)) ?? senders[0];
  const repliesOn = replyRow ? replyRow.replies : true;
  const replyTo = replyRow?.reply_to || sender?.email || (creator?.email as string | undefined) || "";
  const repliesUnavailable = isSchemaError(replyError);
  const bandsHere = hasBands(event.event_type);
  const groupsHere = hasEnsembles(event.event_type);
  // Demo mode adds sample sponsors only where the Sponsors add-on is on.
  const sponsorsHere = section === "more" && isSponsorKind(event.event_type) && (await sponsorsEnabled(event.organization_id));
  const words = groupWords(event.event_type);
  const fileRows = (fileData ?? []) as (EventFile & { uploaded_by: string | null; uploaded_at: string })[];
  const uploaded = await uploadedLines(fileRows, event.timezone);
  const files = fileRows.map((f) => ({
    id: f.id,
    label: f.label,
    meta: fileMeta(f),
    audiences: f.audiences,
    visibleFrom: f.visible_from,
    hiddenNote: isShowing(f, event.timezone) ? null : `Hidden until ${formatDate(f.visible_from!, { year: undefined })}`,
    href: fileHref(f.id),
    uploaded: uploaded.get(f.id) ?? null,
  }));

  // Team: everyone on the tabs (co-hosts of every event, and this event's co-hosts, Volunteer Leads, and
  // Coordinators), counted the same way for everyone who can open this page.
  const [{ count: coHostCount }, { data: eventTeam }] = await Promise.all([
    admin.from("organization_members").select("user_id", { count: "exact", head: true }).eq("organization_id", event.organization_id).eq("role", "admin"),
    admin.from("event_staff").select("user_id, role").eq("event_id", eventId),
  ]);
  const teamCount =
    (coHostCount ?? 0) + new Set((eventTeam ?? []).filter((s) => !conference || s.role === "co_host").map((s) => s.user_id)).size;
  const base = `/dashboard/events/${eventId}/edit`;
  const sections: SettingsSection[] = [
    { id: "details", label: "Event details", done: true, status: eventTypeLabel(event.event_type) },
    { id: "team", label: "Team setup", done: teamCount > 0, status: teamCount ? `${teamCount} ${teamCount === 1 ? "person" : "people"}` : "Optional" },
    { id: "emails", label: kindWords(event.event_type).emailsTab, done: Boolean(replyRow || notifySaved), status: replyRow || notifySaved ? "Saved" : "Default" },
    ...(conference ? [] : [{ id: "files", label: "Maps and documents", done: files.length > 0, status: files.length ? `${files.length} ${files.length === 1 ? "file" : "files"}` : "Optional" }]),
    { id: "more", label: "Publishing and more", done: event.status === "published", status: event.status === "published" ? "Live" : "Draft" },
  ];
  const published = event.status === "published";
  // Volunteer sign-up's state and opening day, for Publishing (volunteer events and fairs).
  const signupDayHere = event.event_type === "volunteer" || event.event_type === "fair";
  const signupNow = signupState(event);
  const signupNowBadge = signupBadge(event);
  // Could it be published again after unpublishing? Not after a plan ends, or once another event takes a one-at-a-time spot.
  const republishBlocked = published && section === "more" ? await republishReason(supabase, eventId) : null;
  // A live event: how many people are in it (booked, signed up, or registered), so unpublishing and deleting
  // say what happens to them (light check, 2026-11-08). Only fetched on Publishing and more.
  const onMore = section === "more";
  // Volunteer events and fairs: whether it's on the organization page, with its switch (read-only for a Co-host of one event).
  const orgPage = onMore ? await loadEventOrgPage(supabase, event) : null;
  const [bookedNow, volunteersNow, bandsNow] = onMore
    ? await Promise.all([
        hasConferences(event.event_type) ? conferenceBookedCount(supabase, eventId) : Promise.resolve(0),
        usesJobs(event.event_type)
          ? supabase.from("volunteers").select("id", { count: "exact", head: true }).eq("event_id", eventId).then((r) => r.count ?? 0)
          : Promise.resolve(0),
        hasEnsembles(event.event_type)
          ? supabase.from("bands").select("id", { count: "exact", head: true }).eq("event_id", eventId).is("scratched_at", null).then((r) => r.count ?? 0)
          : Promise.resolve(0),
      ])
    : [0, 0, 0];
  const people = (n: number, one: string, many: string) => (n === 1 ? `1 ${one} has` : `${n} ${many} have`);
  // What unpublishing stops, in each kind's own words, and what happens to the people already in it.
  const unpublishIntro = hasConferences(event.event_type)
    ? `Your booking page is live${bookedNow ? `, and ${people(bookedNow, "person", "people")} booked` : ""}. Unpublishing hides the page and stops new bookings.${bookedNow ? " Their times stay booked, and nobody is emailed." : " Nobody is emailed."}`
    : event.event_type === "band_contest"
      ? `Your event is live${bandsNow || volunteersNow ? `, and ${[bandsNow ? people(bandsNow, "band", "bands").replace(/ ha(s|ve)$/, "") : null, volunteersNow ? people(volunteersNow, "volunteer", "volunteers").replace(/ ha(s|ve)$/, "") : null].filter(Boolean).join(" and ")} ${bandsNow + volunteersNow === 1 ? "has" : "have"} signed up` : ""}. Unpublishing hides its public pages and closes band registration and volunteer sign-up.${bandsNow || volunteersNow ? " They stay registered and signed up, and nobody is emailed." : " Nobody is emailed."} After you publish again, open volunteer sign-up again from the event page.`
      : hasRooms(event.event_type)
        ? `Your festival is live.${[
            bandsNow ? ` ${bandsNow === 1 ? "1 group has" : `${bandsNow} groups have`} registered` : "",
            volunteersNow ? `${bandsNow ? " and" : ""} ${volunteersNow === 1 ? "1 volunteer has" : `${volunteersNow} volunteers have`} signed up` : "",
          ].join("")}${bandsNow || volunteersNow ? "." : ""} Unpublishing hides the festival page and closes group registration and volunteer sign-up.${bandsNow || volunteersNow ? " They stay registered and signed up, and nobody is emailed." : " Nobody is emailed."}`
      : event.event_type === "volunteer"
        ? `Your event is live${volunteersNow ? `, and ${people(volunteersNow, "volunteer", "volunteers")} signed up` : ""}. Unpublishing hides its public pages and closes volunteer sign-up.${volunteersNow ? " They keep their shifts, and nobody is emailed." : " Nobody is emailed."}`
        : hasParents(event.event_type)
          ? `Your event is live${parentCount ? `, and ${people(parentCount, "family", "families")} registered` : ""}. Unpublishing hides its public pages and closes parent registration and volunteer sign-up.${parentCount ? " Families stay registered, and nobody is emailed." : " Nobody is emailed."} Publishing again opens parent registration again.`
        : "Your event is live. Unpublishing hides its public pages and stops every sign-up and registration. Nobody is emailed.";
  // Canceling (RL8): once it was published, until its first day. The same check as the window's own.
  const canCancel = section === "more" && (await cancelable(eventId));
  // Deleting: what goes with it.
  const deleteWhat = hasConferences(event.event_type) && bookedNow
    ? `Removes the event and its ${bookedNow === 1 ? "1 booking" : `${bookedNow} bookings`}.`
    : hasEnsembles(event.event_type) && (bandsNow || volunteersNow)
      ? `Removes the event and its ${[bandsNow ? `${bandsNow} registered ${bandsNow === 1 ? words.one : words.many}` : null, volunteersNow ? (volunteersNow === 1 ? "1 volunteer" : `${volunteersNow} volunteers`) : null].filter(Boolean).join(" and ")}.`
      : usesJobs(event.event_type) && volunteersNow
        ? `Removes the event and its ${volunteersNow === 1 ? "1 volunteer" : `${volunteersNow} volunteers`}.`
        : null;
  // A live festival's registration: open, closed early (reopens until the deadline), or past its deadline (reopens with a new one).
  const today = utcToZonedDate(new Date().toISOString(), event.timezone);
  const regDeadline = event.band_registration_deadline as string | null;
  const regPast = Boolean(regDeadline && regDeadline < today);
  const festivalRegistration = {
    state: regPast ? ("past" as const) : event.band_registration_open ? ("open" as const) : ("closed" as const),
    until: regDeadline ? `the end of ${formatDate(regDeadline, { year: undefined })}` : "you close it",
    intro: regPast
      ? `Registration closed at the end of ${formatDate(regDeadline!, { year: undefined })}. To give directors more time, reopen it with a new deadline before the festival.`
      : event.band_registration_open
        ? `Open${regDeadline ? ` through ${formatDate(regDeadline, { year: undefined })}` : ""}. It closes on its own after the deadline. Close it early if your festival is full.`
        : `Closed early. ${regDeadline ? `You can reopen it until ${formatDate(regDeadline, { year: undefined })}.` : "You can reopen it any time."}`,
    affected: `Directors can't register, change, or withdraw a group until you reopen it.${bandsNow ? ` The ${bandsNow === 1 ? "1 group" : `${bandsNow} groups`} already registered keep their place.` : ""} The registration link says registration is closed. Nobody is emailed. You can reopen it here.`,
  };
  const afterUnpublish = republishBlocked
    ? `${republishBlocked} If you unpublish it, you can't publish it again until that changes.`
    : "You can publish again at any time.";
  // Demo mode, for FieldCommand admins (src/lib/demo.ts).
  const demo =
    section === "more" && (await supabase.rpc("is_platform_admin")).data
      ? {
          active: Boolean(
            (await createAdminClient().from("demo_events").select("event_id").eq("owner_id", (await requireUser()).id).eq("event_id", eventId).maybeSingle()).data,
          ),
        }
      : null;
  const conferenceHere = conference;
  const booking = bookingWords(event.event_type);
  const signupDayNote = signupDayToast(signupday, event);

  // Volunteer events', conferences', and Meetings' Event settings follow the spacing standard (2026-12-09, SP1);
  // other kinds keep theirs for now.
  const sp1 = event.event_type === "volunteer" || hasConferences(event.event_type);
  return (
    // data-required-marks: a small asterisk on each box that has to be filled in (globals.css).
    <div className="mx-auto max-w-5xl" data-required-marks data-sp1={sp1 || undefined}>
      {/* New dates moved or cleared volunteer sign-up's opening day: said once, after Save. */}
      {signupDayNote && <SuccessToast message={signupDayNote} />}
      {guided ? (
        <SetupHeader current={section} back={{ href: `/dashboard/events/${eventId}`, label: "Save and finish later", guard: true }} />
      ) : (
        <>
          {/* The Details step has no "Back to" link (it would jump ahead to Publish); Event settings opened during setup goes back to the steps. */}
          {!stepOnly && (
            <Link
              href={`/dashboard/events/${eventId}`}
              className={sp1 ? "inline-flex min-h-11 items-center self-start text-sm text-muted hover:text-foreground [overflow-wrap:anywhere]" : "mb-3 inline-block text-sm text-muted hover:text-foreground"}
            >
              ← {!published && steppedSetup ? "Back to setup" : `Back to ${event.name}`}
            </Link>
          )}
          <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">{stepOnly ? "Event details" : "Event settings"}</h1>
          <SavedBy eventId={eventId} area={["details", "files"]} className="mt-2" />
          {/* Only where there are boxes to fill in. */}
          {section !== "more" && <p className="mt-1 text-sm text-muted">Boxes marked * are required.</p>}
          {event.event_type === "volunteer" && <NeedsNoteSlot eventId={eventId} />}
        </>
      )}
      {/* A meetings draft's Details step: the step bar is the one menu, so no second one beside it (decisions 2026-11-08). */}
      <div className={`${sp1 ? "mt-2 sm:mt-3" : "mt-6"}${guided || stepOnly ? "" : " lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-8"}`}>
        {!guided && !stepOnly && <SettingsNav sections={sections} current={section} base={base} tight={sp1} />}
        <div id="settings-panel" className={`min-w-0 ${sp1 ? "space-y-3 sm:space-y-4" : "space-y-6"}`}>
          {section === "details" && (
            <>
              <Panel
                tight={sp1}
                title="Event details"
                intro={
                  when
                    ? `The name and time zone everyone sees. The day or weekly hours are set in ${when.setupName}.`
                    : setup
                      ? "The name and time zone everyone sees."
                      : "The name, dates, times, and venue everyone sees."
                }
              >
                <EventForm
                  action={updateEvent.bind(null, eventId)}
                  organizationId={event.organization_id}
                  initial={{
                    name: event.name,
                    startsOn: event.starts_on,
                    endsOn: event.ends_on,
                    // A volunteer draft can be saved before its times are in.
                    startTime: event.window_start ? utcToZonedTime(event.window_start, event.timezone) : "",
                    endTime: event.window_end ? utcToZonedTime(event.window_end, event.timezone) : "",
                    timezone: event.timezone,
                    venue: {
                      name: event.venue_name,
                      address: event.venue_address ?? "",
                      placeId: event.venue_place_id,
                      lat: event.venue_lat,
                      lng: event.venue_lng,
                    },
                    askChildName,
                    // Every event has a Description box (owner, 2026-11-20).
                    description: event.public_notes ?? "",
                  }}
                  venueSearchEnabled={isPlacesConfigured}
                  submitLabel={guided ? "Save and continue" : "Save changes"}
                  hasShifts={(count ?? 0) > 0}
                  eventType={event.event_type}
                  when={when}
                  stickySave={!guided}
                  autosave={!guided && !published}
                  next={
                    stepOnly && detailsPlaces.length
                      ? // A duplicated draft's "[new date]" left on Details: Next goes there first.
                        { href: newDateSpotHref(`/dashboard/events/${eventId}`, detailsPlaces[0]), label: "Next up: Add the new date" }
                      : stepOnly
                      ? event.event_type === "volunteer"
                        ? !event.uses_shifts && event.uses_items
                          ? { href: `/dashboard/events/${eventId}/things`, label: "Next up: Items to bring" }
                          : { href: `/dashboard/events/${eventId}/volunteering`, label: "Next up: Jobs and shifts" }
                        : event.event_type === "band_contest"
                          ? { href: `/dashboard/events/${eventId}/bands`, label: "Next up: Band registration" }
                          : hasRooms(event.event_type)
                            ? { href: `/dashboard/events/${eventId}/rooms`, label: "Next up: Rooms and schedule" }
                          : { href: `/dashboard/events/${eventId}/conferences/times`, label: "Next up: Meeting times" }
                      : undefined
                  }
                  setup={guided ? { next: nextStep } : undefined}
                  needs={
                    event.event_type === "volunteer" ? (
                      <NeedsField eventId={eventId} initial={{ shifts: event.uses_shifts === true, items: event.uses_items === true }} published={event.status === "published"} />
                    ) : undefined
                  }
                  extra={guided && badgesHere ? <SetupLogo eventId={eventId} logo={brand.logo} color={brand.color} /> : undefined}
                />
              </Panel>

              {/* In the guided setup, the logo sits in the details step's own box, above Save and continue. */}
              {badgesHere && !guided && (
                <Panel tight={sp1} id="logo" title="Logo and color">
                  <p className="text-sm text-muted">
                    {/* Each kind hears where its logo shows first (light check, 2026-11-08). */}
                    {event.event_type === "band_contest"
                      ? "One logo for your account, shown next to ours on your registration page and each band's page, and printed on volunteer badges."
                      : "One logo for your account, shown next to ours at the top of your public event pages and printed on volunteer badges."}{" "}
                    Print badges from{" "}
                    <Link href={`/dashboard/events/${eventId}/volunteering/badges`} className="font-medium text-brand underline">
                      {volunteerAreaName(event.event_type)}
                    </Link>
                    .
                  </p>
                  <div className="mt-3">
                    <LogoForm eventId={eventId} logo={brand.logo} color={brand.color} />
                  </div>
                  {brandSwitch}
                </Panel>
              )}
              {/* Conferences don't set the logo here, but can switch off the one the account has. */}
              {!badgesHere && hasBrand && !guided && (
                <Panel tight={sp1} id="logo" title="Your account's logo and color" intro="Set on your account's other events. You can leave them off this one.">
                  {brandSwitch}
                </Panel>
              )}

            </>
          )}

          {section === "files" && (
            <Panel
                tight={sp1}
              title="Maps and documents"
              intro={
                groupsHere
                  ? `Share a ${bandsHere ? "stadium" : "building"} map, parking map, or director packet. Choose who sees each one: the public page, ${words.one} directors, volunteers, or your team.`
                  : "Share a site map, parking map, or volunteer guide. Choose who sees each one: the public page, volunteers, or your team."
              }
            >
              <FilesManager
                files={files}
                audiences={groupsHere ? AUDIENCES : AUDIENCES.filter((a) => a.value !== "directors")}
                prepareUpload={prepareUpload.bind(null, eventId)}
                saveFile={saveFile.bind(null, eventId)}
                deleteFile={deleteFile.bind(null, eventId)}
                canNotify={bandsHere}
              />
            </Panel>
          )}
          {section === "files" && stepFooter}

          {section === "team" && (
            <div>
              <h2 className="text-xl font-semibold">Team setup</h2>
              <p className="mb-4 mt-1 text-sm text-muted">
                {conference
                  ? // One sentence for who sees bookings (R20), then what Co-hosts can do.
                    `${setupWords(event.event_type).whoSees}. Co-hosts can also reschedule or cancel meetings.`
                  : `Everyone helping you run ${event.name}, one tab per role.${
                      // Only when the package the account is on now includes them (account_plan.event_staff).
                      staffIncluded
                        ? ` ${leadWords(event.event_type).many} can also be added from each ${usesJobs(event.event_type) ? `job in ${volunteerAreaName(event.event_type)}` : "sign-up in Volunteer Setup"}.`
                        : ""
                    }`}
              </p>
              <TeamRoles eventId={eventId} roles={conference ? ["hosts"] : ["hosts", "volunteer-leads", "section-leads"]} open={typeof tab === "string" ? tab : null}
                href={(t) => `${guided ? setupHref(eventId, "team") : `/dashboard/events/${eventId}/edit?section=team`}&tab=${t}`}
              />
              {stepFooter}
            </div>
          )}

          {section === "emails" && (
            <EmailStep setup={guided} action={saveEmailSetup.bind(null, eventId, nextStep ?? `/dashboard/events/${eventId}`)} back={prevStep} skip={nextStep}>
              <Panel
                tight={sp1}
                title="Who emails come from"
                intro="Everyone who gets an email about this event sees this name. Pick who it's from, and whether people can reply."
              >
                {repliesUnavailable ? (
                  <p className="text-sm text-muted">
                    A database update is needed before this can be set up. See “Applying database updates” in the setup guide.
                  </p>
                ) : (
                  <RepliesForm
                    bare={guided}
                    action={saveReplies.bind(null, eventId)}
                    replies={repliesOn}
                    replyTo={replyTo}
                    senders={senders.map(({ id, label, shownAs }) => ({ id, label, shownAs }))}
                    sender={sender?.id ?? null}
                    who={
                      conference
                        ? "Families"
                        : groupsHere
                          ? `${words.one[0].toUpperCase()}${words.one.slice(1)} directors and volunteers`
                          : hasParents(event.event_type)
                            ? "Families and volunteers"
                            : "Volunteers"
                    }
                  />
                )}
              </Panel>

              <Panel
                tight={sp1}
                id="notifications"
                title="Who gets notifications"
                intro="Pick who gets each kind of email about this event. Volunteers, families, and directors get their own emails either way."
              >
                {isSchemaError(notifyError) ? (
                  <p className="text-sm text-muted">
                    A database update is needed before notifications can be set up. See “Applying database updates” in the setup guide.
                  </p>
                ) : (
                  <>
                    <NotifyForm
                      bare={guided}
                      action={saveNotifyRecipients.bind(null, eventId)}
                      kinds={kinds}
                      members={members}
                      picked={notifyPicked}
                      extras={notifyExtras}
                      max={MAX_EXTRA_EMAILS}
                      digestPrefs={digestPrefs}
                      vol={event.event_type === "volunteer"}
                      meId={me.id}
                    />
                    <p className="mt-3 text-sm text-muted">
                      Someone missing?{" "}
                      <Link href={guided ? setupHref(eventId, "team") : `${base}?section=team`} className="font-medium text-brand underline">
                        Add them in Team setup
                      </Link>
                      .
                    </p>
                  </>
                )}
              </Panel>
            </EmailStep>
          )}

          {section === "more" && (
            <>
              {/* Near the top, well away from Delete. */}
              {!guided && <DuplicatePanel event={{ id: eventId, name: event.name, event_type: event.event_type, organization_id: event.organization_id }} />}
              <Panel
                tight={sp1}
                title="Publishing"
                intro={
                  published
                    ? `${unpublishIntro} ${afterUnpublish}`
                    : guided
                      ? "Ready for people to see it? Publish now and your event page goes live. You can also publish later from your event page."
                      : "Your event isn't published yet. Publish it from the event page when you're ready."
                }
              >
                {!published && guided && (await isUnpublishedCopy(eventId)) ? (
                  // A copy never published: its publish window, where who gets emailed is chosen.
                  <PublishCopyLink eventId={eventId} version={event.event_type === "volunteer" ? "now" : event.event_type === "band_contest" || event.event_type === "group_event" ? "register" : "plain"}>
                    Publish event
                  </PublishCopyLink>
                ) : !published && guided ? (
                  <ActionButton action={publishAndOpen.bind(null, eventId)} variant="go" pendingText="Publishing…">
                    Publish event
                  </ActionButton>
                ) : published ? (
                  <ActionButton
                    action={setEventPublished.bind(null, eventId, false)}
                    // Reversible, so an outline: red is kept for deleting.
                    variant="secondary"
                    confirmMessage={`Unpublish? ${unpublishIntro} ${afterUnpublish}`}
                  >
                    Unpublish event
                  </ActionButton>
                ) : (
                  <Link href={`/dashboard/events/${eventId}#publish`} className="inline-flex min-h-11 items-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand">
                    Go to Publish
                  </Link>
                )}
                {/* Volunteer events and fairs: the day sign-up opens by itself, whenever it isn't open now (owner decision 2, 2026-11-20).
                    Live, the label comes first, then its badge, with "Open sign-up now" beside the day while it waits. */}
                {signupDayHere && signupNow !== "open" && (
                  <div className="mt-5 border-t border-border pt-4">
                    {signupNow !== "draft" && (
                      <p className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold">Volunteer sign-up</span>
                        <Badge tone={signupNowBadge.tone}>{signupNowBadge.text}</Badge>
                      </p>
                    )}
                    <SignupOpensField
                      eventId={eventId}
                      initial={event.volunteer_signup_opens_on ?? ""}
                      initialTime={event.volunteer_signup_opens_at}
                      withTime={event.event_type === "volunteer"}
                      timezone={event.timezone}
                      today={eventToday(event.timezone)}
                      lastDay={signupLastDay(event)}
                      rangeMessage={signupRangeMessage(event, signupLastDay(event))}
                      firstDay={event.event_type === "volunteer" ? event.starts_on : null}
                      live={published}
                      hint={signupDayHint(signupNow, event.event_type === "volunteer")}
                      aside={
                        signupNow === "later" && (
                          <ActionButton
                            action={setVolunteerSignupOpen.bind(null, eventId, true)}
                            variant="secondary"
                            pendingText="Opening…"
                            confirmMessage={`Open volunteer sign-up now? Volunteers can sign up from today instead of ${signupWhen(event)}. Nobody is emailed.`}
                            confirmLabel="Open sign-up now"
                          >
                            Open sign-up now
                          </ActionButton>
                        )
                      }
                    />
                  </div>
                )}
              </Panel>

              {orgPage && (
                <Panel
                tight={sp1}
                  id="organization-page"
                  title="Organization page"
                  intro={`${possessive(orgPage.orgName)} public page of volunteer events and fairs, and the “More ways to help” on other events’ sign-up pages.`}
                >
                  <OrgPageEventControl
                    layout="stack"
                    eventId={eventId}
                    eventName={event.name}
                    orgName={orgPage.orgName}
                    status={orgPage.status}
                    need={orgPage.need}
                    orgPageHref={orgPage.status.can_change ? `/dashboard/organization?org=${event.organization_id}` : undefined}
                    draft={event.status !== "published"}
                  />
                  {orgPage.status.can_change && orgPage.status.page_on && (
                    <>
                      <p className="mt-3 text-sm leading-6">
                        {event.status === "published" ? "Off: it leaves your page, and anyone with the link can still open it." : "Off: it stays off your page when you publish."}
                      </p>
                      {/* Its own line (built-page review). */}
                      <p>
                        <Link href={`/dashboard/organization?org=${event.organization_id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4">
                          Go to Organization page
                        </Link>
                      </p>
                    </>
                  )}
                </Panel>
              )}

              {/* A live festival closes (and reopens) registration here, away from its event page (owner, 2026-11-11). */}
              {published && hasRooms(event.event_type) && (
                <Panel tight={sp1} id="registration" title="Group registration" intro={festivalRegistration.intro}>
                  <div className="flex flex-wrap items-center gap-2">
                    {festivalRegistration.state === "open" ? (
                      <ActionButton
                        action={setBandRegistrationOpen.bind(null, eventId, false)}
                        // Reversible, so an outline: the confirm window says who's affected.
                        variant="secondary"
                        pendingText="Closing…"
                        confirmMessage={`Close group registration? ${festivalRegistration.affected}`}
                        confirmLabel="Close registration"
                      >
                        Close registration
                      </ActionButton>
                    ) : festivalRegistration.state === "closed" ? (
                      <ActionButton
                        action={setBandRegistrationOpen.bind(null, eventId, true)}
                        variant="secondary"
                        pendingText="Reopening…"
                        confirmMessage={`Reopen group registration? Directors can register, change, or withdraw a group again until ${festivalRegistration.until}. Nobody is emailed.`}
                        confirmLabel="Reopen registration"
                      >
                        Reopen registration
                      </ActionButton>
                    ) : (
                      <ReopenRegistration action={reopenBandRegistration.bind(null, eventId)} today={today} deadlineRequired />
                    )}
                  </div>
                </Panel>
              )}

              <Panel tight={sp1} id="kind" title="Kind of event" intro="What the event is for decides which pages and tools it has.">
                <div className="space-y-3">
                  <p>
                    This is {isMeeting(event.event_type) ? "for " : "a "}<strong>{event.event_type === "conference" ? "parent-teacher conference" : event.event_type === "volunteer" ? "volunteer event" : eventTypeLabel(event.event_type).toLowerCase()}</strong>.{" "}
                    <span className="text-muted">{(TYPE_SUMMARY[event.event_type as keyof typeof TYPE_SUMMARY] ?? TYPE_SUMMARY.band_contest)}</span>
                  </p>
                  {hasConferences(event.event_type) ? (
                    <p className="text-sm text-muted">
                      {isMeeting(event.event_type) ? "Meetings stay meetings" : "A conference stays a conference"}. For another kind of event, create a new one.
                    </p>
                  ) : groupsHere && (bandCount ?? 0) > 0 ? (
                    <p className="text-sm text-muted">
                      {bandCount} {bandCount === 1 ? `${words.one} has` : `${words.many} have`} registered, so this has to stay a{" "}
                      {eventTypeLabel(event.event_type).toLowerCase()}.
                    </p>
                  ) : hasBooths(event.event_type) && (boothCount ?? 0) > 0 ? (
                    <p className="text-sm text-muted">This fair has booths and partners, so it has to stay a school fair.</p>
                  ) : hasParents(event.event_type) && (parentCount ?? 0) > 0 ? (
                    <p className="text-sm text-muted">
                      {parentCount} parent{parentCount === 1 ? " has" : "s have"} registered, so this has to stay a school visitor event.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {EVENT_TYPES.filter((t) => t.value !== (event.event_type ?? "band_contest") && !hasConferences(t.value)).map((t) => (
                        <ActionButton
                          key={t.value}
                          action={setEventType.bind(null, eventId, t.value)}
                          variant="secondary"
                          confirmMessage={`Make this a ${t.label.toLowerCase()}? ${SWITCH_NOTE[t.value as keyof typeof SWITCH_NOTE]} Volunteers and shifts stay as they are.`}
                        >
                          Make it a {t.label.toLowerCase()}
                        </ActionButton>
                      ))}
                    </div>
                  )}
                </div>
              </Panel>

              {demo && !guided && (
                <Panel tight={sp1} title="Try it as someone else">
                  <div className="space-y-3">
                  <p className="text-sm leading-6 text-muted">
                    {conferenceHere
                      ? booking.child
                        ? "Show a teacher how conferences work, as the teacher or as a parent booking a time."
                        : "Show how meetings work, as the organizer or as someone booking a time."
                      : "See this event the way each person on it does, without switching emails."}
                  </p>
                  <details className="text-sm leading-6 text-muted">
                    <summary className="cursor-pointer font-medium text-foreground">How demo works</summary>
                    {conferenceHere ? (
                      <div className="mt-2 space-y-2">
                        <p>
                          {booking.child ? (
                            <>
                              Tap <strong className="text-foreground">Teacher</strong> to see it as the teacher, or{" "}
                              <strong className="text-foreground">Parent</strong> to see the booking page a family gets (publish the conference first).
                            </>
                          ) : (
                            <>
                              Tap <strong className="text-foreground">Organizer</strong> to see it as yourself, or{" "}
                              <strong className="text-foreground">Someone booking</strong> to see the booking page people get (publish your meetings first).
                            </>
                          )}
                          A bar at the top switches between them; <strong className="text-foreground">Back to me</strong> returns you here.
                        </p>
                        <p>
                          The first time, about two of every three meeting times fill with sample {booking.child ? "families" : "people"} (up
                          to eight). If there are no meeting times yet, sample ones are set up (15-minute meetings, their choice of how to
                          meet, Room 214). Sample {booking.child ? "families" : "people"} never get emails, and <strong className="text-foreground">Remove demo people</strong> takes all of it back off.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-2 space-y-2">
                        <p>
                          Tap a role and this browser signs in as a demo person in that role: a co-host, a Volunteer Lead, a Coordinator (of
                          the first stations),{groupsHere && <> the director of &ldquo;Demo High School&rdquo;,</>} a volunteer with a shift,
                          or a parent looking at the public page. A bar at the top switches roles; <strong className="text-foreground">Back to me</strong>{" "}
                          takes the demo people and sample data back off and returns you here, still signed in.
                        </p>
                        <p>
                          The first time, the event fills with sample data for its kind: sign-ups and shifts with a dozen volunteers
                          {bandsHere ? ", six bands" : groupsHere ? ", five groups and three rooms" : ""}
                          {event.event_type === "school_visit" ? ", and 400 sample families with one to three children each" : ""}
                          {event.event_type === "fair" ? ", eight booths across four zones" : ""}
                          {sponsorsHere ? ", and nine made-up sponsors with logos at four levels (unless it has sponsors already)" : ""}. Use a practice event: the demo people
                          really are on it. Sample people never get emails, and <strong className="text-foreground">Remove demo people</strong>{" "}
                          takes all of it back off.
                        </p>
                      </div>
                    )}
                  </details>
                  <DemoStart eventId={eventId} personas={personasFor(event.event_type)} active={demo.active} />
                  </div>
                </Panel>
              )}

              {guided ? (
                stepFooter
              ) : (
                canCancel && (
                  <Panel tight={sp1} title="Cancel this event" intro="Its page will say it's canceled, and nobody can sign up anymore. You choose whether we email the people who signed up. You can't undo it.">
                    <CancelEventButton id={eventId} name={event.name} />
                  </Panel>
                )
              )}
              {!guided && isAccountHost && (
                <Panel tight={sp1} title="Delete this event" intro={`${deleteWhat ?? "Removes the event and everything in it."} This can't be undone.`}>
                  <DeleteEventButton name={event.name} action={deleteEvent.bind(null, eventId)} />
                </Panel>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Whether its hosts can cancel it now: it was published at some point, and its first day hasn't come. */
async function cancelable(eventId: string) {
  const user = await requireUser();
  const { data, error } = await createAdminClient().rpc("event_cancel_preview", { p_event: eventId, p_user: user.id });
  // Before the 20270323000000 update there's nothing to cancel with.
  if (error && !isSchemaError(error)) console.error("Checking whether an event can be canceled failed", error.message);
  return Boolean(data && !(data as { no: string | null }).no);
}

/** One titled card in a settings section. */
function Panel({ id, title, intro, tight = false, children }: { id?: string; title: string; intro?: string; tight?: boolean; children: React.ReactNode }) {
  // tight: a volunteer event (spacing standard 2026-12-09, SP1): heading 1.25 line height, 8 (12) to the boxes.
  return (
    <Card id={id} className="scroll-mt-6">
      <h2 className={`text-lg font-semibold${tight ? " leading-tight" : ""}`}>{title}</h2>
      {intro && <p className="mt-1 text-sm text-muted">{intro}</p>}
      <div className={tight ? "mt-2 sm:mt-3" : "mt-4"}>{children}</div>
    </Card>
  );
}

/**
 * Email settings: each form saves on its own, or in the guided setup, one form
 * around both that Continue saves before the next step.
 */
function EmailStep({
  setup,
  action,
  back,
  skip,
  children,
}: {
  setup: boolean;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  back?: string;
  skip?: string;
  children: React.ReactNode;
}) {
  if (!setup) return <>{children}</>;
  return (
    <ActionForm action={action} resetOnSuccess={false} className="space-y-6">
      {/* Where to go once saved: the next step, or wherever Back or Save and finish later was pressed. */}
      <input type="hidden" name="next" value="" />
      {children}
      <SetupFooter back={back} skip={skip} submit={<SubmitButton pendingText="Saving…">Continue</SubmitButton>} />
    </ActionForm>
  );
}

/**
 * Why this live event couldn't be published again if it were unpublished now
 * (org_can_publish answers as if it were a draft), or null when it could.
 */
async function republishReason(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("org_can_publish", { p_event: eventId });
  return !error && typeof data === "string" ? data : null;
}
