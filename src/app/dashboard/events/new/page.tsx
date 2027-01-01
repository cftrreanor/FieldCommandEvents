import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui";
import { getMyOrganization } from "@/lib/data";
import { isPlacesConfigured } from "@/lib/places";
import { createEvent } from "../../actions";
import { EventForm } from "../_components/event-form";
import { ConferenceDetailsForm } from "../[eventId]/conferences/conference-steps";
import { SetupHeader } from "../_components/setup-steps";
import { SetupSteps } from "@/components/volunteer-steps";
import { sponsorsEnabled } from "@/lib/sponsors-data";
import type { StepsKind } from "@/lib/setup-steps";
import { SetupLogo } from "../_components/setup-logo";
import { VisitorDetailsForm } from "../_components/visitor-details";
import { StartFromEvent, type PastEvent } from "../_components/start-from-event";
import { duplicateCounts } from "@/lib/duplicate-event";
import { canDuplicateKind, comesOverParts, listAnd, longRange } from "@/lib/duplicate-words";
import { loadBrand } from "@/lib/badges";
import { FirstEvent } from "../_components/first-event";
import { myDrawingEntries } from "@/lib/drawing-entries";
import { EventTypeChoices } from "@/components/event-type-picker";
import { hasConferences, hasParents, isEventType } from "@/lib/event-types";
import { endedSentence, loadAccountHost, loadAccountPlan, pickerGroups, planEnded, startableTypes, typeNotes, typeWords } from "@/lib/plan";
import { freeStatusLong } from "@/lib/admin";
import { accountCampaign } from "@/lib/campaign-server";
import { requireUser } from "@/lib/auth";
import { PlanAsk } from "@/components/plan-ask";
import { cardPaymentsOn } from "@/lib/billing-run";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";
import { VolunteerStepOne } from "../_components/volunteer-step-one";
import { volunteerLimit } from "../_components/volunteer-limit";
import { CopyEventLink } from "../_components/copy-event-link";
import { setupWords, words } from "@/lib/kind-words";
import { Info } from "../[eventId]/volunteer-publish-parts";

export const metadata: Metadata = { title: "New event" };

