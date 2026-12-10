import "server-only";
import { brand } from "@/lib/brand";
import { listAnd } from "@/lib/duplicate-words";
import { emailLayout, pause, sendEmail } from "@/lib/email";
import { replyName } from "@/lib/schedule-emails";
import { SITE_URL } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/server";
import { itemInviteForChange } from "@/lib/volunteer-emails";

// The emails when an organizer unchecks a part of a live volunteer event (spec 2026-12-07, owner row 26): each
// person whose sign-ups were canceled, and each Coordinator of a hidden job (R3-B11). The list is stored by the
// database (signup_change_emails, 20270220000000) in the same step as the cancel, built like room_schedule_emails:
// each email is claimed before it's sent, so two senders never double up, and the daily sweep sends any left behind.

type Row = {
  id: string;
  event_id: string;
  kind: "items_hidden" | "shifts_hidden" | "job_hidden" | "details_changed" | "spot_released";
  to_email: string;
  greet_name: string | null;
  what_changed: string | null;
  /** A shifts email whose person still has a shift on the record (started, or checked in): "Some of your shifts". */
  some_kept?: boolean | null;
  /** "What changed" and a released spot (20270226000000): the job's or list's name, and the changed fields. */
  job_name?: string | null;
  changes?: { label: string; text: string }[] | null;
};

/** The words of one email, by kind (built check, Content). Exported for the tests and the screenshots. */
export function composeSignupChange(
  row: Pick<Row, "kind" | "greet_name" | "what_changed" | "some_kept" | "job_name" | "changes">,
  eventName: string,
  reply: string | null,
) {
  const hi = row.greet_name ? [`Hi ${row.greet_name},`] : [];
  const what = (row.what_changed ?? "").trim();
  const ask = reply ? [`Questions? Reply to this email to reach ${reply}.`] : [];
  const job = row.job_name?.trim() || "your job";
  if (row.kind === "details_changed") {
    // P1: only what changed, in the sign-up page's words ("Report to:", "Drop-off:", "What they do:").
    const changes = (row.changes ?? []).filter((c) => c.text?.trim());
    return {
      subject: `A change to ${job}: ${eventName}`,
      ...emailLayout({
        heading: `A change to ${job}`,
        paragraphs: [...hi, `The organizer of ${eventName} changed this for ${job}. Your sign-up stays as it is.`, ...ask],
        rows: changes.map((c) => ({ title: c.label, detail: c.text, plain: true })),
        footer: `You're receiving this because you signed up through ${brand.name}.`,
      }),
    };
  }
  if (row.kind === "spot_released") {
    // N8: always told. The person released is named (the email can go to the adult who signed them up).
    const who = row.changes?.find((c) => c.label === "who")?.text ?? "";
    const why = row.changes?.find((c) => c.label === "why")?.text;
    const first = who.split(" ")[0] || "You";
    // The email can go to the person released (their own address) and to the adult who signed them up (built check).
    const toThem = !who || (row.greet_name ?? "").trim().toLowerCase() === first.toLowerCase();
    const reason = why === "adults_needed" ? `the spots on ${job} are now kept for adults (18+)` : `${job} is now adults only (18+)`;
    const heading = toThem ? `Your spot on ${job} was released` : `${first}'s spot on ${job} was released`;
    return {
      subject: `${heading}: ${eventName}`,
      ...emailLayout({
        heading,
        paragraphs: [
          ...hi,
          `The organizer of ${eventName} changed the age rules: ${reason}, so ${toThem ? "you aren't" : `${first} isn't`} on this shift anymore. Other sign-ups stay as they are.`,
          ...ask,
        ],
        rows: [{ title: "Released", detail: what || job, plain: true }],
        footer: `You're receiving this because you signed up through ${brand.name}.`,
      }),
    };
  }
  if (row.kind === "job_hidden") {
    // R3-B11: one line on what changed for them. what_changed lists the jobs that were showing, one per line (a job's
    // own name can hold a comma: finding 7); said with "and" (Oxford comma for three or more). One job is "the Relay
    // races job" (finding 11).
    const names = what.split("\n").map((x) => x.trim()).filter(Boolean);
    const several = names.length > 1;
    const jobs = several ? listAnd(names) : names.length ? `the ${names[0]} job` : "the job you coordinate";
    const heading = several ? "These jobs are hidden" : names.length ? `The ${names[0]} job is hidden` : "The job you coordinate is hidden";
    return {
      subject: `${several ? "Your jobs are hidden" : "Your job is hidden"}: ${eventName}`,
      ...emailLayout({
        heading,
        paragraphs: [
          ...hi,
          `The organizer of ${eventName} stopped taking volunteers for shifts, so ${jobs} ${several ? "are" : "is"} off the sign-up page. The event is still on.`,
          `You can still see ${several ? "them" : "it"}, but you can't change ${several ? "them" : "it"}.`,
          ...ask,
        ],
        footer: `You're receiving this because you're a Coordinator for ${eventName} on ${brand.name}.`,
      }),
    };
  }
  const items = row.kind === "items_hidden";
  const some = !items && Boolean(row.some_kept);
  const heading = items
    ? `Your item sign-up for ${eventName} is canceled`
    : some
      ? `Some of your shifts for ${eventName} are canceled`
      : `Your shifts for ${eventName} are canceled`;
  return {
    subject: heading,
    ...emailLayout({
      heading,
      paragraphs: [
        ...hi,
        // "Closed" means sign-ups stay, so a cancel says "stopped taking" (finding 3, L5).
        items
          ? "The organizer stopped taking items, so you don't need to bring what you picked. The event is still on. If you added our calendar invite for what you're bringing, it will be removed from your calendar."
          : some
            ? "The organizer stopped taking volunteers for shifts, so you don't need to come for the shifts below. Your other shifts stay as they are. The event is still on."
            : "The organizer stopped taking volunteers for shifts, so you don't need to come for your shifts. The event is still on.",
        ...ask,
      ],
      rows: [{ title: items ? "You don't need to bring" : "Canceled", detail: what || (items ? "Your items" : "Your shifts"), plain: true }],
      footer: `You're receiving this because you signed up through ${brand.name}.`,
    }),
  };
}

