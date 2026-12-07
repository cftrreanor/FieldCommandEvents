import Link from "next/link";
import { brand } from "@/lib/brand";
import { loadCopyCoordinators, loadCopyPublishCheck, loadCopySteps } from "@/lib/duplicate-event";
import { loadSetupFacts } from "@/lib/setup-facts";
import type { createClient } from "@/lib/supabase/server";
import { listAnd, shortRange } from "@/lib/duplicate-words";
import { SETUP_STEPS } from "@/lib/setup-steps";
import { formatDate, formatTimeRange, utcToZonedDate, zoneName } from "@/lib/time";
import { loadVolunteerSetup, setupTotals } from "@/lib/volunteer-setup-data";
import { plural } from "@/lib/volunteer-setup";
import { signupLastDay, signupOpensLaterOn, signupWhen } from "@/lib/volunteer-signup";
import { volunteerLimit } from "../_components/volunteer-limit";
import { Info, PublishedCard } from "./volunteer-publish-parts";
import { VolunteerPublishForm } from "./volunteer-publish-form";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Event = {
  id: string;
  organization_id: string;
  slug: string;
  name: string;
  event_type: string;
  timezone: string;
  starts_on: string;
  ends_on: string;
  window_start: string | null;
  window_end: string | null;
  venue_name: string | null;
  venue_address: string | null;
  volunteer_signup_open: boolean;
  volunteer_signup_opens_on: string | null;
};

const FILLED = "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover";
const OUTLINE =
  "inline-flex min-h-11 items-center justify-center rounded-md border-[1.5px] border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";
const LINK = "font-medium text-brand underline underline-offset-4 dark:text-foreground";
const AMBER = "rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm leading-6";
const CALM = "rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm leading-6";

const sub = (e: Event) =>
  [
    e.starts_on === e.ends_on ? formatDate(e.starts_on) : `${formatDate(e.starts_on, { year: undefined })} – ${formatDate(e.ends_on)}`,
    e.window_start && e.window_end
      ? formatTimeRange(e.window_start, e.window_end, e.timezone, {
          zone: false,
        })
      : null,
    e.venue_name || e.venue_address,
  ]
    .filter(Boolean)
    .join(" · ");

/**
 * A volunteer draft's Publish step (step 5; spec screens 20–24 and 42–43): blocked, almost ready, ready, package
 * limit, and co-host states, each in the database's and the data's own words. The publish button is pinned in the bar.
 */
