import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { ADMIN_LOG_COLUMNS, describeAdminLog, requirePlatformAdmin, type AdminLogRow } from "@/lib/admin";
import { ADMIN_TZ, ago, stamp } from "@/lib/admin-crm";
import {
  boothShows,
  centralToday,
  dayRangeWords,
  dayWords,
  momentOf,
  offerOpen,
  shortDayWords,
} from "@/lib/campaign";
import { loadCampaigns } from "@/lib/campaign-server";
import { getOrigin } from "@/lib/data";
import { SITE_URL } from "@/lib/site-url";
import { isOfferedPackage, loadTiers, tierNames } from "@/lib/package-names";
import { missing } from "@/lib/schema-check";
import { pricingPageLive } from "@/lib/site-pricing";
import { BOOTH_SOURCE } from "@/lib/site-metrics";
import { createAdminClient } from "@/lib/supabase/server";
import { Facts, PageHeader, Panel, secondarySmall, Tag } from "../../kit";
import { saveCampaign } from "../actions";
import { CampaignPdf, CampaignSettingsForm, QrBlock } from "./settings-form";

export const metadata: Metadata = { title: "Sign-up offer" };

/** What the page shows on a day, in words (L19: every date-based state shows here too). */
function pageShows(
  c: { offer_ends_on: string; convention_starts_on: string; convention_ends_on: string; booth: string | null; call_link: string | null; pdf_path: string | null; short_name: string },
  today: string,
  pricingLive: boolean,
  packages: number,
): [string, string][] {
  const open = offerOpen(c, today);
  return [
    ["Offer and its button", open ? `Shown through ${shortDayWords(c.offer_ends_on)}` : "Gone (ended). “Request an account” instead"],
    [`“See us at ${c.short_name}”`, boothShows(c, today) ? `Shown through ${shortDayWords(c.convention_ends_on)}` : c.booth ? "Gone (the convention is over)" : "Gone (no booth number)"],
    ["Booth line", c.booth ? (boothShows(c, today) ? `Shown through ${shortDayWords(c.convention_ends_on)}` : "Gone (the convention is over)") : "Gone (no booth number)"],
    ["Packages", packages ? `${packages} shown` : "Gone (none in the offer on the website)"],
    ["Book a 30-minute call", c.call_link ? "Shown" : "Gone (no link)"],
    ["Booster club overview", c.pdf_path ? "Shown" : "Gone (no file)"],
    ["Links to /pricing", pricingLive ? "Shown" : "Hidden (/pricing is off)"],
    ["Search engines", open ? "Kept out while the offer runs" : "Allowed"],
  ];
}

