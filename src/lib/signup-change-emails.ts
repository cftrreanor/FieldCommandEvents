import "server-only";
import { brand } from "@/lib/brand";
import { listAnd } from "@/lib/duplicate-words";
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

/** The words of one email, by kind (built check, Content). Exported for the tests and the screenshots. */
export function composeSignupChange(row: Pick<Row, "kind" | "greet_name" | "what_changed">, eventName: string, reply: string | null) {
  const hi = row.greet_name ? [`Hi ${row.greet_name},`] : [];
  const what = (row.what_changed ?? "").trim();
  const ask = reply ? [`Questions? Reply to this email to reach ${reply}.`] : [];
  if (row.kind === "job_hidden") {
    // R3-B11: one line on what changed for them. what_changed lists the jobs ("Relay races, Sack race").
    // Stored as "Relay races, Sack race"; said with "and" (Oxford comma for three or more).
    const several = what.includes(", ");
    const jobs = what ? listAnd(what.split(", ")) : "the job you coordinate";
    const heading = several ? "These jobs are hidden" : what ? `${jobs} is hidden` : "The job you coordinate is hidden";
    return {
      subject: `${heading}: ${eventName}`,
      ...emailLayout({
        heading,
        paragraphs: [
          ...hi,
          `The organizer of ${eventName} stopped taking volunteers for shifts, so ${jobs} ${several ? "are" : "is"} off the sign-up page. The event is still on.`,
          `You can still see ${jobs}, but you can't change ${several ? "them" : "it"}.`,
          ...ask,
        ],
        footer: `You're receiving this because you're a Coordinator for ${eventName} on ${brand.name}.`,
      }),
    };
  }
  const items = row.kind === "items_hidden";
  const heading = items ? `Your item sign-up for ${eventName} is canceled` : `Your shifts for ${eventName} are canceled`;
  return {
    subject: heading,
    ...emailLayout({
      heading,
      paragraphs: [
        ...hi,
        items
          ? "The organizer closed item sign-up, so you don't need to bring what you picked. The event is still on."
          : "The organizer stopped taking volunteers for shifts. The event is still on.",
        ...ask,
      ],
      rows: [{ title: items ? "You don't need to bring" : "Canceled", detail: what || (items ? "Your items" : "Your shifts"), plain: true }],
      footer: `You're receiving this because you signed up through ${brand.name}.`,
    }),
  };
}

/**
 * Sends a switch's emails (a batch) in one go: it claims a page at a time until the batch is done, so nobody waits
 * for the daily sweep. With no batch, the sweep's single page: failed emails, ones that stopped partway, and ones
 * left waiting (claim_signup_change_emails decides which, and claims each once). Stops a little before the page's
 * time limit (Event settings allows 300 seconds); anything left goes back to waiting for the next sweep.
 */
export async function sendSignupChangeEmails(batch: string | null, deadlineMs = 270_000) {
  const started = Date.now();
  const admin = createAdminClient();
  const names = new Map<string, string>();
  const replies = new Map<string, string | null>();
  let sent = 0;
  for (;;) {
    const { data, error } = await admin.rpc("claim_signup_change_emails", { p_batch: batch, p_limit: batch ? 50 : 200 });
    if (error) {
      console.error("Claiming sign-up change emails failed", error);
      return sent;
    }
    if (!data?.length) return sent;
    const rows = data as Row[];
    const missing = [...new Set(rows.map((r) => r.event_id))].filter((id) => !names.has(id));
    if (missing.length) {
      const { data: events, error: eventsError } = await admin.from("events").select("id, name").in("id", missing);
      if (eventsError) {
        // Without the event's name the email can't be written: back to waiting for the sweep.
        console.error("Reading event names for sign-up change emails failed", eventsError);
        await putBack(admin, rows.map((r) => r.id));
        return sent;
      }
      for (const e of events ?? []) names.set(e.id as string, e.name as string);
    }
    for (const [i, row] of rows.entries()) {
      if (Date.now() - started > deadlineMs) {
        // Not tried: back to waiting for the sweep.
        await putBack(admin, rows.slice(i).map((r) => r.id));
        return sent;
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
      await pause(150);
    }
    // The sweep takes one page a day; failed emails wait for tomorrow rather than being retried at once.
    if (!batch) return sent;
  }
}

async function putBack(admin: ReturnType<typeof createAdminClient>, ids: string[]) {
  if (!ids.length) return;
  const { error } = await admin.from("signup_change_emails").update({ status: "waiting" }).in("id", ids).eq("status", "sending");
  if (error) console.error("Putting sign-up change emails back failed", error);
}
