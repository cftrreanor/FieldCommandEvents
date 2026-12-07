import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { brand } from "@/lib/brand";
import { emailLayout, pause, sendEmail } from "@/lib/email";
import { isSchemaError } from "@/lib/schema-check";
import { customWords, loadSystemEmail } from "@/lib/system-email-overrides";
import { formatDate } from "@/lib/time";

// The website promises "we'll email you before your free period ends" (owner decision 6,
// docs/design-decisions/2026-12-02-pilot-dates.md). This keeps it: the daily job emails each account's Account Host
// 14 days before its free pilot or trial ends. The database says who's due
// (free_period_reminders_due, 20270213000000_pilot_dates.sql: within 14 days, so a missed day still sends; not Free
// Teacher, closed, or suspended accounts, nor sign-up offer accounts, which get the offer's own reminder:
// 20270222000000_campaign_reminder_skip.sql), and free_period_reminders records each one, once per account per date.

const KEY = "free_period_ending";

type Due = { organization_id: string; organization: string; free_until: string; status: "comped" | "trialing"; email: string; full_name: string };

/** The reminder's words (an admin's saved wording, or the built-in one), in the app's email layout. */
export async function freePeriodEmail(v: { firstName: string; organization: string; freeUntil: string; trial: boolean; url: string }) {
  const plan = v.trial ? "trial" : "pilot";
  const day = formatDate(v.freeUntil);
  const vars = { first_name: v.firstName, organization: v.organization, plan, free_until: day };
  const custom = customWords(KEY, await loadSystemEmail(KEY), vars);
  const built = {
    subject: `Your free ${plan} on ${brand.name} lasts through ${day}`,
    heading: `Your free ${plan} lasts through ${day}`,
    paragraphs: [
      `${v.firstName ? `Hi ${v.firstName}.` : "Hi."} The free ${plan} for ${v.organization} on ${brand.name} lasts through ${day}.`,
      "After that, events you've published stay live, and your team stays as it is. New events publish under the Free package until you choose a package. Nothing renews or charges on its own.",
      "Reply to this email, and a person on our team will help you choose the package that fits the events you run.",
    ],
  };
  const { html, text } = emailLayout({
    heading: custom?.heading || built.heading,
    paragraphs: custom?.paragraphs ?? built.paragraphs,
    button: { label: custom?.button || "Go to your dashboard", url: v.url },
  });
  return { subject: custom?.subject || built.subject, html, text };
}

/** Sends the reminders due today. Returns how many went out and how many didn't (tomorrow's run tries again). */
export async function sendFreePeriodReminders(admin: SupabaseClient, origin: string, deadline: number) {
  let sent = 0;
  let unsent = 0;
  const { data, error } = await admin.rpc("free_period_reminders_due");
  if (error) {
    // Before the database update there's nothing to send.
    if (!isSchemaError(error)) console.error("Daily job: free_period_reminders_due failed", error);
    return { sent, unsent };
  }
  // One claim per account and date; every Account Host on it gets the email.
  const byAccount = new Map<string, Due[]>();
  for (const d of (data ?? []) as Due[]) {
    const key = `${d.organization_id}:${d.free_until}`;
    byAccount.set(key, [...(byAccount.get(key) ?? []), d]);
  }
  for (const rows of byAccount.values()) {
    const { organization_id, organization, free_until, status } = rows[0];
    if (Date.now() > deadline) {
      unsent += rows.length;
      continue;
    }
    // Claim it first, so a second run (or one at the same time) never sends it twice.
    const { error: claimError } = await admin.from("free_period_reminders").insert({ organization_id, free_until });
    if (claimError) {
      if (claimError.code !== "23505") {
        console.error("Daily job: free period reminder marker failed", claimError);
        unsent += rows.length;
      }
      continue;
    }
    let delivered = 0;
    for (const r of rows) {
      const message = await freePeriodEmail({
        firstName: r.full_name.trim().split(/\s+/)[0] ?? "",
        organization,
        freeUntil: free_until,
        trial: status === "trialing",
        url: `${origin}/dashboard`,
      });
      if (await sendEmail({ to: r.email, ...message, replyTo: brand.supportEmail })) delivered++;
      else unsent++;
      await pause();
    }
    sent += delivered;
    // Nobody got it (email down, say): let tomorrow's run try again.
    if (!delivered) await admin.from("free_period_reminders").delete().eq("organization_id", organization_id).eq("free_until", free_until);
  }
  return { sent, unsent };
}
