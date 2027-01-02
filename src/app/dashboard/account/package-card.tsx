import type { ReactNode } from "react";
import "server-only";
import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { loadPayments, type PassRow } from "@/lib/account-payment-server";
import type { PaidView } from "@/lib/account-payment";
import { freeStatusLong } from "@/lib/admin";
import { paymentSwitches } from "@/lib/billing-run";
import { brand } from "@/lib/brand";
import { LINK } from "@/lib/button-classes";
import { dayWords, monthWords, yearWords } from "@/lib/campaign";
import { accountCampaign, freeContents } from "@/lib/campaign-server";
import type { Organization } from "@/lib/data";
import { isOfferedPackage, isSoldPackage, loadTiers } from "@/lib/package-names";
import { endedPackageSentence, freeLines, holdingEvent, includedLines, loadAccountHost, oneAtATimeLine, typeWords, usageLines, type AccountPlan } from "@/lib/plan";
import { packageLine } from "@/lib/sign-up";
import { createAdminClient, type createClient } from "@/lib/supabase/server";
import { CALM_NOTE } from "@/lib/team-words";
import { formatDate } from "@/lib/time";
import { ChoosePackage, type PackageOption } from "./choose-package";
import { EndsList, PaymentAction } from "./payment-actions";
import { RefundReminder, RefundRowButton } from "./refund-window";

type Choices = { mode: "switch" | "ask"; packages: { code: string; free_until: string | null }[] };

/**
 * The account's package (approved mock-ups, 2026-12-29): during a pilot, its last day and "Change package"; on the free
 * package, what it has room for and "Choose a package". Only the Account Host gets the buttons (my_package_choices).
 */
