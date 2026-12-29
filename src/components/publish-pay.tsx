import Link from "next/link";
import { Callout } from "@/components/callout";
import { publishPayWords, type PublishPay as Pay } from "@/lib/account-payment";
import { FILLED_WIDE, LINK, OUTLINE } from "@/lib/button-classes";

export type PlanBlock = { reason: string; other: { id: string; name: string } | null; types?: string; now?: string; included?: boolean; pay?: Pay | null };

/**
 * Publish when the package doesn't cover this event and card payment is on (approved mock-up 08a): the pass or package
 * that lets it publish. One card for every kind of event. Co-hosts see who pays (asking them comes in part 4).
 */
export function PublishPay({ eventId, event, block, className = "" }: { eventId: string; event: string; block: PlanBlock; className?: string }) {
  const pay = block.pay;
  if (!pay) return null;
  const w = publishPayWords(pay, { event, types: block.types ?? "events", now: block.now ?? "your package", included: Boolean(block.included) });
  return (
    <div className={`space-y-3 ${className}`}>
      <Callout tone="warning">
        <p className="font-semibold">{w.title}</p>
        {/* Included already but limited (one at a time, weekly hours): the database's own words say why. */}
        <p>{block.included ? block.reason : pay.isHost ? w.text : `${pay.hostName ?? "Your Account Host"}, the Account Host, chooses and pays for passes and packages.`}</p>
        {block.included && !pay.isHost && <p>{pay.hostName ?? "Your Account Host"}, the Account Host, chooses and pays for packages.</p>}
      </Callout>
      {pay.isHost && (
        <>
          <Link href={pay.pass ? `/dashboard/order?pass=${eventId}` : "/dashboard/account?package=1"} className={FILLED_WIDE}>
            {pay.pass ? `Get a ${pay.pass}` : "See packages"}
          </Link>
          {pay.pass && pay.packages.length > 0 && (
            <Link href="/dashboard/account?package=1" className={`${LINK} inline-flex min-h-11 items-center`}>
              See packages
            </Link>
          )}
        </>
      )}
      {block.other && (
        <Link href={`/dashboard/events/${block.other.id}`} className={OUTLINE}>
          Open {block.other.name}
        </Link>
      )}
    </div>
  );
}