export default async function NewEventPage({ searchParams }: PageProps<"/dashboard/events/new">) {
  const org = await getMyOrganization();
  if (!org) redirect("/dashboard");
  const { type, on, first } = await searchParams;
  // The plan's own kinds come first in the picker; any other kind can be set up to try.
  // Before the packages update, teacher accounts host conferences only.
  const supabase = await createClient();
  const plan = await loadAccountPlan(supabase, org.id);
  const included = plan ? startableTypes(plan) : org.account_kind === "teacher" ? ["conference"] : undefined;
  const trial = isEventType(type) && included && !included.includes(type) ? type : null;
  // No kind picked yet (e.g. a bookmarked link): ask first.
  if (!isEventType(type)) {
    const { data: published } = plan
      ? await supabase.from("events").select("name, event_type, status, starts_on, ends_on, timezone").eq("organization_id", org.id).eq("status", "published")
      : { data: null };
    const ended = endedSentence(plan, freeStatusLong(org), org.subscription_status, await accountCampaign(supabase, org.id));
    const picker = (label?: string) => (
      <EventTypeChoices
        included={included}
        notes={plan ? typeNotes(plan, published ?? []) : undefined}
        lead={plan && planEnded(plan) ? "conference" : undefined}
        groups={{ ...pickerGroups(plan, included, ended), ...(label ? { label } : {}) }}
      />
    );
    // Straight from creating their own account (src/app/create-account), until the first event is saved.
    if (first === "1" && plan && !ended) {
      const [{ count }, entries] = await Promise.all([
        supabase.from("events").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
        myDrawingEntries(supabase),
      ]);
      if (!count) return <FirstEvent packageName={plan.package_name} drawing={Boolean(entries && !entries.earned)} volunteers={!included || included.includes("volunteer")}>{picker(`Included in your ${plan.package_name} package`)}</FirstEvent>;
    }
    return (
      <div className="mx-auto max-w-2xl">
        <Link href="/dashboard" className="text-sm text-muted hover:text-foreground">
          ← My events
        </Link>
        <h1 className="mt-3 text-3xl font-medium tracking-tight sm:text-4xl">What kind of event is this?</h1>
        <div className="mt-8">{picker()}</div>
      </div>
    );
  }

  const changeKind = (
    <Link href="/dashboard/events/new" className="font-medium text-brand underline-offset-4 hover:underline">
      Change the kind of event
    </Link>
  );
  // A kind the plan doesn't include: say so up front, before any work goes in.
  // A kind the plan doesn't include: say so up front, before any work goes in, with who to ask for a plan.
  const user = trial ? await requireUser() : null;
  const [host, pay] = user ? await Promise.all([loadAccountHost(supabase, org.id, user.id), cardPaymentsOn()]) : [null, false];
  const trialNote = trial && (
    <div role="note" className="mt-4 flex gap-3 rounded-md border border-brand/25 bg-brand-soft px-4 py-3 text-sm leading-6">
      <svg aria-hidden viewBox="0 0 24 24" className="mt-0.5 size-5 shrink-0 text-brand" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </svg>
      <div className="space-y-2">
        <p>
          <strong>You&apos;re trying {typeWords(trial)}.</strong> Set it up and preview it as much as you like. While you&apos;re trying it,
          emails go only to people on your {org.name} account. Publishing it, or inviting partners, volunteers, or families, needs a {words(trial).plan}
          that includes {typeWords(trial)}.
        </p>
        {host && (
          <p>
            <PlanAsk host={host} orgName={org.name} kind={typeWords(trial)} pay={pay} />
          </p>
        )}
        <p>
          <Link href="/dashboard/account" className="font-medium text-brand underline underline-offset-4">
            See your {words(trial).plan}
          </Link>
        </p>
      </div>
    </div>
  );

  // Most events: the first of the guided setup's steps (the rest are in Event settings, ?setup=1).
  if (!hasConferences(type)) {
    // The account's logo and color, for an Account Host to set from the start.
    const { data: isAdmin } = await supabase.rpc("is_org_admin", { org: org.id });
    const brand = isAdmin ? await loadBrand(org.id) : null;
    // Start from one of your events (Duplicate event, 2026-11-20): this kind's events on the account, for the
    // Account Host and Co-hosts of every event. Replaces "Start from a previous contest" and the festival copy.
    const past = isAdmin && canDuplicateKind(type) ? await pastEvents(supabase, org.id, type) : [];
    // A date already typed before (or kept from starting over) stays.
    const day = typeof on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(on) ? on : undefined;
    // A volunteer event (round 2, 2026-12-06): one form that saves itself from a name and a date, with the package's
    // line inside it, and the pinned bar with Next.
    if (type === "volunteer") {
      const viewer = await requireUser();
      const form = (
        <VolunteerStepOne
          organizationId={org.id}
          event={null}
          timezone={org.default_timezone}
          day={day}
          limit={await volunteerLimit(supabase, org.id, viewer.id, null)}
          more={brand && <SetupLogo eventId={null} logo={brand.logo} color={brand.color} />}
          copy={past.length > 0 ? <CopyEventLink events={past} limit={await volunteerLimit(supabase, org.id, viewer.id, null)} /> : undefined}
        >
          {changeKind}
        </VolunteerStepOne>
      );
      return (
        <div className="mx-auto max-w-5xl" data-required-marks>
          <SetupSteps eventId="" kind="volunteer" facts={{ middleDone: false, middleNote: null, count: null, needs: { shifts: false, items: false } }} preview />
          {form}
        </div>
      );
    }
    // A visitor check-in event, phone first (owner, 2026-12-24): step 1 in the same step bar as conferences.
    if (hasParents(type)) {
      return (
        <div className="mx-auto flex min-h-[calc(100dvh-9rem)] max-w-5xl flex-col" data-required-marks data-bar-says-missing data-sp1>
          <SetupSteps eventId="" kind="visitor" facts={{ middleDone: false, middleNote: null, count: null }} preview />
          <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Event details</h1>
          <p className="mt-1 text-sm text-muted">{changeKind}</p>
          {trialNote}
          <VisitorDetailsForm
            action={createEvent}
            organizationId={org.id}
            autosave={false}
            venueSearchEnabled={isPlacesConfigured}
            initial={{ name: "", timezone: org.default_timezone, startsOn: day, endsOn: day, startTime: "", endTime: "", description: "" }}
            next={{ href: "", label: "Parent registration" }}
            more={brand && <SetupLogo eventId={null} logo={brand.logo} color={brand.color} />}
          />
        </div>
      );
    }
    const details = (
      <Card className="mt-6">
        <h2 className="text-lg font-semibold">Event details</h2>
        <p className="mt-1 text-sm text-muted">The name, dates, times, and venue everyone sees.</p>
        <div className="mt-4">
          <EventForm
            action={createEvent}
            organizationId={org.id}
            eventType={type}
            initial={{ timezone: org.default_timezone, startsOn: day, endsOn: day, description: "" }}
            venueSearchEnabled={isPlacesConfigured}
            submitLabel="Save and continue"
            setup={{}}
            extra={brand && <SetupLogo eventId={null} logo={brand.logo} color={brand.color} />}
          />
        </div>
      </Card>
    );
    return (
      <div className="mx-auto max-w-5xl" data-required-marks>
        {type === "band_contest" || type === "group_event" ? (
          <FirstStep
            kind={type === "group_event" ? "festival" : "band"}
            sponsorsOn={await sponsorsEnabled(org.id)}
            intro={
              type === "group_event"
                ? "What families and group directors see first. You can change any of it later."
                : "Add your team and maps whenever you're ready, from Event settings."
            }
          >
            {changeKind}
          </FirstStep>
        ) : (
          <SetupHeader current="details" back={{ href: "/dashboard", label: "My events" }}>
            {changeKind}
          </SetupHeader>
        )}
        {trialNote}
        {/* Once an event is picked to start from, the blank form folds away behind "Or fill in the details yourself". */}
        {past.length > 0 ? <StartFromEvent events={past} kindWords={KIND_WORDS[type] ?? "an event"} eventType={type}>{details}</StartFromEvent> : details}
      </div>
    );
  }

  // A parent-teacher conference or meetings event, phone first (specs 2026-12-08 and 2026-12-10): step 1 in the volunteer
  // step bar, "Conference details" or "Event details" (D1), and Next saves it (createEvent), as "Save and continue" did.
  const meeting = type === "meeting";
  // Meetings: the trial line to act on, the rest behind ⓘ (spec 2026-12-10, screen 14, L37).
  const meetingTrial = meeting && trial && (
    <div className="mt-2 sm:mt-3">
      <Info
        name="About trying meetings"
        className="rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm"
        line={
          <>
            <span className="font-semibold">You&apos;re trying meetings.</span> Publishing them needs a {words(trial).plan} that includes meetings
          </>
        }
      >
        <p>Set it up and preview it as much as you like. While you&apos;re trying it, emails go only to people on your {org.name} account.</p>
        {host && (
          <p>
            <PlanAsk host={host} orgName={org.name} kind={typeWords(trial)} pay={pay} />
          </p>
        )}
        <p>
          <Link href="/dashboard/account" className="font-semibold underline underline-offset-4">
            See your {words(trial).plan}
          </Link>
        </p>
      </Info>
    </div>
  );
  return (
    // data-sp1: the spacing standard (2026-12-09, SP1): 16 px under the header bar on phones, 12 under the step bar.
    <div className="mx-auto flex min-h-[calc(100dvh-9rem)] max-w-5xl flex-col" data-required-marks data-bar-says-missing data-sp1>
      <SetupSteps eventId="" kind="meeting" facts={{ middleDone: false, middleNote: null, count: null, skip: ["options"] }} preview conference detailsLabel={setupWords(type).detailsTitle} />
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">{setupWords(type).detailsTitle}</h1>
      <p className="mt-1 text-sm text-muted">{changeKind}</p>
      {meeting ? meetingTrial : trialNote}
      <ConferenceDetailsForm
        action={createEvent}
        organizationId={org.id}
        eventType={type}
        autosave={false}
        initial={{ name: "", timezone: org.default_timezone, askChildName: !meeting }}
        next={{ href: "", label: "Meeting times" }}
      />
    </div>
  );
}

