import * as Sentry from "@sentry/nextjs";
import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { stripe, webhookSecret } from "@/lib/stripe";
import { RetryLater, handleStripeEvent, type Db } from "@/lib/stripe-events";
import { createAdminClient } from "@/lib/supabase/server";

// Stripe calls this for each event (docs/STRIPE-SETUP.md has the endpoint to make in Stripe). It checks Stripe's
// signature on the exact bytes sent, records the event's id so each event is handled once even when Stripe sends
// it twice (stripe_event_claim), and does what it means (src/lib/stripe-events.ts). Answers:
//   200  handled, ignored, or already handled
//   400  not from Stripe (bad signature)
//   409  another delivery of this event is being handled right now (Stripe tries again later)
//   500  it couldn't be recorded (Stripe tries again later)
//   503  payments aren't set up here (no keys)

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const s = stripe();
  const secret = webhookSecret();
  if (!s || !secret) return NextResponse.json({ error: "Payments aren't set up here." }, { status: 503 });

  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = s.webhooks.constructEvent(body, request.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return NextResponse.json({ error: "That isn't a signed Stripe event." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: claim, error: claimError } = await admin.rpc("stripe_event_claim", {
    p_id: event.id,
    p_type: event.type,
    p_livemode: event.livemode,
  });
  if (claimError) {
    console.error("Recording a Stripe event failed", claimError);
    return NextResponse.json({ error: "Couldn't record it. Try again." }, { status: 500 });
  }
  if (claim === "done") return NextResponse.json({ received: true, already: true });
  if (claim === "busy") return NextResponse.json({ error: "Already being handled." }, { status: 409 });

  const db: Db = {
    rpc: async (fn, args) => {
      const { error } = await admin.rpc(fn, args);
      return { error: error ? { message: error.message, code: error.code } : null };
    },
    account: async ({ id, customer }) => {
      const query = admin.from("organizations").select("id, default_timezone");
      const { data, error } = id ? await query.eq("id", id).maybeSingle() : customer ? await query.eq("stripe_customer_id", customer).maybeSingle() : { data: null, error: null };
      if (error) throw new RetryLater(`organizations: ${error.message}`);
      return data ? { id: data.id as string, timezone: (data.default_timezone as string) || "America/Chicago" } : null;
    },
    subscription: async (id) => {
      try {
        return await s.subscriptions.retrieve(id, { expand: ["default_payment_method"] });
      } catch (e) {
        // Gone from Stripe (a QA situation's test clock was deleted).
        if ((e as { code?: string }).code === "resource_missing") return null;
        throw new RetryLater(`Reading subscription ${id}: ${e instanceof Error ? e.message : String(e)}`);
      }
    },
  };

  try {
    const outcome = await handleStripeEvent(event, db);
    const { error } = await admin.rpc("stripe_event_done", { p_id: event.id, p_org: outcome.organizationId, p_error: null });
    if (error) console.error("Marking a Stripe event handled failed", error);
    return NextResponse.json({ received: true, result: outcome.result });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(`Handling Stripe event ${event.id} (${event.type}) failed`, message);
    if (!(e instanceof RetryLater)) Sentry.captureException(e);
    const { error } = await admin.rpc("stripe_event_done", { p_id: event.id, p_org: null, p_error: message });
    if (error) console.error("Releasing a Stripe event failed", error);
    return NextResponse.json({ error: "Couldn't handle it yet." }, { status: 500 });
  }
}
