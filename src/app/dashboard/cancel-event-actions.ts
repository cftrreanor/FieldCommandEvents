"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getUser } from "@/lib/auth";
import type { CancelPreview } from "@/lib/cancel-event-words";
import { sendEventCancelEmails } from "@/lib/event-cancel-emails";
import { notificationEmails } from "@/lib/notify-recipients";
import { createAdminClient } from "@/lib/supabase/server";

// Canceling an event for good (RL2, RL3, RL8), from Event settings or the refund list. Hosts and Co-hosts only: the
// database checks who's asking, the day, and does it in one step with the emails it queues.

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const SIGN_IN = "Your sign-in ran out. Sign in again, then come back to this page.";

/** Who signed up and who'd be told, before they decide. */
export async function previewCancelEvent(eventId: string): Promise<{ preview: CancelPreview } | { error: string }> {
  const user = await getUser();
  if (!user) return { error: SIGN_IN };
  if (!UUID.test(String(eventId))) return { error: "We couldn't find that event." };
  const { data, error } = await createAdminClient().rpc("event_cancel_preview", { p_event: eventId, p_user: user.id });
  if (error) {
    console.error("Reading who a canceled event reaches failed", error.message);
    return { error: "We couldn't load this event. Try again." };
  }
  return data ? { preview: data as CancelPreview } : { error: "Only the event's hosts can cancel it." };
}

export async function cancelEvent(o: { event: string; email: boolean; note: string; request: string; refund: { target: "package" | "pass"; pass: string | null } | null }): Promise<{ ok: true; emailed: boolean } | { error: string }> {
  const user = await getUser();
  if (!user) return { error: SIGN_IN };
  if (!UUID.test(String(o?.event)) || !UUID.test(String(o?.request))) return { error: "We couldn't find that event." };
  const admin = createAdminClient();
  const { data: ev } = await admin.from("events").select("created_by").eq("id", o.event).maybeSingle();
  // Who has the booked meetings on their own calendar: the same people who are emailed about bookings.
  const hosts = await notificationEmails(o.event, "bookings", async () => {
    const { data } = ev?.created_by ? await admin.from("profiles").select("email").eq("id", ev.created_by).maybeSingle() : { data: null };
    return data?.email ? [data.email as string] : [];
  });
  const pass = typeof o.refund?.pass === "string" && UUID.test(o.refund.pass) ? o.refund.pass : null;
  const { data, error } = await admin.rpc("cancel_event", {
    p_event: o.event,
    p_user: user.id,
    p_email: o.email === true,
    p_note: typeof o.note === "string" ? o.note.trim().slice(0, 1000) || null : null,
    p_request: o.request,
    p_host_emails: hosts,
    p_refund: o.refund ? { target: o.refund.target === "pass" ? "pass" : "package", pass } : null,
  });
  if (error) {
    if (error.code === "P0001" || error.code === "42501") return { error: `${error.message}.` };
    console.error("Canceling an event failed", error.message);
    return { error: "Something went wrong, and nothing changed. Try again." };
  }
  // Right after they see the answer; the jobs that run on their own send any left behind.
  after(() => sendEventCancelEmails(o.event, 240_000).then(() => undefined, (e) => console.error("Sending emails about a canceled event failed", e)));
  revalidatePath("/dashboard", "layout");
  revalidatePath("/e/[slug]", "layout");
  return { ok: true, emailed: (data as { emailed: boolean }).emailed };
}
