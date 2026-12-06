import { DemoBar } from "@/components/demo-bar";
import { SignOutButton } from "@/components/sign-out-button";
import { FeedbackLink } from "@/components/feedback-button";
import { HeaderMenu } from "@/components/header-menu";
import { HeaderNavLink } from "@/components/header-nav-link";
import { HeaderBar, headerLinkClass } from "@/components/logo";
import { PrintRecordNote } from "@/components/print-record-note";
import { UserBanners } from "@/components/user-banners";
import { requireUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { hasUpcomingVolunteering } from "@/lib/my-volunteering";
import { loadOrgPageAccounts, orgPageHref } from "@/lib/org-page-summary";
import { menuName, reviewWords, tightReview } from "@/lib/header-nav";
import { trackingAccounts } from "@/lib/volunteer-tracking";
import { hasTeamPage } from "./team/load";

const MENU_ITEM = "flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-3 text-left text-white/90 hover:bg-white/10 hover:text-white";
/** From 1024, links sit a little closer (8 px a side), so all seven fit on one line in the 1024 px header, with "12 events to review" too. */
const LINK = `${headerLinkClass} lg:px-2`;

/**
 * The organizer header, on one line at every width (owner, 2026-12-06; src/lib/header-nav.ts has the rule and its
 * test). Links show by how often they're needed as the width allows, and the rest go in ☰:
 * under 640, My events; from 640, Volunteer tracking too; from 768, the Organization page; from 1024, every link and
 * no ☰. Each link shows only when it applies to the person.
 */
export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <p className="text-muted">The database connection isn&apos;t set up yet (see docs/SETUP-GUIDE.md).</p>
      </main>
    );
  }
  const user = await requireUser();
  const supabase = await createClient();
  // "My volunteering" only for people with volunteering still to come (see hasUpcomingVolunteering).
  const [volunteers, tracking, team, orgPages] = await Promise.all([
    hasUpcomingVolunteering(true),
    // Hosts, Co-hosts, and Volunteer Leads.
    trackingAccounts(user.id),
    // Hosts, co-hosts, and anyone on an event's team.
    hasTeamPage(user.id),
    // The Organization page: the Account Host and Co-hosts of every event only (org_page_summary checks is_org_admin;
    // never teacher accounts or a Co-host of one event).
    loadOrgPageAccounts(supabase),
  ]);
  // "1 event to review": events a Co-host of one event made, waiting on a page that's on (the same count as the page).
  const review = orgPages.reduce((n, a) => n + (a.summary.page_on && !a.summary.blocked ? a.summary.new_to_review : 0), 0);
  const orgHref = orgPages.length === 1 ? orgPageHref(orgPages[0].id) : "/dashboard/organization";
  const pill = review ? <span className="whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-header">{reviewWords(review)}</span> : null;
  // A three-digit count leaves no room for Sign out at 1024: it waits in ☰ until 1280 (never a second row).
  const tight = tightReview(review);

  return (
    <div className="flex flex-1 flex-col">
      <div className="contents print:hidden">
        <DemoBar />
        <HeaderBar href="/dashboard">
          <HeaderNavLink href="/dashboard" className={LINK}>
            My events
          </HeaderNavLink>
          {tracking.length > 0 && (
            <HeaderNavLink href="/dashboard/volunteer-tracking" className={`${LINK} hidden sm:block`}>
              Volunteer tracking
            </HeaderNavLink>
          )}
          {orgPages.length > 0 && (
            <HeaderNavLink href={orgHref} match="/dashboard/organization" className={`${LINK} hidden items-center gap-2 md:flex`}>
              Organization page
              {pill}
            </HeaderNavLink>
          )}
          {team && (
            <HeaderNavLink href="/dashboard/team" className={`${LINK} hidden lg:block`}>
              My team
            </HeaderNavLink>
          )}
          {volunteers && (
            <HeaderNavLink href="/my" className={`${LINK} hidden lg:block`}>
              My volunteering
            </HeaderNavLink>
          )}
          <HeaderNavLink href="/dashboard/account" className={`${LINK} hidden lg:block`}>
            Account
          </HeaderNavLink>
          <div className={tight ? "hidden xl:block" : "hidden lg:block"}>
            <SignOutButton className={LINK} />
          </div>
          {/* Whatever doesn't fit in the bar. */}
          <div className={tight ? "xl:hidden" : "lg:hidden"}>
            <HeaderMenu
              label={
                <>
                  Menu
                  {/* The review is in the menu only under 768; from 768 the link carries its own count. */}
                  {review > 0 && <span className="md:hidden">{menuName(review, true).slice("Menu".length)}</span>}
                </>
              }
              dot={
                review > 0 ? (
                  // Red by the owner's choice (decision 8), with a white ring so it shows on the navy header in light and dark.
                  <span aria-hidden className="absolute right-1 top-1 size-3 rounded-full bg-[#d92d20] ring-2 ring-white md:hidden" />
                ) : null
              }
            >
              {tracking.length > 0 && (
                <HeaderNavLink href="/dashboard/volunteer-tracking" className={`${MENU_ITEM} sm:hidden`}>
                  Volunteer tracking
                </HeaderNavLink>
              )}
              {orgPages.length > 0 && (
                <HeaderNavLink href={orgHref} match="/dashboard/organization" className={`${MENU_ITEM} md:hidden`}>
                  Organization page
                  {pill}
                </HeaderNavLink>
              )}
              <div className="contents lg:hidden">
                {team && (
                  <HeaderNavLink href="/dashboard/team" className={MENU_ITEM}>
                    My team
                  </HeaderNavLink>
                )}
                {volunteers && (
                  <HeaderNavLink href="/my" className={MENU_ITEM}>
                    My volunteering
                  </HeaderNavLink>
                )}
                <HeaderNavLink href="/dashboard/account" className={MENU_ITEM}>
                  Account
                </HeaderNavLink>
                <FeedbackLink className={MENU_ITEM} />
              </div>
              <SignOutButton className={MENU_ITEM} />
            </HeaderMenu>
          </div>
        </HeaderBar>
      </div>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <UserBanners userId={user.id} />
        {children}
        <PrintRecordNote />
      </main>
    </div>
  );
}

/** At least one shift that hasn't ended yet. */
