import "server-only";
import { revalidatePath } from "next/cache";
import { ensureDirectorContact } from "@/app/dashboard/band-registration-actions";
import { friendlyDbError, type ActionState } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { isUnpublishedCopy, loadCopyCoordinators } from "@/lib/duplicate-event";
import { createClient } from "@/lib/supabase/server";
import { words } from "@/lib/kind-words";
import { hasParents } from "@/lib/event-types";

/**
 * Publishes or unpublishes an event as the signed-in person, so the database's plan checks (publish_gate) and
 * every publishing rule run. Publishing can set volunteer sign-up open or closed in the same step, so it never goes
 * live half done.
 *
 * A duplicated event never published, with copied Coordinators waiting for their invitations, publishes only from
 * its publish window (`fromCopyWindow`), where who gets emailed is chosen: no other path skips that choice.
 * (A "[new date]" left in copied text stops publishing in the database, whatever the path.)
 */
export async function changePublished(eventId: string, publish: boolean, signupOpen?: boolean, fromCopyWindow = false): Promise<ActionState> {
  await requireUser();
  if (publish && !fromCopyWindow && (await isUnpublishedCopy(eventId))) {
    const waiting = (await loadCopyCoordinators(eventId)).some((c) => (c.status === "held" || c.status === "expired") && c.can_send);
    if (waiting) {
      // Volunteer events say "check"; other kinds keep main's "tick" (owner row 46).
      const { data: kind } = await (await createClient()).from("events").select("event_type").eq("id", eventId).maybeSingle();
      return { error: `Choose who gets an invitation first: publish from the event page, where you ${words(kind?.event_type).tick} who's emailed.` };
    }
  }
  const supabase = await createClient();
  // Publishing a visitor check-in event opens parent registration in the same step (owner, 2026-12-24), as publishing
  // opens sign-up, booking, and registration on the other kinds. Its closing time, if any, still closes it.
  let opensParents = false;
  if (publish) {
    const { data: ev, error: kindError } = await supabase.from("events").select("event_type").eq("id", eventId).maybeSingle();
    if (kindError) {
      console.error("Reading the event's kind before publishing failed", kindError);
      return { error: "Something went wrong, and the event wasn't published. Please try again." };
    }
    opensParents = hasParents(ev?.event_type);
  }
  const { data, error } = await supabase
    .from("events")
    // Publishing with sign-up closed ("open sign-up later") or unpublishing clears any opening day, so nothing
    // opens by itself: a day is set only while sign-up is switched on (the database keeps the same rule).
    .update(
      publish
        ? { status: "published", ...(opensParents ? { parent_registration_open: true } : {}), ...(signupOpen === undefined ? {} : signupOpen ? { volunteer_signup_open: true } : { volunteer_signup_open: false, volunteer_signup_opens_on: null }) }
        : { status: "draft", volunteer_signup_open: false, volunteer_signup_opens_on: null },
    )
    .eq("id", eventId)
    .select("id, event_type");
  if (error) {
    // Plan limits say what's included and how to get more (friendlyDbError passes them through).
    if (error.code === "42501" && !error.message.startsWith("Your ")) {
      return { error: `Publishing needs an active ${brand.name} plan for your organization. Write to us at ${brand.supportEmail}.` };
    }
    return { error: friendlyDbError(error) };
  }
  if (!data?.length) return { error: "Only the event's host can publish it." };
  // Directors always have someone to call: the host's details, if no contact was saved.
  if (publish && data[0].event_type === "band_contest") await ensureDirectorContact(eventId);
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true };
}
