"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { startTransition, useEffect, useState } from "react";
import { checkOrder } from "@/app/dashboard/order/actions";
import { Callout } from "@/components/callout";
import { LINK } from "@/lib/button-classes";

type Words = NonNullable<Awaited<ReturnType<typeof checkOrder>>>;

/**
 * Back from Stripe's page, with ?order= in the address (approved mock-ups 07a to 07e, 08c): it asks every 2 seconds
 * until the order is done, says so after 30 seconds, and refreshes the page behind it once it is.
 */
export function OrderReturn({ on }: { on: "account" | "event" }) {
  const id = useSearchParams().get("order");
  return id ? <Checking key={id} id={id} on={on} /> : null;
}

function Checking({ id, on }: { id: string; on: "account" | "event" }) {
  const router = useRouter();
  const [words, setWords] = useState<Words | null>(null);
  const [gone, setGone] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    let stopped = false;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      const got = await checkOrder(id).catch(() => undefined);
      if (stopped) return;
      if (got === null) return setGone(true);
      if (got && !got.wait) {
        // Together, so "is on" never shows above a card that's still the old one.
        return startTransition(() => {
          setWords(got);
          router.refresh();
        });
      }
      if (got) setWords(got);
      const waited = Date.now() - started;
      if (waited > 30_000) setSlow(true);
      if (waited < 180_000) timer = setTimeout(ask, waited > 30_000 ? 5000 : 2000);
    };
    void ask();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id, router]);
  if (gone) return null;
  const what = on === "event" ? "pass" : "package";
  const done = words && !words.wait;
  const before = words?.charged ? "Payment received. " : "";
  return (
    <div role="status" className={on === "event" ? "mx-auto mb-4 max-w-5xl" : ""}>
      <Callout tone={done ? words.tone : "success"}>
        <p className="font-semibold">{done ? words.title : slow ? `${before}Still confirming with Stripe…` : `${before}Setting up your ${what}…`}</p>
        <p className="font-normal">
          {done
            ? words.text
            : slow
              ? `You can leave this page. We'll email you when ${words?.name ?? `your ${what}`} is on, and you won't be charged again.`
              : "This usually takes a few seconds."}
        </p>
        {done && on === "event" && words.tone === "success" && (
          <a href="#publish" className={`${LINK} inline-flex min-h-11 items-center`}>
            Go to Publish
          </a>
        )}
      </Callout>
    </div>
  );
}