/** One sign-up offer: what the page shows today, its previews, the booth's QR code, its counts, and its settings. */
export default async function OfferPage({ params }: PageProps<"/admin/offers/[key]">) {
  await requirePlatformAdmin();
  const { key } = await params;
  const campaigns = await loadCampaigns();
  if (!campaigns) missing();
  const c = campaigns.find((x) => x.key === key);
  if (!c) missing();
  const admin = createAdminClient();
  const today = centralToday();
  const path = `/${c.page_path}`;
  const [tiers, names, live, origin] = await Promise.all([loadTiers(), tierNames(), pricingPageLive(), getOrigin()]);
  // Added by 20270320000000_stripe_orders.sql: until it runs, the setting doesn't show.
  const { data: setup, error: setupError } = await admin.from("campaigns").select("ask_payment_setup").eq("key", c.key).maybeSingle();
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const base = () => admin.from("pilot_requests").select("id", { count: "exact", head: true }).eq("campaign", c.key);
  const [requests, inTime, waiting, invited, setUp, { data: oldest }, { data: visits }, { data: logData }] = await Promise.all([
    count(base()),
    count(base().eq("in_time", true)),
    count(base().eq("status", "new")),
    count(base().eq("status", "invited")),
    count(base().in("status", ["set_up", "active"])),
    admin.from("pilot_requests").select("created_at").eq("campaign", c.key).eq("status", "new").order("created_at").limit(1).maybeSingle(),
    admin.from("site_metrics").select("source, count").eq("path", path).eq("event", "view"),
    admin
      .from("admin_log")
      .select(ADMIN_LOG_COLUMNS)
      .like("action", "campaign_%")
      .eq("details->>key", c.key)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  const views = (visits ?? []) as { source: string; count: number }[];
  const pageVisits = views.reduce((n, v) => n + v.count, 0);
  const boothScans = views.filter((v) => v.source === BOOTH_SOURCE).reduce((n, v) => n + v.count, 0);
  const log = (logData ?? []) as unknown as AdminLogRow[];

  const shownInOffer = tiers.filter((t) => c.packages.includes(t.code) && isOfferedPackage(t) && t.event_types.length > 0);
  const choices = tiers
    .filter((t) => (isOfferedPackage(t) && t.event_types.length > 0) || c.packages.includes(t.code))
    .filter((t) => t.kind === "package" && t.code !== "free" && t.code !== "free_teacher")
    .map((t) => ({ code: t.code, name: t.name, shown: isOfferedPackage(t) }));
  // Always the live site's address, so a QR code printed from a test copy still works at the booth (consultant C7).
  const boothUrl = `${SITE_URL}${path}?source=booth`;
  const liveSite = process.env.VERCEL_ENV === "production" || origin === SITE_URL;
  const qr = await QRCode.toDataURL(boothUrl, { margin: 2, width: 1024 }).catch(() => null);
  const open = offerOpen(c, today);
  const m = momentOf(c, today);
  const pdfDetail = c.pdf_path
    ? [
        "PDF",
        c.pdf_pages ? `${c.pdf_pages} page${c.pdf_pages === 1 ? "" : "s"}` : null,
        c.pdf_bytes ? `${Math.max(1, Math.round(c.pdf_bytes / 1000))} KB` : null,
        c.pdf_uploaded_at ? `uploaded ${stamp(c.pdf_uploaded_at)}` : null,
      ]
        .filter(Boolean)
        .join(", ")
    : "";

  return (
    <div>
      <p className="mb-2 text-sm">
        <Link href="/admin/offers" className="text-muted hover:text-foreground">
          ← Sign-up offers
        </Link>
      </p>
      <PageHeader
        title={c.short_name}
        sub={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Tag tone={open ? "success" : "neutral"}>{open ? "Offer open" : "Ended"}</Tag>
            <span>
              The {path} page · requests are labeled “{c.short_name}”
            </span>
          </span>
        }
        actions={
          <a href={path} target="_blank" rel="noreferrer" className={secondarySmall}>
            Open {path}
          </a>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <Panel title="What the page shows today">
            <p className="mb-3 text-sm">
              {open
                ? `Offer open: requests from ${path} count through ${dayWords(c.offer_ends_on)} at 11:59 PM Central. Today is ${dayWords(today)}.`
                : `Offer ended ${dayWords(c.offer_ends_on)}. The page shows the ended line and “Request an account”.`}
              {m === "between" && " The convention is over, so the booth line is gone."}
            </p>
            <ul className="divide-y divide-border text-sm">
              {pageShows(c, today, live, shownInOffer.length).map(([k, v]) => (
                <li key={k} className="flex flex-wrap justify-between gap-x-3 py-1.5">
                  <span className="text-muted">{k}</span>
                  <span className="text-right font-semibold">{v}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">Preview the page as of:</span>
              {(
                [
                  ["before", "Before the convention"],
                  ["during", "During the convention"],
                  ["after", "After the offer ends"],
                ] as const
              ).map(([moment, label]) => (
                <a key={moment} href={`${path}/preview?moment=${moment}`} target="_blank" rel="noreferrer" className={secondarySmall}>
                  {label}
                </a>
              ))}
            </p>
            <p className="mt-1 text-xs text-muted">Previews use the saved settings.</p>
          </Panel>

          <Panel title="Settings">
            <CampaignSettingsForm
              action={saveCampaign.bind(null, c.key, c.page_path)}
              freeThroughNow={c.free_through}
              values={{
                shortName: c.short_name,
                offerEndsOn: c.offer_ends_on,
                freeThrough: c.free_through,
                conventionStartsOn: c.convention_starts_on,
                conventionEndsOn: c.convention_ends_on,
                city: c.city,
                booth: c.booth ?? "",
                callLink: c.call_link ?? "",
                packages: c.packages,
                paymentSetup: setupError ? null : setup?.ask_payment_setup === true,
              }}
              choices={choices}
            />
          </Panel>

          <Panel title="Booster club overview">
            <CampaignPdf campaignKey={c.key} path={c.page_path} current={c.pdf_path ? { name: c.pdf_file_name ?? "overview.pdf", detail: pdfDetail } : null} />
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Requests">
            <Facts
              items={[
                ["Page visits", pageVisits.toLocaleString("en-US")],
                ["Booth scans", boothScans.toLocaleString("en-US")],
                ["Requests", `${requests} (${inTime} in time)`],
                ["Waiting for a reply", oldest ? `${waiting}, oldest ${ago(oldest.created_at as string)}` : String(waiting)],
                ["Invited", String(invited)],
                ["Set up", String(setUp)],
              ]}
            />
            <p className="mt-2 text-sm">
              {/* A standard brand link: it's an action, not a record's name (UI U7). */}
              <Link
                href={`/admin/pipeline?campaign=${encodeURIComponent(c.key)}`}
                className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4 dark:text-foreground"
              >
                See them in the pipeline
              </Link>
            </p>
            <p className="mt-1 text-xs text-muted">
              Convention {dayRangeWords(c.convention_starts_on, c.convention_ends_on)}, {c.city}. Visits are counted for people who aren&apos;t signed in.
            </p>
          </Panel>
          <Panel title="Booth QR code">
            <QrBlock url={boothUrl} qr={liveSite ? qr : null} fileName={`${c.page_path}-booth-qr.png`} testCopy={!liveSite} />
          </Panel>
          <Panel title="Change log">
            {log.length ? (
              <ul className="space-y-2 text-sm">
                {log.map((r) => (
                  <li key={r.id}>
                    <span className="text-muted">
                      {new Date(r.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: ADMIN_TZ })} ·{" "}
                      {r.admin?.full_name || r.admin?.email || "Someone"}
                    </span>
                    <br />
                    {describeAdminLog(r, names)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No changes yet</p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
