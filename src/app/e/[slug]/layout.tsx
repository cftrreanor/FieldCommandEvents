import { DemoBar } from "@/components/demo-bar";
import { CanceledCard } from "@/components/canceled-card";
import { EventHeaderBar } from "@/components/event-brand";
import { PublicFooter } from "@/components/public-footer";
import { brandThemeCss } from "@/lib/brand-color";
import { canceledEvent } from "@/lib/canceled-event";
import { loadEventBrand } from "@/lib/event-brand";

export default async function EventPublicLayout({ children, params }: LayoutProps<"/e/[slug]">) {
  // The account's color re-colors buttons, links, and the event band.
  const { slug } = await params;
  const [{ color }, canceled] = await Promise.all([loadEventBrand(slug), canceledEvent("slug", slug)]);
  // Canceled for good: the same answer on every page of it, its private links included (a registration, a booking).
  const shown = canceled ? (
    <>
      <EventHeaderBar slug={slug} />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-4 sm:py-8">
        <CanceledCard event={canceled} />
      </main>
    </>
  ) : (
    children
  );
  return (
    <>
      <DemoBar />
      {color ? (
        <div className="event-brand contents">
          <style>{brandThemeCss(".event-brand", color)}</style>
          {shown}
        </div>
      ) : (
        shown
      )}
      {/* One footer line for every kind (built-page review, 2026-11-21). */}
      <PublicFooter slug={slug} />
    </>
  );
}
