"use server";

import { revalidatePath } from "next/cache";
import { friendlyDbError, type ActionState } from "@/lib/action-state";
import { requirePlatformAdmin } from "@/lib/admin";
import { getOrigin } from "@/lib/data";
import { sendEmail } from "@/lib/email";
import { invitationEmail, type InvitationDetails } from "@/lib/invitation-email";
import { createAdminClient, createClient } from "@/lib/supabase/server";

// The owner's actions on a request from a sign-up offer (decision 12): the offer decision, giving an account that
// already exists the offer's date (decision 9), and inviting the person as a co-host on another account. Each is
// checked and logged by the database.

const done = (requestId: string) => {
  revalidatePath(`/admin/pipeline/${requestId}`);
  revalidatePath("/admin/pipeline");
};
const dbError = (error: { code?: string; message: string }) =>
  error.code === "P0001" || error.code === "42501" ? error.message : friendlyDbError(error as Parameters<typeof friendlyDbError>[0]);

/** "Give the offer" / "Don't give the offer" (Content F10, consultant C4). */
export async function setCampaignOffer(requestId: string, gives: boolean): Promise<ActionState> {
  await requirePlatformAdmin();
  const { error } = await (await createClient()).rpc("admin_set_campaign_offer", { p_request: requestId, p_gives: gives, p_note: null });
  if (error) return { error: dbError(error) };
  done(requestId);
  return {
    ok: true,
    message: gives ? "Gets the offer. The invitation fills in its package and date." : "No offer. The invitation starts them on Free.",
  };
}

/**
 * An account they already have gets the offer: its date (never shortening a later one) and the package they picked,
 * or the one chosen here for "Not sure yet" (Engineer 2, built check). A bigger package the account has stays.
 */
export async function giveCampaignOffer(requestId: string, orgId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await requirePlatformAdmin();
  const pkg = String(formData.get("package") ?? "").trim() || null;
  const { error } = await (await createClient()).rpc("admin_give_campaign_offer", { p_request: requestId, p_org: orgId, p_package: pkg });
  if (error) return { error: dbError(error) };
  done(requestId);
  revalidatePath(`/admin/accounts/${orgId}`);
  return { ok: true, message: "Done. The account has the offer's package and date. Let them know with the ready-made note." };
}

/** A co-host invitation to that account, emailed now (it uses one of the account's licenses). */
export async function inviteCampaignCohost(requestId: string, orgId: string): Promise<ActionState> {
  await requirePlatformAdmin();
  const { data: id, error } = await (await createClient()).rpc("admin_invite_campaign_cohost", { p_request: requestId, p_org: orgId });
  if (error) return { error: dbError(error) };
  done(requestId);
  const admin = createAdminClient();
  const { data: inv } = await admin
    .from("invitations")
    .select("email, token, email_token, expires_at, organizations(name)")
    .eq("id", id as string)
    .maybeSingle();
  if (!inv) return { ok: true, message: "Invited, but the email couldn't be sent. They can be sent a new link from the account's team." };
  const details: InvitationDetails = {
    email: inv.email as string,
    role: null,
    as_host: true,
    token: inv.token as string,
    expires_at: inv.expires_at as string,
    event_name: null,
    starts_on: null,
    ends_on: null,
    venue_name: null,
    organization: (inv.organizations as unknown as { name: string } | null)?.name ?? "the account",
    station_name: null,
    inviter_name: null,
  };
  const url = `${await getOrigin()}/invite/${details.token}?k=${inv.email_token}`;
  const { subject, html, text } = invitationEmail(details, url);
  const sent = await sendEmail({ to: details.email, subject, html, text });
  if (sent) {
    await admin
      .from("invitations")
      .update({ sent_at: new Date().toISOString(), delivered_at: new Date().toISOString() })
      .eq("id", id as string);
  }
  return {
    ok: true,
    message: sent
      ? `Invited ${details.email} as a co-host on ${details.organization}. Send the ready-made note too.`
      : `Invited ${details.email} as a co-host on ${details.organization}, but the email couldn't be sent. The Account Host can send a new link from My team.`,
  };
}
