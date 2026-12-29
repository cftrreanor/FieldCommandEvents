import type { Metadata } from "next";
import { EventHeaderBar } from "@/components/event-brand";
import { InfoLink } from "@/components/info-link";
import { Card } from "@/components/ui";
import { hasRooms } from "@/lib/event-types";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { DIRECTOR_KEEP_YEARS, KEEP_DAYS, directorDeletedOn } from "@/lib/trust";
import { ChoiceButton } from "./choice-button";

export const metadata: Metadata = { title: "Your details", robots: { index: false, follow: false } };

type Choice = {
  band_name: string;
  school_name: string;
  event_name: string;
  event_slug: string;
  organizer: string;
  ends_on: string;
  forget_after_event: boolean;
  details_removed: boolean;
};

/**
 * "Delete my details after this contest" or "Keep my details", from a director's confirmation email (trust signals,
 * 2026-12-17): says what changes, with one button. Nothing changes from opening the link alone.
 */
export default async function DetailsChoicePage({ params }: PageProps<"/e/[slug]/details/[token]">) {
  const { slug, token } = await params;
  const valid = /^[0-9a-f-]{36}$/i.test(token);
  const { data } = valid ? await (await createClient()).rpc("band_details_choice", { p_token: token }) : { data: null };
  const c = ((data ?? []) as Choice[])[0];
  const found = c && c.event_slug === slug;
  // Festivals say "festival" where contests say "contest".
  const { data: ev } = found ? await createAdminClient().from("events").select("event_type").eq("slug", slug).maybeSingle() : { data: null };
  const word = hasRooms(ev?.event_type) ? "festival" : "contest";

  return (
    <>
      <EventHeaderBar slug={slug} maxWidth="max-w-md" />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-8 sm:py-12">
        {!found ? (
          <Card>
            <h1 className="text-2xl font-medium">This link isn&apos;t working</h1>
            <p className="mt-2">Open it from your confirmation email, or ask the organizer for help.</p>
          </Card>
        ) : c.details_removed ? (
          <Card>
            <h1 className="text-2xl font-medium">Your details are already deleted</h1>
            <p className="mt-2">
              {c.band_name}&apos;s contact details for {c.event_name} were deleted, so there&apos;s nothing to change.
            </p>
          </Card>
        ) : c.forget_after_event ? (
          <Card>
            <p className="text-sm text-muted">{c.event_name}</p>
            <h1 className="mt-1 text-2xl font-medium">Keep my details</h1>
            <p className="mt-3 leading-7">
              Right now, {c.band_name}&apos;s contact details are deleted on {directorDeletedOn(c.ends_on, true)},{" "}
              {KEEP_DAYS.directorForget} days after the {word}, and your account access to this registration ends then too.
            </p>
            <p className="mt-3 leading-7">
              If you keep them, they&apos;re kept for {DIRECTOR_KEEP_YEARS} years after the {word}, until{" "}
              {directorDeletedOn(c.ends_on, false)}, so {c.organizer} can invite you back, and you can still get back into this
              registration.
            </p>
            <ChoiceButton slug={slug} token={token} forget={false} label="Keep my details" />
            <p className="mt-6 text-sm text-muted">
              <InfoLink slug={slug} role="band" />
            </p>
          </Card>
        ) : (
          <Card>
            <p className="text-sm text-muted">{c.event_name}</p>
            <h1 className="mt-1 text-2xl font-medium">Delete my details after this {word}</h1>
            <p className="mt-3 leading-7">
              Right now, {c.band_name}&apos;s contact details are kept for {DIRECTOR_KEEP_YEARS} years after the {word}, until{" "}
              {directorDeletedOn(c.ends_on, false)}, so {c.organizer} can invite you back.
            </p>
            <p className="mt-3 leading-7">
              If you change it, they&apos;re deleted on {directorDeletedOn(c.ends_on, true)}, {KEEP_DAYS.directorForget} days after
              the {word}. Your account access to this registration ends then too, so you can&apos;t get back into it, and{" "}
              {c.organizer} can&apos;t invite you back.
            </p>
            <ChoiceButton slug={slug} token={token} forget label={`Delete my details after this ${word}`} />
            <p className="mt-6 text-sm text-muted">
              <InfoLink slug={slug} role="band" />
            </p>
          </Card>
        )}
      </main>
    </>
  );
}
