import type { Metadata } from "next";
import { ZOOM_HELP_PAGE } from "@/lib/audiences";
import Link from "next/link";
import { Suspense } from "react";
import { OrderReturn } from "@/components/order-return";
import { switchedWords } from "@/lib/account-payment";
import { cardBack } from "@/lib/account-payment-server";
import { canceledNote } from "@/lib/refund-list-server";
import { Callout } from "@/components/callout";
import { Badge, Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { formatPhone } from "@/lib/phone";
import { getMyOrganization } from "@/lib/data";
import { loadOrgPageAccounts, orgPageHref } from "@/lib/org-page-summary";
import { possessive, toReview, WHY_LINE } from "@/lib/org-page-words";
import { myPasskeys, passkeysOn } from "@/lib/passkeys";
import { loadAccountPlan } from "@/lib/plan";
import { dayWords } from "@/lib/campaign";
import { createClient } from "@/lib/supabase/server";
import { isSchemaError } from "@/lib/schema-check";
import { PROVIDER_NAME, readyProviders, type VideoProvider } from "@/lib/video-accounts";
import { PasswordSection, ProfileForm } from "./forms";
import { PackageCard } from "./package-card";
import { PasskeyCard } from "./passkey-card";
import { NoteOnce } from "./note-once";
import { DisconnectVideo } from "./video-accounts";

export const metadata: Metadata = { title: "Account" };

/** Canceling an event here emails everyone who signed up, after the answer. */
export const maxDuration = 300;

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ video?: string; package?: string; secure?: string; switched?: string; canceled?: string; card?: string }> }) {
  const user = await requireUser();
  const supabase = await createClient();
  const query = await searchParams;
  const videoResult = query.video;
  // Zoom and Google (spec 2026-12-20 video links): only providers whose keys are set, plus any already connected.
  const { data: videoRows, error: videoError } = await supabase.rpc("my_video_connections");
  if (videoError && !isSchemaError(videoError)) console.error("my_video_connections failed", { code: videoError.code, message: videoError.message });
  const connections = (videoRows ?? []) as { provider: VideoProvider; account_email: string | null; status: "connected" | "broken"; broken_at: string | null }[];
  const videoProviders = [...new Set<VideoProvider>([...readyProviders(user.email), ...connections.map((c) => c.provider)])];
  const org = await getMyOrganization();
  // Hosts see their package; others (and before the packages update) don't.
  const plan = org ? await loadAccountPlan(supabase, org.id) : null;
  const canceled = org && plan ? await canceledNote(org.id, query.canceled) : null;
  const switched = canceled ? { tone: "info" as const, ...canceled } : switchedWords(query.switched);
  const newCard = org ? await cardBack(org, query.card) : null;
  // The Account Host and Co-hosts of every event: each account's organization page, and the way in.
  const orgPages = org ? await loadOrgPageAccounts(supabase) : [];
  const [{ data: profile }, { data: auth }] = await Promise.all([
    supabase.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle(),
    // Fresh from Supabase, not the sign-in token, so a password saved a moment ago shows.
    supabase.auth.getUser(),
  ]);
  const hasPassword = !!auth.user?.user_metadata?.has_password;
  // Theirs show even while passkeys are off here, so one they don't know can always be removed.
  const [canAddPasskey, passkeys] = await Promise.all([passkeysOn(), myPasskeys(supabase)]);
  const passkeyCard = (canAddPasskey || Boolean(passkeys?.length)) && <PasskeyCard passkeys={passkeys} canAdd={canAddPasskey} />;
  // From a security email: 1, a new password; 2, then the passkeys, when there are any.
  const secure = query.secure === "1";
  const checkPasskeys = query.secure === "2" && Boolean(passkeys?.length);
  const mailto = <a href={`mailto:${brand.supportEmail}`} className="font-semibold text-brand underline underline-offset-4">{brand.supportEmail}</a>;

  const password = (
    <Card id="password">
      <h2 className="mb-2 text-lg font-semibold">Password</h2>
      <PasswordSection hasPassword={hasPassword} passkeys={Boolean(passkeys?.length)} email={user.email} name={profile?.full_name ?? ""} secure={secure} />
    </Card>
  );

  return (
    <div className="mx-auto max-w-lg space-y-8">
      <div>
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Account</h1>
        <p className="mt-2 text-muted">
          Signed in as <strong className="font-semibold text-foreground">{user.email}</strong>
        </p>
        <p className="mt-1 text-sm leading-6 text-muted">Need to change your email? Write to us at {mailto}.</p>
      </div>

      {secure && (
        // From a security email's button: first the password, then any passkey they don't know.
        <>
          <Callout tone="warning">
            <p className="font-semibold">Secure your account</p>
            <p>
              Choose a new password. Saving it signs you out everywhere else.{passkeys?.length ? " Then check your passkeys." : ""}
            </p>
          </Callout>
          {password}
          {passkeyCard}
        </>
      )}
      {checkPasskeys && (
        <>
          <Callout tone="warning">
            <p className="font-semibold">Check your passkeys</p>
            <p>Your new password is saved. Remove any passkey you don&apos;t know, so nobody else can sign in with it.</p>
          </Callout>
          {passkeyCard}
        </>
      )}

      {/* Back from paying, or from a switch that didn't need Stripe's page (07a to 07e). */}
      <Suspense fallback={null}>
        <OrderReturn on="account" />
      </Suspense>
      {(switched || newCard) && <NoteOnce />}
      {switched && (
        <div role="status">
          <Callout tone={switched.tone}>
            <p className="font-semibold">{switched.title}</p>
            <p>{switched.text}</p>
          </Callout>
        </div>
      )}

      {newCard && (
        <div role={newCard.tone === "danger" ? "alert" : "status"}>
          <Callout tone={newCard.tone}>
            <p className="font-semibold">{newCard.title}</p>
            <p className="font-normal text-foreground">{newCard.text}</p>
          </Callout>
        </div>
      )}

      {org && plan && <PackageCard supabase={supabase} org={org} plan={plan} userId={user.id} openPicker={query.package === "1"} noted={canceled !== null} />}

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

      {!secure && !checkPasskeys && passkeyCard}
      {!secure && password}

      <p className="text-sm leading-6 text-muted">
        Want your account closed? Write to us at {mailto} and we&apos;ll close it and remove your personal details.
      </p>
    </div>
  );
}
