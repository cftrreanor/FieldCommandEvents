import "server-only";
import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { freeStatusLong } from "@/lib/admin";
import { brand } from "@/lib/brand";
import { LINK } from "@/lib/button-classes";
import { dayWords, monthWords, yearWords } from "@/lib/campaign";
import { accountCampaign, freeContents } from "@/lib/campaign-server";
import type { Organization } from "@/lib/data";
import { loadTiers } from "@/lib/package-names";
import { endedPackageSentence, freeLines, holdingEvent, includedLines, loadAccountHost, oneAtATimeLine, typeWords, usageLines, type AccountPlan } from "@/lib/plan";
import { packageLine } from "@/lib/sign-up";
import type { createClient } from "@/lib/supabase/server";
import { CALM_NOTE } from "@/lib/team-words";
import { formatDate } from "@/lib/time";
import { ChoosePackage, type PackageOption } from "./choose-package";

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
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  org: Organization;
  plan: AccountPlan;
  userId: string;
  openPicker: boolean;
}) {
  const ended = plan.active !== plan.package;
  const onFree = ended || plan.package === "free";
  const free = freeStatusLong(org);
  const pilotDay = !onFree && plan.package !== "free_teacher" && free && !free.ended ? org.free_until : null;
  const [{ data: raw, error }, tiers, freeData, campaign, host] = await Promise.all([
    supabase.rpc("my_package_choices", { p_org: org.id }),
    loadTiers(),
    onFree || pilotDay ? freeContents() : null,
    ended ? accountCampaign(supabase, org.id) : null,
    loadAccountHost(supabase, org.id, userId),
  ]);
  if (error && error.code !== "PGRST202" && error.code !== "42883") console.error("my_package_choices failed", { code: error.code, message: error.message });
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
  const canChoose = options.length > 0 && !(choices!.mode === "switch" && options.every((o) => o.current));
  const word = org.subscription_status === "trialing" ? "trial" : "pilot";
  return (
    <Card id="plan">
      <h2 className="text-lg leading-tight font-semibold">Your package: {shown.package_name}</h2>
      {pilotDay && (
        <>
          <div className="mt-2">
            <Badge tone="info">
              {word === "trial" ? "Trial" : "Pilot"} through {dayWords(pilotDay)}
            </Badge>
          </div>
          <p className="mt-2 text-sm">
            You can use everything in it now.
            {host.isMe && <> When you&apos;re ready to keep it, write to us at {mailto}, and a real person helps you set up payment.</>}
          </p>
        </>
      )}
      {onFree &&
        (using ? (
          <p className="mt-1 text-sm">
            {using.name} is using your one published {typeWords(full!).replace(/s$/, "")} until {formatDate(using.ends_on, { weekday: undefined, year: undefined, month: "long" })}. You can publish another after that
            {canChoose ? ", or choose a package to publish both." : "."}
          </p>
        ) : (
          <p className="mt-1 text-sm">
            {ended &&
              `${endedPackageSentence({ packageName: plan.package_name, status: org.subscription_status, freeEnded: Boolean(free?.ended), day: free?.day ?? null, campaign })}. You kept everything you made. `}
            {oneAtATimeLine(shown)}
          </p>
        ))}
      {canChoose && <ChoosePackage mode={choices!.mode} options={options} now={shown.package_name} filled={Boolean(using)} openAtFirst={openPicker} />}
      {pilotDay && (
        <p className="mt-3 text-sm text-muted">
          Your {word} runs through {dayWords(pilotDay)}. If you don&apos;t set up payment by then, your account moves to the {freeData?.name ?? "free"} package, and you keep everything you&apos;ve made.
        </p>
      )}
      <h3 className="mt-4 text-sm font-semibold">What&apos;s included</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">
        {(onFree ? freeLines(shown) : includedLines(shown)).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <h3 className="mt-4 text-sm font-semibold">What you&apos;re using</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">
        {usageLines(shown).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {shown.max_team !== null && shown.team > shown.max_team && (
        // Set apart, said once: what over the limit means, and where to act on it (light check K3, 2026-12-06).
        <p className={`mt-4 ${CALM_NOTE}`}>
          Nobody new can be added until your team is within {shown.max_team} {shown.max_team === 1 ? "license" : "licenses"}.{" "}
          <Link href="/dashboard/team" className={LINK}>
            See My team
          </Link>
        </p>
      )}
      {!canChoose && !(pilotDay && host.isMe) && (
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
  );
}