export async function PackageCard({
  supabase,
  org,
  plan,
  userId,
  openPicker,
  noted = false,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  org: Organization;
  plan: AccountPlan;
  userId: string;
  openPicker: boolean;
  /** The page says what was just refunded, above the card. */
  noted?: boolean;
}) {
  const ended = plan.active !== plan.package;
  const onFree = ended || plan.package === "free";
  const free = freeStatusLong(org);
  const pilotDay = !onFree && plan.package !== "free_teacher" && free && !free.ended ? org.free_until : null;
  const hosting = loadAccountHost(supabase, org.id, userId);
  const [{ data: raw, error }, tiers, freeData, campaign, host, switches, payments] = await Promise.all([
    supabase.rpc("my_package_choices", { p_org: org.id }),
    loadTiers(),
    onFree || pilotDay ? freeContents() : null,
    ended ? accountCampaign(supabase, org.id) : null,
    hosting,
    paymentSwitches(createAdminClient()),
    hosting.then((h) => loadPayments(org, { team: plan.team, isHost: h.isMe, hostName: h.name || null })),
  ]);
  if (error && error.code !== "PGRST202" && error.code !== "42883") console.error("my_package_choices failed", { code: error.code, message: error.message });
  const { card: payOn, monthly } = switches;
  const { paid, passes } = payments;
  // What they paid for is over (09f, 09n); a free period that's running says its own.
  const after = onFree && !paid ? payments.ended : null;
  const choices = (raw ?? null) as Choices | null;
  const options: PackageOption[] = (choices?.packages ?? []).flatMap((c) => {
    const t = tiers.find((x) => x.code === c.code);
    if (!t) return [];
    return {
      code: t.code,
      name: t.name,
      price: t.price_year_cents == null ? "Ask us for a price" : `${yearWords(t.price_year_cents)}${t.price_month_cents == null ? "" : ` or ${monthWords(t.price_month_cents)}`}`,
      line: packageLine(t),
      current: choices!.mode === "switch" && t.code === plan.package,
      // Said only when it isn't the day they have now.
      day: c.free_until && c.free_until !== org.free_until ? dayWords(c.free_until) : null,
      overTeam: t.max_team !== null && plan.team > t.max_team ? { using: plan.team, included: t.max_team } : null,
    };
  });
  // After a pilot, trial, offer, or paid package ends, the card is the free package's, from its own data (L35).
  const shown: AccountPlan =
    ended && freeData
      ? {
          ...plan,
          package_name: freeData.name,
          own_event_types: freeData.event_types,
          one_at_a_time: freeData.one_at_a_time,
          weekly_hours: freeData.weekly_hours,
          max_team: freeData.max_team,
          event_staff: freeData.event_staff,
          volunteer_history: freeData.volunteer_history,
        }
      : plan;
  // The event using the one published spot, if there is one.
  const full = onFree ? shown.one_at_a_time.find((t) => (plan.published[t] ?? 0) > 0) : undefined;
  const { data: published } = full
    ? await supabase.from("events").select("id, name, event_type, status, starts_on, ends_on, timezone").eq("organization_id", org.id).eq("event_type", full).eq("status", "published")
    : { data: null };
  const using = full ? holdingEvent(full, published ?? []) : undefined;
  const mailto = (
    <a href={`mailto:${brand.supportEmail}`} className={LINK}>
      {brand.supportEmail}
    </a>
  );
  // Card payment is on, or they pay already: any package goes to the order page. During a free pilot with nothing set
  // up, changing it still costs nothing, here.
  // A pilot on a package that isn't sold here (no price yet, or not offered): "Set up payment" starts with choosing one.
  const pickFirst = payOn && pilotDay !== null && !paid && !tiers.some((t) => t.code === plan.package && isSoldPackage(t));
  const paying = paid !== null || (payOn && choices?.mode === "ask") || pickFirst;
  const orders: PackageOption[] =
    host.isMe && paying
      ? tiers.flatMap((t) =>
          isOfferedPackage(t) && t.price_year_cents != null
            ? [{ code: t.code, name: t.name, price: `${yearWords(t.price_year_cents)}${monthly && t.price_month_cents != null ? ` or ${monthWords(t.price_month_cents)}` : ""}`, line: packageLine(t), current: paid !== null && t.code === paid.code, day: null, overTeam: null }]
            : [],
        )
      : [];
  const canChoose = orders.length ? payOn : options.length > 0 && !(choices!.mode === "switch" && options.every((o) => o.current));
  const canPick = pickFirst && orders.length > 0;
  // One main button at most; everything else to do is a row of one list, with every note above them (owner, 2026-12-30).
  const acts = paid && host.isMe && payOn ? paid.actions : [];
  const main = acts.find((a) => a.main) ?? (payOn ? after?.action : null) ?? (pilotDay && !paid && host.isMe && payOn && !pickFirst ? { label: "Set up payment", href: "/dashboard/order", main: true } : null);
  const receipts = payments.receipts && host.isMe;
  const rows = acts.filter((a) => a !== main && !a.last);
  const lastRows = acts.filter((a) => a !== main && a.last);
  // Choosing a package is the main button when nothing else is.
  const packageRow = canChoose && !canPick && (paid !== null || Boolean(main));
  const choose = canChoose && (
    <ChoosePackage row={packageRow} mode={orders.length ? "order" : choices!.mode} options={orders.length ? orders : options} now={shown.package_name} filled={Boolean(using) || canPick || (after !== null && !after.action)} openAtFirst={openPicker} label={canPick ? "Set up payment" : after && !after.action ? "See packages" : undefined} />
  );
  const word = org.subscription_status === "trialing" ? "trial" : "pilot";
  const refunds = host.isMe && payOn ? payments.refunds : null;
  const refundLine = noted ? null : payments.refund;
  return (
    <>
    {host.isMe && payOn && <RefundReminder view={refunds} />}
    <Card id="plan">
      <h2 className="text-lg leading-tight font-semibold">Your package: {shown.package_name}</h2>
      {paid && <PaidPart paid={paid} />}
      {after && (
        <>
          <div className="mt-2">
            <Badge tone="info">Free</Badge>
          </div>
          {refundLine && <p className="mt-2 text-sm leading-6 font-semibold">{refundLine}</p>}
          <p className="mt-2 text-sm leading-6">{after.text}</p>
          {after.over.map((l) => (
            <p key={l} className="mt-2 text-sm leading-6">
              {l}
            </p>
          ))}
        </>
      )}
      {!after && !paid && refundLine && <p className="mt-2 text-sm leading-6 font-semibold">{refundLine}</p>}
      {pilotDay && !paid && (
        <>
          <div className="mt-2">
            <Badge tone="info">
              {word === "trial" ? "Trial" : "Pilot"} through {dayWords(pilotDay)}
            </Badge>
          </div>
          <p className="mt-2 text-sm">
            You can use everything in it now.
            {canPick && <> To carry on after {dayWords(pilotDay)}, choose a package and set up payment. Nothing is charged before then.</>}
            {host.isMe && payOn && !pickFirst && <> Set up payment to keep {shown.package_name} after {dayWords(pilotDay)}. Nothing is charged before then.</>}
            {host.isMe && (!payOn || (pickFirst && !canPick)) && <> When you&apos;re ready to keep it, write to us at {mailto}, and a real person helps you set up payment.</>}
          </p>
          <p className="mt-2 text-sm text-muted">
            If you don&apos;t set up payment by then, your account moves to the {freeData?.name ?? "free"} package, and you keep everything you&apos;ve made.
          </p>
        </>
      )}
      {onFree && !paid &&
        (using ? (
          <p className="mt-1 text-sm">
            {using.name} is using your one published {typeWords(full!).replace(/s$/, "")} until {formatDate(using.ends_on, { weekday: undefined, year: undefined, month: "long" })}. You can publish another after that
            {canChoose ? ", or choose a package to publish both." : "."}
          </p>
        ) : after ? null : (
          <p className="mt-1 text-sm">
            {ended &&
              `${endedPackageSentence({ packageName: plan.package_name, status: org.subscription_status, freeEnded: Boolean(free?.ended), day: free?.day ?? null, campaign })}. You kept everything you made. `}
            {oneAtATimeLine(shown)}
          </p>
        ))}
      {main && <PaymentAction action={main} />}
      {!packageRow && choose}
      {passes.length > 0 && <Passes passes={passes} />}
      <div className="mt-4">
        {(rows.length > 0 || lastRows.length > 0 || packageRow || receipts || refunds) && (
          // Open when a link asks for the package picker: a window inside a closed fold never shows.
          <Fold title="Manage your package" open={packageRow && openPicker}>
            <ul className="mb-3 divide-y divide-border border-y border-border">
              {rows.map((a) => (
                <li key={a.label}>
                  <PaymentAction row action={a} />
                </li>
              ))}
              {packageRow && <li>{choose}</li>}
              {receipts && (
                <li>
                  <PaymentAction row action={{ label: "All receipts", href: "/dashboard/account/receipts" }} />
                </li>
              )}
              {lastRows.map((a) => (
                <li key={a.label}>
                  <PaymentAction row action={a} />
                </li>
              ))}
              {refunds && (
                <li>
                  <RefundRowButton view={refunds} />
                </li>
              )}
            </ul>
          </Fold>
        )}
        <Fold title="What's included">
          <Lines lines={onFree ? freeLines(shown) : includedLines(shown)} />
        </Fold>
        <Fold title="What you're using">
          <Lines lines={usageLines(shown)} />
        </Fold>
      </div>
      {shown.max_team !== null && shown.team > shown.max_team && (
        // Set apart, said once: what over the limit means, and where to act on it (light check K3, 2026-12-06).
        <p className={`mt-4 ${CALM_NOTE}`}>
          Nobody new can be added until your team is within {shown.max_team} {shown.max_team === 1 ? "license" : "licenses"}.{" "}
          <Link href="/dashboard/team" className={LINK}>
            See My team
          </Link>
        </p>
      )}
      {!canChoose && !(paid && host.isMe) && !(pilotDay && host.isMe) && (
        <p className="mt-4 text-sm text-muted">
          {host.isMe || host.unknown ? (
            <>Need more, or an event your package doesn&apos;t include? Write to us at {mailto}.</>
          ) : (
            <>
              {host.name}, your Account Host, can change the package
              {host.email && (
                <>
                  :{" "}
                  <a href={`mailto:${host.email}`} className={`${LINK} [overflow-wrap:anywhere]`}>
                    {host.email}
                  </a>
                </>
              )}
            </>
          )}
        </p>
      )}
    </Card>
    </>
  );
}

