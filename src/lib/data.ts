import "server-only";
import { headers } from "next/headers";
import { getUser } from "@/lib/auth";
import { pickAccount } from "@/lib/pick-account";
import { isSchemaError } from "@/lib/schema-check";
import { SITE_URL } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

export type Organization = {
  id: string;
  name: string;
  slug: string;
  default_timezone: string;
  subscription_status: string;
  /** Last day of a free pilot or trial. */
  free_until: string | null;
  /** "teacher": a free teacher account (conferences only). */
  account_kind?: string;
  /** Set while an admin has suspended the account. */
  suspended_at?: string | null;
};

/** The signed-in user's own account; else the first one they help run (multi-org comes later). */
export async function getMyOrganization(): Promise<Organization | null> {
  const supabase = await createClient();
  const user = await getUser();
  // A co-host who later created an account of their own lands in theirs, not the older one they help with.
  const [{ data: all }, { data: owned }] = await Promise.all([
    supabase.from("organizations").select("id, closed_at").order("created_at"),
    supabase.from("organization_members").select("organization_id").eq("user_id", user?.id ?? "00000000-0000-0000-0000-000000000000").eq("role", "owner"),
  ]);
  const picked = pickAccount(all ?? [], new Set((owned ?? []).map((m) => m.organization_id as string)));
  const first = (columns: string) => {
    const q = supabase.from("organizations").select(columns);
    return (picked ? q.eq("id", picked) : q).order("created_at").limit(1).maybeSingle<Organization>();
  };
  const { data, error } = await first("id, name, slug, default_timezone, subscription_status, free_until, account_kind, suspended_at");
  if (!isSchemaError(error)) return data;
  // Before the teacher admin update (suspended_at) has been run.
  const kinded = await first("id, name, slug, default_timezone, subscription_status, free_until, account_kind");
  if (!isSchemaError(kinded.error)) return kinded.data;
  // Before the teacher accounts update (account_kind), or the admin dashboard's (free_until), has been run.
  const older = await first("id, name, slug, default_timezone, subscription_status, free_until");
  if (!isSchemaError(older.error)) return older.data;
  return (await first("id, name, slug, default_timezone, subscription_status")).data;
}

export type EventAccess = {
  /** Account Host for the event's organization: can do everything. */
  isHost: boolean;
  /** Host or Volunteer Lead: sign-ups, shifts, volunteers, lead invites. */
  canManage: boolean;
};

/** What the signed-in user may do with an event. The database enforces the same rules. */
export async function getEventAccess(eventId: string): Promise<EventAccess> {
  const supabase = await createClient();
  const [host, manage] = await Promise.all([
    supabase.rpc("is_event_admin", { ev: eventId }),
    supabase.rpc("can_manage_volunteers", { ev: eventId }),
  ]);
  return { isHost: host.data === true, canManage: manage.data === true };
}

/**
 * This site's own address, e.g. https://fieldcommandevents.com. On the live site
 * it's fixed, so a forged Host header can never point an emailed private link at
 * another site; previews and local runs use the address they were opened at.
 */
export async function getOrigin() {
  if (process.env.VERCEL_ENV === "production") return SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
