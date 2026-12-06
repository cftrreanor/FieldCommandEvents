"use server";

import { after } from "next/server";
import { BOT_CHECK_FAILED, botCheckMissingLive, passesBotCheck } from "@/lib/bot-check";
import { brand } from "@/lib/brand";
import { checkCampaignRequest, fixWords, type CampaignSent } from "@/lib/campaign";
import { sendCampaignDigest, sendCampaignReceipt } from "@/lib/campaign-server";
import { getOrigin } from "@/lib/data";
import { loadTiers } from "@/lib/package-names";
import { isSchemaError } from "@/lib/schema-check";
import { recordSiteMetric } from "@/lib/site-metrics-server";
import { createAdminClient } from "@/lib/supabase/server";

export type CampaignResult = { ok: true; sent: CampaignSent } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * A request from a sign-up offer's page (/tmea). Visitors aren't signed in, so it's saved with the server's key
 * through submit_campaign_request(), which stamps it "in time" by the server's clock, keeps one card per email an
 * hour (a retry after a dropped connection gets the same answer), and has its own limit (200 an hour from
 * everyone). Then, after the answer is on its way (after()), the receipt goes out and the owner's digest at most once
 * an hour. On the live site without the bot check's keys it takes nothing (Engineer 4, built check): the receipt
 * would email any address typed.
 */
export async function submitCampaignRequest(campaign: string, formData: FormData): Promise<CampaignResult> {
  // Bot traps, as on the pilot form: a hidden field people never fill in, a minimum time on the page, and a real tap,
  // click, or key press in the form.
  if (botCheckMissingLive()) return { ok: false, error: `Requests are paused for a moment. Write to us at ${brand.supportEmail}.` };
  const startedAt = Number(formData.get("startedAt"));
  const touched = formData.get("touched") === "1";
  if (String(formData.get("website") ?? "") || !touched || !startedAt || Date.now() - startedAt < 2500) {
    return { ok: false, error: "Please wait a moment, then send it again." };
  }
  const { request: d, fieldErrors } = checkCampaignRequest(formData);
  if (!d) {
    const n = Object.keys(fieldErrors).length;
    return { ok: false, error: fixWords(n), fieldErrors };
  }
  if (!(await passesBotCheck(formData))) return { ok: false, error: BOT_CHECK_FAILED };
  const shown = String(formData.get("freeThrough") ?? "");
  const source = String(formData.get("source") ?? "").slice(0, 60);

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("submit_campaign_request", {
    p_campaign: campaign,
    p_name: d.name,
    p_email: d.email,
    p_school: d.school,
    p_phone: d.phone || null,
    p_programs: d.programs,
    p_role: d.role,
    p_plan_code: d.plan,
    p_says_has_account: d.saysHasAccount,
    p_free_through_shown: /^\d{4}-\d{2}-\d{2}$/.test(shown) ? shown : null,
    p_source: source || null,
  });
  if (error) {
    if (error.code === "P0001") return { ok: false, error: error.message };
    console.error("submit_campaign_request failed", error);
    if (isSchemaError(error)) return { ok: false, error: `We can't take requests here yet. Please email us at ${brand.supportEmail}.` };
    return { ok: false, error: `We couldn't send that. Try again, or email us at ${brand.supportEmail}.` };
  }
  const res = data as { id: string | null; status: "saved" | "duplicate" | "busy"; in_time?: boolean; received_on?: string; free_through?: string };
  if (res.status === "busy") {
    return { ok: false, error: `We're getting a lot of requests right now. Please email us at ${brand.supportEmail}, and a real person replies within a day.` };
  }

  const packageName = d.plan ? ((await loadTiers()).find((t) => t.code === d.plan)?.name ?? null) : null;
  const sent: CampaignSent = {
    email: d.email,
    receivedOn: res.received_on ?? "",
    inTime: Boolean(res.in_time),
    freeThrough: res.free_through ?? "",
    packageName,
    saysHasAccount: d.saysHasAccount,
  };
  if (res.status === "saved") {
    const origin = await getOrigin();
    const page = String(formData.get("page") ?? "");
    after(async () => {
      const { data: c } = await admin.from("campaigns").select("short_name, offer_ends_on").eq("key", campaign).maybeSingle();
      if (c) {
        await sendCampaignReceipt({
          to: d.email,
          shortName: c.short_name as string,
          receivedOn: sent.receivedOn,
          inTime: sent.inTime,
          offerEndsOn: c.offer_ends_on as string,
          freeThrough: sent.freeThrough,
          packageName,
          saysHasAccount: d.saysHasAccount,
        });
      }
      await sendCampaignDigest(campaign, origin);
      await recordSiteMetric("pilot_sent", page, source);
    });
  }
  return { ok: true, sent };
}