export async function VolunteerPublishStep({ supabase, event, viewerId }: { supabase: Supabase; event: Event; viewerId: string }) {
  const [facts, setup, copy, copySteps, limit] = await Promise.all([
    loadSetupFacts(event.id),
    loadVolunteerSetup(supabase, event.id),
    loadCopyPublishCheck(event.id),
    loadCopySteps(event.id),
    volunteerLimit(supabase, event.organization_id, viewerId, event.id),
  ]);
  const t = setupTotals(setup.jobs, setup.lists);
  const empty = setup.jobs.filter((j) => j.shifts === 0);
  const firstEmpty = empty[0];
  const missing = facts?.detailsMissing ?? null;
  const noShift = !setup.jobs.some((j) => j.shifts > 0);
  const newDates = Object.values(copySteps.newDates).reduce<number>((n, c) => n + (c ?? 0), 0);
  const newDateHref = Object.values(copySteps.newDateHrefs)[0];
  const blocked = Boolean(missing) || noShift || newDates > 0;
  const planBlock = facts?.planBlock ?? null;
  const limited = !blocked && Boolean(planBlock);
  const isCopy = Boolean(copy && !copy.first_published_at);
  const today = utcToZonedDate(new Date().toISOString(), event.timezone);
  const coords = setup.jobs.flatMap((j) => j.leads.filter((l) => l.state !== "held").map((l) => ({ name: l.name, job: j.name, state: l.state })));
  const people = (copy?.toOffer ?? []).map((p) => ({
    id: p.invitation_id,
    name: p.name,
    jobs: p.jobs,
  }));
  const base = `/dashboard/events/${event.id}`;
  // A copy not published yet: where it came from and how far it moved, then the copied steps not opened yet, by the
  // step bar's own rule (event_copy_steps), so the bar and this card always name the same steps.
  const copiedLeft = isCopy
    ? SETUP_STEPS.volunteer.filter((s) => copySteps.copied[s.key] === "copied").map((s) => ({ label: s.label, href: `${base}${s.path}` }))
    : [];
  const copiedBox = isCopy && copy && (
    <div role="status" className={`${CALM} mt-3`}>
      <p>
        <span className="font-semibold">Copied from {copy.source?.name ?? "an earlier event"}.</span>{" "}
        {t.shifts > 0 ? `Every shift moved to ${shortRange(event.starts_on, event.ends_on)}.` : `It moved to ${shortRange(event.starts_on, event.ends_on)}.`}
      </p>
      {copiedLeft.length > 0 && (
        <p className="mt-1">
          <span className="font-semibold">Copied: check </span>
          {copiedLeft.map((c, i) => (
            <span key={c.label}>
              {i > 0 && (i === copiedLeft.length - 1 ? (copiedLeft.length > 2 ? ", and " : " and ") : ", ")}
              <Link href={c.href} className={LINK}>
                {c.label}
              </Link>
            </span>
          ))}
        </p>
      )}
    </div>
  );

  // The blocked box names the first thing to do, then what comes after: never a list (finding 25).
  const placeWords = missing === "Add the place" ? "Add the place" : missing === "Add the times" ? "Add the times" : missing ? "Add the place and times" : null;
  // A long job name is shortened in the button, so it stays one short line.
  const short = (name: string) => (name.length > 24 ? `${name.slice(0, 22).trimEnd()}…` : name);
  const head = placeWords ?? (newDates ? `Add the new date (${plural(newDates, "place")})` : "Add one job with a shift");
  const then = placeWords
    ? noShift
      ? "Then add one job with a shift. Everything else can wait."
      : "Everything else can wait."
    : newDates
      ? "Publishing waits until every copied date is changed."
      : "Everything else can wait.";

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-12rem)] max-w-5xl flex-col">
      <h1 className="text-3xl font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{event.name}</h1>
      <p className="mt-1 text-sm text-muted">
        {sub(event) || "Add the date and place in Details"}
        {!event.venue_address && event.venue_name === null ? " · Place not added yet" : ""}
      </p>
      {copiedBox}
      <VolunteerPublishForm
        eventId={event.id}
        ready={!blocked && !limited}
        readyWords={copiedLeft.length ? `Copied: check ${listAnd(copiedLeft.map((c) => c.label))}` : empty.length ? "You can publish now" : undefined}
        blockedWords={
          blocked
            ? {
                head: "Not ready to publish yet",
                sub: "Only your team sees it",
                warn: true,
              }
            : {
                head: "Can't publish yet",
                sub: "Your draft is saved",
                warn: false,
              }
        }
        blockedAction={
          blocked
            ? placeWords
              ? { href: `${base}/edit`, label: placeWords }
              : newDates && newDateHref
                ? { href: newDateHref, label: "Add the new date" }
                : firstEmpty
                  ? { href: `${base}/volunteering?job=${firstEmpty.id}`, label: `Add shifts to ${short(firstEmpty.name)}` }
                  : { href: `${base}/volunteering`, label: "Add a job" }
            : limited
              ? planBlock?.other
                ? { href: `/dashboard/events/${planBlock.other.id}`, label: `Open ${short(planBlock.other.name)}` }
                : undefined
              : undefined
        }
        people={people}
        firstDay={event.starts_on}
        lastDay={signupLastDay(event)}
        today={today}
        zone={zoneName(event.timezone)}
        preview={
          !blocked &&
          !limited && (
            <a
              href={`/e/${event.slug}/volunteer`}
              target="_blank"
              className="mt-3 flex min-h-11 items-center justify-between rounded-lg border border-border px-3 text-sm font-semibold"
            >
              Preview the sign-up page{" "}
              <span aria-hidden className="text-xl font-normal text-muted">
                ›
              </span>
            </a>
          )
        }
        after={
          <Link
            href={`${base}/edit?section=details`}
            className="mt-4 mb-6 flex min-h-14 items-center justify-between rounded-lg border border-border bg-surface px-4 text-sm hover:bg-brand-soft"
          >
            <span>
              <span className="block font-semibold">Event settings</span>
              <span className="text-muted">Team, emails, maps, and more</span>
            </span>
            <span aria-hidden className="text-xl text-muted">
              ›
            </span>
          </Link>
        }
      >
        {blocked ? (
          <>
            <h2 className="text-lg font-semibold">Not ready to publish yet</h2>
            <div className={`${AMBER} mt-3`}>
              <p className="font-semibold">
                <span aria-hidden className="text-warning">
                  ◆{" "}
                </span>
                {head}
              </p>
              <p>{then}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
                {placeWords ? (
                  <Link href={`${base}/edit`} className={FILLED}>
                    {placeWords}
                  </Link>
                ) : newDates && newDateHref ? (
                  <Link href={newDateHref} className={FILLED}>
                    Add the new date
                  </Link>
                ) : null}
                {noShift &&
                  (firstEmpty ? (
                    <Link href={`${base}/volunteering?job=${firstEmpty.id}`} className={missing ? `${LINK} inline-flex min-h-11 items-center` : FILLED}>
                      Add shifts to {short(firstEmpty.name)}
                    </Link>
                  ) : (
                    <Link href={`${base}/volunteering`} className={missing ? `${LINK} inline-flex min-h-11 items-center` : FILLED}>
                      Add a job
                    </Link>
                  ))}
              </div>
            </div>
          </>
        ) : limited ? (
          <>
            <h2 className="text-lg font-semibold">Can&apos;t publish yet</h2>
            {/* The same words as step 1 and the copy drawer (owner decision 18); the database's own when they don't apply. */}
            <div className={`${CALM} mt-3`}>
              {limit ?? (
                <>
                  <p>{planBlock!.reason}</p>
                  <p className="mt-1">
                    Write to us at{" "}
                    <a href={`mailto:${brand.supportEmail}`} className={LINK}>
                      {brand.supportEmail}
                    </a>
                  </p>
                </>
              )}
            </div>
            {planBlock?.other && (
              <Link href={`/dashboard/events/${planBlock.other.id}`} className={`${LINK} mt-1 inline-flex min-h-11 items-center text-sm`}>
                Open {planBlock.other.name}
              </Link>
            )}
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold">{empty.length ? "Almost ready to publish" : "Ready to publish"}</h2>
            <p className="mt-1 text-sm tabular-nums">
              {plural(t.jobs, "job")} · {plural(t.shifts, "shift")} · {t.spots} spots{t.things ? ` · ${plural(t.things, "item")} to bring` : ""}
            </p>
            {empty.length > 0 && (
              <div className={`${AMBER} mt-3`}>
                <p className="font-semibold">
                  <span aria-hidden className="text-warning">
                    ◆{" "}
                  </span>
                  {empty.length === 1 ? `${empty[0].name} needs a shift` : `${empty.length} jobs need a shift`}
                </p>
                <p>
                  {empty.length === 1 ? "It stays" : "They stay"} off the sign-up page until {empty.length === 1 ? "it has" : "they have"} one.
                </p>
                <Link href={`${base}/volunteering?job=${empty[0].id}`} className={`${OUTLINE} mt-2`}>
                  Add shifts to {short(empty[0].name)}
                </Link>
              </div>
            )}
            {/* Every line here is built from the event (finding 4): who was emailed already, and that nobody is now. */}
            <Info
              className="mt-4"
              name="About publishing"
              line={
                <p className="text-sm">
                  <span className="font-semibold">When you publish,</span> your sign-up page goes online.{" "}
                  {isCopy ? "Volunteers aren't emailed." : "Nobody is emailed."}
                </p>
              }
            >
              <ul className="list-disc pl-5">
                <li>Anyone with the link can see it. It isn&apos;t listed anywhere.</li>
                {coords.map((c) => (
                  <li key={`${c.name}-${c.job}`}>
                    {c.name}, the Coordinator for {c.job}, {c.state === "invited" ? "got an invitation when added" : "is on your team"}.
                  </li>
                ))}
                <li>You can keep editing everything, and unpublish at any time.</li>
              </ul>
            </Info>
          </>
        )}
      </VolunteerPublishForm>
    </div>
  );
}

