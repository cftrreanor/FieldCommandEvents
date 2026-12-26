"use server";

import { BOT_CHECK_FAILED, passesBotCheck } from "@/lib/bot-check";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { ActionState } from "@/lib/action-state";
import { bookingEmail, bookingLink, emailTeacher, meetingWhen, ownLinkProvider, type Booking } from "@/lib/conference-bookings";
import { getOrigin } from "@/lib/data";
import { pause, sendEmail } from "@/lib/email";
import { normalizePhone } from "@/lib/phone";
import { tagBoothCall } from "@/lib/booth-server";
import { asksChildName } from "@/lib/conference-settings";
import { createAdminClient } from "@/lib/supabase/server";
import { owedOrReady } from "@/lib/video-links";
import { runVideoMeetings } from "@/lib/video-meetings";
import { loadBooking, loadConference } from "./data";

/** How long a booking waits for Zoom before the confirmation goes out saying the link is on its way. */
const LINK_WAIT_MS = 4000;

/**
 * A video booking whose event makes a meeting for each family: try once to make it now, so the confirmation can carry
 * the link. If Zoom is slow, the family is owed a follow-up email instead, and the worker keeps going after the reply.
 */
async function ownLinkNow(booking: Booking) {
  const work = runVideoMeetings({ booking: booking.id, limit: 1 }).catch((e) => console.error("Making the video meeting failed", e));
  const done = await Promise.race([work.then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), LINK_WAIT_MS))]);
  if (!done) after(() => work);
  const own = await owedOrReady(booking.id);
  return own ? { ...booking, own_link: own } : booking;
}

export type BookingValues = {
  startsAt: string;
  child: string;
  parents: { name: string; email: string; phone: string }[];
  mode: string;
  note: string;
  /** Phone calls: the number the teacher calls. */
  callPhone: string;
};