/**
 * Sends a switch's emails (a batch) in one go: it claims a page at a time until the batch is done, so nobody waits
 * for the daily sweep. With no batch, the daily sweep: failed emails, ones that stopped partway, and ones left waiting
 * (claim_signup_change_emails decides which, and claims each once), page after page until none are left or its time is
 * up, never an email it already tried in this run (finding 4). Then any email that has had its 3 tries is marked
 * 'gave_up' and logged in the admin activity log (give_up_signup_change_emails), never dropped silently. Stops a
 * little before the page's time limit (Event settings and the daily job allow 300 seconds); anything left goes back to
 * waiting for the next sweep.
 */
export async function sendSignupChangeEmails(batch: string | null, deadlineMs = 270_000, origin: string = SITE_URL) {
  const started = Date.now();
  const admin = createAdminClient();
  const names = new Map<string, string>();
  const replies = new Map<string, string | null>();
  const runStarted = new Date(started).toISOString();
  let sent = 0;
  for (;;) {
    if (Date.now() - started > deadlineMs) break;
    const { data, error } = await admin.rpc("claim_signup_change_emails", { p_batch: batch, p_limit: 50, p_before: batch ? null : runStarted });
    if (error) {
      console.error("Claiming sign-up change emails failed", error);
      break;
    }
    if (!data?.length) break;
    const rows = data as Row[];
    const missing = [...new Set(rows.map((r) => r.event_id))].filter((id) => !names.has(id));
    if (missing.length) {
      const { data: events, error: eventsError } = await admin.from("events").select("id, name").in("id", missing);
      if (eventsError) {
        // Without the event's name the email can't be written: back to waiting for the sweep.
        console.error("Reading event names for sign-up change emails failed", eventsError);
        await putBack(admin, rows.map((r) => r.id));
        break;
      }
      for (const e of events ?? []) names.set(e.id as string, e.name as string);
    }
    for (const [i, row] of rows.entries()) {
      if (Date.now() - started > deadlineMs) {
        // Not tried: back to waiting for the sweep.
        await putBack(admin, rows.slice(i).map((r) => r.id));
        return finish(admin, batch, sent);
      }
      let ok = false;
      let why: string | null = null;
      try {
        if (!replies.has(row.event_id)) replies.set(row.event_id, await replyName(row.event_id));
        const email = composeSignupChange(row, names.get(row.event_id) ?? "Your event", replies.get(row.event_id) ?? null);
        // Their all-day invite for what they're bringing (II1): canceled with their items, or updated when a list they
        // bring to changed. Best effort: the email goes either way.
        const invite =
          row.kind === "items_hidden" || row.kind === "details_changed"
            ? await itemInviteForChange(
                row.event_id,
                row.to_email,
                origin,
                row.kind === "items_hidden"
                  ? { kind: "items_hidden", gone: (row.what_changed ?? "").split(/; |\n/).map((x) => x.trim()).filter(Boolean) }
                  : { kind: "details_changed", listName: row.job_name ?? null },
              ).catch((e) => (console.error("Building the items calendar invite failed", e), null))
            : null;
        ok = await sendEmail({ to: row.to_email, subject: email.subject, html: email.html, text: email.text, eventId: row.event_id, ...(invite ? { invite } : {}) });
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
  }
  return finish(admin, batch, sent);
}

/** After the sweep: emails out of tries are flagged and logged for the admin (the batch leaves that to the sweep). */
async function finish(admin: ReturnType<typeof createAdminClient>, batch: string | null, sent: number) {
  if (batch) return sent;
  const { data: gaveUp, error } = await admin.rpc("give_up_signup_change_emails");
  if (error) console.error("Flagging sign-up change emails out of tries failed", error);
  else if (gaveUp) console.error(`Sign-up change emails: ${gaveUp} out of tries, logged in the admin activity log`);
  return sent;
}

async function putBack(admin: ReturnType<typeof createAdminClient>, ids: string[]) {
  if (!ids.length) return;
  const { error } = await admin.from("signup_change_emails").update({ status: "waiting" }).in("id", ids).eq("status", "sending");
  if (error) console.error("Putting sign-up change emails back failed", error);
}