/**
 * Right after publishing (spec screen 25): what happened ("✓ Published. Volunteers can sign up now" and who was
 * emailed, if anyone), the sign-up link to copy, and how the jobs are filling. The event's full page is one link away.
 */
export async function VolunteerPublished({ supabase, event }: { supabase: Supabase; event: Event }) {
  const setup = await loadVolunteerSetup(supabase, event.id);
  // Who was emailed comes from the invitations themselves (sent once the copy was published), never the address bar.
  const { data: copy } = await supabase.from("event_copies").select("first_published_at").eq("event_id", event.id).maybeSingle();
  const since = copy?.first_published_at ? new Date(new Date(copy.first_published_at).getTime() - 60_000).toISOString() : null;
  const emailed = since
    ? (await loadCopyCoordinators(event.id))
        .filter((p) => p.sent_at && p.sent_at >= since)
        .map((p) => p.name)
        .slice(0, 20)
    : [];
  const t = setupTotals(setup.jobs, setup.lists);
  const { data: at } = await supabase.from("events").select("volunteer_signup_opens_at").eq("id", event.id).maybeSingle();
  const timed = { ...event, volunteer_signup_opens_at: (at as { volunteer_signup_opens_at?: string | null } | null)?.volunteer_signup_opens_at ?? null };
  // The full day and time sign-up opens, the same rule the database uses (volunteer_signup_is_open).
  const later = event.volunteer_signup_open ? signupOpensLaterOn(timed) : null;
  const opensWords = later ? `Sign-up opens ${signupWhen(timed, { zone: true })}` : "Volunteers can sign up now";
  const base = `/dashboard/events/${event.id}`;
  const percent = t.spots ? Math.round((t.filled / t.spots) * 100) : 0;
  return (
    <div className="mx-auto flex max-w-5xl flex-col pb-10">
      <Link href="/dashboard" className="inline-flex min-h-11 items-center self-start text-sm text-muted">
        ← My events
      </Link>
      <h1 className="text-3xl font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{event.name}</h1>
      <p className="mt-1 text-sm text-muted">{sub(event)}</p>
      <div role="status" className="mt-3 rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-sm">
        <p className="font-semibold">
          <span aria-hidden className="text-success">
            ✓{" "}
          </span>
          Published. {opensWords}
        </p>
        <p className="text-muted">
          {emailed.length
            ? `Emailed ${emailed.length === 1 ? emailed[0] : `${emailed.slice(0, -1).join(", ")}${emailed.length > 2 ? "," : ""} and ${emailed.at(-1)}`} an invitation`
            : "Nobody was emailed"}
        </p>
      </div>
      <PublishedCard path={`/e/${event.slug}/volunteer`} open={!later} shareHref={`${base}#share`} />
      <Link href={`${base}/volunteering`} className="mt-4 block rounded-lg border border-border bg-surface px-4 py-3 shadow-card hover:bg-brand-soft">
        <span className="flex items-center justify-between">
          <span className="text-lg font-semibold">Jobs and shifts</span>
          <span aria-hidden className="text-xl text-muted">
            ›
          </span>
        </span>
        <span className="block text-sm font-semibold tabular-nums">
          {t.filled} of {t.spots} spots filled
        </span>
        <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-background ring-1 ring-border">
          <span className="block h-full bg-success" style={{ width: `${percent}%` }} />
        </span>
        {t.things > 0 && <span className="mt-1 block text-sm text-muted tabular-nums">{plural(t.stillNeeded, "item")} to bring still needed</span>}
      </Link>
      <Link href={base} className={`${LINK} mt-3 inline-flex min-h-11 items-center self-start text-sm`}>
        Open the event page
      </Link>
    </div>
  );
}
