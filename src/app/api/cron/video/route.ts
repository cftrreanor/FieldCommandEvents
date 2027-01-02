import * as Sentry from "@sentry/nextjs";
import { NextResponse, type NextRequest } from "next/server";
import { sendBoothDayEmail } from "@/lib/booth-day-email";
import { settleAll } from "@/lib/billing-run";
import { cronAuth } from "@/lib/cron-auth";
import { getOrigin } from "@/lib/data";
import { sendEventCancelEmails } from "@/lib/event-cancel-emails";
import { runVideoMeetings } from "@/lib/video-meetings";

// Every few minutes (Supabase pg_cron calls it: docs/SETUP-GUIDE.md, "Zoom: a meeting for each family"): makes,
// moves, and removes each booking's own video meeting that's due, and retries the ones Zoom didn't answer. The daily
// job runs it too, as a backstop. Called with the CRON_SECRET, like the daily job.

export const maxDuration = 120;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  const auth = cronAuth(request.headers.get("authorization"), secret);
  if (!auth.ok) {
    // Lengths and yes/no flags only, never the password: lets the owner see in Sentry which copy is off.
    console.warn("video cron: password didn't match", auth.shape);
    Sentry.captureMessage("Video job: password didn't match", { level: "warning", extra: auth.shape });
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  // Our convention booth's email after each day closes: this is the only job that runs often enough. It never throws.
  await sendBoothDayEmail(await getOrigin());
  // Payments due on their day: saved cards, refunds, and receipts. It never throws, and stops after 40 seconds.
  const payments = await settleAll(Date.now() + 40_000);
  // Emails about a canceled event that stopped partway: people need to hear soon.
  await sendEventCancelEmails(null, 20_000).catch((e) => Sentry.captureException(e));
  try {
    return NextResponse.json({ ...(await runVideoMeetings({ limit: 50 })), payments });
  } catch (e) {
    Sentry.captureException(e);
    return NextResponse.json({ error: "Video meetings failed" }, { status: 500 });
  }
}
