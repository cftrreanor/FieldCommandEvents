import "server-only";
import { FILES_BUCKET } from "@/lib/event-files";
import { FEEDBACK_SCREENSHOTS_BUCKET } from "@/lib/feedback";
import { isSchemaError } from "@/lib/schema-check";
import { SPONSOR_LOGO_BUCKET } from "@/lib/sponsors";
import type { createAdminClient } from "@/lib/supabase/server";

type Admin = ReturnType<typeof createAdminClient>;

/**
 * The privacy policy's deletion schedule (20261117000000_data_retention.sql),
 * run by the daily job: closed accounts 90 days after closing (and the sign-in
 * accounts of hosts and team members left with no other role), pilot requests
 * a year old that never became an account, directors' details 2 years after
 * the event, booth contacts after 15 months, uploaded files 30 days after, and
 * directors' details a host imported from a spreadsheet once the event is over.
 * Sponsors (20270201000000_sponsors.sql): removed sponsors a day after Remove, then every sponsor logo file
 * nothing points to any more (removed or replaced logos, deleted events, purged closed accounts, uploads
 * never used), once it's a day old; and sponsors whose logo file is missing are set to show by name.
 * Feedback (20270212000000_privacy_live_fixes.sql): a year after it's sent, its screenshot out of storage first,
 * then the row.
 */
export async function runRetention(admin: Admin) {
  // Before the migration is run, every call is a schema error: skip quietly.
  const call = async (fn: string) => {
    const { data, error } = await admin.rpc(fn);
    if (error && !isSchemaError(error)) console.error(`${fn} failed`, error);
    return (data as number | null) ?? 0;
  };
  // Files first (including closed accounts' about to be deleted): out of storage,
  // then their rows. A row left behind is retried tomorrow.
  let filesDeleted = 0;
  const { data: files, error: filesError } = await admin.rpc("expired_event_files");
  if (filesError && !isSchemaError(filesError)) console.error("expired_event_files failed", filesError);
  const expired = (files ?? []) as { id: string; path: string }[];
  for (let i = 0; i < expired.length; i += 100) {
    const batch = expired.slice(i, i + 100);
    const { error: removeError } = await admin.storage.from(FILES_BUCKET).remove(batch.map((f) => f.path));
    if (removeError) {
      console.error("Removing expired files from storage failed", removeError);
      continue;
    }
    const { error } = await admin.from("event_files").delete().in("id", batch.map((f) => f.id));
    if (error) console.error("Deleting expired file rows failed", error);
    else filesDeleted += batch.length;
  }

  const accountsClosed = await call("purge_closed_accounts");
  const pilotRequestsPurged = await call("purge_pilot_requests");
  // Sign-ups nobody finished after 7 days, and finished ones' leftovers after 30.
  await call("purge_signups");
  // Requests from the pricing page, a year after they're sent.
  const pricingRequestsPurged = await call("purge_pricing_requests");
  // Directors' details (2 years, or 30 days for those who asked), with their account link; a code never used after 7 days.
  const bandDetailsRemoved = await call("purge_band_directors");
  const pendingRegistrationsRemoved = await call("purge_pending_band_registrations");
  // Our own booth's spins, claim codes, and prize pages, 90 days after the convention.
  const boothSpinsRemoved = await call("purge_booth");
  const boothContactsRemoved = await call("purge_booth_contacts");
  const bandPrefillsRemoved = await call("purge_band_prefills");
  // A Coordinator removed from a duplicated event: their address goes once Undo can't bring it back (10 minutes).
  const copyRemovalsCleared = await call("purge_copy_invitation_removals");

  // Sponsors: rows first (closed accounts' and deleted events' went with them), then their files.
  const sponsorsPurged = await call("purge_removed_sponsors");
  // Sponsors whose logo file is missing (a copy that never finished) show by name instead of a broken image.
  const sponsorLogosCleared = await call("clear_missing_sponsor_logos");
  let sponsorFilesRemoved = 0;
  const { data: orphans, error: orphansError } = await admin.rpc("sponsor_logo_orphans", { p_limit: 2000 });
  if (orphansError && !isSchemaError(orphansError)) console.error("sponsor_logo_orphans failed", orphansError);
  const names = (orphans ?? []) as string[];
  for (let i = 0; i < names.length; i += 100) {
    const batch = names.slice(i, i + 100);
    const { error } = await admin.storage.from(SPONSOR_LOGO_BUCKET).remove(batch);
    // Left for tomorrow on a failure.
    if (error) console.error("Removing unused sponsor logos failed", error);
    else sponsorFilesRemoved += batch.length;
  }

  // Tax-exemption certificates nothing points to any more, a closed account's included.
  let certificatesRemoved = 0;
  const { data: loose, error: looseError } = await admin.rpc("tax_certificate_orphans", { p_limit: 1000 });
  if (looseError && !isSchemaError(looseError)) console.error("tax_certificate_orphans failed", looseError);
  const certificates = (loose ?? []) as string[];
  for (let i = 0; i < certificates.length; i += 100) {
    const batch = certificates.slice(i, i + 100);
    const { error } = await admin.storage.from("tax-certificates").remove(batch);
    // Left for tomorrow on a failure.
    if (error) console.error("Removing unused tax certificates failed", error);
    else certificatesRemoved += batch.length;
  }

  // Feedback a year old: screenshots out of storage, then their rows (a row left behind is retried tomorrow),
  // then the feedback that had no screenshot.
  let feedbackPurged = 0;
  const { data: shots, error: shotsError } = await admin.rpc("feedback_screenshots_due", { p_limit: 1000 });
  if (shotsError && !isSchemaError(shotsError)) console.error("feedback_screenshots_due failed", shotsError);
  const dueShots = (shots ?? []) as { id: string; path: string }[];
  for (let i = 0; i < dueShots.length; i += 100) {
    const batch = dueShots.slice(i, i + 100);
    const { error: removeError } = await admin.storage.from(FEEDBACK_SCREENSHOTS_BUCKET).remove(batch.map((f) => f.path));
    if (removeError) {
      console.error("Removing old feedback screenshots failed", removeError);
      continue;
    }
    const { error } = await admin.from("feedback").delete().in("id", batch.map((f) => f.id));
    if (error) console.error("Deleting old feedback failed", error);
    else feedbackPurged += batch.length;
  }
  feedbackPurged += await call("purge_feedback");

  // Sign-in accounts can only be deleted through Supabase's admin API (closed accounts, directors whose details went,
  // and accounts made for a registration code that was never used).
  let usersDeleted = 0;
  const { data: due, error: dueError } = await admin.rpc("user_deletions_due");
  if (dueError && !isSchemaError(dueError)) console.error("user_deletions_due failed", dueError);
  for (const id of (due ?? []) as string[]) {
    const { error } = await admin.auth.admin.deleteUser(id);
    // A failure stays queued and is tried again tomorrow.
    if (error) console.error("Deleting a queued account's user failed", id, error);
    else usersDeleted++;
  }

  return { accountsClosed, usersDeleted, pilotRequestsPurged, pricingRequestsPurged, bandDetailsRemoved, pendingRegistrationsRemoved, boothSpinsRemoved, boothContactsRemoved, bandPrefillsRemoved, copyRemovalsCleared, filesDeleted, sponsorsPurged, sponsorLogosCleared, sponsorFilesRemoved, certificatesRemoved, feedbackPurged };
}
