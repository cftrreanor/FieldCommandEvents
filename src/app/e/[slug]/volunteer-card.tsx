import Link from "next/link";
import { RefreshAt } from "@/components/auto-refresh";
import { Card } from "@/components/ui";
import { LineIcon } from "@/components/line-icon";

// A volunteer event's card on its public page (spec docs/design-specs/2026-12-09-volunteer-signup.md, screens 10-15):
// one card for where sign-up stands, with one filled button at most (L13) and 44 px links (L12).

const FILLED =
  "inline-flex min-h-11 w-full items-center justify-center rounded-md bg-brand px-4 text-base font-semibold text-brand-foreground hover:bg-brand-hover";
const OUTLINE =
  "inline-flex min-h-11 w-full items-center justify-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";
const LINK = "inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground";
// A link inside a sentence: inline, so it never stretches its line; py-3 still gives it a 44 px tap area.
const INLINE_LINK = "py-3 font-semibold text-brand underline underline-offset-4 dark:text-foreground";

export type VolunteerCardState =
  /** Sign-up is open. `counts`: "32 open spots · 6 items still needed" (New, owner VS3, issue 426). */
  | { kind: "open"; counts: string | null }
  /** Every part in use is closed on its own. */
  | { kind: "closed" }
  /** Switched on, waiting for its day. */
  | { kind: "later"; when: string; refreshAt: string }
  /** This device or account already signed up. `more`: sign-up is open, so "Sign up for more". */
  | { kind: "mine"; more: boolean }
  /** The organizer switched sign-up off (New, owner VS3, issue 427). `contact`: who to ask, when the event has one. */
  | { kind: "off"; contact: string | null };

export function VolunteerCard({
  slug,
  state,
  itemsOnly,
  hasItems,
  seeWhat,
  today,
}: {
  slug: string;
  state: VolunteerCardState;
  /** An items-only event never says "shifts" (L10). */
  itemsOnly: boolean;
  /** The event uses items to bring as well as shifts. */
  hasItems: boolean;
  /** "See the shifts and items", named for the parts the event uses. */
  seeWhat: string;
  /** The event's day: "See your shift" in place of "Go to My volunteering". */
  today: boolean;
}) {
  const sheet = `/e/${slug}/volunteer`;
  const already = (
    <p className="mt-3 text-center text-sm">
      Already signed up?{" "}
      <Link href="/my" className={INLINE_LINK}>
        {today ? "See your shift" : "Go to My volunteering"}
      </Link>
    </p>
  );
  return (
    <section aria-labelledby="volunteer-card" className="mt-6">
      {state.kind === "open" ? (
        <Card className="border-2 border-brand">
          <h2 id="volunteer-card" className="text-lg leading-tight font-semibold">
            Volunteers needed
          </h2>
          {state.counts && <p className="mt-1 font-semibold tabular-nums">{state.counts}</p>}
          <p className="mt-1 text-sm text-muted">
            {itemsOnly ? "Pick something to bring" : hasItems ? "Pick a shift or something to bring" : "Pick a shift that works for you"}. It takes about a
            minute.
          </p>
          <Link href={sheet} className={`${FILLED} mt-4`}>
            {itemsOnly ? "Sign up to bring an item" : "Sign up to volunteer"}
          </Link>
          {already}
        </Card>
      ) : state.kind === "later" ? (
        <Card className="border-2 border-brand">
          <h2 id="volunteer-card" className="flex items-start gap-2 text-lg leading-tight font-semibold">
            <LineIcon name="calendar" className="mt-0.5 size-5 shrink-0" />
            <span>
              {itemsOnly ? "Sign-up" : "Volunteer sign-up"} opens {state.when}
            </span>
          </h2>
          <p className="mt-1 text-sm text-muted">{seeWhat} now, and come back then to sign up.</p>
          <Link href={sheet} className={`${OUTLINE} mt-4`}>
            {seeWhat}
          </Link>
          <p className="-mb-3 text-center">
            {/* A calendar file for the opening day, linking back to the sign-up page (nothing is emailed). */}
            <a href={`${sheet}/opens`} className={LINK}>
              Add a reminder to my calendar
            </a>
          </p>
          <RefreshAt at={state.refreshAt} />
        </Card>
      ) : state.kind === "closed" ? (
        <Card>
          <h2 id="volunteer-card" className="text-lg leading-tight font-semibold">
            {itemsOnly ? "Item sign-up is closed" : "Volunteer sign-up is closed"}
          </h2>
          <Link href={sheet} className={`${OUTLINE} mt-4`}>
            {seeWhat}
          </Link>
          {already}
        </Card>
      ) : state.kind === "mine" ? (
        <Card className="border-2 border-brand">
          <h2 id="volunteer-card" className="text-lg leading-tight font-semibold">
            {itemsOnly ? "Your sign-up" : "Your volunteer shifts"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {itemsOnly ? "See what you're bringing." : state.more ? "See your shifts, or sign up for more." : "See your shifts and who to report to."}
          </p>
          <Link href="/my" className={`${FILLED} mt-4`}>
            Go to My volunteering
          </Link>
          {state.more && (
            <p className="-mb-3 text-center">
              <Link href={sheet} className={LINK}>
                Sign up for more
              </Link>
            </p>
          )}
        </Card>
      ) : (
        // Switched off: quiet, no link, and who to ask when the event has a contact, as the sheet's closed note does.
        <Card>
          <h2 id="volunteer-card" className="font-semibold">
            {itemsOnly ? "Sign-up isn't open" : "Volunteer sign-up isn't open"}
          </h2>
          {state.contact && (
            <p className="mt-1 text-sm text-muted">
              Questions? Email the organizer at{" "}
              <a href={`mailto:${state.contact}`} className={`${INLINE_LINK} [overflow-wrap:anywhere]`}>
                {state.contact}
              </a>
            </p>
          )}
        </Card>
      )}
    </section>
  );
}

/** "32 open spots · 6 items still needed": the sheet's own counts, only for the parts someone can still take. */
export function openCountsLine(openSpots: number | null, itemsNeeded: number | null) {
  const parts = [
    openSpots ? `${openSpots} open ${openSpots === 1 ? "spot" : "spots"}` : null,
    itemsNeeded ? `${itemsNeeded} ${itemsNeeded === 1 ? "item" : "items"} still needed` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}
