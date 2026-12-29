import { signupPreview } from "@/lib/signup-preview";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EventHeaderBar } from "@/components/event-brand";
import { loadOrganizerName } from "@/lib/event-brand";
import { Card } from "@/components/ui";
import { hasParents } from "@/lib/event-types";
import { GRADES } from "@/lib/grades";
import { closesAtLabel, parentRegistrationClosed } from "@/lib/parents";
import { missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";
import { formatDateRange, formatTimeRange } from "@/lib/time";
import { registerParents } from "./actions";
import { ParentsForm } from "./parents-form";
import { EventWhen, IdNote } from "./parts";

type Params = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function loadEvent(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("events")
    .select("id, name, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_name, venue_address, public_notes, parent_registration_open, parent_registration_closes_at, parent_walk_ins_allowed")
    .eq("slug", slug)
    .maybeSingle();
  return data;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const event = await loadEvent(slug);
  return { title: event ? `Register: ${event.name}` : "Parent registration", ...(await signupPreview(slug)) };
}

/** Parents register before a school visitor event. */
export default async function ParentRegistrationPage({ params, searchParams }: Params) {
  const { slug } = await params;
  const { canceled } = await searchParams;
  const event = await loadEvent(slug);
  if (!event) missing();
  if (!hasParents(event.event_type)) redirect(`/e/${slug}`);

  const closed = parentRegistrationClosed(event);
  const organizer = await loadOrganizerName(slug);
  const trust = { organizer: organizer ?? event.name, startsOn: event.starts_on, endsOn: event.ends_on, slug };
  const visit = {
    name: event.name,
    when: `${formatDateRange(event.starts_on, event.ends_on)} · ${formatTimeRange(event.window_start, event.window_end, event.timezone)}`,
    place: [event.venue_name, event.venue_address].filter(Boolean).join(" · "),
  };

  return (
    <>
      <EventHeaderBar slug={slug} />
      {/* Once they've registered, the confirmation names the event, so the page's own header steps aside. */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-4 sm:py-8 [&:has([data-registered])_[data-page-top]]:hidden">
        <div data-page-top>
          <header>
            <p className="text-sm font-medium text-muted">Parent registration</p>
            <h1 className="mt-1 text-3xl font-medium leading-tight tracking-tight">{event.name}</h1>
            <EventWhen event={visit} className="mt-2" />
            {organizer && <p className="mt-2 text-base font-medium">{organizer}</p>}
            {event.public_notes && <p className="mt-3 leading-7">{event.public_notes}</p>}
          </header>
          {canceled === "1" && (
            <Card className="mt-4 bg-brand-soft" role="status">
              <p className="font-medium">Your registration was canceled.</p>
            </Card>
          )}
          {!closed && event.parent_registration_closes_at && (
            <p className="mt-6 mb-3 font-medium">Register by {closesAtLabel(event.parent_registration_closes_at, event.timezone)}</p>
          )}
          {(closed || !event.parent_registration_closes_at) && <div className="h-6" />}
        </div>

        {!closed ? (
          <ParentsForm action={registerParents.bind(null, event.id)} grades={GRADES} trust={trust} event={visit} />
        ) : (closed === "closed" || closed === "deadline") && event.parent_walk_ins_allowed ? (
          <Card className="space-y-3">
            <h2 className="text-lg font-semibold leading-tight">Registration is closed, but you can still attend</h2>
            <p>Go to the front office during the event with your photo ID.</p>
            <IdNote />
          </Card>
        ) : (
          <Card>
            <p className="font-medium">
              {closed === "draft" ? "Preview: this page isn't public yet." : closed === "over" ? "This event is over." : "Registration is closed."}
            </p>
            {(closed === "closed" || closed === "deadline") && (
              <p className="mt-1 text-sm text-muted">Please contact the school if you still need to attend.</p>
            )}
          </Card>
        )}
      </main>
    </>
  );
}
