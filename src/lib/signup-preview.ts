import "server-only";
import type { Metadata } from "next";
import { cache } from "react";
import { brand } from "@/lib/brand";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";

// What a shared sign-up link shows in a text or chat (trust signals, 2026-12-17): the event, the group running it, the
// day, and "No account needed" (directors: "No password needed"). The picture is src/app/e/[slug]/opengraph-image.tsx.

/** Directors confirm with a code (an account is made for them), so they're told "No password needed". */
const DIRECTOR_KINDS = new Set(["band_contest", "group_event"]);

export const loadPreview = cache(async (slug: string) => {
  const { data } = await createAdminClient()
    .from("events")
    .select("name, status, starts_on, event_type, organizations(name)")
    .eq("slug", slug)
    .maybeSingle();
  if (!data || data.status !== "published") return null;
  const org = (data.organizations as { name?: string | null } | null | undefined)?.name?.trim() || null;
  const needed = DIRECTOR_KINDS.has(String(data.event_type)) ? "No password needed" : "No account needed";
  return {
    title: data.name as string,
    organizer: org,
    line: `${formatDate(data.starts_on as string, { year: undefined })} · ${needed}`,
  };
});

/** The link preview's words, to add to a sign-up page's metadata. Nothing for a draft. */
export async function signupPreview(slug: string): Promise<Metadata> {
  const p = await loadPreview(slug);
  if (!p) return {};
  const title = p.organizer ? `${p.title} · ${p.organizer}` : p.title;
  return {
    openGraph: { type: "website", siteName: brand.name, title, description: p.line },
    twitter: { card: "summary_large_image", title, description: p.line },
  };
}
