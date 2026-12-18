import type { Metadata } from "next";
import Link from "next/link";
import { HeaderBar } from "@/components/logo";
import { YourInfo } from "@/components/your-info";
import { createAdminClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "How we handle your info",
  description: "Who sees what you give when you sign up or register for an event, what we email you, and when it's deleted.",
};

type Props = { searchParams: Promise<{ from?: string | string[] }> };

/** "How we handle your info" on its own (trust signals, 2026-12-17). From an event's page: "Back to" that event. */
export default async function YourInfoPage({ searchParams }: Props) {
  const { from } = await searchParams;
  const slug = typeof from === "string" && /^[a-z0-9-]{1,100}$/.test(from) ? from : null;
  const event = slug
    ? (await createAdminClient().from("events").select("name, slug, status").eq("slug", slug).maybeSingle()).data
    : null;
  const back = event && event.status === "published" ? event : null;
  return (
    <>
      <HeaderBar maxWidth="max-w-2xl" href={back ? `/e/${back.slug}` : "/"} />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-10">
        <h1 className="text-4xl font-medium leading-tight tracking-tight text-balance">How we handle your info</h1>
        <div className="mt-3">
          <YourInfo />
        </div>
        {back && (
          <p className="mt-8">
            <Link href={`/e/${back.slug}`} className="font-medium text-brand underline underline-offset-4">
              Back to {back.name}
            </Link>
          </p>
        )}
      </main>
    </>
  );
}
