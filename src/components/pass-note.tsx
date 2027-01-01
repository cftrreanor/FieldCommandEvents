import Link from "next/link";
import { Callout } from "@/components/callout";
import { passNoteWords } from "@/lib/account-payment";
import { LINK } from "@/lib/button-classes";
import { passLabel } from "@/lib/pricing";
import { refundOffer } from "@/lib/self-serve";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * On a draft's Publish step while its paid pass can still be refunded: publishing uses it (owner, 2027-01-01). The
 * database says whether it can, so a pass given for free, or used once already, shows nothing. Hosts only: the page checks.
 */
export async function PassNote({ eventId, viewerId, className = "" }: { eventId: string; viewerId: string; className?: string }) {
  const admin = createAdminClient();
  const { data: pass, error } = await admin.from("event_passes").select("id, event_type, organization_id").eq("event_id", eventId).limit(1).maybeSingle();
  if (error) console.error("Reading the event's pass failed", error.message);
  if (!pass) return null;
  const [offer, { data: me }] = await Promise.all([
    refundOffer(admin, pass.organization_id as string, "pass", pass.id as string),
    admin.from("organization_members").select("role").eq("organization_id", pass.organization_id).eq("user_id", viewerId).maybeSingle(),
  ]);
  if (!offer || offer.cents <= 0) return null;
  const isHost = me?.role === "owner";
  const w = passNoteWords(passLabel(pass.event_type as string), isHost);
  return (
    <div role="note" className={className}>
      <Callout tone="warning">
        <p className="font-semibold">{w.title}</p>
        <p>{w.text}</p>
        {isHost && (
          <Link href="/dashboard/account" className={`${LINK} inline-flex min-h-11 items-center`}>
            See the pass on Account
          </Link>
        )}
      </Callout>
    </div>
  );
}
