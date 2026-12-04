import { requestWord } from "@/lib/pilot";
import { pilotOver } from "@/lib/site-pricing";
import type { Metadata } from "next";
import { DEFAULT_PILOT_END, requirePlatformAdmin } from "@/lib/admin";
import { ADMIN_TZ, ago, STAGES } from "@/lib/admin-crm";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDate, utcToZonedDate } from "@/lib/time";
import { loadTemplates } from "../data";
import { PageHeader, primarySmall } from "../kit";
import { moveStage } from "../notes-actions";
import { sendHostInvitation } from "./actions";
import { invitePackageChoices, loadTiers, tierNames } from "@/lib/package-names";
import { InviteHostPanel } from "./invite-host-panel";
import { PipelineBoard, type BoardCard } from "./board";
import Link from "next/link";
import { sentWords, utcToCentralDate } from "@/lib/campaign";
import { campaignNames } from "@/lib/campaign-server";
import { campaignWarnings, loadAccountsForWarnings, warningLabels } from "@/lib/campaign-admin";
import { isSchemaError } from "@/lib/schema-check";

export const metadata: Metadata = { title: "Pipeline" };

type Request = {
  id: string;
  name: string;
  email: string;
  organization: string;
  status: string;
  contest_when: string | null;
  bands: number | null;
  volunteers: number | null;
  stage_changed_at: string;
  organization_id: string | null;
  created_at: string;
  // From a sign-up offer (20270214000000_tmea_campaign.sql; missing before it runs).
  campaign?: string | null;
  plan_code?: string | null;
  programs?: string[];
  program_role?: string | null;
  in_time?: boolean | null;
  says_has_account?: boolean;
  offer_decision?: string | null;
  times_sent?: number;
};

const BASE_COLUMNS = "id, name, email, organization, status, contest_when, bands, volunteers, stage_changed_at, organization_id, created_at";
const OFFER_COLUMNS = `${BASE_COLUMNS}, campaign, plan_code, programs, program_role, in_time, says_has_account, offer_decision, times_sent`;

/** "Moved just now", "3 h in stage", "12 days in stage". */
function inStage(iso: string) {
  const a = ago(iso);
  if (a === "just now" || a === "today") return "Moved just now";
  if (a === "yesterday") return "1 day in stage";
  return a.endsWith(" ago") ? `${a.replace(" ago", "")} in stage` : `In stage since ${a}`;
}