/**
 * Step 1 of a band contest or festival, before it exists: the same step bar,
 * back link, and title as its later steps, so this form reads as the start of setup, not all of it
 * (owner and light check, 2026-11-08).
 */
function FirstStep({ kind, intro, children, sponsorsOn = false }: { kind: StepsKind; intro: string; children: ReactNode; sponsorsOn?: boolean }) {
  return (
    <>
      <SetupSteps eventId="" kind={kind} facts={{ middleDone: false, middleNote: null, count: null, sponsorsOn }} preview />
      <Link href="/dashboard" className="text-sm text-muted hover:text-foreground">
        ← My events
      </Link>
      <h1 className="mt-3 text-3xl font-medium tracking-tight sm:text-4xl">Event details</h1>
      <p className="mt-2 max-w-3xl text-muted">
        {intro} Boxes marked * are required. {children}
      </p>
    </>
  );
}

const KIND_WORDS: Record<string, string> = {
  volunteer: "a volunteer event",
  fair: "a school fair",
  band_contest: "a band contest",
  group_event: "a festival",
};

/** This kind's events on the account, newest first, each with what it would bring over. A draft with no jobs has nothing to copy. */
async function pastEvents(supabase: Awaited<ReturnType<typeof createClient>>, orgId: string, type: string): Promise<PastEvent[]> {
  const { data } = await supabase
    .from("events")
    .select("id, name, status, starts_on, ends_on, venue_name")
    .eq("organization_id", orgId)
    .eq("event_type", type)
    .order("starts_on", { ascending: false })
    .limit(30);
  const events = (data ?? []) as { id: string; name: string; status: string; starts_on: string; ends_on: string; venue_name: string | null }[];
  if (!events.length) return [];
  // The same counts and words as Event settings' panel and the Duplicate page.
  const counts = await duplicateCounts(events.map((e) => e.id), orgId);
  return events
    .map((e) => {
      const c = counts.get(e.id)!;
      return { e, jobs: c.jobs, parts: comesOverParts(type, c, false) };
    })
    .filter(({ e, jobs }) => e.status !== "draft" || jobs > 0)
    .map(({ e, parts }) => ({
      id: e.id,
      name: e.name,
      date: formatDate(e.starts_on),
      dates: longRange(e.starts_on, e.ends_on),
      venue: e.venue_name,
      // What the copy gets, in plain words (consultant, built check 1: "Brings its details" was vague).
      // Other kinds keep main's words (owner row 46).
      summary: type === "volunteer" ? (parts.length ? `Copies ${listAnd(parts)}` : "Copies its name, times, and place") : parts.length ? `Brings ${listAnd(parts)}` : "Brings its details",
    }));
}
