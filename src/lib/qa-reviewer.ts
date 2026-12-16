// Who is using the QA tools: the reviewer named by their QA cookie (whoever this browser is signed in as), and
// their QA account's organization. Server only; the QA tools' actions call it first.

import "server-only";
import { cookies } from "next/headers";
import { QA_COOKIE, isQa, reviewerEmail, reviewerFromCookie } from "@/lib/qa";
import type { createAdminClient } from "@/lib/supabase/server";

type Admin = ReturnType<typeof createAdminClient>;

export type QaReviewer = { name: string; id: string; orgId: string | null; tz: string };

export async function qaReviewer(admin: Admin): Promise<QaReviewer | { error: string }> {
  if (!isQa()) return { error: "This isn't the QA site." };
  const name = reviewerFromCookie((await cookies()).get(QA_COOKIE)?.value);
  if (!name) return { error: "Open the QA site with your passcode first." };
  const { data: profile, error } = await admin.from("profiles").select("id").eq("email", reviewerEmail(name)).maybeSingle();
  if (error) {
    console.error("Finding the QA reviewer failed", error);
    return { error: "We couldn't find your QA account. Try again." };
  }
  if (!profile) return { error: "Your QA account isn't set up yet. Switch reviewer and enter your passcode again." };
  const { data: member, error: memberError } = await admin
    .from("organization_members")
    .select("organization_id, organizations(default_timezone)")
    .eq("user_id", profile.id)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (memberError) {
    console.error("Finding the QA reviewer's organization failed", memberError);
    return { error: "We couldn't find your test organization. Try again." };
  }
  const org = member?.organizations as unknown as { default_timezone: string } | null;
  return { name, id: profile.id, orgId: member?.organization_id ?? null, tz: org?.default_timezone ?? "America/Chicago" };
}
