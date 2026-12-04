import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notifyAdmins } from "@/lib/admin-alerts";
import { brand } from "@/lib/brand";
import { dayWords, freeIncludes, longDayWords, programWords, roleLabel, type FreeContents } from "@/lib/campaign";
import { emailLayout, pause, sendEmail } from "@/lib/email";
import { loadTiers } from "@/lib/package-names";
import { createAdminClient } from "@/lib/supabase/server";

// Sign-up offers on the server: the overview PDF's storage, the receipt email a person gets right away, the owner's
// digest of new requests (never one email per request), and the reminder before a campaign account's free period
// ends (the daily job). docs/design-decisions/2026-12-04-tmea-page.md.

/** The private bucket for campaign files (20270214000000_tmea_campaign.sql). */
export const CAMPAIGN_FILES_BUCKET = "campaign-files";
export const MAX_CAMPAIGN_PDF_BYTES = 10 * 1024 * 1024;

/** The campaign record (admins and the server only). */
export type Campaign = {
  key: string;
  short_name: string;
  page_path: string;
  offer_ends_on: string;
  free_through: string;
  convention_starts_on: string;
  convention_ends_on: string;
  city: string;
  booth: string | null;
  call_link: string | null;
  pdf_path: string | null;
  pdf_file_name: string | null;
  pdf_pages: number | null;
  pdf_bytes: number | null;
  pdf_uploaded_at: string | null;
  packages: string[];
  digest_sent_through: string | null;
  updated_at: string;
};

/** Every campaign, newest first; null before the database update. */
export async function loadCampaigns(): Promise<Campaign[] | null> {
  const { data, error } = await createAdminClient().from("campaigns").select("*").order("created_at", { ascending: false });
  if (error) return null;
  return (data ?? []) as Campaign[];
}

/** Short names by key, for labels ("TMEA 2027"); empty before the database update. */
export async function campaignNames(): Promise<Record<string, string>> {
  return Object.fromEntries(((await loadCampaigns()) ?? []).map((c) => [c.key, c.short_name]));
}

/** Free's contents as stored (the Packages page), for "what Free includes". */
export async function freeContents(): Promise<FreeContents | null> {
  const free = (await loadTiers()).find((t) => t.code === "free");
  return free
    ? {
        code: free.code,
        name: free.name,
        event_types: free.event_types,
        one_at_a_time: free.one_at_a_time,
        weekly_hours: free.weekly_hours,
        max_team: free.max_team,
        event_staff: free.event_staff,
        volunteer_history: free.volunteer_history,
      }
    : null;
}

/** "After July 31, 2027, your account moves to the Free package, which includes …". */
export function afterFreeWords(freeThrough: string, free: FreeContents | null): string {
  const includes = freeIncludes(free);
  const freeName = free?.name ?? "Free";
  return `After ${dayWords(freeThrough)}, your account moves to the ${freeName} package${includes ? `, which includes ${includes},` : ""} unless you choose a package. Your published events stay live, and you're never charged unless you choose one.`;
}

/**
 * The receipt, sent right away (decision 8): when it arrived, whether it was in time, and what happens next. The
 * same honest words as the sent page: "in time for the offer", "if the offer applies".
 */
export async function sendCampaignReceipt(r: {
  to: string;
  name: string;
  shortName: string;
  receivedOn: string;
  inTime: boolean;
  offerEndsOn: string;
  freeThrough: string;
  packageName: string | null;
  saysHasAccount: boolean;
}): Promise<boolean> {
  const first = r.name.trim().split(/\s+/)[0] || r.name;
  const free = await freeContents();
  const paragraphs = r.inTime
    ? [
        `Hi ${first}. We received your request on ${longDayWords(r.receivedOn)}, in time for the ${r.shortName} offer.`,
        r.saysHasAccount
          ? "A real person reads your request and emails you within a day about your account."
          : "A real person replies within a day and emails your invitation to set up your account. If you don't see it, check your spam folder.",
        `If the offer applies, ${r.packageName ?? "the package you choose"} is free through ${dayWords(r.freeThrough)}. ${afterFreeWords(r.freeThrough, free)}`,
        "The offer is for one account per school program. We check this first, and we'll tell you in our email if your request doesn't qualify.",
      ]
    : [
        `Hi ${first}. We received your request on ${longDayWords(r.receivedOn)}, after the ${r.shortName} offer ended on ${dayWords(r.offerEndsOn)}, so the free period doesn't apply.`,
        "A real person reads your request and emails you within a day to help you get set up and choose a package.",
      ];
  const { html, text } = emailLayout({
    heading: "We received your request",
    paragraphs,
    footer: `Wrong email or a question? Reply to this email or write to ${brand.supportEmail}${r.inTime ? ", and your request still counts" : ""}.`,
  });
  return sendEmail({ to: r.to, subject: `We received your request`, html, text, replyTo: brand.supportEmail });
}

type DigestRow = {
  id: string;
  name: string;
  email: string;
  school: string;
  programs: string[];
  role: string | null;
  plan_code: string | null;
  in_time: boolean | null;
  says_has_account: boolean;
  source: string | null;
  created_at: string;
};

