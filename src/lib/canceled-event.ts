import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDateRange } from "@/lib/time";

// An event canceled for good (spec 2026-12-31-refund-list). It was public once, and everyone with a link to it has to
// hear that it's off, so our server says so for anyone; nothing else about it is shown.

export type CanceledFacts = { id: string; slug: string; name: string; day: string; organizer: string | null };

/** The event, only when it's canceled. */
export const canceledEvent = cache(async (by: "id" | "slug", value: string): Promise<CanceledFacts | null> => {
  if (!value) return null;
  const { data } = await createAdminClient().from("events").select("id, slug, name, status, starts_on, ends_on, organizations(name)").eq(by, value).maybeSingle();
  if (data?.status !== "canceled") return null;
  const org = data.organizations as { name?: string | null } | null;
  return { id: data.id, slug: data.slug, name: data.name, day: formatDateRange(data.starts_on, data.ends_on), organizer: org?.name?.trim() || null };
});

/** Which of these events are canceled, with each one's name. */
export async function canceledAmong(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const { data, error } = await createAdminClient().from("events").select("id, name, status").in("id", ids);
  if (error) console.error("Reading which events are canceled failed", error.message);
  return new Map((data ?? []).filter((e) => e.status === "canceled").map((e) => [e.id as string, e.name as string]));
}
