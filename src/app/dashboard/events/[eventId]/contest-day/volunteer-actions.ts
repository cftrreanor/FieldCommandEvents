"use server";

import { revalidatePath } from "next/cache";
import { friendlyDbError } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { DayStatus } from "@/lib/volunteer-day";

export type StatusResult =
  /** `by`: it was already so, and someone else made that change (B2): their name. */
  | { ok: true; status: DayStatus; at: string | null; by?: string }
  /** `changed`: someone else changed it since the page showed it (the message names them). */
  /** `final`: a refusal that won't change if it's sent again (a tap held on the phone is dropped, issue 475); otherwise
   * a passing error, and a held tap is tried again. `closed`: event day ended before it was sent. */
  | { ok: false; error: string; final: boolean; changed?: boolean; gone?: boolean; changedBy?: string; closed?: boolean };

const STATUSES: DayStatus[] = ["here", "no_show", "waiting"];

/**
 * Mark a volunteer here, no-show, or not here yet on one shift, from the event-day page (EV1, EV4, EV26). The
 * database decides who may (set_volunteer_status): a Coordinator for their own jobs inside the event-day window;
 * hosts, co-hosts and Volunteer Leads for anyone at the event. `expect` and `expectAt` are what the page showed, so a
 * change someone made since is refused, never overwritten. Nothing is sent to anyone (EV21).
 */
export async function setVolunteerStatus(
  eventId: string,
  assignmentId: string,
  to: DayStatus,
  expect: DayStatus,
  expectAt: string | null,
  /** Who tapped, for a tap held on the phone (issue 475): never sent as someone else who signed in on it since. */
  tappedBy?: string,
): Promise<StatusResult> {
  const user = await requireUser();
  if (!STATUSES.includes(to) || !STATUSES.includes(expect)) return { ok: false, final: true, error: "Something went wrong. Reload the page and try again." };
  if (tappedBy && tappedBy !== user.id) return { ok: false, final: true, error: "Someone else signed in on this phone since" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_volunteer_status", {
    p_assignment: assignmentId,
    p_to: to,
    p_expect: expect,
    p_expect_at: expectAt,
  });
  if (error) {
    // Refused because of a change since, or they've left the shift: the page reloads to show what's true now.
    const changed = error.hint === "changed";
    const gone = error.hint === "gone";
    if (changed || gone) revalidatePath(`/dashboard/events/${eventId}/contest-day`);
    // The database names who changed it ("Vee Lead changed this a moment ago. …"); the page words it (state 38).
    const changedBy = changed ? (/^(.+?) changed this a moment ago/.exec(error.message)?.[1] ?? "Someone else") : undefined;
    // Refused for permission: a tap held on the phone (issue 475) may have been sent after event day closed. Ask the
    // same database rule the refusal used, so the page can say so plainly instead of "You don't have permission".
    if (error.code === "42501") {
      const { data: open } = await supabase.rpc("is_event_day", { ev: eventId });
      if (open === false) return { ok: false, final: true, error: "Event day ended before it could send", closed: true };
    }
    const final = changed || gone || error.code === "P0001" || error.code === "42501";
    return { ok: false, final, error: final ? error.message : friendlyDbError(error), changed, gone, changedBy };
  }
  // No page re-render on a good tap (M3): the page already shows it, and the next background refresh brings the rest.
  const r = (data ?? {}) as { status?: DayStatus; at?: string | null; mine?: boolean; by?: string };
  return { ok: true, status: r.status ?? to, at: r.at ?? null, by: r.mine === false ? (r.by ?? "Someone else") : undefined };
}
