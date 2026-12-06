import { requireUser } from "@/lib/auth";
import { getOrigin } from "@/lib/data";
import { emailLayout, sendEmail } from "@/lib/email";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";

/**
 * A co-host of one event keeps access until 10 days after its last day, so moving that day later keeps them on
 * longer: the Account Host hears about it (owner, 2026-11-11). Shared by Event settings and volunteer setup's step 1.
 */
export async function tellAccountHostDatesMoved(eventId: string, orgId: string, from: string, to: string) {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: wide } = await supabase.rpc("is_org_admin", { org: orgId });
  if (wide) return;
  const admin = createAdminClient();
  const [{ data: owner }, { data: me }, { data: ev }] = await Promise.all([
    admin.from("organization_members").select("profiles(email)").eq("organization_id", orgId).eq("role", "owner").maybeSingle(),
    admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    admin.from("events").select("name").eq("id", eventId).maybeSingle(),
  ]);
  const to_ = (owner as unknown as { profiles: { email: string } | null } | null)?.profiles?.email;
  if (!to_ || !ev) return;
  const who = me?.full_name || user.email;
  const { html, text } = emailLayout({
    heading: `${who} moved ${ev.name} to end ${formatDate(to)}`,
    paragraphs: [
      `${who}, a co-host of ${ev.name} only, moved its last day from ${formatDate(from)} to ${formatDate(to)}.`,
      "Co-hosts of one event keep access until 10 days after its last day, so they'll keep access longer. You can change or remove co-hosts in the event's team setup.",
    ],
    button: { label: "Open team setup", url: `${await getOrigin()}/dashboard/events/${eventId}/edit?section=team` },
    footer: "You're getting this because you're the Account Host.",
  });
  await sendEmail({ to: to_, subject: `${who} moved ${ev.name}'s dates`, html, text });
}
