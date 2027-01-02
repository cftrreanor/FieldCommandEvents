import { canceledEvent } from "@/lib/canceled-event";
import { getEventAccess } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { CanceledNote } from "./canceled-note";
import { OrderReturn } from "@/components/order-return";
import { DayBar } from "@/components/event-day-nav";
import { SetupStrip } from "@/components/setup-guide";
import { loadDayActions } from "@/lib/event-day-actions";
import { loadSetupFacts } from "@/lib/setup-facts";
import { setupChecklist } from "@/lib/setup-checklist";
import { setupStepFacts, stepsKindFor } from "@/lib/setup-step-facts";
import { SetupSteps } from "@/components/volunteer-steps";
import { STEP_PATHS } from "@/lib/setup-steps";
import { loadCopySteps, loadNewDatePlaces } from "@/lib/duplicate-event";
import { NewDatePlaces, NewDateScroll } from "@/components/new-date-note";
import { Suspense } from "react";
import { hasConferences } from "@/lib/event-types";
import { setupWords } from "@/lib/kind-words";

/**
 * Every page of an event. On the day itself, the team's jobs of the day are a
 * tap away on every page; other days, hosts see where setup stands and the
 * next step (the strip hides itself where it isn't wanted).
 */
export default async function EventLayout({ children, params }: LayoutProps<"/dashboard/events/[eventId]">) {
  const { eventId } = await params;
  // Canceled for good: no setup, no day, no tab bar. Every page says so to its team (the page itself turns others away).
  const canceled = /^[0-9a-f-]{36}$/i.test(eventId) ? await canceledEvent("id", eventId) : null;
  if (canceled) {
    const team = (await getEventAccess(eventId)).isHost || (await (await createClient()).rpc("is_event_staff", { ev: eventId })).data === true;
    return (
      <>
        {team && <CanceledNote eventId={eventId} name={canceled.name} />}
        {children}
      </>
    );
  }
  const day = await loadDayActions(eventId);
  const facts = day ? null : await loadSetupFacts(eventId);
  // A volunteer event or band contest being set up: Details, its middle step (Jobs and shifts, or
  // Registration), and Publish as three steps along the top of those pages.
  const kind = stepsKindFor(facts);
  const steps = facts && kind ? setupStepFacts(kind, facts) : null;
  // A duplicated draft: its copied steps say "Copied: check it" until opened, and "Add the new date" while one holds "[new date]".
  // Conferences, meetings, and visitor events can't be duplicated.
  const copies = kind !== "meeting" && kind !== "visitor";
  if (steps && kind && copies) Object.assign(steps, await loadCopySteps(eventId));
  // Its "[new date]" places, for every field's note and box (a box for each one is always in sight).
  const places = facts && !facts.published && copies ? await loadNewDatePlaces(eventId) : [];
  return (
    <>
      {day && <DayBar day={day} />}
      {/* Conferences and meetings: their own step bar, step 1 named as its page title (spec 2026-12-10-setup-shared-fixes). */}
      {steps && kind && (
        <SetupSteps eventId={eventId} kind={kind} facts={steps} conference={hasConferences(facts?.eventType)} detailsLabel={setupWords(facts?.eventType).detailsTitle} />
      )}
      {/* A meetings draft's Meeting setup page only redirects to a step: no setup bar there either, or it flashes on the way. */}
      {/* Festivals: the step bar while setting up, the event page's next step once live; no setup strip (owner, 2026-11-11). */}
      {facts && facts.eventType !== "group_event" && <SetupStrip eventId={eventId} initial={setupChecklist(facts)} skip={kind ? [...STEP_PATHS[kind], ...(kind === "meeting" ? ["/conferences"] : kind === "visitor" ? ["/parents/import", "/parents/families"] : [])] : undefined} />}
      {/* Back from paying for a pass (08c). */}
      <Suspense fallback={null}>
        <OrderReturn on="event" />
      </Suspense>
      <NewDatePlaces spots={places}>{children}</NewDatePlaces>
      {/* A copy's "[new date]" links (#new-date): open the field and put the cursor on the marker. */}
      <Suspense fallback={null}>
        <NewDateScroll />
      </Suspense>
      {/* Room for the tab bar along the bottom of a phone. */}
      {day && <div aria-hidden data-day-spacer className="h-16 lg:hidden print:hidden" />}
    </>
  );
}
