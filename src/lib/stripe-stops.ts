// Canceling in Stripe what already ended here (a failed card's 14 days ran out, or a year replaced monthly). The
// database keeps each one on a list (billing_stops_due in 20270319000000_stripe_stops.sql) until Stripe confirms it, so
// a request that fails is tried again. Only injected calls, so `npm test` runs it with no network.

import type Stripe from "stripe";

type Subscriptions = { cancel: (id: string) => Promise<unknown>; retrieve: (id: string) => Promise<Pick<Stripe.Subscription, "status">> };
type Clocks = { retrieve: (id: string) => Promise<{ status: string }> };

const OVER = ["canceled", "incomplete_expired"];
const missing = (e: unknown) => (e as { code?: string } | null)?.code === "resource_missing";

/**
 * Cancel a subscription; true once it's over in Stripe. Stripe refuses to cancel one that's already canceled, so a
 * refusal is checked against the subscription itself. In test mode one can be gone altogether (its test clock was
 * deleted), which is over too. With live keys that would mean the wrong Stripe account, so it stays on the list.
 */
export async function stopInStripe(subs: Subscriptions, id: string, testMode: boolean): Promise<boolean> {
  try {
    await subs.cancel(id);
    return true;
  } catch (e) {
    try {
      if (OVER.includes((await subs.retrieve(id)).status)) return true;
    } catch (again) {
      if (testMode && missing(again)) return true;
    }
    console.error(`Canceling Stripe subscription ${id} failed`, e);
    return false;
  }
}

/**
 * Wait for a test clock to finish moving: Stripe takes a few seconds to a minute, and refuses changes to its
 * customers meanwhile. False when it's still moving at the end of the wait, or failed.
 */
export async function clockReady(clocks: Clocks, id: string, { tries = 20, waitMs = 2_000 } = {}): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    if (i > 0) await new Promise((done) => setTimeout(done, waitMs));
    const { status } = await clocks.retrieve(id);
    if (status !== "advancing") return status === "ready";
  }
  return false;
}
