import { cardPaymentsOn } from "@/lib/billing-run";
import { cookies } from "next/headers";
import Link from "next/link";
import { switchReviewer } from "@/app/qa/actions";
import { QaComments } from "@/components/qa-comments";
import { QaControl, type QaEvent } from "@/components/qa-control";
import type { QaPaymentsData } from "@/components/qa-payments";
import { personasFor } from "@/lib/demo";
import { QA_COOKIE, isQa, reviewerEmail, reviewerFromCookie } from "@/lib/qa";
import { dayIn, qaBarLine } from "@/lib/qa-payments";
import { loadQaPaymentState } from "@/lib/qa-payments-server";
import { pricingPageLive } from "@/lib/site-pricing";
import { stripe, stripeTestView } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * Across the top of every QA page: it's test data, who's reviewing, and the
 * outbox; and the QA tools button in the corner. Nothing elsewhere.
 */
export async function QaBar() {
  if (!isQa()) return null;
  const reviewer = reviewerFromCookie((await cookies()).get(QA_COOKIE)?.value);
  if (!reviewer) return null;
  const [events, payments] = await Promise.all([reviewerEvents(reviewer), reviewerPayments(reviewer)]);
  return (
    <>
      <QaControl events={events} payments={payments} />
      <QaComments />
      <div data-qa-ui className="bg-violet text-header print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-sm sm:px-6">
          {payments?.state && <p className="basis-full font-semibold">{qaBarLine(payments.state)}</p>}
          <p className="font-semibold">
            QA site: test data, and emails go to the Outbox
          </p>
          <p className="sm:ml-auto">Reviewing as {reviewer}</p>
          <Link
            href="/qa/comments"
            className="font-semibold underline underline-offset-2"
          >
            Comments
          </Link>
          <Link
            href="/qa/outbox"
            className="font-semibold underline underline-offset-2"
          >
            Outbox
          </Link>
          <form action={switchReviewer}>
            <button
              type="submit"
              className="font-semibold underline underline-offset-2"
            >
              Switch reviewer
            </button>
          </form>
        </div>
      </div>
    </>
  );
}

/** The events in the reviewer's own QA organization, newest first. */
async function reviewerEvents(reviewer: string): Promise<QaEvent[]> {
  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id")
    .eq("email", reviewerEmail(reviewer))
    .maybeSingle();
  if (!profile) return [];
  const { data: orgs } = await admin
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", profile.id);
  if (!orgs?.length) return [];
  const { data: events } = await admin
    .from("events")
    .select("id, name, slug, event_type, status")
    .in(
      "organization_id",
      orgs.map((o) => o.organization_id),
    )
    .order("created_at", { ascending: false })
    .limit(20);
  return (events ?? []).map((e) => ({
    id: e.id,
    name: e.name,
    slug: e.slug,
    type: e.event_type as QaEvent["type"],
    published: e.status === "published",
    personas: personasFor(e.event_type).map((p) => ({
      value: p.value,
      label: p.label,
    })),
  }));
}

/** The Payments section's situation and links, for the reviewer's own QA organization (src/lib/qa-payments.ts). */
async function reviewerPayments(reviewer: string): Promise<QaPaymentsData | null> {
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("id").eq("email", reviewerEmail(reviewer)).maybeSingle();
  if (!profile) return null;
  const { data: member, error } = await admin
    .from("organization_members")
    .select("organization_id, organizations(default_timezone)")
    .eq("user_id", profile.id)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (error) console.error("Finding the QA organization failed", error);
  const orgId = (member?.organization_id as string | undefined) ?? null;
  const tz = (member?.organizations as unknown as { default_timezone: string } | null)?.default_timezone ?? "America/Chicago";
  if (!orgId) return null;
  const state = await loadQaPaymentState(admin, orgId);
  const [{ count, error: countError }, { data: draft, error: draftError }, live, { data: order, error: orderError }] = await Promise.all([
    state
      ? admin.from("qa_outbox").select("id", { count: "exact", head: true }).gte("created_at", state.set_at)
      : Promise.resolve({ count: 0, error: null }),
    admin.from("events").select("id").eq("organization_id", orgId).eq("status", "draft").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    pricingPageLive(),
    admin.from("billing_orders").select("id").eq("organization_id", orgId).limit(1).maybeSingle(),
  ]);
  // Only the count and the Publish link go missing if these fail; the section still works.
  if (countError) console.error("Counting the QA outbox failed", countError);
  if (draftError) console.error("Finding a draft event for Publish failed", draftError);
  if (orderError) console.error("Finding the test account's orders failed", orderError);
  return {
    state,
    ordered: Boolean(order),
    realToday: dayIn(new Date().toISOString(), tz),
    stripeOn: stripe() !== null,
    outboxCount: count ?? 0,
    links: {
      account: "/dashboard/account",
      order: (await cardPaymentsOn()) ? "/dashboard/order" : null,
      publish: draft ? `/dashboard/events/${draft.id}` : null,
      pricing: live ? "/pricing" : "/pricing/preview",
      admin: `/admin/accounts/${orgId}`,
      stripe: state?.stripe_customer ? await stripeTestView(state.stripe_customer) : null,
    },
  };
}
