import type { Metadata } from "next";
import Link from "next/link";
import { Callout } from "@/components/callout";
import { Card } from "@/components/ui";
import { brand } from "@/lib/brand";
import { FILLED_WIDE, LINK } from "@/lib/button-classes";

export const metadata: Metadata = { title: "Update your card", robots: { index: false } };

// What happened with a new card, for someone who came from an email and isn't signed in. It says nothing about the
// account: whoever has the link can only save a card.
const SAY: Record<string, { tone: "success" | "warning" | "danger"; title: string; text: string }> = {
  paid: { tone: "success", title: "Card updated, and your charge went through", text: "Everything stays on. We emailed your receipt." },
  saved: { tone: "success", title: "Card updated", text: "Your next charge goes to the new card." },
  declined: { tone: "danger", title: "That card didn't go through", text: "Nothing was charged. Tap Update card in the email again to try another card." },
  nothing: { tone: "warning", title: "There's nothing to charge", text: "Your account isn't paying by card right now, so there's no card to update." },
  left: { tone: "warning", title: "Your card wasn't changed", text: "Tap Update card in the email again whenever you're ready." },
  old: { tone: "warning", title: "This link doesn't work anymore", text: "Each link works for 7 days. Sign in and update your card on your Account page." },
  wait: { tone: "warning", title: "We're still checking your new card", text: "Sign in to see it on your Account page in a minute. You won't be charged twice." },
  trouble: { tone: "danger", title: "We couldn't open Stripe's page", text: "Nothing changed. Try the link again in a minute." },
};

export default async function UpdateCardPage({ searchParams }: PageProps<"/update-card">) {
  const { card } = await searchParams;
  const say = SAY[typeof card === "string" ? card : ""] ?? SAY.old;
  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 py-10">
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Update your card</h1>
      <Card>
        <div role={say.tone === "danger" ? "alert" : "status"}>
          <Callout tone={say.tone}>
            <p className="font-semibold">{say.title}</p>
            <p className="font-normal text-foreground">{say.text}</p>
          </Callout>
        </div>
        <Link href="/dashboard/account" className={`${FILLED_WIDE} mt-4`}>
          Go to Account
        </Link>
        <p className="mt-3 text-sm text-muted">
          Questions? Write to us at{" "}
          <a href={`mailto:${brand.supportEmail}`} className={LINK}>
            {brand.supportEmail}
          </a>
        </p>
      </Card>
    </main>
  );
}