/**
 * The owner's digest: every request since the last one, at most once an hour (or now, from the daily job with
 * `force`). Never throws. Returns how many requests it covered.
 */
export async function sendCampaignDigest(key: string, origin: string, force = false): Promise<number> {
  try {
    const admin = createAdminClient();
    const { data: before } = await admin.from("campaigns").select("short_name, digest_sent_through").eq("key", key).maybeSingle();
    const { data, error } = await admin.rpc("claim_campaign_digest", { p_key: key, p_force: force });
    if (error || !before) return 0;
    const rows = (data ?? []) as DigestRow[];
    if (!rows.length) return 0;
    const names = Object.fromEntries((await loadTiers()).map((t) => [t.code, t.name]));
    const { count: waiting } = await admin.from("pilot_requests").select("id", { count: "exact", head: true }).eq("campaign", key).eq("status", "new");
    const n = rows.length;
    const subject = `${before.short_name}: ${n} new request${n === 1 ? "" : "s"}`;
    const { html, text } = emailLayout({
      heading: subject,
      paragraphs: [
        `${n === 1 ? "One request" : `${n} requests`} came in from the ${before.short_name} page since the last summary. ${waiting ?? 0} ${waiting === 1 ? "is" : "are"} waiting for a reply in the pipeline.`,
      ],
      rows: rows.map((r) => ({
        title: `${r.name} · ${r.school}`,
        detail: [
          r.email,
          [programWords(r.programs), roleLabel(r.role)].filter(Boolean).join(" · "),
          `${r.plan_code ? (names[r.plan_code] ?? r.plan_code) : "Not sure yet"} · ${r.in_time ? "in time for the offer" : "after the offer ended"}${r.says_has_account ? " · says they have an account" : ""}${r.source ? ` · ${r.source}` : ""}`,
        ].join("\n"),
      })),
      button: { label: "Open the pipeline", url: `${origin}/admin/pipeline?campaign=${encodeURIComponent(key)}` },
    });
    await notifyAdmins({ subject, html, text });
    return n;
  } catch (err) {
    console.error("The sign-up offer digest failed", err);
    return 0;
  }
}

type ReminderDue = {
  organization_id: string;
  organization: string;
  free_until: string;
  campaign: string;
  package_name: string;
  host_email: string;
  host_name: string;
};

/**
 * The one reminder before a campaign account's free period ends (June 1 for July 31), to its Account Host, from the
 * daily job. Marked sent only when the email went out. Other free-period reminders skip accounts with a campaign, so
 * nobody gets two. Returns how many went out.
 */
export async function sendCampaignReminders(origin: string, stopAt: number): Promise<number> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("campaign_reminders_due");
  if (error) {
    if (error.code !== "PGRST202" && error.code !== "42883") console.error("campaign_reminders_due failed", error.message);
    return 0;
  }
  const free = await freeContents();
  let sent = 0;
  for (const r of (data ?? []) as ReminderDue[]) {
    if (Date.now() > stopAt) break;
    const first = r.host_name.trim().split(/\s+/)[0] || r.host_name;
    const { html, text } = emailLayout({
      heading: `Your free period ends ${dayWords(r.free_until)}`,
      paragraphs: [
        `Hi ${first}. ${r.organization} is on ${r.package_name}, free through ${dayWords(r.free_until)}, from the ${r.campaign} offer.`,
        afterFreeWords(r.free_until, free),
        `To keep ${r.package_name} or choose another package, see your plan or reply to this email, and a real person replies within a day.`,
      ],
      button: { label: "See your plan", url: `${origin}/dashboard/account#plan` },
      footer: `Questions? Reply to this email or write to ${brand.supportEmail}.`,
    });
    const ok = await sendEmail({ to: r.host_email, subject: `Your free period ends ${dayWords(r.free_until)}`, html, text, replyTo: brand.supportEmail });
    if (ok) {
      await admin.rpc("mark_campaign_reminder_sent", { p_org: r.organization_id });
      sent++;
    }
    await pause();
  }
  return sent;
}

/** Every campaign's waiting digest, from the daily job (requests that came in after the last hourly one). */
export async function flushCampaignDigests(origin: string): Promise<number> {
  const all = (await loadCampaigns()) ?? [];
  let n = 0;
  for (const c of all) n += await sendCampaignDigest(c.key, origin, true);
  return n;
}

/**
 * The sign-up offer an account came from, by its short name ("TMEA 2027"), for the package screen and notices. Read
 * as the signed-in person (only their own account), the name with the server's key. Null for any other account, or
 * before the database update.
 */
export async function accountCampaign(supabase: SupabaseClient, orgId: string): Promise<string | null> {
  const { data, error } = await supabase.from("organizations").select("campaign").eq("id", orgId).maybeSingle();
  if (error || !data?.campaign) return null;
  const { data: c } = await createAdminClient().from("campaigns").select("short_name").eq("key", data.campaign as string).maybeSingle();
  return (c?.short_name as string | undefined) ?? null;
}