export type BookingState = ActionState & {
  values?: BookingValues;
  /** The time was taken while they were filling in the form: pick another. */
  taken?: boolean;
  /** child is null when the teacher doesn't ask for it. */
  booked?: {
    when: string;
    child: string | null;
    emails: string[];
    emailSent: boolean;
    link: string;
    /** A meeting made for this booking (video links, screen 8): its link, or null while it's on its way by email. */
    own?: { provider: string; link: string | null; passcode: string | null };
  };
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readForm(formData: FormData, askChild: boolean): { values: BookingValues; error?: string } {
  let parents: BookingValues["parents"] = [];
  try {
    parents = JSON.parse(String(formData.get("parents") ?? "[]"));
  } catch {
    // Reported below.
  }
  const values: BookingValues = {
    startsAt: String(formData.get("startsAt") ?? ""),
    child: String(formData.get("child") ?? "").trim(),
    parents: Array.isArray(parents) ? parents.slice(0, 4) : [],
    mode: String(formData.get("mode") ?? ""),
    note: String(formData.get("note") ?? "").trim(),
    callPhone: String(formData.get("callPhone") ?? "").trim(),
  };
  if (!values.startsAt || Number.isNaN(Date.parse(values.startsAt))) return { values, error: "Pick a time." };
  if (askChild && values.child.length < 2) return { values, error: "Please enter your child's first and last name." };
  // Without the child's name, the people booking are just people, not parents.
  const each = askChild ? "parent" : "person";
  if (!values.parents.length) return { values, error: askChild ? "Add at least one parent or guardian." : "Please enter your name and email address." };
  for (const p of values.parents) {
    if (String(p.name ?? "").trim().length < 2) return { values, error: `Please enter each ${each}'s first and last name.` };
    if (!EMAIL.test(String(p.email ?? "").trim())) return { values, error: `Please enter a valid email address for each ${each}.` };
    if (String(p.phone ?? "").trim() && !normalizePhone(String(p.phone))) {
      return { values, error: "Please enter a 10-digit phone number, or leave it blank." };
    }
  }
  if (values.note.length > 500) return { values, error: "Please keep your note under 500 characters." };
  if (values.callPhone && !normalizePhone(values.callPhone)) {
    return { values, error: "Please enter the 10-digit phone number to call you on." };
  }
  return { values };
}

/** Emails each parent on the booking. True if every email went. */
async function emailParents(kind: Parameters<typeof bookingEmail>[0], booking: Booking, eventId: string, link: string) {
  const conf = await loadConference({ id: eventId });
  if (!conf) return false;
  let all = true;
  for (const [i, p] of booking.parents.entries()) {
    if (i) await pause();
    const message = await bookingEmail(kind, booking, conf.event, conf.settings, conf.teacher, link, p);
    all = (await sendEmail({ to: p.email, ...message, eventId: conf.event.id })) && all;
  }
  return all;
}

/**
 * A family books a meeting. Runs with the server's key (families aren't signed
 * in); book_conference() checks the time is real, open and in the future.
 */
export async function bookConference(eventId: string, _prev: BookingState, formData: FormData): Promise<BookingState> {
  const askChild = await asksChildName(createAdminClient(), eventId);
  const { values, error: invalid } = readForm(formData, askChild);
  // Bots fill the hidden field or submit instantly.
  const startedAt = Number(formData.get("startedAt"));
  if (String(formData.get("website") ?? "") || !startedAt || Date.now() - startedAt < 2500) {
    return { error: "Something went wrong. Please try again.", values };
  }
  if (invalid) return { error: invalid, values };
  if (!(await passesBotCheck(formData))) return { error: BOT_CHECK_FAILED, values };

  const admin = createAdminClient();
  const { data: token, error } = await admin.rpc("book_conference", {
    p_event: eventId,
    p_starts_at: values.startsAt,
    p_child: askChild ? values.child : null,
    // Phone calls: the number to call is also the first parent's phone.
    p_parents: values.parents.map((p, i) => ({
      name: p.name.trim(),
      email: p.email.trim(),
      phone: normalizePhone((i === 0 && !p.phone?.trim() ? values.callPhone : p.phone) ?? "") ?? null,
    })),
    p_mode: values.mode || null,
    p_note: values.note || null,
    // Only phone calls send a number, so bookings work before the weekly hours update too.
    ...(values.callPhone ? { p_call_phone: normalizePhone(values.callPhone) } : {}),
  });
  if (error || !token) {
    if (error?.code === "P0001") {
      const taken = /just taken|isn't available/.test(error.message);
      return { error: error.message, values: taken ? { ...values, startsAt: "" } : values, taken };
    }
    console.error("book_conference failed", error);
    return { error: "Something went wrong. Please try again.", values };
  }

  const loaded = await loadBooking(token as string);
  const conf = await loadConference({ id: eventId });
  if (conf) await tagBoothCall(conf.event.slug, token as string);
  if (!loaded || !conf) return { error: "Something went wrong. Please try again.", values };
  const booking = loaded.meeting_mode === "video" && ownLinkProvider(conf.settings) ? await ownLinkNow(loaded) : loaded;
  const origin = await getOrigin();
  const link = bookingLink(origin, conf.event.slug, token as string);
  const emailSent = await emailParents("confirmation", booking, eventId, link);
  await emailTeacher("booked", booking, conf, origin);
  revalidatePath(`/e/${conf.event.slug}/book`);
  return {
    ok: true,
    booked: {
      when: meetingWhen(booking.starts_at, conf.settings.meeting_minutes, conf.event.timezone),
      child: booking.child_name,
      emails: booking.parents.map((p) => p.email),
      emailSent,
      link,
      ...(booking.meeting_mode === "video" && ownLinkProvider(conf.settings)
        ? { own: { provider: ownLinkProvider(conf.settings)!, link: booking.own_link?.link ?? null, passcode: booking.own_link?.passcode ?? null } }
        : {}),
    },
  };
}

/** From the family's link: a new time (and, when there's a choice, how they'll meet; a phone call needs the number). */
export async function changeBooking(token: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const startsAt = String(formData.get("startsAt") ?? "");
  const mode = String(formData.get("mode") ?? "");
  const callPhone = String(formData.get("callPhone") ?? "").trim();
  if (!startsAt || Number.isNaN(Date.parse(startsAt))) return { error: "Pick a time." };
  if (callPhone && !normalizePhone(callPhone)) return { error: "Please enter the 10-digit phone number to call you on." };
  const admin = createAdminClient();
  const { data: eventId, error } = await admin.rpc("change_conference_booking", {
    p_token: token,
    p_starts_at: startsAt,
    p_mode: mode || null,
    // Only a switch to a phone call sends a number, so changes work before the 20261213000000 update too.
    ...(callPhone ? { p_call_phone: normalizePhone(callPhone) } : {}),
  });
  if (error || !eventId) {
    if (error?.code === "P0001") return { error: error.message };
    console.error("change_conference_booking failed", error);
    return { error: "Something went wrong. Please try again." };
  }
  const loaded = await loadBooking(token);
  const conf = await loadConference({ id: eventId as string });
  // A new time moves their own meeting (the link stays the same); a switch to video makes one, as booking does, with
  // the link owed if it isn't ready; a switch away removes it.
  const own = Boolean(conf && ownLinkProvider(conf.settings));
  const booking = loaded && own && loaded.meeting_mode === "video" ? await ownLinkNow(loaded) : loaded;
  if (own) after(() => runVideoMeetings({ limit: 5 }).catch((e) => console.error("Moving the video meeting failed", e)));
  if (booking && conf) {
    const origin = await getOrigin();
    await emailParents("changed", booking, conf.event.id, bookingLink(origin, conf.event.slug, token));
    await emailTeacher("changed", booking, conf, origin);
    revalidatePath(`/e/${conf.event.slug}/book`, "layout");
  }
  return { ok: true, message: "Saved. We emailed everyone an updated calendar invite." };
}

/** From the family's link. Also removes the calendar invite. */
export async function cancelBooking(token: string): Promise<ActionState> {
  const booking = await loadBooking(token);
  if (!booking) return { error: "This link isn't valid. Your meeting may already be canceled." };
  const conf = await loadConference({ id: booking.event_id });
  const { error } = await createAdminClient().rpc("cancel_conference_booking", { p_token: token });
  if (error) {
    console.error("cancel_conference_booking failed", error);
    return { error: "Something went wrong. Please try again." };
  }
  if (conf) {
    // Their own meeting comes off the organizer's Zoom too.
    if (ownLinkProvider(conf.settings)) after(() => runVideoMeetings({ limit: 5 }).catch((e) => console.error("Removing the video meeting failed", e)));
    const origin = await getOrigin();
    await emailParents("canceled", booking, conf.event.id, `${origin}/e/${conf.event.slug}/book`);
    await emailTeacher("canceled", booking, conf, origin);
    revalidatePath(`/e/${conf.event.slug}/book`);
  }
  // The booking is gone; the family's email log goes too, unless another booking still holds the address.
  const { error: logError } = await createAdminClient().rpc("forget_email_log_unless_held", {
    p_emails: booking.parents.map((p) => p.email),
  });
  if (logError) console.error("Clearing the email log after a cancel failed", logError);
  redirect(conf ? `/e/${conf.event.slug}/book?canceled=1` : "/");
}
