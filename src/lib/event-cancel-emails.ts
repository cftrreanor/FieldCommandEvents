import "server-only";
import { brand } from "@/lib/brand";
import { emailLayout, pause, sendEmail } from "@/lib/email";
import { cancelInvite, cancelLines, cancelRows, cancelVars, type CanceledEvent, type CancelEmailRow } from "@/lib/event-cancel-email-words";
import { eventSender } from "@/lib/event-sender";
import { isMeeting } from "@/lib/event-types";
import { replyName } from "@/lib/schedule-emails";
import { isSchemaError } from "@/lib/schema-check";
import { createAdminClient } from "@/lib/supabase/server";
import { emailWords } from "@/lib/system-email-overrides";
import { organizerOr } from "@/lib/trust-emails";

// The emails about a canceled event (RL3, RL7). cancel_event stored them in the same step as the cancel, each with what
// it says and the calendar invite it takes off. Each is claimed before it's sent (claim_event_cancel_emails), so two
// senders never double up; the jobs that run every few minutes and every day send any left behind.

type Admin = ReturnType<typeof createAdminClient>;
type Loaded = { event: CanceledEvent; organizer: string; reply: string | null };

async function load(admin: Admin, id: string): Promise<Loaded> {
  const [{ data: e, error }, { data: c, error: cError }, sender, reply] = await Promise.all([
    admin.from("events").select("name, timezone, starts_on, ends_on, event_type").eq("id", id).single(),
    admin.from("event_cancellations").select("emailed, note").eq("event_id", id).maybeSingle(),
    eventSender(id),
    replyName(id),
  ]);
  if (error || cError) throw error ?? cError;
  return {
    event: { name: e.name, timezone: e.timezone, starts_on: e.starts_on, ends_on: e.ends_on, meeting: isMeeting(e.event_type), emailed: Boolean(c?.emailed), note: (c?.note as string | null) ?? null },
    organizer: organizerOr(sender?.group ?? sender?.name, "The organizer"),
    reply,
  };
}

/** One email, composed. Exported for the screenshots. */
export async function composeCancelEmail(row: CancelEmailRow, { event, organizer, reply }: Loaded) {
  const words = await emailWords(`event_canceled_${row.kind}`, cancelVars(row, event, organizer));
  return {
    subject: words.subject,
    ...emailLayout({
      heading: words.heading,
      paragraphs: [...words.paragraphs, ...cancelLines(row, event, reply)],
      rows: cancelRows(row, event.timezone),
      footer: row.kind === "team" ? `You're receiving this because you're on the team for ${event.name} on ${brand.name}.` : `You're receiving this because you signed up through ${brand.name}.`,
    }),
  };
}

/**
 * Sends one event's emails right after it's canceled, or, with no event, every one left behind: failed (three tries
 * at most), stopped partway, or never started. Stops before the page's time is up; the rest wait for the next run.
 */
export async function sendEventCancelEmails(event: string | null, deadlineMs = 270_000) {
  const started = Date.now();
  const admin = createAdminClient();
  const before = new Date(started).toISOString();
  const loaded = new Map<string, Loaded>();
  let sent = 0;
  for (;;) {
    if (Date.now() - started > deadlineMs) break;
    const { data, error } = await admin.rpc("claim_event_cancel_emails", { p_event: event, p_limit: 50, p_before: event ? null : before });
    if (error) {
      if (!isSchemaError(error)) console.error("Claiming emails about a canceled event failed", error.message);
      return sent;
    }
    const rows = (data ?? []) as CancelEmailRow[];
    if (!rows.length) break;
    for (const [i, row] of rows.entries()) {
      if (Date.now() - started > deadlineMs) {
        await putBack(admin, rows.slice(i));
        return sent;
      }
      let why: string | null = null;
      try {
        if (!loaded.has(row.event_id)) loaded.set(row.event_id, await load(admin, row.event_id));
        const l = loaded.get(row.event_id)!;
        const m = await composeCancelEmail(row, l);
        const invite = cancelInvite(row, l.event);
        if (!(await sendEmail({ to: row.to_email, subject: m.subject, html: m.html, text: m.text, eventId: row.event_id, ...(invite ? { invite } : {}) }))) why = "The email service didn't take it";
      } catch (e) {
        why = e instanceof Error ? e.message : JSON.stringify(e);
      }
      const { error: markError } = await admin
        .from("event_cancel_emails")
        .update(why === null ? { status: "sent", sent_at: new Date().toISOString(), error: null } : { status: "failed", error: why.slice(0, 500) })
        .eq("id", row.id);
      if (markError) console.error("Recording an email about a canceled event failed", markError.message);
      if (why === null) sent++;
      await pause(150);
    }
  }
  if (!event) {
    const { data: gaveUp, error } = await admin.rpc("give_up_event_cancel_emails");
    if (error) console.error("Flagging emails about canceled events out of tries failed", error.message);
    else if (gaveUp) console.error(`Emails about canceled events: ${gaveUp} out of tries, logged in the admin activity log`);
  }
  return sent;
}

/** Not tried: back to waiting, and it doesn't count as a try. */
async function putBack(admin: Admin, rows: (CancelEmailRow & { tries?: number })[]) {
  for (const r of rows) {
    const { error } = await admin.from("event_cancel_emails").update({ status: "waiting", tries: Math.max(0, (r.tries ?? 1) - 1) }).eq("id", r.id).eq("status", "sending");
    if (error) console.error("Putting an email about a canceled event back failed", error.message);
  }
}
