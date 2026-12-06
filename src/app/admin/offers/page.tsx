import type { Metadata } from "next";
import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/admin";
import { centralToday, dayRangeWords, dayWords, momentOf } from "@/lib/campaign";
import { loadCampaigns } from "@/lib/campaign-server";
import { missing } from "@/lib/schema-check";
import { createAdminClient } from "@/lib/supabase/server";
import { EmptyRow, PageHeader, Table, Tag, Td, Th, Tr } from "../kit";

export const metadata: Metadata = { title: "Sign-up offers" };

const STATUS = { before: "Offer open", during: "Offer open", between: "Offer open", after: "Ended" } as const;

/** Sign-up offers (People and accounts): one row per campaign, each with its page, dates, and requests. */
export default async function OffersPage() {
  await requirePlatformAdmin();
  const campaigns = await loadCampaigns();
  if (!campaigns) missing();
  const admin = createAdminClient();
  const today = centralToday();
  const counts = await Promise.all(
    campaigns.map(async (c) => {
      const [{ count: all }, { count: waiting }] = await Promise.all([
        admin.from("pilot_requests").select("id", { count: "exact", head: true }).eq("campaign", c.key),
        admin.from("pilot_requests").select("id", { count: "exact", head: true }).eq("campaign", c.key).eq("status", "new"),
      ]);
      return { all: all ?? 0, waiting: waiting ?? 0 };
    }),
  );
  return (
    <div>
      <PageHeader title="Sign-up offers" sub="A page with an offer, its dates, and the requests that came from it. We add each new offer for you. After that, you change everything here." />
      <Table stack>
        <thead>
          <tr>
            <Th>Offer</Th>
            <Th>Page</Th>
            <Th>Requests count through</Th>
            <Th>Free through</Th>
            <Th>Convention</Th>
            <Th>Requests</Th>
          </tr>
        </thead>
        <tbody>
          {campaigns.map((c, i) => {
            const m = momentOf(c, today);
            return (
              <Tr key={c.key}>
                <Td>
                  <Link href={`/admin/offers/${c.key}`} className="font-semibold text-brand hover:underline dark:text-foreground">
                    {c.short_name}
                  </Link>{" "}
                  <Tag tone={m === "after" ? "neutral" : "success"}>{STATUS[m]}</Tag>
                </Td>
                <Td label="Page">/{c.page_path}</Td>
                <Td label="Requests count through">{dayWords(c.offer_ends_on)}, 11:59 PM Central</Td>
                <Td label="Free through">{dayWords(c.free_through)}</Td>
                <Td label="Convention">{dayRangeWords(c.convention_starts_on, c.convention_ends_on)}</Td>
                <Td label="Requests">
                  {counts[i].all} · {counts[i].waiting} waiting
                </Td>
              </Tr>
            );
          })}
          {campaigns.length === 0 && <EmptyRow cols={6}>No sign-up offers yet</EmptyRow>}
        </tbody>
      </Table>
    </div>
  );
}
