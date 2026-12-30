import { asksForSetup } from "@/lib/account-payment-server";
import { withoutBoothLeads } from "@/lib/booth-leads";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Callout } from "@/components/callout";
import { Card } from "@/components/ui";
import { LINK } from "@/lib/button-classes";
import { requireUser } from "@/lib/auth";
import { getMyOrganization } from "@/lib/data";
import { brand } from "@/lib/brand";
import { createClient } from "@/lib/supabase/server";
import { invitedAs } from "@/lib/invited-as";
import { RequestAccess } from "@/components/request-access";
import { OnboardingForm } from "./onboarding-form";
import { NewEventButton } from "@/components/event-type-picker";
import { loadAccountPlan, pickerGroups, planEnded, startableTypes, typeNotes, endedSentence } from "@/lib/plan";
import { freeStatusLong } from "@/lib/admin";
import { accountCampaign } from "@/lib/campaign-server";
import { SuccessToast } from "@/components/toaster";
import { listWords } from "@/lib/my-events";
import { myBrokenVideo } from "@/lib/video-organizer";
import { myDrawingEntries } from "@/lib/drawing-entries";
import { listAnd } from "@/lib/duplicate-words";
import { formatDate } from "@/lib/time";
import { passkeysOn } from "@/lib/passkeys";
import { PasskeyOffer } from "./passkey-offer";
import { EventsBoundary, LoadingRows } from "./my-events-client";
import { EVENT_COLUMNS, MyEventsBody, accountName, type EventSummary, type MyBand, type StaffEvent } from "./my-events-body";

export const metadata: Metadata = { title: "My events" };

/** They sign in with a password, and haven't set up a passkey or said "Not now". */
async function offerPasskey(supabase: Awaited<ReturnType<typeof createClient>>) {
  if (!(await passkeysOn())) return false;
  const about = (await supabase.auth.getUser()).data.user?.user_metadata;
  return Boolean(about?.has_password) && about?.passkey_offer !== "off";
}

/**
 * My events, phone first (spec docs/design-specs/2026-12-06-my-events.md; owner decisions
 * docs/design-decisions/2026-12-06-my-events.md). The title and New event come first and stay real while the
 * events load below them (three placeholder rows, then "Still loading" after about 8 seconds).
 */
