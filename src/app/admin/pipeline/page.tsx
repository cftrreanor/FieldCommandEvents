import { requestWord } from "@/lib/pilot";
import { pilotOver, pilotToday } from "@/lib/site-pricing";
import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/lib/admin";
import { suggestedFreeUntil } from "@/lib/pilot";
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
import { boothRoleLabel } from "@/lib/booth";
import { programWords, roleLabel, ROLES, sentWords, shortDayWords, utcToCentralDate } from "@/lib/campaign";
import { campaignNames } from "@/lib/campaign-server";
import { campaignWarnings, loadAccountsForWarnings, warningLabels } from "@/lib/campaign-admin";
import { signUpRoleLabel } from "@/lib/sign-up";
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
  // From our booth (20270312000000_tmea_spin.sql; missing before it runs).
  booth_campaign?: string | null;
  booth_only?: boolean;
  booth_role?: string | null;
  booth_role_other?: string | null;
  news_opt_in_at?: string | null;
  booth_call_at?: string | null;
  booth_at?: string | null;
  // They created the account themselves (20270316000000_self_sign_up.sql; missing before it runs).
  self_signup_at?: string | null;
};

const BASE_COLUMNS = "id, name, email, organization, status, contest_when, bands, volunteers, stage_changed_at, organization_id, created_at";
const OFFER_COLUMNS = `${BASE_COLUMNS}, campaign, plan_code, programs, program_role, in_time, says_has_account, offer_decision, times_sent`;
const BOOTH_COLUMNS = `${OFFER_COLUMNS}, booth_campaign, booth_only, booth_role, booth_role_other, news_opt_in_at, booth_at`;
const CALL_COLUMNS = `${BOOTH_COLUMNS}, booth_call_at`;
const SIGN_UP_COLUMNS = `${CALL_COLUMNS}, self_signup_at`;

/** "Moved just now", "3 h in stage", "12 days in stage". */
function inStage(iso: string) {
  const a = ago(iso);
  if (a === "just now" || a === "today") return "Moved just now";
  if (a === "yesterday") return "1 day in stage";
  return a.endsWith(" ago") ? `${a.replace(" ago", "")} in stage` : `In stage since ${a}`;
}

