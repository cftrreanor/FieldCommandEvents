import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { cardPaymentsOn } from "@/lib/billing-run";
import { brand } from "@/lib/brand";
import { LINK } from "@/lib/button-classes";
import { defaultBilling, defaultPackage, orderWho, quote, type Ask } from "@/lib/order-server";
import { OrderForm } from "./order-form";

export const metadata: Metadata = { title: "Order" };

/**
 * One page for every order and switch (approved mock-ups 01a to 04f, docs/design-reviews/2026-12-15-stripe-mockups-v2):
 * ?package=event, ?pass=<event>, or ?keep=1 to take off what's set up next. Closed until card payment is on in admin.
 */
export default async function OrderPage({ searchParams }: PageProps<"/dashboard/order">) {
  const user = await requireUser();
  const [query, who, on] = await Promise.all([searchParams, orderWho(user), cardPaymentsOn()]);
  if (!who) redirect("/dashboard");
  if (!on) redirect("/dashboard/account");
  const one = (k: string) => (typeof query[k] === "string" ? (query[k] as string) : null);
  const pass = one("pass")?.match(/^[0-9a-f-]{36}$/)?.[0] ?? null;
  const keep = one("keep") === "1";
  const setup = one("setup") === "1";
  const back = pass ? { href: `/dashboard/events/${pass}#publish`, label: "Back to Publish" } : { href: "/dashboard/account", label: "Back to Account" };
  if (!who.isHost) {
    return (
      <Shell back={back} title="Packages and payment">
        <Card>
          <p className="text-sm leading-6">{who.host?.name ?? "Your Account Host"}, the Account Host, chooses and pays for passes and packages.</p>
        </Card>
      </Shell>
    );
  }
  const code = pass || keep ? null : (one("package") ?? (await defaultPackage(who)));
  if (!pass && !keep && !code) redirect("/dashboard/account?package=1");
  const asked = one("billing");
  const billing = asked === "monthly" || asked === "yearly" ? asked : await defaultBilling(who);
  const ask: Ask = { package: code, pass, keep, setup, billing, when: one("when") };
  const first = await quote(who, ask);
  if (first.state !== "ok") {
    return (
      <Shell back={back} title={first.state === "nothing" ? first.title : "Order"}>
        <Card>
          <p className="text-sm leading-6">{first.text}</p>
          <p className="mt-2 text-sm text-muted">
            Questions? Write to us at{" "}
            <a href={`mailto:${brand.supportEmail}`} className={LINK}>
              {brand.supportEmail}
            </a>
          </p>
        </Card>
      </Shell>
    );
  }
  return (
    <div className="mx-auto max-w-lg">
      <OrderForm key={`${code}${pass}${keep}`} first={first} ask={ask} back={setup ? null : back} left={one("left") === "1"} />
    </div>
  );
}

function Shell({ back, title, children }: { back: { href: string; label: string }; title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link href={back.href} className={`${LINK} inline-flex min-h-11 items-center`}>
        {back.label}
      </Link>
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">{title}</h1>
      {children}
    </div>
  );
}
