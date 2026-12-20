import type { Metadata } from "next";
import Link from "next/link";
import { HeaderBar } from "@/components/logo";
import { EventInfoView, FullInfo } from "@/components/your-info";
import { loadEventInfo } from "@/lib/your-info";
import { isInfoRole } from "@/lib/your-info-words";

export const metadata: Metadata = {
  title: "How we handle your info",
  description: "Who sees what you give when you sign up or register for an event, what we email you, and when it's deleted.",
};

type Props = { searchParams: Promise<{ from?: string | string[]; as?: string | string[] }> };

/**
 * "How we handle your info" (design review 2026-12-18-your-info-by-event). From an event's page or email
 * (`?from=slug&as=role`): that person's answers for that event, and "Back to" it. Otherwise, or for a draft: every
 * task's answers.
 */
export default async function YourInfoPage({ searchParams }: Props) {
  const { from, as } = await searchParams;
  const info = typeof from === "string" ? await loadEventInfo(from, isInfoRole(as) ? as : null) : null;
  return (
    <>
      <HeaderBar maxWidth="max-w-2xl" href={info ? `/e/${info.slug}` : "/"} />
      <main id="top" className="mx-auto w-full max-w-2xl flex-1 px-4 pt-4 pb-8 sm:py-10">
        {info ? (
          <>
            <EventInfoView info={info} />
            <p className="mt-2">
              <Link href={`/e/${info.slug}`} className="inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4">
                Back to {info.event}
              </Link>
            </p>
          </>
        ) : (
          <FullInfo />
        )}
      </main>
    </>
  );
}
