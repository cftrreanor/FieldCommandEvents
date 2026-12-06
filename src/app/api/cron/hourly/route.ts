import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { flushCampaignDigests } from "@/lib/campaign-server";
import { getOrigin } from "@/lib/data";

// Once an hour (vercel.json): the owner's digest of new sign-up offer requests (owner, built check, decision 14).
// While an offer is open it goes out hourly, and only when there are new requests; after that, once a day. The wait
// and the lock are the database's (claim_campaign_digest), so this job, the daily job, and a request coming in at
// the same moment never send a request twice. Vercel calls it with the CRON_SECRET environment variable.

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  // Compared in constant time, so response timing can't reveal the secret bit by bit.
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const origin = production ? `https://${production}` : await getOrigin();
  const digested = await flushCampaignDigests(origin);
  return NextResponse.json({ ok: true, digested });
}
