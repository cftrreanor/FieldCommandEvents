import "server-only";
import { cache } from "react";
import { planLabel } from "@/lib/admin";
import { accountHealth, type HealthLevel } from "@/lib/admin-crm";
import { getOrigin } from "@/lib/data";
import { isSchemaError } from "@/lib/schema-check";
import { firstName, siteLinks, type MergeVars } from "@/lib/merge-fields";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { formatDate, utcToZonedDate } from "@/lib/time";
import { hasConferences } from "@/lib/event-types";

// Loaders shared by the admin pages. Callers check requirePlatformAdmin()
// first (the layout does too); reads use the server key, except the sign-in
// functions, which check the admin in the database.

export type SignIn = { created_at: string; email_confirmed_at: string | null; last_sign_in_at: string | null };

/** Every account holder's sign-up and last sign-in, by user id. */
export const signIns = cache(async () => {
  const { data, error } = await (await createClient()).rpc("admin_sign_ins");
  if (error) console.error("admin_sign_ins failed", error.message);
  return new Map(((data ?? []) as (SignIn & { user_id: string })[]).map((r) => [r.user_id, r]));
});

export type AccountEvent = { id: string; name: string; slug: string; status: string; event_type: string; starts_on: string; ends_on: string; created_at: string };
export type AccountMember = { user_id: string; role: string; profiles: { full_name: string; email: string } | null };
export type Account = {
  id: string;
  name: string;
  slug: string;
  subscription_status: string;
  free_until: string | null;
  default_timezone: string;
  created_at: string;
  /** "teacher" for free teacher accounts (missing before 20261127000000_teacher_accounts.sql). */
  account_kind?: string;
  school?: string | null;
  /** Missing before 20261128000000_teacher_admin.sql. */
  suspended_at?: string | null;
  /** Missing before 20261223000000_packages.sql. */
  package?: string;
  rate?: string;
  pass_total_cents?: number;
  /** The sign-up offer it came from (missing before 20270214000000_tmea_campaign.sql). */
  campaign?: string | null;
  organization_members: AccountMember[];
  events: AccountEvent[];
  owner: { full_name: string; email: string } | null;
  lastHostSignIn: string | null;
  health: { level: HealthLevel; reasons: string[] };
};

const BASE_COLUMNS =
  "id, name, slug, subscription_status, free_until, default_timezone, created_at, organization_members(user_id, role, profiles(full_name, email)), events(id, name, slug, status, event_type, starts_on, ends_on, created_at)";
// Newest first; each fallback is for a database update that hasn't been run yet.
const ACCOUNT_COLUMNS = [
  `${BASE_COLUMNS}, account_kind, school, suspended_at, package, rate, pass_total_cents, campaign`,
  `${BASE_COLUMNS}, account_kind, school, suspended_at, package, rate, pass_total_cents`,
  `${BASE_COLUMNS}, account_kind, school, suspended_at`,
  `${BASE_COLUMNS}, account_kind, school`,
  BASE_COLUMNS,
];

/** organizations rows, with the newest columns the database has. */
async function selectAccounts(id?: string) {
  for (const columns of ACCOUNT_COLUMNS) {
    const q = createAdminClient().from("organizations").select(columns);
    const res = id ? await q.eq("id", id).maybeSingle() : await q.order("created_at", { ascending: false });
    if (!isSchemaError(res.error)) return res;
  }
  return { data: null, error: null };
}

function enrich(raw: Omit<Account, "owner" | "lastHostSignIn" | "health">, logins: Map<string, SignIn>): Account {
  const lastHostSignIn =
    raw.organization_members
      .map((m) => logins.get(m.user_id)?.last_sign_in_at ?? null)
      .filter((d): d is string => Boolean(d))
      .sort()
      .at(-1) ?? null;
  return {
    ...raw,
    owner: raw.organization_members.find((m) => m.role === "owner")?.profiles ?? null,
    lastHostSignIn,
    health: accountHealth(raw, raw.events, lastHostSignIn),
  };
}

/** Every organization, with hosts, events, last host sign-in and health. */
export const loadAccounts = cache(async (): Promise<Account[]> => {
  const [{ data, error }, logins] = await Promise.all([selectAccounts(), signIns()]);
  if (error) console.error("accounts load failed", error.message);
  return ((data ?? []) as unknown as Omit<Account, "owner" | "lastHostSignIn" | "health">[]).map((o) => enrich(o, logins));
});

export async function loadAccount(id: string): Promise<Account | null> {
  const [{ data }, logins] = await Promise.all([selectAccounts(id), signIns()]);
  return data ? enrich(data as unknown as Omit<Account, "owner" | "lastHostSignIn" | "health">, logins) : null;
}

export type NoteRow = {
  id: string;
  body: string;
  follow_up_on: string | null;
  done_at: string | null;
  created_at: string;
  organization_id: string | null;
  profile_id: string | null;
  pilot_request_id: string | null;
  author: { full_name: string; email: string } | null;
};