/** Pilot requests from the home page, as a board: new → contacted → invited → set up → active. */
export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ campaign?: string; role?: string; booth?: string; day?: string }> }) {
  const names = await tierNames();
  const invitePackages = invitePackageChoices(await loadTiers());
  await requirePlatformAdmin();
  const admin = createAdminClient();
  const { campaign: filter, role: roleParam, booth, day: dayParam } = await searchParams;
  // From the booth's end-of-day email: only the people who came by that day.
  const day = booth && /^\d{4}-\d{2}-\d{2}$/.test(dayParam ?? "") ? dayParam! : null;
  // With an offer picked, by role too: Program director, Booster lead, or Other school staff (decision 13).
  const roleFilter = filter && ROLES.some((x) => x.value === roleParam) ? roleParam! : null;
  const loadRequests = async () => {
    const self = await admin.from("pilot_requests").select(SIGN_UP_COLUMNS).order("created_at", { ascending: false });
    if (!isSchemaError(self.error)) return self;
    console.error("The self sign-up update hasn't been run; the Pipeline shows without it", self.error);
    const calls = await admin.from("pilot_requests").select(CALL_COLUMNS).order("created_at", { ascending: false });
    if (!isSchemaError(calls.error)) return calls;
    console.error("The booth calls update hasn't been run; the Pipeline shows without them", calls.error);
    const all = await admin.from("pilot_requests").select(BOOTH_COLUMNS).order("created_at", { ascending: false });
    if (!isSchemaError(all.error)) return all;
    console.error("The booth update hasn't been run; the Pipeline shows without it", all.error);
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
  const offerRequests = everyone.filter((r) => r.campaign || r.self_signup_at);
  const warnings = offerRequests.length
    ? campaignWarnings(
        offerRequests.map((r) => ({ ...r, programs: r.programs ?? [], program_role: r.program_role ?? null, campaign: r.campaign ?? null })),
        await loadAccountsForWarnings(),
      )
    : new Map();
  // Everyone who spun at that convention's booth, whether or not they also asked for the offer.
  const thatDay = new Set<string>();
  if (day) {
    const { data: spins, error } = await admin.from("booth_spins").select("booth_entrants(request_id)").eq("campaign", booth!).eq("day", day).limit(5000);
    if (error) console.error("Reading a booth day's spins failed", error);
    for (const s of (spins ?? []) as unknown as { booth_entrants: { request_id: string | null } | null }[]) if (s.booth_entrants?.request_id) thatDay.add(s.booth_entrants.request_id);
  }
  const cameBy = (r: Request) => !day || thatDay.has(r.id) || Boolean(r.booth_at && utcToCentralDate(r.booth_at) === day);
  const inOffer = booth ? everyone.filter((r) => r.booth_campaign === booth && cameBy(r)) : filter ? everyone.filter((r) => r.campaign === filter) : everyone;
  const requests = roleFilter ? inOffer.filter((r) => r.program_role === roleFilter) : inOffer;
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
      // A request from a sign-up offer: the offer, program, package, and decision as one quiet line; only warnings are
      // badges (UI U11). Wrapping, never clipped.
      offerLine: r.self_signup_at
        ? [r.campaign ? (offers[r.campaign] ?? r.campaign) : "Website", r.plan_code && (names[r.plan_code] ?? r.plan_code), signUpRoleLabel(r.program_role, !r.campaign)].filter(Boolean).join(" · ")
        : r.campaign
        ? [
            offers[r.campaign] ?? r.campaign,
            programWords(r.programs ?? []),
            r.plan_code ? (names[r.plan_code] ?? r.plan_code) : "Not sure yet",
            r.offer_decision === "gives" ? "Gives the offer" : r.offer_decision === "not" ? "Doesn't get the offer" : r.offer_decision === "cohost" ? "Added as a co-host" : null,
          ]
            .filter(Boolean)
            .map((x) => String(x).replace(/^./, (c) => c.toUpperCase()))
            .join(" · ")
        : r.booth_campaign
          ? [`${offers[r.booth_campaign] ?? r.booth_campaign} booth`, boothRoleLabel(r.booth_role, r.booth_role_other)].filter(Boolean).join(" · ")
          : null,
      tags: [
        ...(r.campaign || r.self_signup_at ? warningLabels(warnings.get(r.id), r.says_has_account).map((label) => ({ label, tone: "warning" as const })) : []),
        ...(r.booth_call_at ? [{ label: "Call booked", tone: "neutral" as const }] : []),
        ...(r.news_opt_in_at ? [{ label: "Wants news", tone: "neutral" as const }] : []),
      ],
      sent: r.self_signup_at ? `Pilot started ${shortDayWords(utcToCentralDate(r.self_signup_at))}` : r.campaign ? `${sentWords(utcToCentralDate(r.created_at), r.in_time ?? null)}${(r.times_sent ?? 1) > 1 ? ` · sent ${r.times_sent} times` : ""}` : r.booth_only ? `Spun ${shortDayWords(utcToCentralDate(r.created_at))}` : null,
    };
  });
  const open = requests.filter((r) => !r.booth_only && r.status !== "declined" && r.status !== "active" && r.status !== "teacher").length;

  return (
    <div>
      <PageHeader
        title="Pipeline"
        // The count says what's shown: "5 TMEA 2027 requests" with an offer picked (Content F11, UX F11, consultant C5).
        sub={booth ? `${requests.length} ${requests.length === 1 ? "person" : "people"} spun the wheel at the ${offers[booth] ?? booth} booth${day ? ` on ${shortDayWords(day)}` : ""}. A card that says only "booth" hasn't asked for an account.` : `${requests.filter((r) => !r.booth_only).length} ${filter ? `${offers[filter] ?? filter} request` : requestWord(pilotOver()).toLowerCase()}${requests.filter((r) => !r.booth_only).length === 1 ? "" : "s"}${roleFilter ? ` (${roleLabel(roleFilter)})` : ""} · ${open} in progress. Cards move on their own when you invite a host, when they set up their account, and when they publish their first event.`}
        actions={
          <InviteHostPanel
            names={names}
                  packages={invitePackages}
            action={sendHostInvitation.bind(null, null)}
            templates={templates.map((t) => ({ id: t.id, name: t.name }))}
            defaults={{ email: "", name: "", organization: "", phone: "", package: "event", status: "comped", freeUntil: suggestedFreeUntil("event", pilotToday()), template: "" }}
            today={pilotToday()}
            label="Invite a host"
            buttonClassName={primarySmall}
          />
        }
      />
      {Object.keys(offers).length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Show">
          <Link
            href="/admin/pipeline"
            aria-current={!filter && !booth ? "true" : undefined}
            className={`rounded-md border px-2.5 py-1 text-sm ${!filter && !booth ? "border-brand bg-brand text-brand-foreground" : "border-border bg-surface hover:bg-background"}`}
          >
            All {everyone.some((r) => r.booth_only) ? "cards" : "requests"} ({everyone.length})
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
          {Object.entries(offers)
            .filter(([key]) => everyone.some((r) => r.booth_campaign === key))
            .map(([key, label]) => (
              <Link
                key={`booth-${key}`}
                href={`/admin/pipeline?booth=${encodeURIComponent(key)}`}
                aria-current={booth === key ? "true" : undefined}
                className={`rounded-md border px-3 py-1 text-sm ${booth === key ? "border-brand bg-brand text-brand-foreground" : "border-border bg-surface hover:bg-background"}`}
              >
                {label} booth ({everyone.filter((r) => r.booth_campaign === key).length})
              </Link>
            ))}
        </div>
      )}
      {filter && (
        <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Role">
          {[{ value: null as string | null, label: "All roles" }, ...ROLES].map((x) => {
            const on = roleFilter === x.value;
            const n = x.value ? inOffer.filter((r) => r.program_role === x.value).length : inOffer.length;
            return (
              <Link
                key={x.value ?? "all"}
                href={`/admin/pipeline?campaign=${encodeURIComponent(filter)}${x.value ? `&role=${x.value}` : ""}`}
                aria-current={on ? "true" : undefined}
                className={`rounded-md border px-2.5 py-1 text-sm ${on ? "border-brand bg-brand text-brand-foreground" : "border-border bg-surface hover:bg-background"}`}
              >
                {x.label} ({n})
              </Link>
            );
          })}
        </div>
      )}
      <PipelineBoard stages={STAGES} cards={cards} move={moveStage} />
    </div>
  );
}
