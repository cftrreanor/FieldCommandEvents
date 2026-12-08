"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { friendlyDbError } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { sendSignupChangeEmails } from "@/lib/signup-change-emails";
import { createClient } from "@/lib/supabase/server";

// A volunteer job's More options, a list's details, What they do, and Release spot (More options spec 2026-12-08,
// B3, B5, B11, B18, B19, B22). Every save goes through save_job_options (20270226000000), which writes only the fields
// sent, one column each (S1, E12), checks what the screen checks, and queues the "what changed" email in the same
// step when asked (P1, E3). The emails go after the answer; whatever doesn't send now, the daily sweep sends.

export type OptionField = "location" | "instructions" | "adults_only" | "min_adults";
export type OptionChanges = Partial<{ location: string; instructions: string; adults_only: boolean; min_adults: number | null }>;
export type OptionResult =
  | { ok: true; changed: string[]; minors: number; shiftsOver: number; emailed: number; noEmail: number }
  | { ok: false; error: string; field?: OptionField; gone?: boolean; offline?: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FIELDS: OptionField[] = ["location", "instructions", "adults_only", "min_adults"];

function failFrom(error: { code?: string; message: string; hint?: string }): OptionResult {
  if (error.code === "P0001") {
    const field = FIELDS.includes(error.hint as OptionField) ? (error.hint as OptionField) : undefined;
    return { ok: false, error: error.message, field, gone: error.hint === "gone" };
  }
  if (error.code === "42501") return { ok: false, error: "Only the event's hosts and Volunteer Leads can change this" };
  console.error("Saving a job's options failed", error);
  return { ok: false, error: friendlyDbError(error) };
}

/** Saves the fields given (one, as the draft page saves as you go, or several, as Save changes and a drawer do). */
export async function saveJobOptions(eventId: string, jobId: string, changes: OptionChanges, notify = false, request?: string): Promise<OptionResult> {
  await requireUser();
  if (!UUID.test(eventId) || !UUID.test(jobId)) return { ok: false, error: "Something went wrong. Reload the page and try again" };
  const clean: Record<string, unknown> = {};
  for (const k of FIELDS) if (k in changes) clean[k] = changes[k] ?? null;
  if (!Object.keys(clean).length) return { ok: true, changed: [], minors: 0, shiftsOver: 0, emailed: 0, noEmail: 0 };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_job_options", {
    p_event: eventId,
    p_job: jobId,
    p_changes: clean,
    p_notify: notify,
    p_request: request && UUID.test(request) ? request : null,
  });
  if (error) return failFrom(error);
  const r = data as { changed: string[]; minors: number; shifts_over: number; batch: string | null; emailed: number; no_email: number };
  if (r.batch) {
    const batch = r.batch;
    after(() => sendSignupChangeEmails(batch).catch((e) => console.error("Sending what-changed emails failed", e)));
  }
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true, changed: r.changed ?? [], minors: r.minors ?? 0, shiftsOver: r.shifts_over ?? 0, emailed: r.emailed ?? 0, noEmail: r.no_email ?? 0 };
}

export async function saveJobOption(eventId: string, jobId: string, field: OptionField, value: string | boolean | number | null, notify = false, request?: string) {
  return saveJobOptions(eventId, jobId, { [field]: value } as OptionChanges, notify, request);
}

/** Release spot for an under-18 who signed up before an age rule: always emails whoever they're reached at (N8, C2). */
export async function releaseMinorSpot(
  eventId: string,
  assignmentId: string,
  request: string,
): Promise<{ ok: true; emailed: boolean; toName: string | null } | { ok: false; error: string }> {
  await requireUser();
  if (!UUID.test(assignmentId) || !UUID.test(request)) return { ok: false, error: "Something went wrong. Reload the page and try again" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("release_minor_spot", { p_assignment: assignmentId, p_request: request });
  if (error) {
    if (error.code === "P0001") return { ok: false, error: error.message };
    if (error.code === "42501") return { ok: false, error: "Only the event's hosts and Volunteer Leads can release a spot" };
    console.error("Releasing a spot failed", error);
    return { ok: false, error: friendlyDbError(error) };
  }
  const r = data as { batch: string | null; emailed: number; to_name?: string | null; already?: boolean };
  if (r.batch) {
    const batch = r.batch;
    after(() => sendSignupChangeEmails(batch).catch((e) => console.error("Sending the released-spot email failed", e)));
  }
  revalidatePath(`/dashboard/events/${eventId}`, "layout");
  return { ok: true, emailed: (r.emailed ?? 0) > 0 || Boolean(r.already), toName: r.to_name ?? null };
}
