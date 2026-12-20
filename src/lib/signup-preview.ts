import "server-only";
import type { Metadata } from "next";
import { cache } from "react";
import { brand } from "@/lib/brand";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";

// What a shared sign-up link shows in a text or chat (trust signals, 2026-12-17): the event, the group running it, the
// day, and "No account needed" (directors: "No password needed"); under the title, "No account needed · Deleted after
// the event". The picture is src/app/e/[slug]/opengraph-image.tsx.

/** Directors confirm with a code (an account is made for them), so they're told "No password needed". */
const DIRECTOR_KINDS = new Set(["band_contest", "group_event"]);

export const loadPreview = cache(async (slug: string) => {
  const admin = createAdminClient();
  const { data } = await admin
    .from("events")
    .select("id, name, status, starts_on, event_type, organizations(name, plan_tiers(volunteer_history))")
    .eq("slug", slug)
    .maybeSingle();
  if (!data || data.status !== "published") return null;
  const orgRow = data.organizations as { name?: string | null; plan_tiers?: { volunteer_history?: boolean } | null } | null | undefined;
  const org = orgRow?.name?.trim() || null;
  const director = DIRECTOR_KINDS.has(String(data.event_type));
  const needed = director ? "No password needed" : "No account needed";
  // The words under the title (owner, 2026-12-18): directors' details are kept 2 years, so theirs says only "No
  // password needed"; a group that keeps volunteer history keeps names and emails, so only the phone goes.
  let description = `${needed} · Deleted after the event`;
  if (director) description = needed;
  else if (orgRow?.plan_tiers?.volunteer_history === true && (data.event_type === "volunteer" || data.event_type === "fair")) {
    const { count } = await admin.from("shifts").select("id", { count: "exact", head: true }).eq("event_id", data.id);
    if ((count ?? 0) > 0) description = `${needed} · Phone deleted after the event`;
  }
  return {
    title: data.name as string,
    organizer: org,
    line: `${formatDate(data.starts_on as string, { year: undefined })} · ${needed}`,
    description,
  };
});

/** The link preview's words, to add to a sign-up page's metadata. Nothing for a draft. */
export async function signupPreview(slug: string): Promise<Metadata> {
  const p = await loadPreview(slug);
  if (!p) return {};
  const title = p.organizer ? `${p.title} · ${p.organizer}` : p.title;
  return {
    openGraph: { type: "website", siteName: brand.name, title, description: p.description },
    twitter: { card: "summary_large_image", title, description: p.description },
  };
}