/** Pilot requests from the home page, as a board: new → contacted → invited → set up → active. */
export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ campaign?: string }> }) {
  const names = await tierNames();
  const invitePackages = invitePackageChoices(await loadTiers());
  await requirePlatformAdmin();
  const admin = createAdminClient();
  const { campaign: filter } = await searchParams;
  const loadRequests = async () => {
    const res = await admin.from("pilot_requests").select(OFFER_COLUMNS).order("created_at", { ascending: false });
    // Before the sign-up offers update: the board as it was.
    return isSchemaError(res.error) ? admin.from("pilot_requests").select(BASE_COLUMNS).order("created_at", { ascending: false }) : res;
  };
  const [{ data }, { data: noteData }, templates, offers] = await Promise.all([
    loadRequests(),
    admin.from("admin_notes").select("pilot_request_id, follow_up_on").not("pilot_request_id", "is", null).not("follow_up_on", "is", null).is("done_at", null),
    loadTemplates(),
    campaignNames(),
  ]);
  const everyone = (data ?? []) as unknown as Request[];
  const offerRequests = everyone.filter((r) => r.campaign);
  const warnings = offerRequests.length
    ? campaignWarnings(
        offerRequests.map((r) => ({ ...r, programs: r.programs ?? [], program_role: r.program_role ?? null, campaign: r.campaign ?? null })),
        await loadAccountsForWarnings(),
      )
    : new Map();
  const requests = filter ? everyone.filter((r) => r.campaign === filter) : everyone;
  const today = utcToZonedDate(new Date().toISOString(), ADMIN_TZ);
  const nextFollowUp = new Map<string, string>();
  for (const n of (noteData ?? []) as { pilot_request_id: string; follow_up_on: string }[]) {
    const had = nextFollowUp.get(n.pilot_request_id);
    if (!had || n.follow_up_on < had) nextFollowUp.set(n.pilot_request_id, n.follow_up_on);
  }

  const cards: BoardCard[] = requests.map((r) => {
    const f = nextFollowUp.get(r.id);
    return {
      id: r.id,
      organization: r.organization,
      name: r.name,
      status: r.status,
      when: r.contest_when,
      size: [r.bands != null ? `${r.bands} bands` : null, r.volunteers != null ? `${r.volunteers} volunteers` : null].filter(Boolean).join(", ") || null,
      inStage: inStage(r.stage_changed_at),
      followUp: f ? { date: formatDate(f, { weekday: undefined, year: undefined }), due: f <= today } : null,
      accountId: r.organization_id,
      // A request from a sign-up offer: its label, package, warnings, and when it came in (wrapping, never clipped).
      tags: r.campaign
        ? [
            { label: offers[r.campaign] ?? r.campaign, tone: "brand" as const },
            { label: r.plan_code ? (names[r.plan_code] ?? r.plan_code) : "Not sure yet", tone: "neutral" as const },
            ...warningLabels(warnings.get(r.id), r.says_has_account).map((label) => ({ label, tone: "warning" as const })),
            ...(r.offer_decision === "not" ? [{ label: "Doesn't get the offer", tone: "neutral" as const }] : []),
            ...(r.offer_decision === "cohost" ? [{ label: "Added as a co-host", tone: "neutral" as const }] : []),
          ]
        : [],
      sent: r.campaign ? `${sentWords(utcToCentralDate(r.created_at), r.in_time ?? null)}${(r.times_sent ?? 1) > 1 ? ` · sent ${r.times_sent} times` : ""}` : null,
    };
  });
  const open = requests.filter((r) => r.status !== "declined" && r.status !== "active" && r.status !== "teacher").length;

  return (
    <div>
      <PageHeader
        title="Pipeline"
        sub={`${requests.length} ${requestWord(pilotOver()).toLowerCase()}${requests.length === 1 ? "" : "s"} · ${open} in progress. Inviting a host, their setting up, and their first published event move cards along on their own.`}
        actions={
          <InviteHostPanel
            names={names}
                  packages={invitePackages}
            action={sendHostInvitation.bind(null, null)}
            templates={templates.map((t) => ({ id: t.id, name: t.name }))}
            defaults={{ email: "", name: "", organization: "", phone: "", package: "event", status: "comped", freeUntil: DEFAULT_PILOT_END, template: "" }}
            label="Invite a host"
            buttonClassName={primarySmall}
          />
        }
      />
      {Object.keys(offers).length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Show">
          <Link
            href="/admin/pipeline"
            aria-current={!filter ? "true" : undefined}
            className={`rounded-md border px-2.5 py-1 text-sm ${!filter ? "border-brand bg-brand text-brand-foreground" : "border-border bg-surface hover:bg-background"}`}
          >
            All requests ({everyone.length})
          </Link>
          {Object.entries(offers).map(([key, label]) => (
            <Link
              key={key}
              href={`/admin/pipeline?campaign=${encodeURIComponent(key)}`}
              aria-current={filter === key ? "true" : undefined}
              className={`rounded-md border px-2.5 py-1 text-sm ${filter === key ? "border-brand bg-brand text-brand-foreground" : "border-border bg-surface hover:bg-background"}`}
            >
              {label} ({everyone.filter((r) => r.campaign === key).length})
            </Link>
          ))}
        </div>
      )}
      <PipelineBoard stages={STAGES} cards={cards} move={moveStage} />
    </div>
  );
}
