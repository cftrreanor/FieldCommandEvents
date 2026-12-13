import { loadVolunteerSetup } from "@/lib/volunteer-setup-data";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { Badge, Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { isSchemaError } from "@/lib/schema-check";
import { ALL_DIGEST, type DigestPrefs } from "@/lib/notify-kinds";
import { loadNotifyRecipients } from "@/lib/notify-recipients";
import { saveMyDigestPrefs } from "../../../notify-actions";
import { DigestCard } from "./digest-card";
import { getEventAccess, getOrigin } from "@/lib/data";
import { rosterPhone } from "@/lib/roster-phone";
import { missing } from "@/lib/schema-check";
import { isUnpublishedCopy, loadCopyCoordinators, loadNewDatePlaces } from "@/lib/duplicate-event";
import { newDateSpotHref } from "@/lib/duplicate-words";
import { PublishCopyLink } from "../copy-publish";
import { createClient } from "@/lib/supabase/server";
import { loadAccountPlan } from "@/lib/plan";
import { staffClosedWords, SUBJECT_STAFF } from "@/lib/team-words";
import { EmailWords } from "@/components/email-words";
import { eachDate, formatDate, formatTimeRange, utcToZonedDate, utcToZonedTime } from "@/lib/time";
import { importVolunteers } from "@/app/dashboard/import-actions";
import { SpreadsheetImport } from "@/components/spreadsheet-import";
import { importFields, type Choice } from "@/lib/imports";
import { createStation, moveCheckpoint, publishAndOpenSignups, setVolunteerSignupOpen } from "../../../actions";
import { ActionButton, CopyLinkButton, NewStationForm, type LeadOption } from "../forms";
import { VolunteerCopyButton } from "@/components/volunteer-copy-button";
import { copyStyle } from "@/lib/volunteer-copy";
import { StationTabs, UnsavedChangesProvider } from "./station-steps";
import { NewDatesElsewhere } from "@/components/new-date-note";
import {
  eventToday,
  jobsBadge,
  signupBadge,
  signupDayHint,
  signupLastDay,
  signupOpensAt,
  signupOpensLaterOn,
  signupRangeMessage,
  signupState,
  signupWhen,
} from "@/lib/volunteer-signup";
import { RefreshAt } from "@/components/auto-refresh";
import { SignupOpensField } from "../signup-opens-field";
import { FAIR_ZONES, hasBands, hasBooths, hasRooms, leadWords, usesJobs, volunteerAreaName } from "@/lib/event-types";
import { kindLabel, sortStations } from "@/lib/contest-day";
import { CheckInOrderList } from "./check-in-order";
import { twoWeeksBefore } from "@/lib/setup-checklist";
import { JobSignups, StationPanel, type ItemSignup, type RosterEntry, type Shift, type Station, type StationItem } from "../station-panel";
import { SavedBy } from "@/components/saved-by";
import { volunteerTotals } from "@/lib/volunteer-totals";
import { LineIcon } from "@/components/line-icon";
import { sponsorsEnabled } from "@/lib/sponsors-data";
import { JobsStep, type StepJob } from "./jobs-step";
import { toMinutes } from "@/lib/volunteer-setup";
import { words } from "@/lib/kind-words";
import { jobHref, oldStationRedirect } from "@/lib/volunteer-links";
import { KioskButton, KioskEndedNote, KioskLine, type KioskStatus } from "./kiosk-card";
import { loadEventBrand } from "@/lib/event-brand";

export async function generateMetadata({ params }: PageProps<"/dashboard/events/[eventId]/volunteering">): Promise<Metadata> {
  const { eventId } = await params;
  const { data } = await (await createClient()).from("events").select("event_type").eq("id", eventId).maybeSingle();
  return { title: volunteerAreaName(data?.event_type) };
}

type HostRow = {
  user_id: string;
  role: "owner" | "admin";
  profiles: { full_name: string; email: string } | null;
};
type StaffRow = {
  user_id: string;
  role: "volunteer_director" | "section_lead" | "co_host";
  profiles: { full_name: string; email: string } | null;
};
const roleLabel = (role: StaffRow["role"], type: string | null) =>
  role === "volunteer_director" ? "Volunteer Lead" : role === "co_host" ? "Co-host" : leadWords(type).one;
const HOST_LABEL = { owner: "Host", admin: "Co-host" } as const;

/** Volunteer sign-up and one tab per station (section) with its own shift schedule. */
export default async function VolunteeringPage({ params, searchParams }: PageProps<"/dashboard/events/[eventId]/volunteering">) {
  const { eventId } = await params;
  const { station: tab, more, job: jobParam, kiosk: kioskParam } = await searchParams;
  const access = await getEventAccess(eventId);
  if (!access.canManage) redirect(`/dashboard/events/${eventId}`);
  const user = await requireUser();
  const supabase = await createClient();

  const { data: event } = await supabase
    .from("events")
    .select(
      "id, organization_id, slug, name, status, event_type, volunteer_signup_open, volunteer_signup_opens_on, volunteer_signup_opens_at, timezone, starts_on, ends_on, window_start, window_end",
    )
    .eq("id", eventId)
    .maybeSingle();
  if (!event) missing();
  // A volunteer event's Jobs and shifts (round 2, 2026-12-06): the jobs list, each job's page, and the setup drawers,
  // before and after publishing (a live event's Edit shift saves with Save and says who gets an updated invite). A
  // job's More options is its own page (volunteering/more); items to bring have their own step.
  if (event.event_type === "volunteer" && typeof tab !== "string" && typeof more !== "string") {
    return <JobsStepPage eventId={eventId} event={event} openJob={typeof jobParam === "string" ? jobParam : null} />;
  }
  // An old `?station=` or `?more=` link for a volunteer event (a bookmark, an emailed link): the new pages (spec
  // 2026-12-08, section 13, S10). Its More options goes to the job's own More options page.
  if (event.event_type === "volunteer") {
    const id = typeof tab === "string" ? tab : undefined;
    const { data: st } =
      id && /^[0-9a-f-]{36}$/i.test(id) ? await supabase.from("stations").select("id, signup_kind, checkpoint_kind").eq("id", id).eq("event_id", eventId).maybeSingle() : { data: null };
    if (st && !st.checkpoint_kind && st.signup_kind !== "items" && typeof more === "string") redirect(jobHref(event, st, "more"));
    redirect(oldStationRedirect(eventId, id, st && !st.checkpoint_kind ? st.signup_kind === "items" : null));
  }
  // Only packages with volunteer tracking keep the 2-year history (20270125000000_volunteer_history_addon_only.sql).
  const accountPlan = await loadAccountPlan(supabase, event.organization_id);
  const keepsHistory = accountPlan?.volunteer_history;
  const historyNote =
    keepsHistory === true
      ? " Adults' names, emails, and how many shifts they kept stay in your Volunteer tracking until 2 years after their last event."
      : keepsHistory === false
        ? ""
        : " Packages with volunteer tracking also keep adults' names, emails, and shift counts until 2 years after their last event.";
  // Group events: the rooms, suggested as station locations.
  const { data: roomData } = hasRooms(event.event_type)
    ? await supabase.from("rooms").select("name, note").eq("event_id", eventId).order("name")
    : { data: [] };
  const locations = (roomData ?? []).map((r) => [r.name, r.note].filter(Boolean).join(" · "));

  const [{ data: stationData, error: stationsError }, { data: shiftData }, { data: staff }, { data: leadRows }, { data: hostData }, { data: inviteData }] =
    await Promise.all([
      supabase
        .from("stations")
        // Every column: showing arrives with the 20270105000000 update.
        .select("*")
        .eq("event_id", eventId)
        .order("sort_order")
        .order("created_at"),
      supabase
        .from("shifts")
        // Every column: adults_only and min_age arrive with the 20270102000000 update.
        .select("*")
        .eq("event_id", eventId)
        .order("starts_at"),
      supabase.from("event_staff").select("user_id, role, profiles(full_name, email)").eq("event_id", eventId),
      supabase.from("station_leads").select("station_id, user_id").eq("event_id", eventId).order("created_at"),
      // Only hosts can read the organization's members (co-hosts can lead stations too).
      access.isHost
        ? supabase
            .from("organization_members")
            .select("user_id, role, profiles(full_name, email)")
            .eq("organization_id", event.organization_id)
            .order("created_at")
        : Promise.resolve({ data: [] }),
      // Coordinators invited but not joined yet, shown on their sign-up.
      // Held for publishing (a duplicated event's Coordinators) have no link yet: they show as "not emailed yet" below.
      supabase
        .from("invitations")
        .select("email, station_id")
        .eq("event_id", eventId)
        .eq("role", "section_lead")
        .is("accepted_at", null)
        .not("token", "is", null),
    ]);
  // Check-in stations first, in the band's order, matching the volunteer sign-up page.
  if (stationsError) missing();
  // A volunteer event's (or band contest's) jobs: the setup redesign's words, layout, and saving as you type.
  const jobsHere = usesJobs(event.event_type);
  const bandsHere = hasBands(event.event_type);
  // A festival's Volunteers step is optional, like a band contest's.
  const festival = hasRooms(event.event_type);
  const published = event.status === "published";
  // With the Sponsors add-on, a band contest's or festival's optional Sponsors step comes next, then Publish.
  const sponsorsNext = !published && (bandsHere || festival) && (await sponsorsEnabled(event.organization_id));
  // A duplicated draft's "[new date]" places on this step, by job: a ◆ on each job's tab, a line naming the others,
  // and Next goes to the next one while any are left.
  const places = published ? [] : await loadNewDatePlaces(eventId, bandsHere || festival ? "volunteers" : "jobs");
  const placesFor = (id: string) => places.filter((p) => p.station_id === id).reduce((n, p) => n + p.count, 0);
  // The job on screen (no ?station= opens the first one).
  const shownId =
    typeof tab === "string" && tab !== "new" && tab !== "import" && tab !== "order"
      ? tab
      : sortStations((stationData ?? []) as unknown as Omit<Station, "lead_ids">[])[0]?.id;
  const elsewhere = places.filter((p) => p.station_id !== shownId);
  const nextPlace = elsewhere[0] ?? null;
  const nextStep = nextPlace
    ? {
        href: newDateSpotHref(`/dashboard/events/${eventId}`, nextPlace),
        label: `Next up: Add the new date${nextPlace.job ? ` in ${nextPlace.job}` : ""}`,
      }
    : sponsorsNext
      ? {
          href: `/dashboard/events/${eventId}/sponsors`,
          label: "Next up: Sponsors",
        }
      : {
          href: `/dashboard/events/${eventId}#publish`,
          label: "Next up: Publish",
        };
  const stations = sortStations((stationData ?? []) as unknown as Omit<Station, "lead_ids">[]).map((st) => ({
    ...st,
    lead_ids: (leadRows ?? []).filter((l) => l.station_id === st.id).map((l) => l.user_id),
  }));
  const checkpoints = stations.filter((s) => s.checkpoint_kind);

  // Fairs: zone suggestions for stations.
  const [{ data: zoneRows }, { data: boothZones }] = hasBooths(event.event_type)
    ? await Promise.all([
        supabase.from("fair_zones").select("name").eq("event_id", eventId).order("created_at"),
        supabase.from("fair_booths").select("zone").eq("event_id", eventId).not("zone", "is", null),
      ])
    : [{ data: [] }, { data: [] }];
  // The fair's zones (made on Booths & Partners), or the usual five until there are some.
  const made = [
    ...(zoneRows ?? []).map((z) => z.name),
    ...stations.map((s) => (s as { zone?: string | null }).zone),
    ...(boothZones ?? []).map((b) => b.zone),
  ].filter((z): z is string => Boolean(z));
  const zones = hasBooths(event.event_type) ? [...new Set(made.length ? made : FAIR_ZONES)] : undefined;

  // A duplicated draft never published: its Publish button opens the copy's publish window.
  const unpublishedCopy = access.isHost && event.status !== "published" ? await isUnpublishedCopy(eventId) : false;
  // A duplicated draft's copied Coordinators not emailed yet (or whose invitation expired), on their jobs.
  const copiedLeads = access.isHost ? (await loadCopyCoordinators(eventId)).filter((c) => c.status === "held" || c.status === "expired") : [];
  const shifts = (shiftData ?? []) as Shift[];
  // Items to bring (stations without times), and for the open one, who's bringing what.
  const { data: itemData } = await supabase
    .from("station_items")
    .select("id, station_id, name, needed, claimed_count")
    .eq("event_id", eventId)
    .order("sort_order")
    .order("created_at");
  const items = (itemData ?? []) as StationItem[];
  const staffRows = (staff ?? []) as unknown as StaffRow[];
  const hosts = (hostData ?? []) as unknown as HostRow[];

  // The open tab: ?station=<id>, "new" to add one (also when there are none yet), the first station, or
  // one of the tabs after the sign-ups: "import" (volunteers from a spreadsheet), "order" (band contests' check-in order).
  // A volunteer event's import sits under "More options" at the end of the page, not in the job tabs.
  const other = tab === "import" && !jobsHere ? "import" : tab === "order" && hasBands(event.event_type) ? "order" : null;
  const adding = !other && (tab === "new" || stations.length === 0);
  const current = adding || other ? null : (stations.find((s) => s.id === tab) ?? stations[0]);
  // A volunteer event says "items to bring"; band contests and group events keep main's "things to bring" (decision 46).
  const thing = words(event.event_type).thing;
  // Where this job's copied text still holds "[new date]" (its name, location, and instructions sit under More options).
  const placeWords: Record<string, string> = {
    "job-name": "its name",
    location: "its location (More options, below)",
    instructions: "its instructions (More options, below)",
    shift: "a shift",
    item: thing === "item" ? "an item to bring" : "a thing to bring",
  };
  const newDateHere = [...new Set(places.filter((x) => x.station_id && x.station_id === current?.id).map((x) => placeWords[x.what] ?? "its text"))];
  const currentShifts = current ? shifts.filter((s) => s.station_id === current.id) : [];
  const currentItems = current ? items.filter((i) => i.station_id === current.id) : [];
  // Who's bringing what, with the address each is reached at: their own, or a teen's own record reached at a parent's
  // email (contact_email, from the 20270212000000 update; before it, read without).
  type ItemRow = {
    id: string;
    item_id: string;
    note: string | null;
    volunteers: {
      full_name: string;
      email: string | null;
      contact_email?: string | null;
      phone: string | null;
      minor?: boolean;
      contact?: { full_name: string; phone: string | null } | null;
    } | null;
  };
  const loadItemSignups = async (withContact: boolean) =>
    supabase
      .from("item_signups")
      // An under-18's own number is never shown (B2, E14): their adult's (whoever signed them up) is, through rosterPhone.
      .select(`id, item_id, note, volunteers(full_name, email, ${withContact ? "contact_email, " : ""}phone, minor, contact:volunteers!contact_id(full_name, phone))`)
      .in(
        "item_id",
        currentItems.map((i) => i.id),
      )
      .order("created_at");
  let itemRows: ItemRow[] | null = null;
  if (current?.signup_kind === "items" && currentItems.length) {
    let res = await loadItemSignups(true);
    if (isSchemaError(res.error)) res = await loadItemSignups(false);
    itemRows = (res.data ?? []) as unknown as ItemRow[];
  }
  const itemSignups: ItemSignup[] | undefined = itemRows?.map((r) => ({
    id: r.id,
    item_id: r.item_id,
    note: r.note,
    volunteer_name: r.volunteers?.full_name ?? "A volunteer",
    email: r.volunteers?.email ?? r.volunteers?.contact_email ?? null,
    ...(() => {
      const p = rosterPhone({
        minor: r.volunteers?.minor,
        phone: r.volunteers?.phone ?? null,
        adult_name: r.volunteers?.contact?.full_name ?? null,
        adult_phone: r.volunteers?.contact?.phone ?? null,
      });
      return { phone: p.tel, phone_whose: p.whose };
    })(),
  }));
  // Who's signed up, for organizers and the sign-up's own leads.
  const roster =
    current && current.signup_kind !== "items"
      ? (((await supabase.rpc("station_roster", { p_station_id: current.id })).data ?? []) as RosterEntry[])
      : undefined;

  const tz = event.timezone;
  const days = eachDate(event.starts_on, event.ends_on);
  // A volunteer draft can be saved before its times are in: the shift tools then start from a blank day.
  const timed = Boolean(event.window_start && event.window_end);
  const windowLabel = timed ? formatTimeRange(event.window_start, event.window_end, tz) : "Times not set yet";
  const windowTimes = timed
    ? {
        start: utcToZonedTime(event.window_start, tz).slice(0, 5),
        end: utcToZonedTime(event.window_end, tz).slice(0, 5),
      }
    : { start: "09:00", end: "17:00" };
  // Adults each shift still needs, for jobs that save spots for adults (after the 20270110000000 update).
  const { data: needRows } = await supabase.rpc("shift_adult_needs", {
    p_event_id: eventId,
  });
  const adultsNeeded = Object.fromEntries(((needRows ?? []) as { shift_id: string; adults_needed: number }[]).map((r) => [r.shift_id, r.adults_needed]));
  const origin = await getOrigin();
  const signupUrl = `${origin}/e/${event.slug}/volunteer`;
  const [qrSvg, qrPng] = await Promise.all([
    QRCode.toString(signupUrl, { type: "svg", margin: 1, width: 160 }),
    QRCode.toDataURL(signupUrl, { margin: 2, width: 1024 }),
  ]);
  // Each job's own shifts and items to bring, and the jobs volunteers can see that have some.
  const ownShifts = (id: string) => shifts.filter((x) => x.station_id === id);
  const ownItems = (id: string) => items.filter((x) => x.station_id === id);
  const hasSome = (st: Station) => ownShifts(st.id).length + ownItems(st.id).length > 0;
  // Totals count only what volunteers can see, the same way as the event page.
  const { sentence } = volunteerTotals(stations, shifts, items, event.event_type === "volunteer");
  // Volunteer sign-up's state, with its opening day (volunteer events and fairs can set one).
  const state = signupState(event);
  const badge = signupBadge(event);
  const today = eventToday(event.timezone);
  const dayHere = access.isHost && (event.event_type === "volunteer" || event.event_type === "fair");
  const draftOpensOn = !published && event.volunteer_signup_open ? signupOpensLaterOn(event) : null;
  const previewHref = `/e/${event.slug}/volunteer`;
  // The sign-up kiosk (spec 2026-12-13): a volunteer event's, while sign-up is open; its last run, and whether it ended
  // in the last 2 hours (screen 18 shows then, or right after End kiosk).
  const kioskHere = event.event_type === "volunteer" && published && state === "open";
  const kioskRow =
    event.event_type === "volunteer" && published
      ? ((await supabase.rpc("kiosk_status", { p_event: eventId })).data as { id: string; started_at: string; ended_at: string | null; people: number } | null)
      : null;
  const kioskStatus: KioskStatus = kioskRow ? { running: !kioskRow.ended_at, startedAt: kioskRow.started_at, people: kioskRow.people } : null;
  const kioskEnded =
    kioskRow?.ended_at && (kioskParam === "ended" || new Date(kioskRow.ended_at).getTime() > Date.parse(new Date().toISOString()) - 2 * 60 * 60 * 1000) ? kioskRow : null;
  const kioskBrand = kioskHere
    ? {
        orgName: ((await supabase.from("organizations").select("name").eq("id", event.organization_id).maybeSingle()).data?.name as string | undefined) ?? "",
        hasLogo: Boolean((await loadEventBrand(event.slug)).logoPath),
      }
    : null;

  const nameOf = (userId: string | null) => {
    if (!userId) return null;
    if (userId === user.id) return "You";
    const p = [...staffRows, ...hosts].find((s) => s.user_id === userId)?.profiles;
    return p?.full_name || p?.email || "Team member";
  };
  // Free (or any package without event staff): nobody new is invited as a Coordinator from a job (2026-12-06).
  const owner = hosts.find((h) => h.role === "owner");
  // A Volunteer Lead can't read the account's members: the Account Host's name comes from account_contacts().
  const accountHostName =
    accountPlan && accountPlan.event_staff === false
      ? (owner?.profiles?.full_name ??
        (!access.isHost
          ? (((await supabase.rpc("account_contacts", { p_orgs: [event.organization_id] })).data ?? []) as { host_name: string | null }[])[0]?.host_name
          : null))
      : null;
  const noStaff =
    accountPlan && accountPlan.event_staff === false ? (
      <EmailWords
        subject={SUBJECT_STAFF}
        text={staffClosedWords({
          plan: accountPlan.active_name,
          ended: accountPlan.active !== accountPlan.package,
          isHost: access.isHost,
          haveSome: staffRows.some((s) => s.role !== "co_host") || (inviteData ?? []).length > 0,
          many: leadWords(event.event_type).many,
          accountHost: accountHostName,
          linked: true,
          askHost: owner?.user_id !== user.id,
        })}
      />
    ) : null;
  const leadOptions: LeadOption[] = [
    ...(access.isHost ? [{ id: user.id, label: "Me" }] : []),
    ...hosts
      .filter((h) => h.user_id !== user.id)
      .map((h) => ({
        id: h.user_id,
        label: `${h.profiles?.full_name || h.profiles?.email || "Team member"} (${HOST_LABEL[h.role]})`,
      })),
    ...[...new Map(staffRows.filter((s) => s.user_id !== user.id && !hosts.some((h) => h.user_id === s.user_id)).map((s) => [s.user_id, s])).values()].map(
      (s) => ({
        id: s.user_id,
        label: `${s.profiles?.full_name || s.profiles?.email || "Team member"} (${roleLabel(s.role, event.event_type)})`,
      }),
    ),
  ];
  // Each shift as a spreadsheet might name it: "Parking 9:00–11:00 AM", "Morning Parking"…
  const multiDay = days.length > 1;
  // Only jobs volunteers can see take sign-ups, imported ones included.
  const shiftChoices: Choice[] = shifts
    .filter((sh) => stations.some((st) => st.id === sh.station_id && st.showing !== false))
    .map((sh) => {
      const station = stations.find((s) => s.id === sh.station_id)?.name ?? "";
      const time = formatTimeRange(sh.starts_at, sh.ends_at, tz, {
        zone: false,
      });
      const day = multiDay ? `${formatDate(utcToZonedDate(sh.starts_at, tz), { year: undefined })} ` : "";
      return {
        value: sh.id,
        label: `${station}: ${sh.title} · ${day}${time}`,
        also: [sh.title, `${station} ${sh.title}`, `${station} ${time}`, `${sh.title} ${time}`, `${station} ${day}${time}`],
      };
    });
  const tabHref = (id: string) => `/dashboard/events/${eventId}/volunteering?station=${id}`;

  // Your own daily volunteer summary: whether the hosts picked you, and what it includes (after the 20270102000000 update).
  const [digestPicked, { data: myDigest, error: digestError }] = await Promise.all([
    loadNotifyRecipients(eventId).then((m) => m.get("volunteer_digest")),
    supabase.from("volunteer_digest_prefs").select("new_bookings, changes, cancellations").eq("event_id", eventId).eq("user_id", user.id).maybeSingle(),
  ]);
  const digest = isSchemaError(digestError)
    ? null
    : {
        receiving: Boolean(digestPicked?.memberIds.includes(user.id)),
        prefs: (myDigest as DigestPrefs | null) ?? ALL_DIGEST,
      };

  // Volunteers from a spreadsheet: a tab on most events, under "More options" on a volunteer event.
  const importVolunteersBlock = (
    <>
      <h3 className="text-lg font-semibold">Import volunteers</h3>
      <p className="mt-1 mb-4 text-sm text-muted">
        {jobsHere ? (
          <>
            Optional. Have names from a paper sheet or another sign-up site? Add them to their shifts here. Use one row for each person and shift. People who
            share an email are signed up together. If a shift is full, it gets more spots.
          </>
        ) : (
          <>
            Optional. Already have sign-ups from a paper sheet or another sign-up site? Add them to their shifts here. One row per person per shift; people who
            share an email are signed up together, on the same shifts. A full shift makes room for them.
          </>
        )}
      </p>
      {shiftChoices.length === 0 ? (
        <p className="text-sm">
          {jobsHere
            ? "Add a job and its shifts first. Each volunteer you import goes onto one of your shifts."
            : "Add a sign-up and its shifts first. Each volunteer you import goes onto one of your shifts."}
        </p>
      ) : (
        <SpreadsheetImport
          kind="volunteers"
          fields={importFields("volunteers")}
          choices={{ shift: shiftChoices }}
          noun={{ one: "sign-up", many: "sign-ups" }}
          templateName="volunteers.csv"
          emailOption="Email each volunteer a confirmation with their shifts and a calendar invite"
          action={importVolunteers.bind(null, eventId)}
        />
      )}
    </>
  );

  return (
    // data-required-marks: a small asterisk on each box that has to be filled in (globals.css).
    <div data-required-marks>
      {/* While it's a setup step, no "Back to" link: it would jump ahead to Publish. The step bar is the way around. */}
      {/* A volunteer draft's job opened here (More options, items to bring): back to the new jobs list. */}
      {event.event_type === "volunteer" && !published && (
        <Link
          href={`/dashboard/events/${eventId}/volunteering`}
          className="mb-3 inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground"
        >
          ← All jobs
        </Link>
      )}
      {!(jobsHere && !published) && (
        <Link
          href={`/dashboard/events/${eventId}`}
          className={event.event_type === "volunteer" ? "inline-flex min-h-11 items-center self-start text-sm text-muted hover:text-foreground [overflow-wrap:anywhere]" : "mb-3 inline-block text-sm text-muted hover:text-foreground"}
        >
          ← Back to {event.name}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
          {/* The step's own name, as in the step bar and the event page's button (light check, 2026-11-08). */}
          {volunteerAreaName(event.event_type)}
        </h1>
        {/* A volunteer event's "+ Add a job" sits by the title, so it's never scrolled out of sight with the tabs. */}
        {jobsHere && stations.length > 0 && (
          <Link
            href={tabHref("new")}
            scroll={false}
            className="inline-flex min-h-11 items-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand"
          >
            + Add a job
          </Link>
        )}
      </div>
      <SavedBy eventId={eventId} area="volunteers" className="mt-2" />
      {/* Volunteer events keep this note at the end, so the jobs come first. */}
      {!jobsHere && (
        <p className="mt-1 text-sm text-muted">
          <LineIcon name="lock" inline />
          Volunteers&apos; details are deleted 10 days after the event.
          {historyNote}
        </p>
      )}

      {jobsHere && published && (
        <p className="mt-4 flex gap-2 rounded-lg border border-brand/25 bg-brand-soft px-4 py-3 text-sm leading-6">
          <span aria-hidden>ⓘ</span>
          <span>
            <span className="font-semibold">This event is published.</span> Changes reach volunteers as soon as they save. A job shows on the sign-up page once
            it has a shift or {thing === "item" ? "an item" : "a thing"} to bring. People already signed up get an email if their shift&apos;s time changes.
          </span>
        </p>
      )}

      {kioskEnded && <KioskEndedNote eventId={eventId} people={kioskEnded.people} runId={kioskEnded.id} />}

      {/* A volunteer event's draft publishes from its last step (the event page), so its sign-up link waits until then. */}
      {!(jobsHere && !published) && (
        <Card className="mt-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={badge.tone}>{badge.text}</Badge>
              <span className="text-sm text-muted">{sentence}</span>
            </div>
            <div>
              <p className="text-sm font-medium">Sign-up link</p>
              <p className="mt-1 break-all text-sm text-muted">{signupUrl}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {/* A volunteer event's copy says it copied (spec 2026-12-08 B5); other kinds keep theirs (VF4). */}
                {copyStyle(event.event_type) === "button" ? (
                  <VolunteerCopyButton
                    url={signupUrl}
                    className="inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-3 text-sm font-semibold hover:border-brand hover:bg-background"
                  />
                ) : (
                  <CopyLinkButton url={signupUrl} label="Copy link" />
                )}
                <a
                  href={previewHref}
                  target="_blank"
                  className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-3 text-sm font-medium hover:bg-background"
                >
                  Preview page
                </a>
                {(kioskBrand || kioskStatus?.running) && (
                  <KioskButton
                    eventId={eventId}
                    eventName={event.name}
                    orgName={kioskBrand?.orgName ?? ""}
                    hasLogo={Boolean(kioskBrand?.hasLogo)}
                    running={Boolean(kioskStatus?.running)}
                  />
                )}
                <Link
                  href={`/dashboard/events/${eventId}/volunteers`}
                  className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-3 text-sm font-medium hover:bg-background"
                >
                  Volunteer check-in
                </Link>
                <Link
                  href={`/dashboard/events/${eventId}/volunteering/badges`}
                  className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-3 text-sm font-medium hover:bg-background"
                >
                  Print volunteer badges
                </Link>
                {event.status !== "published" && access.isHost && unpublishedCopy ? (
                  // A copy never published: its publish window, where who gets emailed is chosen.
                  <PublishCopyLink eventId={eventId} version="now" className="px-3!">
                    {draftOpensOn ? `Publish, sign-up opens ${signupWhen(event, { short: true })}` : "Publish and open sign-ups"}
                  </PublishCopyLink>
                ) : (
                  event.status !== "published" &&
                  access.isHost && (
                    <ActionButton
                      action={publishAndOpenSignups.bind(null, eventId)}
                      variant="go"
                      className="min-h-11 px-3! text-sm!"
                      pendingText="Publishing…"
                      confirmMessage={
                        draftOpensOn
                          ? `Publish the event? Your event page goes live, and volunteer sign-up opens ${signupWhen(event)}. Before then, the sign-up page says when it opens.`
                          : "Publish the event and open volunteer sign-ups? Your event page goes live and people can start signing up."
                      }
                    >
                      {draftOpensOn ? `Publish, sign-up opens ${signupWhen(event, { short: true })}` : "Publish and open sign-ups"}
                    </ActionButton>
                  )
                )}
              </div>
              {(kioskHere || kioskStatus?.running) && <KioskLine status={kioskStatus} tz={event.timezone} />}
              {/* On its own line, and quiet while sign-up is open, so it isn't tapped by mistake. */}
              {event.status === "published" && access.isHost && state !== "later" && (
                <div className="mt-2">
                  <ActionButton
                    action={setVolunteerSignupOpen.bind(null, eventId, !event.volunteer_signup_open)}
                    variant={event.volunteer_signup_open ? "quiet-stop" : "go"}
                    className="min-h-11 px-3! text-sm!"
                    confirmMessage={
                      event.volunteer_signup_open
                        ? "Close volunteer sign-up? People won't be able to sign up anymore. Everyone already signed up keeps their spot."
                        : undefined
                    }
                  >
                    {event.volunteer_signup_open ? "Close volunteer sign-up" : "Open volunteer sign-up"}
                  </ActionButton>
                </div>
              )}
              {/* Tucked away to keep the top of the page short; open it to show or download the code. */}
              <details className="group mt-2">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground">
                  <span aria-hidden className="inline-block transition-transform group-open:rotate-90">
                    ›
                  </span>
                  QR code
                </summary>
                <div className="mt-2 flex flex-col items-start gap-2">
                  <div
                    className="rounded-lg border border-border bg-white p-2"
                    aria-label="QR code for the sign-up link"
                    role="img"
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                  <a
                    href={qrPng}
                    download={`${event.slug}-volunteer-qr.png`}
                    className="inline-flex min-h-11 items-center text-xs font-medium text-brand underline-offset-4 hover:underline"
                  >
                    Download QR code
                  </a>
                </div>
              </details>
            </div>
            {/* Volunteer events and fairs: the day it opens by itself, whenever it isn't open now. While it waits,
                "Open sign-up now" sits beside the day (no "Close" before it opens). */}
            {dayHere && state !== "open" && (
              <SignupOpensField
                id="signup-opens"
                eventId={eventId}
                initial={event.volunteer_signup_opens_on ?? ""}
                initialTime={event.volunteer_signup_opens_at}
                withTime={event.event_type === "volunteer"}
                timezone={event.timezone}
                today={today}
                lastDay={signupLastDay(event)}
                rangeMessage={signupRangeMessage(event, signupLastDay(event))}
                firstDay={event.event_type === "volunteer" ? event.starts_on : null}
                live={published}
                hint={signupDayHint(state, true)}
                aside={
                  state === "later" && (
                    <>
                      <ActionButton
                        action={setVolunteerSignupOpen.bind(null, eventId, true)}
                        variant="secondary"
                        className="min-h-11 px-3! text-sm!"
                        pendingText="Opening…"
                        confirmMessage={`Open volunteer sign-up now? Volunteers can sign up from today instead of ${signupWhen(event)}. Nobody is emailed.`}
                        confirmLabel="Open sign-up now"
                      >
                        Open sign-up now
                      </ActionButton>
                      <RefreshAt at={signupOpensAt(event.volunteer_signup_opens_on!, event.timezone, event.volunteer_signup_opens_at).toISOString()} />
                    </>
                  )
                }
              />
            )}
            {event.status !== "published" && !access.isHost && <p className="text-sm text-muted">Sign-ups open once the event&apos;s host publishes it.</p>}
          </div>
        </Card>
      )}

      <section className={jobsHere ? "mt-4" : "mt-10"} aria-labelledby="signups-heading">
        <h2 id="signups-heading" className={jobsHere ? "sr-only" : "text-xl font-semibold"}>
          {jobsHere ? "Jobs" : "Volunteer sign-ups"}
        </h2>
        {/* What a job is: said once, while there are none yet. */}
        {!(jobsHere && stations.length > 0) && (
          <p className="mt-1 mb-4 text-sm text-muted">
            {jobsHere
              ? bandsHere
                ? `A job is a way to help, like parking, concessions, or the gate, or a list of ${thing}s to bring, like water for the judges. Volunteers pick a shift or an item. A job can also be a check-in stop that bands go through on contest day.`
                : festival
                  ? `A job is a way to help, like room monitors, ushers, or the welcome table, or a list of ${thing}s to bring, like water for the judges. Volunteers pick a shift or an item.`
                  : `A job is a way to help, like parking or picking up litter, or a list of ${thing}s to bring, like water and trash bags. Volunteers pick a shift or an item.`
              : "Each sign-up is a job, a place, or a list of things to bring, like Parking, Concessions, or a potluck. People sign up for its time slots or its items."}
          </p>
        )}
        {places.length > 0 && (
          // Which other jobs still hold "[new date]" (each tab has its ◆ too).
          <NewDatesElsewhere
            here={places.some((p) => p.station_id === current?.id)}
            others={[...new Map(elsewhere.map((p) => [p.station_id ?? p.what, p])).values()].map((p) => ({
              label: p.job ?? "A zone's name",
              href: newDateSpotHref(`/dashboard/events/${eventId}`, p),
            }))}
          />
        )}
        <UnsavedChangesProvider key={current?.id ?? "new"} needsDetails={false} needsShifts={false}>
          <StationTabs
            tabs={stations.map((st) => {
              const own = ownShifts(st.id);
              const itemsHere = ownItems(st.id);
              return {
                id: st.id,
                name: st.name,
                href: tabHref(st.id),
                active: current?.id === st.id,
                saved: Boolean(st.details_saved_at),
                configured: Boolean(st.details_saved_at) && own.length + itemsHere.length > 0,
                items: st.signup_kind === "items",
                filled: own.reduce((n, x) => n + x.registered_count, 0) + itemsHere.reduce((n, x) => n + x.claimed_count, 0),
                capacity: own.reduce((n, x) => n + x.max_capacity, 0) + itemsHere.reduce((n, x) => n + x.needed, 0),
                job: jobsHere,
                vol: event.event_type === "volunteer",
                stop: jobsHere ? (st.checkpoint_order ?? undefined) : undefined,
                needsLead: jobsHere && Boolean(st.checkpoint_kind) && st.lead_ids.length === 0,
                newDates: placesFor(st.id),
              };
            })}
            add={
              jobsHere
                ? adding && stations.length > 0
                  ? { href: tabHref("new"), active: true, label: "New job" }
                  : undefined
                : { href: tabHref("new"), active: adding }
            }
            label={jobsHere ? "Jobs" : undefined}
            extra={[
              ...(jobsHere
                ? []
                : [
                    {
                      key: "import",
                      label: "Import volunteers",
                      status: "Optional",
                      href: tabHref("import"),
                      active: other === "import",
                    },
                  ]),
              ...(hasBands(event.event_type)
                ? [
                    {
                      key: "order",
                      label: jobsHere ? "Band check-in order" : "Check-in order",
                      // Before publishing, the order is later work: say when it's due instead.
                      status: checkpoints.length
                        ? `${checkpoints.length} ${checkpoints.length === 1 ? "stop" : "stops"}`
                        : !published && jobsHere
                          ? `After you publish · Due ${formatDate(twoWeeksBefore(event.starts_on), { year: undefined })}`
                          : "No stops yet",
                      href: tabHref("order"),
                      active: other === "order",
                    },
                  ]
                : []),
            ]}
          />
          <div className={jobsHere ? "mt-2" : "mt-6"}>
            {current && newDateHere.length > 0 && (
              // A copy: this job's copied text still holds "[new date]" (publishing waits for it). Say where.
              <p className="mb-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm leading-6">
                <span className="font-semibold">
                  <span aria-hidden className="text-warning">
                    ◆{" "}
                  </span>
                  Add the new date
                </span>{" "}
                · &ldquo;[new date]&rdquo; is in {newDateHere.join(" and ")}. Replace it with the new date, or take it out.
              </p>
            )}
            {current ? (
              <StationPanel
                // A fresh panel per station, so its forms never keep the previous tab's choices.
                key={current.id}
                eventId={eventId}
                station={current}
                items={currentItems}
                itemSignups={itemSignups}
                stationShifts={currentShifts}
                newDateShifts={places.filter((p) => p.what === "shift" && p.station_id === current.id && p.detail).map((p) => p.detail!)}
                event={event}
                days={days}
                windowLabel={windowLabel}
                windowTimes={windowTimes}
                adultsNeeded={adultsNeeded}
                userId={user.id}
                canManage
                locations={locations}
                zones={zones}
                leadNames={current.lead_ids.map((id) => nameOf(id) ?? "Team member")}
                roster={roster}
                kindLocked={
                  current.checkpoint_kind
                    ? jobsHere
                      ? currentShifts.length
                        ? `Check-in stops always take shifts. To switch to ${thing}s to bring, set Band check-in stop to Not a stop in More options, then delete this job's shifts.`
                        : `Check-in stops always take shifts. To switch to ${thing}s to bring, set Band check-in stop to Not a stop in More options.`
                      : "A check-in stop always takes time slots."
                    : current.signup_kind === "items"
                      ? currentItems.length
                        ? `To switch to ${jobsHere ? "shifts" : "time slots"}, first delete this ${jobsHere ? "job" : "sign-up"}'s items.`
                        : null
                      : currentShifts.length
                        ? `To switch to ${jobsHere ? `${thing}s` : "items"} to bring, first delete this ${jobsHere ? "job" : "sign-up"}'s ${jobsHere ? "shifts" : "time slots"}.`
                        : null
                }
                leadOptions={leadOptions}
                pendingInvites={(inviteData ?? []).filter((inv) => inv.station_id === current.id).map((inv) => inv.email)}
                heldInvites={copiedLeads
                  .filter((c) => c.station_id === current.id || (c.station_ids ?? []).includes(current.id))
                  .map((c) => ({
                    name: c.name,
                    expired: c.status === "expired",
                  }))}
                teamHref={`/dashboard/events/${eventId}/edit?section=team&tab=section-leads`}
                noStaff={noStaff}
                job={
                  jobsHere
                    ? {
                        ready: hasSome(current),
                        allReady: stations.every(hasSome),
                        items: current.signup_kind === "items",
                        vol: event.event_type === "volunteer",
                        stops: bandsHere ? checkpoints.length : undefined,
                        openMore: more === "1",
                        links: {
                          order: bandsHere ? tabHref("order") : undefined,
                          addJob: tabHref("new"),
                          preview: previewHref,
                          next: published
                            ? {
                                href: `/dashboard/events/${eventId}`,
                                label: "Back to the event",
                              }
                            : bandsHere || festival || nextPlace
                              ? nextStep
                              : {
                                  href: `/dashboard/events/${eventId}#publish`,
                                  label: "Next up: Publish your event",
                                },
                        },
                      }
                    : undefined
                }
              />
            ) : other === "import" ? (
              <Card>{importVolunteersBlock}</Card>
            ) : other === "order" ? (
              <Card>
                <h3 className="font-semibold">{jobsHere ? "Band check-in order" : "Check-in order"}</h3>
                {checkpoints.length > 0 ? (
                  <>
                    <p className="mt-0.5 text-sm text-muted">
                      The stops each band goes through on contest day, in order. Contest-day screens use this order to show whether each band is on track. Stops
                      also come first in the job tabs, in this order.
                    </p>
                    <CheckInOrderList
                      stops={checkpoints.map((c, i) => {
                        const own = ownShifts(c.id);
                        return {
                          id: c.id,
                          name: c.name,
                          href: tabHref(c.id),
                          detail: [
                            kindLabel(c.checkpoint_kind!),
                            c.due_minutes_before_warm_up != null ? `Due ${c.due_minutes_before_warm_up} minutes before warm-up` : null,
                          ]
                            .filter(Boolean)
                            .join(" · "),
                          needs: !own.length ? "Needs a shift" : c.lead_ids.length === 0 ? "Needs a Coordinator to check bands in" : null,
                          up: i > 0 ? moveCheckpoint.bind(null, eventId, c.id, "up") : undefined,
                          down: i < checkpoints.length - 1 ? moveCheckpoint.bind(null, eventId, c.id, "down") : undefined,
                        };
                      })}
                    />
                  </>
                ) : (
                  <p className="mt-0.5 text-sm text-muted">
                    {jobsHere
                      ? "No stops yet. A stop is a place bands go through on contest day, like Parking or the Gate. Choose a job to make it one."
                      : "None yet. In a station's settings, choose what kind of check-in station it is (Parking, Check-in point, Warm-up or Gate) to add it to the bands' path."}
                  </p>
                )}
                {jobsHere && stations.some((s) => !s.checkpoint_kind && s.signup_kind !== "items") && (
                  // The way to add a stop from here: each job that could be one, opening its More options.
                  <div className="mt-4 border-t border-border pt-3">
                    <p className="text-sm font-semibold">{checkpoints.length ? "Make another job a stop" : "Make a job a stop"}</p>
                    <ul className="mt-1 flex flex-wrap gap-x-4">
                      {stations
                        .filter((s) => !s.checkpoint_kind && s.signup_kind !== "items")
                        .map((s) => (
                          <li key={s.id}>
                            <Link
                              href={`${tabHref(s.id)}&more=1`}
                              scroll={false}
                              className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4"
                            >
                              {s.name}
                            </Link>
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
              </Card>
            ) : (
              <Card>
                <h3 className="text-lg font-semibold">
                  {jobsHere ? (stations.length ? "Add a job" : "Add your first job") : stations.length ? "Add a sign-up" : "Add your first sign-up"}
                </h3>
                <p className="mt-1 mb-4 text-sm text-muted">
                  {jobsHere
                    ? `Choose shifts or ${thing}s to bring, then name the job. You add the times or items next.`
                    : "Name it and choose its type. You'll add its details, Coordinators, and time slots or items next."}
                </p>
                <NewStationForm action={createStation.bind(null, eventId)} openTab job={jobsHere} vol={event.event_type === "volunteer"} />
                {jobsHere && !published && stations.length === 0 && (
                  // The same pinned bar as the other setup steps: optional for a band contest; a volunteer event needs a job first.
                  <div className="sticky bottom-[var(--pin-bottom,0px)] z-10 -mx-4 -mb-4 mt-6 flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 rounded-b-lg border-t-2 border-border bg-surface px-4 py-3 shadow-[0_-6px_16px_rgb(0_0_0/0.10)] sm:-mx-6 sm:-mb-6 sm:px-6">
                    <p className="hidden min-w-0 flex-1 text-sm text-muted sm:block">
                      {bandsHere
                        ? "Optional. Add jobs any time before contest day."
                        : festival
                          ? "Optional. Add jobs any time before the festival."
                          : "Publishing needs at least one job."}
                    </p>
                    <Link
                      href={bandsHere || festival ? nextStep.href : `/dashboard/events/${eventId}#publish`}
                      className="ml-auto inline-flex min-h-11 items-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:bg-background"
                    >
                      {bandsHere || festival ? `${nextStep.label} →` : "See what publishing needs →"}
                    </Link>
                  </div>
                )}
              </Card>
            )}
          </div>
        </UnsavedChangesProvider>
      </section>
      {digest && (
        <section className={jobsHere ? "mt-6" : "mt-8"}>
          <DigestCard
            action={saveMyDigestPrefs.bind(null, eventId)}
            prefs={digest.prefs}
            receiving={digest.receiving}
            vol={event.event_type === "volunteer"}
            hostsLink={access.isHost ? `/dashboard/events/${eventId}/edit?section=emails#notifications` : undefined}
          />
        </section>
      )}
      {/* A job's sign-ups, below the daily summary: the job's own card is just for setting it up. */}
      {jobsHere && current && (
        <JobSignups station={current} shifts={currentShifts} items={currentItems} itemSignups={itemSignups} roster={roster} event={event} eventId={eventId} />
      )}
      {jobsHere && (
        // Away from the jobs, so it doesn't pull focus from setting them up.
        <details open={tab === "import"} className="group mt-6 rounded-lg border border-border bg-surface">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold sm:px-6 [&::-webkit-details-marker]:hidden">
            More options: import volunteers from a spreadsheet
            <span aria-hidden className="text-brand transition group-open:rotate-90">
              ›
            </span>
          </summary>
          <div className="border-t border-border p-4 sm:p-6">{importVolunteersBlock}</div>
        </details>
      )}
      {jobsHere && (
        <p className="mt-6 text-sm text-muted">
          <LineIcon name="lock" inline />
          Volunteers&apos; details are deleted 10 days after the event.
          {historyNote}
        </p>
      )}
    </div>
  );
}

/** The data step 2 needs: each job with its shifts (in minutes from their day), and job names from past events. */
async function JobsStepPage({
  eventId,
  event,
  openJob,
}: {
  eventId: string;
  /** ?job=: an Items to bring list's id (a "[new date]" link to its place or instructions) goes to its card. */
  openJob: string | null;
  event: {
    organization_id: string;
    slug: string;
    name: string;
    status: string;
    timezone: string;
    starts_on: string;
    ends_on: string;
    window_start: string | null;
    window_end: string | null;
    volunteer_signup_open: boolean;
    volunteer_signup_opens_on?: string | null;
  };
}) {
  const supabase = await createClient();
  const tz = event.timezone;
  const [{ data: stationData, error }, { data: shiftData }, { data: itemData }, places, { data: pastData }, setup] = await Promise.all([
    supabase.from("stations").select("*").eq("event_id", eventId).order("sort_order").order("created_at"),
    supabase.from("shifts").select("*").eq("event_id", eventId).order("starts_at"),
    supabase.from("station_items").select("station_id, needed, claimed_count").eq("event_id", eventId),
    loadNewDatePlaces(eventId, "jobs"),
    // "From your past events": this account's other volunteer events' job names, newest first.
    supabase
      .from("stations")
      .select("name, created_at, events!inner(organization_id, event_type)")
      .eq("events.organization_id", event.organization_id)
      .eq("events.event_type", "volunteer")
      .neq("event_id", eventId)
      .order("created_at", { ascending: false })
      .limit(200),
    loadVolunteerSetup(supabase, eventId),
  ]);
  if (error) missing();
  const list = openJob ? (stationData ?? []).find((st) => st.id === openJob && st.signup_kind === "items") : null;
  if (list) redirect(jobHref({ id: eventId, event_type: "volunteer" }, list, "new-date-instructions"));
  const minutes = (iso: string) => toMinutes(utcToZonedTime(iso, tz).slice(0, 5)) ?? 0;
  const dayCount = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
  type Row = {
    id: string;
    station_id: string;
    version?: number;
    starts_at: string;
    ends_at: string;
    max_capacity: number;
    registered_count: number;
    description: string | null;
  };
  const shifts = (shiftData ?? []) as Row[];
  const items = (itemData ?? []) as {
    station_id: string;
    needed: number | null;
    claimed_count: number | null;
  }[];
  const jobs: StepJob[] = (
    (stationData ?? []) as {
      id: string;
      name: string;
      instructions: string | null;
      signup_kind?: string | null;
      checkpoint_kind?: string | null;
      location?: string | null;
      location_checked_at?: string | null;
      adults_only?: boolean | null;
      min_adults?: number | null;
    }[]
  )
    // Items to bring are their own step: this list is the jobs with shifts.
    .filter((st) => !st.checkpoint_kind && st.signup_kind !== "items")
    .map((st) => {
      const own = items.filter((i) => i.station_id === st.id);
      return {
        id: st.id,
        name: st.name,
        duties: st.instructions ?? "",
        items: st.signup_kind === "items",
        itemCount: own.length,
        itemsNeeded: own.reduce((n, i) => n + (i.needed ?? 0), 0),
        newDates: places.filter((p) => p.station_id === st.id).reduce((n, p) => n + p.count, 0),
        location: st.location ?? "",
        locationChecked: Boolean(st.location_checked_at),
        adultsOnly: Boolean(st.adults_only),
        minAdults: st.min_adults ?? null,
        shifts: shifts
          .filter((sh) => sh.station_id === st.id)
          .map((sh) => {
            const day = utcToZonedDate(sh.starts_at, tz);
            const start = minutes(sh.starts_at);
            return {
              id: sh.id,
              version: sh.version ?? 1,
              day,
              start,
              end: minutes(sh.ends_at) + 1440 * dayCount(day, utcToZonedDate(sh.ends_at, tz)),
              people: sh.max_capacity,
              signedUp: sh.registered_count,
              description: sh.description ?? "",
            };
          }),
      };
    });
  // Most recent first; the flow leaves out this event's own jobs and shows six at a time.
  const pastJobs = [...new Map(((pastData ?? []) as { name: string }[]).map((r) => [r.name.trim().toLowerCase(), r.name.trim()])).values()];
  // Live: published, or people have signed up (the same rule as a meetings event's More options). A live event's
  // shift changes save with Save and tell the people signed up.
  const signedUp = shifts.reduce((n, sh) => n + sh.registered_count, 0) + items.reduce((n, i) => n + (i.claimed_count ?? 0), 0);
  const live = event.status === "published" || signedUp > 0;
  // The check-in desk's days (volunteers/page.tsx): the day before through the event.
  const at = new Date();
  const today = utcToZonedDate(at.toISOString(), tz);
  const deskOpen = event.status === "published" && today >= new Date(Date.parse(`${event.starts_on}T00:00:00Z`) - 864e5).toISOString().slice(0, 10) && today <= event.ends_on;
  // Who's here on the desk's days, per job (C8): check-ins, and adults on the shifts going on now.
  const { data: inData } = deskOpen
    ? await supabase
        .from("volunteer_assignments")
        .select("shift_id, checked_in_at, volunteers(minor)")
        .in(
          "shift_id",
          shifts.map((sh) => sh.id),
        )
        .not("checked_in_at", "is", null)
    : { data: [] };
  const checkedIn = (inData ?? []) as unknown as { shift_id: string; volunteers: { minor: boolean } | null }[];
  const nowMs = at.getTime();
  const hereFor = (st: { id: string; adults_only?: boolean | null; min_adults?: number | null }) => {
    if (!deskOpen) return null;
    const own = shifts.filter((sh) => sh.station_id === st.id);
    const ins = checkedIn.filter((c) => own.some((sh) => sh.id === c.shift_id));
    const need = st.adults_only ? 0 : (st.min_adults ?? 0);
    const noAdult =
      need > 0 &&
      own.some(
        (sh) =>
          Date.parse(sh.starts_at) <= nowMs &&
          Date.parse(sh.ends_at) > nowMs &&
          ins.filter((c) => c.shift_id === sh.id && !c.volunteers?.minor).length < need,
      );
    return { count: ins.length, noAdult };
  };
  for (const j of jobs) j.here = hereFor({ id: j.id, adults_only: j.adultsOnly, min_adults: j.minAdults });
  // "Email the N volunteers" about a change: only on a published event (built check), counting addresses the way the
  // send does (job_email_reach).
  if (event.status === "published" && jobs.length) {
    const { data: reach, error: reachError } = await supabase.rpc("job_email_reach", { p_event: eventId });
    if (reachError) console.error("Counting the jobs' email addresses failed", reachError);
    const by = new Map(((reach ?? []) as { job: string; emails: number }[]).map((r) => [r.job, r.emails]));
    for (const j of jobs) j.emails = by.get(j.id) ?? 0;
  }
  const coordinators = Object.fromEntries(setup.jobs.filter((j) => j.leads.length).map((j) => [j.id, j.leads.map((l) => l.name).join(", ")]));
  const days = eachDate(event.starts_on, event.ends_on).map((iso) => ({
    iso,
    label: formatDate(iso, { year: undefined }),
  }));
  const hours =
    event.window_start && event.window_end
      ? (() => {
          const start = minutes(event.window_start);
          const end = minutes(event.window_end);
          return { start, end: end <= start ? end + 1440 : end };
        })()
      : null;
  return (
    <JobsStep
      event={{
        id: eventId,
        name: event.name,
        dates: days.length > 1 ? `${days[0].label} – ${days[days.length - 1].label}` : (days[0]?.label ?? ""),
        days,
        hours,
        published: live,
        // "Event day · Today" on the event's days, in its own time zone (mock-up 37, built check).
        badge: jobsBadge(event, at),
        previewHref: `/e/${event.slug}/volunteer`,
        timezone: tz,
        deskOpen,
      }}
      jobs={jobs}
      pastJobs={pastJobs}
      coordinators={coordinators}
      next={
        event.status === "published"
          ? null
          : // Coordinators run jobs, so they come next for both shapes (owner row 27).
            {
              href: `/dashboard/events/${eventId}/coordinators`,
              label: "Coordinators",
            }
      }
    />
  );
}