export const NOTE_COLUMNS =
  "id, body, follow_up_on, done_at, created_at, organization_id, profile_id, pilot_request_id, author:profiles!admin_notes_author_id_fkey(full_name, email)";

export type EmailRow = {
  id: string;
  to_email: string;
  subject: string;
  status: "sent" | "failed" | "skipped";
  error: string | null;
  created_at: string;
  body?: string | null;
  sender?: { full_name: string; email: string } | null;
};

/** email_log columns, with who wrote it when it came from the admin dashboard. */
export const EMAIL_COLUMNS = "id, to_email, subject, status, error, created_at, body, sender:profiles!email_log_sent_by_fkey(full_name, email)";

export type Recipient = { email: string; name: string; label: string; vars: MergeVars };
export type EmailTarget = { organizationId?: string; profileId?: string; pilotRequestId?: string };

/**
 * Who can be emailed from a record page, with each person's merge fields: an
 * account's hosts, a person, or whoever sent a pilot request.
 */
export async function emailRecipients(target: EmailTarget): Promise<Recipient[]> {
  const origin = await siteOrigin();
  return (await recipientsWithoutLinks(target, origin)).map((r) => ({ ...r, vars: { ...siteLinks(origin, r.email), ...r.vars } }));
}

/**
 * The site's address for links in emails: its main address on Vercel (not a
 * preview copy), otherwise wherever this page is being served from.
 */
export async function siteOrigin() {
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return production ? `https://${production}` : await getOrigin();
}

async function recipientsWithoutLinks(target: EmailTarget, origin: string): Promise<Recipient[]> {
  const admin = createAdminClient();
  if (target.organizationId) {
    const account = await loadAccount(target.organizationId);
    if (!account) return [];
    const today = utcToZonedDate(new Date().toISOString(), account.default_timezone);
    const next = account.events.filter((e) => e.ends_on >= today).sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0];
    const shared: MergeVars = {
      organization: account.name,
      plan: planLabel(account.subscription_status),
      free_until: account.free_until ? formatDate(account.free_until, { weekday: undefined }) : "",
      next_event: next ? `${next.name} (${formatDate(next.starts_on, { weekday: undefined })})` : "",
    };
    // Its public page once it's published; until then, the event in their dashboard (after signing in).
    const eventUrl = (email: string) =>
      !next
        ? ""
        : next.status === "published"
          ? `${origin}/e/${next.slug}`
          : `${origin}/login?${new URLSearchParams({ next: `/dashboard/events/${next.id}`, email })}`;
    return account.organization_members
      .filter((m) => m.profiles?.email)
      .sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : 0))
      .map((m) => {
        const name = m.profiles!.full_name || "";
        return {
          email: m.profiles!.email,
          name,
          label: `${name || m.profiles!.email} (${m.role === "owner" ? "owner" : "co-host"})`,
          vars: { ...shared, name, first_name: firstName(name), next_event_url: eventUrl(m.profiles!.email) },
        };
      });
  }
  if (target.profileId) {
    const { data } = await admin
      .from("profiles")
      .select("full_name, email, organization_members(organizations(name))")
      .eq("id", target.profileId)
      .maybeSingle();
    if (!data) return [];
    const p = data as unknown as { full_name: string; email: string; organization_members: { organizations: { name: string } | null }[] };
    return [
      {
        email: p.email,
        name: p.full_name,
        label: p.full_name || p.email,
        vars: { name: p.full_name, first_name: firstName(p.full_name), organization: p.organization_members[0]?.organizations?.name ?? "" },
      },
    ];
  }
  if (target.pilotRequestId) {
    const { data } = await admin.from("pilot_requests").select("name, email, organization").eq("id", target.pilotRequestId).maybeSingle();
    if (!data) return [];
    return [{ email: data.email, name: data.name, label: data.name, vars: { name: data.name, first_name: firstName(data.name), organization: data.organization } }];
  }
  return [];
}

export type TemplateRow = { id: string; name: string; subject: string; body: string; updated_at: string };

export async function loadTemplates(): Promise<TemplateRow[]> {
  const { data } = await createAdminClient().from("email_templates").select("id, name, subject, body, updated_at").order("name");
  return (data ?? []) as TemplateRow[];
}

/** The signed-in admin's own name, for {{my_name}}. */
export async function myName(userId: string) {
  const { data } = await createAdminClient().from("profiles").select("full_name").eq("id", userId).maybeSingle();
  return (data?.full_name as string | undefined) ?? "";
}

/** Conference bookings per teacher account (counted in the database). */
export async function bookingsByAccount(accounts: Account[]) {
  const admin = createAdminClient();
  const entries = await Promise.all(
    accounts.map(async (a) => {
      const ids = a.events.filter((e) => hasConferences(e.event_type)).map((e) => e.id);
      if (!ids.length) return [a.id, 0] as const;
      const { count } = await admin.from("conference_bookings").select("id", { count: "exact", head: true }).in("event_id", ids);
      return [a.id, count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<string, number>;
}
