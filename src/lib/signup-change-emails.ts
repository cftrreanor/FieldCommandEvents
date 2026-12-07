import "server-only";
import { brand } from "@/lib/brand";
import { emailLayout, pause, sendEmail } from "@/lib/email";
import { replyName } from "@/lib/schedule-emails";
import { createAdminClient } from "@/lib/supabase/server";

// The emails when an organizer unchecks a part of a live volunteer event (spec 2026-12-07, owner row 26): each
// person whose sign-ups were canceled, and each Coordinator of a hidden job (R3-B11). The list is stored by the
// database (signup_change_emails, 20270220000000) in the same step as the cancel, built like room_schedule_emails:
// each email is claimed before it's sent, so two senders never double up, and the daily sweep sends any left behind.

type Row = {
  id: string;
  event_id: string;
  kind: "items_hidden" | "shifts_hidden" | "job_hidden";
  to_email: string;
  greet_name: string | null;
  what_changed: string | null;
};

/** The words of one email, by kind. Exported for the tests. */
export function composeSignupChange(row: Pick<Row, "kind" | "greet_name" | "what_changed">, eventName: string, reply: string | null) {
  const hi = row.greet_name ? `Hi ${row.greet_name}, ` : "";
  const what = (row.what_changed ?? "").trim();
  const ask = reply ? `Questions? Reply to this email to reach ${reply}.` : null;
  if (row.kind === "job_hidden") {
    // R3-B11's words: one line on what changed for them.
    const jobs = what || "A job you coordinate";
    return {
      subject: `${jobs} is hidden: ${eventName}`,
      ...emailLayout({
        heading: `${jobs} is hidden`,
        paragraphs: [
          `${hi}the organizer of ${eventName} stopped asking for volunteers for jobs and shifts, so ${jobs} is off the sign-up page.`,
          `${jobs} is hidden. You can still see it, but you can't change it.`,
          ...(ask ? [ask] : []),
        ],
        footer: `You're receiving this because you're a Coordinator for ${eventName} on ${brand.name}.`,
      }),
    };
  }
  const items = row.kind === "items_hidden";
  return {
    subject: `Canceled: your sign-up for ${eventName}`,
    ...emailLayout({
      heading: items ? `${eventName} doesn't need items anymore` : `${eventName} doesn't need volunteers for shifts anymore`,
      paragraphs: [
        items
          ? `${hi}the organizer canceled item sign-ups, so you don't need to bring anything you picked.`
          : `${hi}the organizer canceled shift sign-ups, so your shifts are canceled.`,
        ...(ask ? [ask] : []),
      ],
      rows: [{ title: items ? "You don't need to bring" : "Canceled", detail: what || (items ? "Your items" : "Your shifts"), plain: true }],
      footer: `You're receiving this because you signed up through ${brand.name}.`,
    }),
  };
}

/**
 * Sends a switch's emails (a batch), or with no batch, the sweep's: failed emails, ones that stopped partway, and
 * ones left waiting (claim_signup_change_emails decides which, and claims each once). Stops a little before the
 * page's time limit; whatever's left is picked up by the next sweep.
 */
export async function sendSignupChangeEmails(batch: string | null, deadlineMs = 50_000) {
  const started = Date.now();
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("claim_signup_change_emails", { p_batch: batch, p_limit: 200 });
  if (error) {
    console.error("Claiming sign-up change emails failed", error);
    return 0;
  }
  if (!data?.length) return 0;
  const rows = data as Row[];
  const ids = [...new Set(rows.map((r) => r.event_id))];
  const { data: events, error: eventsError } = await admin.from("events").select("id, name").in("id", ids);
  if (eventsError) {
    // Without the event's name the email can't be written: back to waiting for the sweep, no try used up.
    console.error("Reading event names for sign-up change emails failed", eventsError);
    const { error: backError } = await admin.from("signup_change_emails").update({ status: "waiting" }).in("id", rows.map((r) => r.id)).eq("status", "sending");
    if (backError) console.error("Putting sign-up change emails back failed", backError);
    return 0;
  }
  const names = new Map((events ?? []).map((e) => [e.id as string, e.name as string]));
  const replies = new Map<string, string | null>();
  let sent = 0;
  for (const row of rows) {
    if (Date.now() - started > deadlineMs) {
      // Not tried: back to waiting for the sweep (no try used up).
      const { error: backError } = await admin.from("signup_change_emails").update({ status: "waiting" }).eq("id", row.id).eq("status", "sending");
      if (backError) console.error("Putting a sign-up change email back failed", backError);
      continue;
    }
    let ok = false;
    let why: string | null = null;
    try {
      if (!replies.has(row.event_id)) replies.set(row.event_id, await replyName(row.event_id));
      const email = composeSignupChange(row, names.get(row.event_id) ?? "Your event", replies.get(row.event_id) ?? null);
      ok = await sendEmail({ to: row.to_email, subject: email.subject, html: email.html, text: email.text, eventId: row.event_id });
      if (!ok) why = "The email service didn't take it";
    } catch (e) {
      why = e instanceof Error ? e.message : String(e);
    }
    const { error: markError } = await admin
      .from("signup_change_emails")
      .update(ok ? { status: "sent", sent_at: new Date().toISOString(), error: null } : { status: "failed", error: (why ?? "").slice(0, 500) })
      .eq("id", row.id);
    // Left as "sending", the sweep tries it again after 10 minutes (claim_signup_change_emails).
    if (markError) console.error("Recording a sign-up change email failed", markError);
    if (ok) sent++;
    await pause();
  }
  return sent;
}
