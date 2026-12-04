import type { Metadata } from "next";
import { PILOT_END, pilotEventTypeLabels, requestWord } from "@/lib/pilot";
import { pilotOver } from "@/lib/site-pricing";
import Link from "next/link";
import { DEFAULT_PILOT_END, requirePlatformAdmin } from "@/lib/admin";
import { invitePackageLabel, inviteStatusLabel } from "@/lib/invitation-plan";
import { ADMIN_TZ, byNewest, STAGES, stageLabel, type TimelineItem } from "@/lib/admin-crm";
import { formatPhone } from "@/lib/phone";
import { isSchemaError, missing } from "@/lib/schema-check";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDate, utcToZonedDate } from "@/lib/time";
import { EMAIL_COLUMNS, loadTemplates, NOTE_COLUMNS, type EmailRow, type NoteRow } from "../../data";
import { Facts, PageHeader, Panel, primarySmall, RecordLink, secondarySmall, Tag } from "../../kit";
import { NoteComposer } from "../../note-composer";
import { addNote, moveStage } from "../../notes-actions";
import { EmailPanel } from "../../email-panel";
import { emailItems, noteItems, Timeline } from "../../timeline";
import { sendHostInvitation } from "../actions";
import { invitePackageChoices, loadTiers, tierNames } from "@/lib/package-names";
import { InviteHostPanel } from "../invite-host-panel";
import { StageSelect } from "../stage-select";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { dayWords, longDayWords, PROGRAMS, programWords, roleLabel, shortDayWords, utcToCentralDate } from "@/lib/campaign";
import { loadCampaigns } from "@/lib/campaign-server";
import { campaignWarnings, loadAccountsForWarnings, type CampaignAccount } from "@/lib/campaign-admin";
import { giveCampaignOffer, inviteCampaignCohost, setCampaignOffer } from "../offer-actions";

export const generateMetadata = (): Metadata => ({ title: requestWord(pilotOver()) });

type Invitation = {
  invited_at: string;
  used_at: string | null;
  expires_at: string;
  /** Missing before 20261224000000_invitation_plan.sql; null when nothing was chosen. */
  package?: string | null;
  plan_status?: string | null;
  free_until?: string | null;
};

/** The host invitation for this email, with its package and plan when the database has them. */
async function selectInvitation(admin: ReturnType<typeof createAdminClient>, email: string) {
  const q = (columns: string) => admin.from("host_invitations").select(columns).eq("email", email).maybeSingle<Invitation>();
  const res = await q("invited_at, used_at, expires_at, package, plan_status, free_until");
  return isSchemaError(res.error) ? q("invited_at, used_at, expires_at") : res;
}

