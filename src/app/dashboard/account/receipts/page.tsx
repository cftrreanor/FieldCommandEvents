import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge, Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { LINK } from "@/lib/button-classes";
import { orderWho } from "@/lib/order-server";
import { loadReceipts } from "@/lib/receipts-server";

export const metadata: Metadata = { title: "Receipts" };

/** Every payment and refund, newest first, with what each one covered (09d, 09h). Prints as it is. */
export default async function ReceiptsPage() {
  const who = await orderWho(await requireUser());
  if (!who?.isHost) redirect("/dashboard/account");
  const receipts = await loadReceipts(who.org);
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link href="/dashboard/account" className={`${LINK} inline-flex min-h-11 items-center print:hidden`}>
        Back to Account
      </Link>
      <div>
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Receipts</h1>
        <p className="mt-2 text-muted [overflow-wrap:anywhere]">
          {who.org.name} · Paid to {brand.name}
        </p>
      </div>
      {receipts.length === 0 && (
        <Card>
          <p className="text-sm leading-6">No payments yet</p>
        </Card>
      )}
      {receipts.map((r) => (
        <Card key={r.id} className="break-inside-avoid">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg leading-tight font-semibold">{r.title}</h2>
            {r.refunded && <Badge tone="neutral">{r.refunded}</Badge>}
          </div>
          <dl className="mt-3 space-y-1 text-sm leading-6">
            {r.rows.map((x) => (
              <div key={x.label} className="flex justify-between gap-4">
                <dt className="text-muted">{x.label}</dt>
                <dd className={`min-w-0 text-right tabular-nums [overflow-wrap:anywhere] ${x.strong ? "font-semibold" : ""}`}>{x.value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ))}
      <p className="text-sm text-muted print:hidden">
        Need one with other details on it? Write to us at{" "}
        <a href={`mailto:${brand.supportEmail}`} className={LINK}>
          {brand.supportEmail}
        </a>
      </p>
    </div>
  );
}