export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const { deleted, withdrawn, stopped, past } = await searchParams;
  const user = await requireUser();
  const supabase = await createClient();
  // Independent lookups go together, in one round (built check finding 6).
  const [org, { data: orgRows }, { data: staffRows }, { data: bandRows }, { data: isAdmin }, { data: invited }] = await Promise.all([
    getMyOrganization(),
    // Every organization you host or co-host (RLS shows only your own).
    supabase.from("organizations").select("id, name").order("created_at"),
    supabase.from("event_staff").select(`role, events(${EVENT_COLUMNS})`).eq("user_id", user.id),
    supabase
      .from("bands")
      .select(
        `id, band_name, school_name,
         events(${EVENT_COLUMNS}, performance_order_published, finalists_revealed, ready_minutes_before, finals_ready_minutes_before),
         performance_slots(perform_at), finals_slots(perform_at), room_slots(starts_at)`,
      )
      .eq("director_user_id", user.id),
    // FieldCommand staff: a way in to the pilot requests from the home page.
    supabase.rpc("is_platform_admin"),
    // New hosts are invited by FieldCommand (has_host_invitation); admins can always set one up.
    supabase.rpc("has_host_invitation"),
  ]);
  const myBands = ((bandRows ?? []) as unknown as MyBand[])
    .filter((b): b is MyBand & { events: NonNullable<MyBand["events"]> } => b.events != null)
    .sort((a, b) => a.events.starts_on.localeCompare(b.events.starts_on) || a.band_name.localeCompare(b.band_name));
  const helping = ((staffRows ?? []) as unknown as StaffEvent[])
    .filter((r): r is StaffEvent & { events: EventSummary } => r.events != null)
    .sort((a, b) => a.events.starts_on.localeCompare(b.events.starts_on));

  const mayHost = !org && (Boolean(isAdmin) || invited === true);
  const orgs = orgRows ?? [];

  if (!org && helping.length === 0 && myBands.length === 0) {
    // People who only volunteer belong on their shifts page, not host setup.
    const { count } = await supabase.from("volunteers").select("id", { count: "exact", head: true });
    if (count) redirect("/my");
    return (
      <div className={`mx-auto ${mayHost ? "max-w-lg" : "max-w-2xl"}`}>
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
          {mayHost ? "Welcome. Let's set up your account" : `Welcome to ${brand.name}`}
        </h1>
        {mayHost ? (
          <>
            <p className="mt-2 leading-7 text-muted">A few details, then you can create your first event. You can invite co-hosts later.</p>
            <Card className="mt-8">
              <OnboardingForm {...(await invitedAs(user.email))} />
            </Card>
          </>
        ) : (
          <div className="mt-8">
            <RequestAccess email={user.email} />
          </div>
        )}
        <p className="mt-6 text-sm text-muted">
          Registering a band for someone else&apos;s contest? Use the registration link the host sent you.
        </p>
      </div>
    );
  }

  // An offer that asks for payment setup (B11d): once, before anything else, until they save a card or choose later.
  if (org && (await asksForSetup(org, user.id))) redirect("/dashboard/order?setup=1");

  const coHostRows = helping.filter((r) => r.role === "co_host");
  const [adminList, plan, { data: ownRows, count: ownCount }, newRequests, coHostAccount] = await Promise.all([
    // The Account Host and Co-hosts of every event: Duplicate, the plan, and the Organization page are theirs.
    Promise.all(orgs.map(async (o) => ((await supabase.rpc("is_org_admin", { org: o.id })).data ? o.id : null))),
    // New event leads with the package's kinds plus any with an unused pass; any other kind can be tried.
    org ? loadAccountPlan(supabase, org.id) : Promise.resolve(null),
    org
      ? supabase.from("events").select("id, status, event_type, starts_on, ends_on", { count: "exact" }).eq("organization_id", org.id)
      : Promise.resolve({ data: [], count: 0 }),
    isAdmin
      ? withoutBoothLeads((skip) => {
          const q = supabase.from("pilot_requests").select("id", { count: "exact", head: true }).eq("status", "new");
          return skip ? q.eq("booth_only", false) : q;
        }).then((r) => r.count ?? 0)
      : Promise.resolve(0),
    coHostRows.length ? accountName(coHostRows[0].events.organization_id) : Promise.resolve(null),
  ]);
  const adminOrgs = new Set(adminList.filter(Boolean) as string[]);
  const teacher = org?.account_kind === "teacher";
  const included = plan ? startableTypes(plan) : teacher ? ["conference"] : undefined;
  const ownEvents = (ownRows ?? []) as Parameters<typeof typeNotes>[1];
  // An account from a sign-up offer says so ("Your TMEA 2027 free period ended"), never "free pilot".
  const campaign = org ? await accountCampaign(supabase, org.id) : null;
  const ended = org ? endedSentence(plan, freeStatusLong(org), org.subscription_status, campaign) : null;
  // A brand-new account sees the kinds of event on the page instead of New event in the title (spec 1.10).
  const brandNew = Boolean(org) && adminOrgs.size > 0 && !ownCount && helping.length === 0 && myBands.length === 0;
  const newEvent = org && !brandNew && (
    <NewEventButton
      className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand"
      included={included}
      notes={plan ? typeNotes(plan, ownEvents) : undefined}
      lead={plan && planEnded(plan) ? "conference" : undefined}
      groups={pickerGroups(plan, included, ended)}
    />
  );
  // Under the title: whose events these are.
  const adminNames = orgs.filter((o) => adminOrgs.has(o.id)).map((o) => o.name);
  const coHostName = !adminNames.length ? coHostAccount : null;
  const sub = adminNames.length
    ? `Hosting for ${listWords(adminNames)}`
    : coHostName
      ? `Co-hosting for ${coHostName}`
      : org
        ? `Hosting for ${org.name}`
        : helping.length
          ? "Events where you're on the host's team"
          : "Festivals and contests your groups are registered for";

  // A video account that stopped working (video links, decision V2): said here until it's reconnected.
  const [brokenVideo, drawing] = await Promise.all([myBrokenVideo(user.id).catch(() => []), org ? myDrawingEntries(supabase) : null]);

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">My events</h1>
            <p className="mt-1 text-sm text-muted">{sub}</p>
          </div>
          {newEvent}
        </div>
        {deleted && <SuccessToast message="Event deleted." />}
        {withdrawn && <SuccessToast message="Registration withdrawn. The organizer has been emailed." />}
        {typeof stopped === "string" && <SuccessToast message={`You've stopped co-hosting ${stopped.slice(0, 120)}. We've told your Account Host.`} />}
        {drawing?.earned && (
          <Callout tone="success">
            <span className="font-semibold">You earned 3 more drawing entries.</span> You have {drawing.entries} now.{" "}
            <Link href={`/${drawing.path}/prize/${drawing.token}`} className={LINK}>
              Back to your prize page
            </Link>
          </Callout>
        )}
        {brokenVideo.map((c) => {
          const account = c.provider === "google" ? "Google" : "Zoom";
          const on = c.brokenAt ? ` on ${formatDate(c.brokenAt.slice(0, 10), { year: undefined })}` : "";
          return (
            <div key={c.provider} role="status" className="rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm leading-6">
              <p className="font-semibold">
                <span aria-hidden>◆ </span>
                {c.waiting ? `${c.waiting === 1 ? "1 person doesn't" : `${c.waiting} people don't`} have a video link yet` : `${account} needs reconnecting`}
              </p>
              <p>
                {account} stopped letting us make links{on}
                {c.waiting
                  ? `, so ${c.waiting === 1 ? "1 person" : `${c.waiting} people`} who booked ${listAnd(c.events)} ${c.waiting === 1 ? "is" : "are"} waiting for theirs.`
                  : ". Reconnect it so new bookings get theirs."}
              </p>
              <a
                href={c.provider === "zoom" ? "/api/video/zoom/connect?return=/dashboard" : "/dashboard/account"}
                className="mt-2 inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 font-semibold text-brand-foreground hover:opacity-90"
              >
                Reconnect {account}
              </a>
            </div>
          );
        })}
        {isAdmin && (
          <Link
            href="/admin"
            className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-2 text-sm hover:border-brand/40"
          >
            <span className="font-semibold">Admin</span>
            <span className="whitespace-nowrap text-muted">
              {newRequests ? `${newRequests} new pilot request${newRequests === 1 ? "" : "s"} →` : "Open admin →"}
            </span>
          </Link>
        )}
      </div>
      <EventsBoundary>
        <Suspense fallback={<LoadingRows />}>
          <MyEventsBody
            supabase={supabase}
            userId={user.id}
            org={org}
            orgs={orgs}
            adminOrgs={adminOrgs}
            plan={plan}
            staff={helping}
            bands={myBands}
            pastOpen={past === "1"}
            mayHost={mayHost}
            campaign={campaign}
          />
        </Suspense>
      </EventsBoundary>
      {/* Always here, so "Your passkey is ready" stays once the offer is over. */}
      {org && Boolean(ownCount) && <PasskeyOffer offer={await offerPasskey(supabase)} />}
    </div>
  );
}
