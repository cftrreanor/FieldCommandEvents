import type { Metadata } from "next";
import { ZOOM_HELP_PAGE } from "@/lib/audiences";
import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { formatPhone } from "@/lib/phone";
import { getMyOrganization } from "@/lib/data";
import { loadOrgPageAccounts, orgPageHref } from "@/lib/org-page-summary";
import { possessive, toReview, WHY_LINE } from "@/lib/org-page-words";
import { endedPackageSentence, includedLines, loadAccountPlan, usageLines, type AccountPlan } from "@/lib/plan";
import { CALM_NOTE } from "@/lib/team-words";
import { freeStatus, freeStatusLong } from "@/lib/admin";
import { dayWords } from "@/lib/campaign";
import { accountCampaign, afterFreeWords, freeContents } from "@/lib/campaign-server";
import { createClient } from "@/lib/supabase/server";
import { isSchemaError } from "@/lib/schema-check";
import { PROVIDER_NAME, readyProviders, type VideoProvider } from "@/lib/video-accounts";
import { PasswordSection, ProfileForm } from "./forms";
import { DisconnectVideo } from "./video-accounts";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ video?: string }> }) {
  const user = await requireUser();
  const supabase = await createClient();
  const { video: videoResult } = await searchParams;
  // Zoom and Google (spec 2026-12-20 video links): only providers whose keys are set, plus any already connected.
  const { data: videoRows, error: videoError } = await supabase.rpc("my_video_connections");
  if (videoError && !isSchemaError(videoError)) console.error("my_video_connections failed", { code: videoError.code, message: videoError.message });
  const connections = (videoRows ?? []) as { provider: VideoProvider; account_email: string | null; status: "connected" | "broken"; broken_at: string | null }[];
  const videoProviders = [...new Set<VideoProvider>([...readyProviders(user.email), ...connections.map((c) => c.provider)])];
  const org = await getMyOrganization();
  // Hosts see their package; others (and before the packages update) don't.
  const plan = org ? await loadAccountPlan(supabase, org.id) : null;
  // The Account Host and Co-hosts of every event: each account's organization page, and the way in.
  const orgPages = org ? await loadOrgPageAccounts(supabase) : [];
  const [{ data: profile }, { data: auth }] = await Promise.all([
    supabase.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle(),
    // Fresh from Supabase, not the sign-in token, so a password saved a moment ago shows.
    supabase.auth.getUser(),
  ]);
  const hasPassword = !!auth.user?.user_metadata?.has_password;
  // An account from a sign-up offer: its free-through date and what Free includes, from Free's data (decision 12).
  const campaign = org && plan ? await accountCampaign(supabase, org.id) : null;
  const free = campaign && org ? freeStatus(org) : null;
  const offerFree = campaign && org?.subscription_status === "comped" && org.free_until && free ? { until: org.free_until, status: free } : null;
  // Any package, pilot, trial, or free period that ended: the account is on Free now (org_tier).
  const ended = Boolean(plan && plan.active !== plan.package);
  const freeData = offerFree || ended ? await freeContents() : null;
  // After the offer's free period: the account is on Free, so the card is Free's, from Free's own data, with a quiet
  // note about what ended and one way back (UX F2, UI U1, consultant C1, TMEA built check). No red, no amber.
  const endedOffer = Boolean(offerFree?.status.ended);
  // The same after a pilot, trial, or paid package ends (L35, 2026-12-06 free limits): Free's card, Free's licenses.
  const endedOther = ended && !offerFree;
  const otherFree = endedOther && org ? freeStatusLong(org) : null;
  const endedLine =
    endedOther && plan && org
      ? `${endedPackageSentence({ packageName: plan.package_name, status: org.subscription_status, freeEnded: !!otherFree?.ended, day: otherFree?.day ?? null })}.`
      : null;
  const shown: AccountPlan | null =
    plan && (endedOffer || endedOther) && freeData
      ? {
          ...plan,
          package_name: freeData.name,
          own_event_types: freeData.event_types,
          one_at_a_time: freeData.one_at_a_time,
          weekly_hours: freeData.weekly_hours,
          max_team: freeData.max_team,
          event_staff: freeData.event_staff,
          volunteer_history: freeData.volunteer_history,
        }
      : plan;
  const shownPlan = (shown ?? plan) as AccountPlan;
  const mailto = <a href={`mailto:${brand.supportEmail}`} className="font-semibold text-brand underline underline-offset-4">{brand.supportEmail}</a>;

  return (
    <div className="mx-auto max-w-lg space-y-8">
      <div>
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Account</h1>
        <p className="mt-2 text-muted">
          Signed in as <strong className="font-semibold text-foreground">{user.email}</strong>
        </p>
        <p className="mt-1 text-sm leading-6 text-muted">Need to change your email? Write to us at {mailto}.</p>
      </div>

      {plan && (
        <Card id="plan">
          <h2 className="text-lg font-semibold">Your package: {endedOffer || endedOther ? (freeData?.name ?? plan.active_name) : plan.package_name}</h2>
          {offerFree && !endedOffer && (
            <>
              {/* Calm, never amber or red, in July too (2026-12-04 review); no countdown (UI U2). */}
              <div className="mt-3 border-l-4 border-brand bg-brand-soft px-3 py-2 leading-7 dark:border-foreground">
                <p className="font-semibold">Free through {dayWords(offerFree.until)}</p>
                <p className="text-sm leading-6">From the {campaign} offer</p>
              </div>
              <p className="mt-3 text-sm leading-6">{afterFreeWords(offerFree.until, freeData)}</p>
            </>
          )}
          {offerFree && endedOffer && (
            <p className="mt-1 text-sm leading-6 text-muted">
              Your {campaign} free period for the {plan.package_name} package ended {dayWords(offerFree.until)}.
            </p>
          )}
          {endedLine && (
            // One quiet line, said once: no red, no amber (L35).
            <p className="mt-1 text-sm leading-6 text-muted">{endedLine} Your published events stay live, and everyone on your team keeps their access.</p>
          )}
          <h3 className="mt-4 text-sm font-semibold">What&apos;s included</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">
            {includedLines(shown ?? plan).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <h3 className="mt-4 text-sm font-semibold">What you&apos;re using</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">
            {usageLines(shown ?? plan).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {shownPlan.max_team !== null && shownPlan.team > shownPlan.max_team && (
            // Set apart, said once: what over the limit means, and where to act on it (light check K3, 2026-12-06).
            <p className={`mt-4 ${CALM_NOTE}`}>
              Nobody new can be added until your team is within {shownPlan.max_team} {shownPlan.max_team === 1 ? "license" : "licenses"}.{" "}
              <Link href="/dashboard/team" className="font-medium text-brand underline underline-offset-4">
                See My team
              </Link>
            </p>
          )}
          <p className="mt-4 text-sm leading-6 text-muted">
            {(offerFree && endedOffer) || endedOther ? (
              <>Want the {plan.package_name} package back? Write to us at {mailto}, and a real person replies within a day.</>
            ) : offerFree ? (
              <>Want to keep {plan.package_name} after the free period, or choose another package? Write to us at {mailto}, and a real person replies within a day.</>
            ) : (
              <>Need more, or an event your package doesn&apos;t include? Write to us at {mailto} about an upgrade or a one-time event pass.</>
            )}
          </p>
        </Card>
      )}

      {orgPages.map((a) => {
        const orgPage = a.summary;
        const href = orgPageHref(a.id);
        const review = orgPage.page_on && !orgPage.blocked ? orgPage.new_to_review : 0;
        return (
          <Card key={a.id} id={orgPages.length > 1 ? `organization-page-${a.id}` : "organization-page"}>
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              {orgPage.page_on && !orgPage.blocked ? <Badge tone="live">On</Badge> : <Badge tone="neutral">Off</Badge>}
              {/* With more than one account, each card names its group. */}
              <span className="[overflow-wrap:anywhere]">{orgPages.length > 1 ? `${orgPage.name} page` : "Organization page"}</span>
            </h2>
            {review > 0 && (
              <p className="mt-1 text-sm leading-6">
                <Link href={`${href}#org-review`} className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4">
                  {toReview(review)} · Review
                </Link>
              </p>
            )}
            {orgPage.blocked ? (
              <p className="mt-1 text-sm leading-6">This account is {orgPage.blocked === "suspended" ? "suspended" : "closed"}, so its organization page is off.</p>
            ) : orgPage.page_on ? (
              <p className="mt-1 text-sm leading-6">
                {orgPage.events_shown === 1 ? "1 event" : `${orgPage.events_shown} events`} shown and {orgPage.help_active === 1 ? "1 way" : `${orgPage.help_active} ways`} to help
                anytime
              </p>
            ) : (
              <>
                <p className="mt-1 text-sm leading-6">
                  One public page for <span className="[overflow-wrap:anywhere]">{possessive(orgPage.name)}</span> volunteer events and fairs. Off until you turn it
                  on.
                </p>
                <p className="mt-1 text-sm leading-6 text-muted">{WHY_LINE}.</p>
              </>
            )}
            {!orgPage.blocked && (
              <Link
                href={href}
                className="mt-3 inline-flex min-h-11 items-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand"
              >
                Go to Organization page
                {orgPages.length > 1 && <span className="sr-only"> for {orgPage.name}</span>}
              </Link>
            )}
          </Card>
        );
      })}

      {videoProviders.length > 0 && (
        <Card id="video-accounts">
          <h2 className="text-lg font-semibold">Video accounts</h2>
          <p className="mt-1 text-sm leading-6 text-muted">We use these to make each family its own meeting, on events where you choose that</p>
          {/* Its own line: a 44 px link inside the sentence spread the lines apart. */}
          <Link href={ZOOM_HELP_PAGE.path} className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4 dark:text-foreground">
            How Zoom works
          </Link>
          {(videoResult === "zoom-blocked" || videoResult === "google-blocked") && (
            // Screen 3: say the likely cause and the way forward. Nothing was saved, so there's nothing lost.
            <div role="alert" className="mt-3 rounded-lg border border-warning bg-warning-soft p-4 text-sm leading-6">
              <p className="font-semibold text-warning">
                <span aria-hidden>◆ </span>
                {videoResult === "zoom-blocked" ? "Zoom" : "Google"} didn&apos;t let us connect
              </p>
              <p>
                {videoResult === "zoom-blocked"
                  ? `Your school may need to approve new Zoom apps first. Ask your tech team to approve the ${brand.name} app in the Zoom App Marketplace, then try again.`
                  : `Check that you allowed ${brand.name} to see and edit your calendar's events when Google asked. If your school manages your Google account, your tech team may need to allow the app first.`}
              </p>
            </div>
          )}
          {(videoResult === "zoom-connected" || videoResult === "google-connected") && (
            <p className="mt-3 text-sm font-semibold text-success">✓ {videoResult === "zoom-connected" ? "Zoom" : "Google"} connected</p>
          )}
          <ul className="mt-4 space-y-3">
            {videoProviders.map((p) => {
              const c = connections.find((x) => x.provider === p);
              const name = PROVIDER_NAME[p];
              const connect = `/api/video/${p}/connect?return=/dashboard/account`;
              return (
                <li key={p} className="rounded-lg border border-border p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-col items-start gap-1">
                      <span className="font-semibold">{name}</span>
                      {c?.status === "connected" && <Badge tone="success">Connected</Badge>}
                      {c?.status === "broken" && (
                        <Badge tone="warning">
                          <span aria-hidden>◆ </span>Needs reconnecting
                        </Badge>
                      )}
                    </div>
                    {c && <DisconnectVideo provider={p} name={name} />}
                  </div>
                  {c?.account_email && <p className="mt-2 text-sm leading-6 [overflow-wrap:anywhere]">{c.account_email}</p>}
                  {c?.status === "broken" && (
                    <p className="mt-1 text-sm leading-6">
                      {name} stopped letting us make links{c.broken_at ? ` on ${dayWords(c.broken_at.slice(0, 10))}` : ""}. Reconnect so new bookings get theirs.
                    </p>
                  )}
                  {!c && <p className="mt-1 text-sm leading-6 text-muted">Connect once for all your events. We only make and remove meetings for your bookings.</p>}
                  {(!c || c.status === "broken") && (
                    // A plain link: the sign-in happens on Zoom's or Google's own page, then comes back here.
                    <a
                      href={connect}
                      className={`mt-3 inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold ${
                        c ? "bg-brand text-brand-foreground hover:bg-brand-hover" : "border border-field-border bg-surface hover:border-brand"
                      }`}
                    >
                      {c ? `Reconnect ${name}` : `Connect ${name}`}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="mb-4 text-lg font-semibold">Your details</h2>
        <ProfileForm fullName={profile?.full_name ?? ""} phone={formatPhone(profile?.phone)} />
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-semibold">Password</h2>
        <PasswordSection hasPassword={hasPassword} email={user.email} name={profile?.full_name ?? ""} />
      </Card>

      <p className="text-sm leading-6 text-muted">
        Want your account closed? Write to us at {mailto} and we&apos;ll close it and remove your personal details.
      </p>
    </div>
  );
}
