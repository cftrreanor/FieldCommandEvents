import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { getOrigin } from "@/lib/data";
import { loadMyTeam } from "./load";
import { MyTeamPage } from "./team-page";
import { TeamBoundary, TeamLoading } from "./team-loading";

export const metadata: Metadata = { title: "My team" };

/**
 * Everyone who helps run the account's events, in one place: phone first (owner decision 16,
 * docs/design-reviews/2026-12-06-my-team-mockups). While it loads, the title and a few placeholder rows; if it
 * doesn't load, one line and Try again (as My events, docs/design-specs/2026-12-06-my-events.md §1.9).
 */
export default async function MyTeamRoute({ searchParams }: PageProps<"/dashboard/team">) {
  const user = await requireUser();
  const { account, became } = await searchParams;
  return (
    <TeamBoundary>
      <Suspense fallback={<TeamLoading />}>
        <Team userId={user.id} account={typeof account === "string" ? account : null} becameHost={became === "host"} />
      </Suspense>
    </TeamBoundary>
  );
}

async function Team({ userId, account, becameHost }: { userId: string; account: string | null; becameHost: boolean }) {
  return <MyTeamPage team={await loadMyTeam(userId, await getOrigin(), account)} becameHost={becameHost} />;
}