/** One pilot request: who asked, where it stands, and the conversation so far. */
export default async function PilotRequestPage({ params }: PageProps<"/admin/pipeline/[requestId]">) {
  const names = await tierNames();
  const tiers = await loadTiers();

  const user = await requirePlatformAdmin();
  const { requestId } = await params;
  const admin = createAdminClient();
  const { data: r } = await admin.from("pilot_requests").select("*").eq("id", requestId).maybeSingle();
  if (!r) missing();

  const email = String(r.email).toLowerCase();
  // A request from a sign-up offer (20270214000000_tmea_campaign.sql): its campaign, warnings, and the owner's actions.
  const campaign = r.campaign ? ((await loadCampaigns()) ?? []).find((c) => c.key === r.campaign) ?? null : null;
  type OfferRow = { id: string; name: string; email: string; organization: string; programs: string[]; program_role: string | null; campaign: string | null; organization_id: string | null; created_at: string; plan_code: string | null };
  let sameSchoolRows: OfferRow[] = [];
  let accountMatches: CampaignAccount[] = [];
  if (campaign) {
    const { data: siblings } = await admin
      .from("pilot_requests")
      .select("id, name, email, organization, programs, program_role, campaign, organization_id, created_at, plan_code")
      .eq("campaign", campaign.key);
    const rows = (siblings ?? []) as OfferRow[];
    const w = campaignWarnings(rows, await loadAccountsForWarnings()).get(r.id);
    sameSchoolRows = w?.sameSchool ?? [];
    accountMatches = w?.accounts ?? [];
  }
  // Accounts this person could join as a co-host: one that matched, or one a same-school request already set up.
  const cohostAccounts = new Map<string, string>();
  for (const a of accountMatches) if (!a.emails.some((e) => e.toLowerCase() === email)) cohostAccounts.set(a.id, a.name);
  const setUpSiblings = sameSchoolRows.filter((x) => x.organization_id);
  if (setUpSiblings.length) {
    const { data: orgs } = await admin.from("organizations").select("id, name").in("id", setUpSiblings.map((x) => x.organization_id!));
    for (const o of orgs ?? []) cohostAccounts.set(o.id as string, o.name as string);
  }
  const offerTemplate = campaign ? templatesByName(await loadTemplates(), `${campaign.short_name} welcome`) : "";
  const decision = r.offer_decision as string | null;
  const gives = campaign ? decision === "gives" || (decision === null && r.in_time !== false) : false;
  const [{ data: invite }, { data: noteData }, { data: emailData }, { data: person }, { data: account }, templates] = await Promise.all([
    selectInvitation(admin, email),
    admin.from("admin_notes").select(NOTE_COLUMNS).eq("pilot_request_id", requestId).order("created_at", { ascending: false }),
    admin.from("email_log").select(EMAIL_COLUMNS).eq("to_email", email).order("created_at", { ascending: false }).limit(50),
    admin.from("profiles").select("id, full_name").eq("email", email).maybeSingle(),
    r.organization_id ? admin.from("organizations").select("id, name").eq("id", r.organization_id).maybeSingle() : Promise.resolve({ data: null }),
    loadTemplates(),
  ]);
  const today = utcToZonedDate(new Date().toISOString(), ADMIN_TZ);
  const inv = invite;
  const inviteText = !inv
    ? "Not invited yet"
    : inv.used_at
      ? `Used ${formatDate(utcToZonedDate(inv.used_at, ADMIN_TZ), { weekday: undefined })}`
      : new Date(inv.expires_at) < new Date()
        ? `Expired ${formatDate(utcToZonedDate(inv.expires_at, ADMIN_TZ), { weekday: undefined })}`
        : `Sent ${formatDate(utcToZonedDate(inv.invited_at, ADMIN_TZ), { weekday: undefined })}, open until ${formatDate(utcToZonedDate(inv.expires_at, ADMIN_TZ), { weekday: undefined, year: undefined })}`;

  const items: TimelineItem[] = [
    {
      at: r.created_at,
      kind: "pipeline",
      title: campaign
        ? `${r.name} asked for ${r.in_time ? "a free account" : "an account"} from /${campaign.page_path} (${campaign.short_name})`
        : `${r.name} ${r.created_at.slice(0, 10) > PILOT_END ? "asked to get started" : "asked to join the pilot"}`,
    },
    ...(inv ? [{ at: inv.invited_at, kind: "pipeline" as const, title: "Host invitation sent" }] : []),
    ...(inv?.used_at ? [{ at: inv.used_at, kind: "account" as const, title: "Set up their organization", href: account ? `/admin/accounts/${account.id}` : undefined }] : []),
    ...noteItems((noteData ?? []) as unknown as NoteRow[]),
    ...emailItems((emailData ?? []) as unknown as EmailRow[]),
  ];
  items.sort(byNewest);

  return (
    <div>
      <p className="mb-2 text-sm">
        <Link href="/admin/pipeline" className="text-muted hover:text-foreground">
          ← Pipeline
        </Link>
      </p>
      <PageHeader
        title={r.name}
        sub={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Tag tone={r.status === "declined" ? "neutral" : "brand"}>{stageLabel(r.status)}</Tag>
            {campaign && <Tag tone="brand">{campaign.short_name}</Tag>}
            <span>
              {r.organization && r.organization !== r.name ? `${r.organization} · ` : ""}
              <a href={`mailto:${r.email}`} className="text-brand underline underline-offset-4">
                {r.email}
              </a>
              {r.phone ? ` · ${formatPhone(r.phone)}` : ""}
            </span>
          </span>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          {campaign && (
            <Panel title={`${campaign.short_name} request`}>
              <Facts
                items={[
                  ["Package", r.plan_code ? (names[r.plan_code] ?? r.plan_code) : "Not sure yet"],
                  ["School", r.organization],
                  ["Program", PROGRAMS.filter((p) => (r.programs ?? []).includes(p.value)).map((p) => p.label).join(", ") || "—"],
                  ["Role", roleLabel(r.program_role)],
                  ["Sent", `${longDayWords(utcToCentralDate(r.created_at))}, ${new Date(r.created_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: ADMIN_TZ })} Central${(r.times_sent ?? 1) > 1 ? ` (sent ${r.times_sent} times)` : ""}`],
                  [
                    "Offer",
                    r.in_time
                      ? `In time: sent by ${dayWords(campaign.offer_ends_on)}. Told free through ${r.offer_free_through ? dayWords(r.offer_free_through) : "?"}`
                      : `After the offer ended ${dayWords(campaign.offer_ends_on)}`,
                  ],
                  ["Came from", r.source || "Not known"],
                  ...(r.says_has_account ? [["Account", "Says they already have one"] as [string, string]] : []),
                ]}
              />
            </Panel>
          )}
          {campaign && (
            <Panel title="Offer">
              <p className="text-sm">
                {decision === "not"
                  ? "Doesn't get the offer. The invitation starts them on Free with no free period."
                  : decision === "cohost"
                    ? "Invited as a co-host on another account instead of a new one."
                    : decision === "gives"
                      ? `Gives the offer: ${r.plan_code ? (names[r.plan_code] ?? r.plan_code) : "their package"}, free through ${r.offer_free_through ? dayWords(r.offer_free_through) : "the offer's date"}.`
                      : r.in_time
                        ? `Gives the offer unless you decide otherwise${accountMatches.length || sameSchoolRows.length ? ": check the warnings below first" : ""}.`
                        : "Sent after the offer ended, so it doesn't get the offer unless you decide otherwise."}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {decision !== "gives" && (
                  <ActionForm action={setCampaignOffer.bind(null, r.id, true)} resetOnSuccess={false}>
                    <SubmitButton variant="secondary" pendingText="Saving…">
                      Gives the offer
                    </SubmitButton>
                  </ActionForm>
                )}
                {decision !== "not" && (
                  <ActionForm action={setCampaignOffer.bind(null, r.id, false)} resetOnSuccess={false}>
                    <SubmitButton variant="secondary" pendingText="Saving…">
                      Doesn&apos;t get the offer
                    </SubmitButton>
                  </ActionForm>
                )}
              </div>
              <p className="mt-2 text-xs text-muted">Ready-made notes for each answer are under Email, Write an email.</p>
            </Panel>
          )}
          {campaign && (accountMatches.length > 0 || sameSchoolRows.length > 0) && (
            <Panel title="Check before inviting">
              <ul className="space-y-4 text-sm">
                {accountMatches.map((a) => (
                  <li key={a.id}>
                    <Tag tone="warning">Already has an account</Tag>
                    <p className="mt-1">
                      <RecordLink href={`/admin/accounts/${a.id}`}>{a.name}</RecordLink>
                      {a.emails.some((e) => e.toLowerCase() === email) ? ", where they're on the team." : ", which may be the same school."} Existing
                      accounts get the offer&apos;s date too.
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      <ActionForm action={giveCampaignOffer.bind(null, r.id, a.id)} resetOnSuccess={false}>
                        <SubmitButton variant="secondary" pendingText="Saving…">
                          Give {a.name} the offer
                        </SubmitButton>
                      </ActionForm>
                      {cohostAccounts.has(a.id) && (
                        <ActionForm action={inviteCampaignCohost.bind(null, r.id, a.id)} resetOnSuccess={false}>
                          <SubmitButton variant="secondary" pendingText="Inviting…">
                            Add as a co-host on {a.name}
                          </SubmitButton>
                        </ActionForm>
                      )}
                    </div>
                  </li>
                ))}
                {sameSchoolRows.length > 0 && (
                  <li>
                    <Tag tone="warning">Possible same school</Tag>
                    <ul className="mt-1 space-y-1">
                      {sameSchoolRows.map((x) => (
                        <li key={x.id}>
                          <RecordLink href={`/admin/pipeline/${x.id}`}>{x.name}</RecordLink> ({x.email}), {x.organization}, {programWords(x.programs) || "—"},{" "}
                          {roleLabel(x.program_role).toLowerCase()}, sent {shortDayWords(utcToCentralDate(x.created_at))}, asked for{" "}
                          {x.plan_code ? (names[x.plan_code] ?? x.plan_code) : "Not sure yet"}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-muted">Same school when the names match without “High School”, “HS”, or “ISD”. Booster leads match every program. The offer is one account per school program: you decide.</p>
                    {[...cohostAccounts].filter(([id]) => !accountMatches.some((a) => a.id === id)).map(([id, name]) => (
                      <ActionForm key={id} action={inviteCampaignCohost.bind(null, r.id, id)} resetOnSuccess={false} className="mt-1.5">
                        <SubmitButton variant="secondary" pendingText="Inviting…">
                          Add as a co-host on {name}
                        </SubmitButton>
                      </ActionForm>
                    ))}
                  </li>
                )}
              </ul>
            </Panel>
          )}
          {!campaign && (
          <Panel title="Request">
            <Facts
              items={[
                ["Event types", pilotEventTypeLabels(r.event_types).join(", ") || "—"],
                ...(r.contest_name ? [["Contest", r.contest_name] as [string, string]] : []),
                ...(r.contest_when ? [["When", r.contest_when] as [string, string]] : []),
                ...(r.bands != null ? [["Bands", r.bands] as [string, number]] : []),
                ...(r.volunteers != null ? [["Volunteers", r.volunteers] as [string, number]] : []),
                ["Sent", formatDate(utcToZonedDate(r.created_at, ADMIN_TZ), { weekday: undefined })],
              ]}
            />
            {r.notes && <p className="mt-3 rounded-sm bg-background px-3 py-2 text-sm whitespace-pre-line">{r.notes}</p>}
          </Panel>
          )}
          <EmailPanel target={{ pilotRequestId: r.id }} userId={user.id} readyMadePrefix={campaign?.short_name} />
          <Panel title="Timeline" flush>
            <div className="border-b border-border p-3">
              <NoteComposer action={addNote.bind(null, { pilotRequestId: r.id })} />
            </div>
            <Timeline items={items} today={today} />
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel title="Stage">
            <StageSelect stages={STAGES} value={r.status} move={moveStage.bind(null, r.id)} />
          </Panel>
          <Panel title="Host invitation">
            <p className="text-sm">{inviteText}</p>
            {campaign && !inv && (
              <p className="mt-1 text-sm text-muted">
                {gives
                  ? `Fills in ${r.plan_code ? (names[r.plan_code] ?? r.plan_code) : "a package"}, free through ${dayWords(r.offer_free_through ?? campaign.free_through)}`
                  : "Fills in Free, with no free period"}
              </p>
            )}
            {inv?.package && (
              <p className="mt-1 text-sm text-muted">
                {invitePackageLabel(inv.package, names)}
                {inv.plan_status && inv.free_until
                  ? `, ${inviteStatusLabel(inv.plan_status).toLowerCase()} through ${formatDate(inv.free_until, { weekday: undefined })}`
                  : ""}
              </p>
            )}
            {inv?.used_at ? (
              inv.package && <p className="mt-1 text-xs text-muted">Applied to their account when they set up. Change it on their account page.</p>
            ) : (
              <div className="mt-2">
                <InviteHostPanel
                  names={names}
                  packages={invitePackageChoices(tiers, inv?.package ?? r.planned_package)}
                  action={sendHostInvitation.bind(null, r.id)}
                  templates={templates.map((t) => ({ id: t.id, name: t.name }))}
                  defaults={{
                    email: r.email,
                    name: r.name,
                    // A card added from the panel without an organization shows the person's name.
                    organization:
                      r.organization === r.name
                        ? ""
                        : campaign && (r.programs ?? []).length === 1 && r.programs[0] !== "other"
                          ? `${r.organization} ${PROGRAMS.find((p) => p.value === r.programs[0])?.label ?? ""}`.trim()
                          : r.organization,
                    phone: formatPhone(r.phone) ?? "",
                    // The invitation's choices, or what was saved with "Save and invite later".
                    // From a sign-up offer: the package and the date the request was shown, or Free without the offer.
                    package: inv?.package ?? r.planned_package ?? (campaign ? (gives ? (r.plan_code ?? "event") : "free") : "event"),
                    status: inv?.plan_status ?? r.planned_status ?? (campaign && !gives ? "none" : "comped"),
                    freeUntil: inv?.free_until ?? r.planned_free_until ?? (campaign ? (r.offer_free_through ?? campaign.free_through) : DEFAULT_PILOT_END),
                    template: r.planned_template ?? (campaign && gives ? offerTemplate : ""),
                  }}
                  offer={
                    campaign
                      ? {
                          label: campaign.short_name,
                          note: gives
                            ? `${r.plan_code ? (names[r.plan_code] ?? r.plan_code) : "A package"}, free through ${dayWords(r.offer_free_through ?? campaign.free_through)}: filled in from the request and the offer. The account is labeled ${campaign.short_name}.`
                            : "Doesn't get the offer: Free, with no free period.",
                          warnings: [
                            ...(accountMatches.length ? ["Already has an account"] : []),
                            ...(sameSchoolRows.length ? [`Possible same school (${sameSchoolRows.length + 1})`] : []),
                          ],
                        }
                      : null
                  }
                  waiting={Boolean(inv)}
                  label={inv ? "Change or send again" : "Invite as host"}
                  buttonClassName={`${inv ? secondarySmall : primarySmall} w-full`}
                />
              </div>
            )}
          </Panel>
          <Panel title="Linked">
            <Facts
              items={[
                ["Account", account ? <RecordLink href={`/admin/accounts/${account.id}`}>{account.name}</RecordLink> : "Not set up yet"],
                ["Person", person ? <RecordLink href={`/admin/people/${person.id}`}>{person.full_name || r.email}</RecordLink> : "No account yet"],
              ]}
            />
          </Panel>
        </div>
      </div>
    </div>
  );
}

/** The id of the template with this exact name, or "" (the standard invitation). */
function templatesByName(templates: { id: string; name: string }[], name: string) {
  return templates.find((t) => t.name === name)?.id ?? "";
}
