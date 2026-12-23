import { loadOrganizerName } from "@/lib/event-brand";
import type { Metadata } from "next";
import Link from "next/link";
import { EventHeaderBar } from "@/components/event-brand";
import { Card } from "@/components/ui";
import { GRADES } from "@/lib/grades";
import { createAdminClient } from "@/lib/supabase/server";
import { googleCalendarUrl } from "@/lib/ics";
import { ADULTS, otherAdultNames, sortedAdults, parentLink, parentRegistrationClosed, toIcsEvent, type Child } from "@/lib/parents";
import { formatDateRange, formatTimeRange } from "@/lib/time";
import { getOrigin } from "@/lib/data";
import { formatPhone } from "@/lib/phone";
import { YourRegistration } from "./your-registration";

export const metadata: Metadata = { title: "Your registration" };

/** The link in a parent's confirmation email: see the registration, change it, or cancel it. */
export default async function ParentRegistrationLinkPage({ params }: PageProps<"/e/[slug]/parents/r/[token]">) {
  const { slug, token } = await params;
  const valid = /^[0-9a-f-]{36}$/i.test(token);
  const admin = createAdminClient();
  const { data: reg } = valid
    ? await admin
        .from("parent_registrations")
        .select(`id, event_id, parent_name, email, phone, children, calendar_sequence, ${ADULTS}`)
        .eq("access_token", token)
        .maybeSingle()
    : { data: null };
  const { data: event } = reg
    ? await admin
        .from("events")
        .select("slug, name, status, starts_on, ends_on, window_start, window_end, timezone, venue_name, venue_address, parent_registration_open, parent_registration_closes_at")
        .eq("id", reg.event_id)
        .maybeSingle()
    : { data: null };
  const organizer = event ? await loadOrganizerName(slug) : null;
  const children = (reg?.children ?? []) as Child[];
  const others = otherAdultNames(reg?.adults);
  const adults = sortedAdults(reg?.adults);
  const registering = adults.find((a) => a.position === 0);
  // Anyone on the registration checked in at the door.
  const checkedIn = adults.some((a) => a.checked_in_at);
  const calendar =
    reg && event
      ? googleCalendarUrl(
          toIcsEvent({ ...reg, children, other_adults: others }, event, parentLink(await getOrigin(), slug, token)),
        )
      : null;

  return (
    <>
      <EventHeaderBar slug={slug} maxWidth="max-w-md" />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-4 sm:py-8">
        {!reg || !event || event.slug !== slug ? (
          <Card>
            <h1 className="text-2xl font-medium">This link isn&apos;t valid</h1>
            <p className="mt-2 text-muted">The registration may have been canceled, or deleted after the event.</p>
            <Link
              href={`/e/${slug}/parents`}
              className="mt-4 inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline"
            >
              Go to parent registration
            </Link>
          </Card>
        ) : (
          <YourRegistration
            slug={slug}
            token={token}
            event={{
              name: event.name,
              when: `${formatDateRange(event.starts_on, event.ends_on)} · ${formatTimeRange(event.window_start, event.window_end, event.timezone)}`,
              place: [event.venue_name, event.venue_address].filter(Boolean).join(" · "),
            }}
            trust={{ organizer: organizer ?? event.name, startsOn: event.starts_on, endsOn: event.ends_on, slug }}
            adults={[reg.parent_name, ...others]}
            checkedIn={checkedIn}
            canChange={!parentRegistrationClosed(event)}
            googleCalendar={calendar}
            grades={GRADES}
            values={{
              parentFirst: registering?.first_name ?? "",
              parentLast: registering?.last_name ?? "",
              email: reg.email,
              phone: reg.phone ? formatPhone(reg.phone) : "",
              // With their ids, so a renamed adult keeps their record.
              otherAdults: adults.filter((a) => a.position > 0).map((a) => ({ id: a.id, first_name: a.first_name, last_name: a.last_name })),
              children,
            }}
          />
        )}
      </main>
    </>
  );
}