/** Read now and then, so it opens on a tap (owner, 2026-12-30). The chevron points down, since it opens here. */
function Fold({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="group" open={open}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2 text-base leading-6 font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      {children}
    </details>
  );
}

const Lines = ({ lines }: { lines: string[] }) => (
  <ul className="list-disc space-y-1 pb-3 pl-5 text-sm leading-6">
    {lines.map((line) => (
      <li key={line}>{line}</li>
    ))}
  </ul>
);

/** What the account pays for and what comes next (09b to 09m). Co-hosts see it too, without the buttons. */
function PaidPart({ paid }: { paid: PaidView }) {
  return (
    <>
      <div className="mt-2">
        <Badge tone={paid.badge.tone}>{paid.badge.text}</Badge>
      </div>
      {paid.lines.map((l) => (
        <p key={l} className="mt-2 text-sm leading-6">
          {l}
        </p>
      ))}
      {paid.next && <p className="mt-2 text-sm leading-6 font-semibold">{paid.next}</p>}
      {paid.rows.length > 0 && (
        <dl className="mt-3 space-y-1 text-sm leading-6">
          {paid.rows.map((r) => (
            <div key={r.label} className="flex gap-3">
              <dt className="w-28 shrink-0 text-muted">{r.label}</dt>
              <dd className="min-w-0">{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {paid.note && <p className="mt-2 text-sm leading-5 text-muted">{paid.note}</p>}
      {paid.ends && <EndsList {...paid.ends} />}
      {paid.refund && <p className="mt-2 text-sm leading-6">{paid.refund}</p>}
    </>
  );
}

/** Event passes, each with its event. Refunds are in "Cancel or get a refund". */
function Passes({ passes }: { passes: PassRow[] }) {
  return (
    <>
      <h3 className="mt-6 text-base leading-6 font-semibold">{passes.length === 1 ? "Event pass" : "Event passes"}</h3>
      <ul className="mt-2 divide-y divide-border border-y border-border text-sm leading-6">
        {passes.map((p) => (
          <li key={p.id} className="py-2">
            <p className="font-medium">{p.name}</p>
            <p className="[overflow-wrap:anywhere]">{p.text}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
