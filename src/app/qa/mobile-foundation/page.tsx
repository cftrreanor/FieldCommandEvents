// Mobile redesign, Phase 0: the shared foundation, mock-ups (throwaway route; listed in .git/info/exclude, never
// committed). Spec: docs/design-specs/2026-12-06-mobile-foundation.md. Each screen is a state:
// /qa/mobile-foundation?s=overview-draft. Every number comes from ./data.ts (L26). Made-up people only.
import "./mock.css";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DayBar } from "@/components/event-day-nav";
import { HeaderBar, headerLinkClass } from "@/components/logo";
import { SetupSteps } from "@/components/volunteer-steps";
import { Badge, Card } from "@/components/ui";
import { emptyJobsNote } from "@/lib/setup-checklist";
import {
  BOOK_FAIR,
  BOOK_FAIR_ITEMS,
  BOOK_FAIR_ITEMS_LATER,
  BOOK_FAIR_LATER,
  CARNIVAL,
  CLEANUP,
  dayFacts,
  FIELD_DAY,
  filled,
  hhmm,
  itemTotals,
  jobFilled,
  jobStatus,
  NOW,
  hour,
  range,
  totals,
  type Job,
} from "./data";
import { FakePath, JobShifts, StepBarCopy, OverviewList, PublishedCard, ShortBar, Stepper, StepOneForm, type OverviewRow, type ShiftRow } from "./parts";

export const metadata: Metadata = { title: "Mobile foundation mock-ups", robots: { index: false } };

const SCREENS: [string, string][] = [
  ["overview-draft", "Jobs and shifts overview, draft, with Needs work"],
  ["overview-pub", "Jobs and shifts overview, published, with the compact card"],
  ["overview-pub-needs", "The same, Needs work picked"],
  ["share", "Compact card: Share and more open"],
  ["job", "A job open, drawer closed"],
  ["drawer", "Edit shift in the drawer"],
  ["drawer-kbd", "Edit shift with the keyboard open (shoot at 390 × 500)"],
  ["step1", "Step 1, nothing typed yet"],
  ["step1-saved", "Step 1, draft saved"],
  ["bar-kbd", "Step 1 short bar with the keyboard open (shoot at 390 × 500)"],
  ["day-desk", "Event day: the event page for the volunteer desk"],
  ["day-coord", "Event day: a Coordinator's job"],
  ["parts", "Shared parts and their states"],
  ["drawer-unsaved", "Edit shift: closing with changes not saved"],
  ["drawer-failed", "Edit shift: save didn't go through"],
  ["overview-none", "Overview: Needs work picked, nothing needs work"],
  ["card-later", "Compact card: sign-up opens later"],
  ["card-later-share", "Compact card: opens later, Share and more open"],
  ["card-closed", "Compact card: sign-up closed"],
  ["card-closed-share", "Compact card: closed, Share and more open"],
];

const Q = "/qa/mobile-foundation?s=";

export default async function MobileFoundation({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { s } = await searchParams;
  switch (s) {
    case "overview-draft":
      return <DraftJobs />;
    case "overview-pub":
      return <PublishedJobs />;
    case "overview-pub-needs":
      return <PublishedJobs filter="needs" />;
    case "share":
      return <PublishedJobs share />;
    case "job":
      return <PublishedJobs jobOnly />;
    case "drawer":
      return <PublishedJobs jobOnly openShift="1-3" />;
    case "drawer-kbd":
      return <PublishedJobs jobOnly openShift="1-3" focus="capacity" />;
    case "step1":
      return <StepOne saved={false} />;
    case "step1-saved":
    case "bar-kbd":
      return <StepOne saved />;
    case "day-desk":
      return <DayDesk />;
    case "day-coord":
      return <DayCoordinator />;
    case "parts":
      return <Parts />;
    case "drawer-unsaved":
      return <PublishedJobs jobOnly openShift="1-3" drawerState="unsaved" />;
    case "drawer-failed":
      return <PublishedJobs jobOnly openShift="1-3" drawerState="failed" />;
    case "overview-none":
      return <PublishedJobs filter="needs" which="cleanup" />;
    case "card-later":
      return <PublishedJobs which="later" />;
    case "card-later-share":
      return <PublishedJobs which="later" share />;
    case "card-closed":
      return <PublishedJobs which="closed" />;
    case "card-closed-share":
      return <PublishedJobs which="closed" share />;
    default:
      return (
        <Shell>
          <h1 className="text-3xl font-medium tracking-tight">Mobile foundation mock-ups</h1>
          <ul className="mt-4 space-y-1">
            {SCREENS.map(([k, label]) => (
              <li key={k}>
                <Link href={`${Q}${k}`} className="inline-flex min-h-11 items-center text-brand underline underline-offset-4">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </Shell>
      );
  }
}

// ---- The real app's header and page frame (as in src/app/dashboard/layout.tsx) ----

function Shell({ children, day = false }: { children: ReactNode; day?: boolean }) {
  return (
    <div className="flex flex-1 flex-col">
      <HeaderBar href="#">
        <span className={headerLinkClass}>My events</span>
        <span className={`${headerLinkClass} hidden sm:block`}>My team</span>
        <span className={headerLinkClass}>Volunteer tracking</span>
        <span className={`${headerLinkClass} hidden sm:block`}>Account</span>
        <span className={`${headerLinkClass} sm:hidden`} aria-label="Menu">
          ☰
        </span>
      </HeaderBar>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      {day && <div aria-hidden className="h-16 lg:hidden" />}
    </div>
  );
}

const shiftRows = (j: Job): ShiftRow[] =>
  j.shifts.map((s) => ({ id: s.id, time: range(s), title: s.title, filled: filled(s), cap: s.cap, start: hhmm(s.start), end: hhmm(s.end) }));

// ---- Jobs and shifts, draft ----

function DraftJobs() {
  const ev = FIELD_DAY;
  const base = "/dashboard/events/field-day";
  const empty = ev.jobs.filter((j) => j.shifts.length === 0);
  const t = totals(ev.jobs);
  const rows: OverviewRow[] = ev.jobs.map((j, i) => ({
    id: j.id,
    name: j.name,
    ...jobStatus(j, false),
    note: "No Coordinator yet",
    href: `${Q}overview-draft`,
    current: i === 6,
  }));
  const open = ev.jobs[6];
  return (
    <FakePath path={`${base}/volunteering`}>
      <Shell>
        <StepBarCopy count={`${ev.jobs.length} jobs`} note={emptyJobsNote(empty.map((j) => ({ name: j.name, items: false })))} />
        <TitleRow />
        <p className="mt-1 text-sm text-muted">
          {ev.jobs.length - empty.length} of {ev.jobs.length} jobs have shifts · {t.shifts} shifts · <a href="#" className="font-medium text-brand underline underline-offset-4">Preview the sign-up page</a>
        </p>
        <div className="lg:mt-4 lg:grid lg:grid-cols-[19rem_1fr] lg:items-start lg:gap-6">
          <OverviewList rows={rows} total={emptyJobsNote(empty.map((j) => ({ name: j.name, items: false })))} />
          <div className="hidden lg:block">
            <EmptyJob name={open.name} />
          </div>
        </div>
        <ShortBar status="saved" next={{ label: "Next up: Publish", href: "#", ready: false }} />
      </Shell>
    </FakePath>
  );
}

function TitleRow() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Jobs and shifts</h1>
      <a href="#" className="inline-flex min-h-11 items-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand">
        + Add a job
      </a>
    </div>
  );
}

function EmptyJob({ name }: { name: string }) {
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-xl font-semibold">{name}</h2>
        <p className="text-sm font-medium text-warning">
          <span aria-hidden>◆ </span>Needs a shift
        </p>
      </div>
      <p className="mt-1 text-sm text-muted">Volunteers can&apos;t see this job until it has a shift or a thing to bring.</p>
      <a href="#" className="mt-4 inline-flex min-h-11 items-center rounded-md border-[1.5px] border-brand px-4 text-sm font-semibold text-brand">
        Add shifts
      </a>
    </Card>
  );
}

// ---- Jobs and shifts, published ----

function PublishedJobs({
  filter = "all",
  share = false,
  jobOnly = false,
  openShift,
  focus,
  drawerState,
  which = "open",
}: {
  filter?: "all" | "needs";
  share?: boolean;
  jobOnly?: boolean;
  openShift?: string;
  focus?: "capacity";
  drawerState?: "unsaved" | "failed";
  /** Which sample: the Book Fair open, before sign-up opens, or closed; or Fall Cleanup Day, every shift full. */
  which?: "open" | "later" | "closed" | "cleanup";
}) {
  const ev = which === "later" ? BOOK_FAIR_LATER : which === "cleanup" ? CLEANUP : BOOK_FAIR;
  const items = which === "cleanup" ? null : which === "later" ? BOOK_FAIR_ITEMS_LATER : BOOK_FAIR_ITEMS;
  const t = totals(ev.jobs);
  const it = items ? itemTotals(items) : null;
  const job = ev.jobs[0];
  const rows: OverviewRow[] = [
    ...ev.jobs.map((j) => ({ id: j.id, name: j.name, ...jobStatus(j, true), note: j.coordinator ? null : "No Coordinator yet", href: `${Q}job`, current: jobOnly && j === job })),
    ...(items && it
      ? [
          {
            id: "items",
            name: items.name,
            line: `${it.covered} of ${it.needed} things to bring covered`,
            needs: it.covered < it.needed,
            warn: false,
            full: false,
            note: "Things to bring",
            href: `${Q}job`,
          },
        ]
      : []),
  ];
  const signupUrl = `fieldcommandevents.com/e/${which === "cleanup" ? "fall-cleanup-day" : "spring-book-fair-night"}/volunteer`;
  const total = (
    <>
      {t.filled} of {t.cap} shift spots filled
      <span className="block font-normal text-muted">
        {t.cap - t.filled ? `${t.cap - t.filled} shift spots open` : "No shift spots open"}
        {it && ` · ${it.needed - it.covered} things to bring still needed`}
      </span>
    </>
  );
  const list = <OverviewList rows={rows} total={total} progress={t.filled / t.cap} initialFilter={filter} compact={jobOnly} />;
  const detail = (
    <JobShifts
      job={job.name}
      shifts={shiftRows(job)}
      initialOpen={openShift ?? null}
      status={jobStatus(job, true)}
      published
      coordinator={job.coordinator}
      signedUp={jobFilled(job)}
      backHref={`${Q}overview-pub`}
      focusField={focus}
      drawerState={drawerState}
    />
  );
  return (
    <FakePath path="/dashboard/events/book-fair/volunteering">
      <Shell>
        <Link href="#" className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground">
          ← Back to {ev.name}
        </Link>
        <TitleRow />
        <PublishedCard url={signupUrl} initialOpen={share} state={which === "later" ? "later" : which === "closed" ? "closed" : "open"} />
        <div className="mt-4 lg:grid lg:grid-cols-[19rem_1fr] lg:items-start lg:gap-6">
          <div className={jobOnly ? "hidden lg:block" : ""}>{list}</div>
          <div className={jobOnly ? "" : "hidden lg:block"}>{detail}</div>
        </div>
        <ShortBar status="saved" next={{ label: `Back to ${ev.name}`, short: "Back to the event", href: "#", ready: false }} />
      </Shell>
    </FakePath>
  );
}

// ---- Step 1 ----

function StepOne({ saved }: { saved: boolean }) {
  return (
    <FakePath path="/dashboard/events/new">
      <Shell>
        <div data-required-marks>
          <SetupSteps eventId="" kind="volunteer" facts={{ middleDone: false, middleNote: null, count: null }} preview />
          <Link href="#" className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground">
            ← My events
          </Link>
          <h1 className="mt-1 text-3xl font-medium tracking-tight sm:text-4xl">Event details</h1>
          <p className="mt-1 text-muted">
            Next you&apos;ll add jobs and shifts. Boxes marked * are required.{" "}
            <a href="#" className="inline-block py-2.5 font-semibold text-brand underline underline-offset-4">
              Or start from one of your events
            </a>
          </p>
          {/* Phones: the form sits on the page (no card edge), so the first box is in the top half of the screen. */}
          <Card className="mt-3 max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none sm:mt-4">
            <StepOneForm saved={saved} />
            <ShortBar
              status={saved ? "saved" : "todo"}
              todo="Add a name to save a draft"
              savedNote="Draft saved · only your team sees it"
              next={{ label: "Next up: Jobs and shifts", short: "Next up: Jobs", href: "#", ready: false }}
            />
          </Card>
        </div>
      </Shell>
    </FakePath>
  );
}

// ---- Event day ----

const DAY_ACTIONS = (id: string) => [
  { id: "checkin", label: "Check in volunteers", short: "Check in volunteers", hint: "", href: `/dashboard/events/${id}/volunteers`, icon: "checkin" as const },
  { id: "message", label: "Send a message", short: "Send a message", hint: "", href: `/dashboard/events/${id}/message`, icon: "message" as const },
];

function DayDesk() {
  const f = dayFacts(CARNIVAL.jobs, NOW);
  return (
    <FakePath path="/dashboard/events/carnival">
      <Shell day>
        {/* On the event page itself the day strip hides on computers (DayBar's own rule); the phone tab bar stays. */}
        <div className="lg:[&>nav:first-child]:hidden">
          <DayBar day={{ eventId: "carnival", title: `Today · ${CARNIVAL.name}`, actions: DAY_ACTIONS("carnival") }} />
        </div>
        <p className="text-sm font-semibold">
          <span className="text-brand">Today</span> · {hour(NOW)}
        </p>
        <h1 className="mt-1 text-3xl font-medium tracking-tight sm:text-4xl">{CARNIVAL.name}</h1>
        <Card className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Volunteer check-in</h2>
              <p className="text-sm tabular-nums">
                <span className="text-2xl font-semibold">{f.here}</span> of {f.signedUp} checked in
              </p>
            </div>
            <a href="#" className="inline-flex min-h-11 items-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground max-sm:w-full max-sm:justify-center">
              Check in volunteers
            </a>
          </div>
          <h3 className="mt-5 text-sm font-semibold">Need help now</h3>
          <p className="text-sm text-muted">Shifts this hour and next with open spots</p>
          <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
            {f.helpNow.slice(0, 5).map(({ job, s }) => (
              <li key={s.id}>
                <a href="#" className="flex min-h-12 items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span>
                    <span className="block font-semibold">{job.name}</span>
                    <span className="text-muted tabular-nums">{range(s)}{s.start < NOW ? " · Now" : ""}</span>
                  </span>
                  <span className="shrink-0 font-medium text-warning tabular-nums">
                    <span aria-hidden>◆ </span>
                    {s.cap - filled(s)} open
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {f.helpNow.length > 5 && (
            <a href="#" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4">
              See all {f.helpNow.length} shifts that need help now
            </a>
          )}
        </Card>
        <details className="mt-4 rounded-lg border border-border bg-surface">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-1.5 px-4 text-sm">
            <span aria-hidden>›</span> <span className="font-semibold">Links to share:</span> Event page, Volunteer sign-up
          </summary>
        </details>
        <div className="mt-4 h-40 rounded-lg border border-dashed border-border p-4 text-sm text-muted">The rest of the event page, as today (Jobs and shifts card, team, and more)</div>
      </Shell>
    </FakePath>
  );
}

function DayCoordinator() {
  const job = CARNIVAL.jobs[0];
  const now = job.shifts.find((s) => s.start <= NOW && s.end > NOW)!;
  const later = job.shifts.filter((s) => s.start > NOW);
  const earlier = job.shifts.filter((s) => s.end <= NOW);
  const here = now.people.filter((p) => p.checkedIn).length;
  return (
    <FakePath path={`/dashboard/events/carnival/stations`}>
      <Shell day>
        <DayBar
          day={{
            eventId: "carnival",
            title: `Today · ${CARNIVAL.name}`,
            actions: [
              { id: "p", label: `Volunteers at ${job.name}`, short: job.name, hint: "", href: "/dashboard/events/carnival/stations", icon: "station" },
              { id: "c", label: "Volunteers at Concessions", short: "Concessions", hint: "", href: "/dashboard/events/carnival/stations?s=3", icon: "station" },
            ],
          }}
        />
        <p className="text-sm font-semibold">
          <span className="text-brand">Today</span> · {CARNIVAL.name} · {hour(NOW)}
        </p>
        <h1 className="mt-1 text-3xl font-medium tracking-tight sm:text-4xl">Volunteers at {job.name}</h1>
        <p className="mt-2 text-sm text-muted">Volunteers check in at the volunteer desk. This shows who has arrived.</p>
        <section className="mt-4 rounded-lg border-2 border-brand bg-surface p-4 shadow-card">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">
              <span className="text-brand">Now</span> · {range(now)}
            </h2>
            <p className="text-sm font-semibold tabular-nums">
              {here} of {filled(now)} here
            </p>
          </div>
          <ul className="mt-2 divide-y divide-border">
            {now.people.map((p) => (
              <li key={p.name} className="flex min-h-14 items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{p.name}</span>
                  <span className={`text-sm ${p.checkedIn ? "text-success" : "text-muted"}`}>{p.checkedIn ? "✓ Arrived" : "Not checked in"}</span>
                </span>
                <a href="#" aria-label={`Call ${p.name}, ${p.phone}`} className="inline-flex min-h-11 items-center rounded-md border border-field-border px-4 text-sm font-semibold">
                  Call
                </a>
              </li>
            ))}
          </ul>
          {now.cap > filled(now) && <p className="mt-2 text-sm font-medium text-warning">◆ {now.cap - filled(now)} open spots</p>}
        </section>
        {later.map((s) => (
          <section key={s.id} className="mt-3 rounded-lg border border-border bg-surface p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold">
                Next · {range(s)}
              </h2>
              <p className="text-sm tabular-nums">{filled(s) ? `${filled(s)} of ${s.cap} signed up` : `No one signed up · ${s.cap} open spots`}</p>
            </div>
          </section>
        ))}
        <details className="mt-3 rounded-lg border border-border bg-surface">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-1.5 px-4 text-sm font-semibold">
            <span aria-hidden>›</span> Earlier shifts ({earlier.length})
          </summary>
        </details>
        <p className="mt-4 text-sm text-muted">Phone numbers show only to the people running this event, and only on event day.</p>
      </Shell>
    </FakePath>
  );
}

// ---- The shared parts on one board ----

function Parts() {
  const draftJob = FIELD_DAY.jobs[0];
  return (
    <Shell>
      <h1 className="text-3xl font-medium tracking-tight">Shared parts and their states</h1>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">−/+ stepper</h2>
          <div className="mt-4 space-y-5">
            <Stepper label="Volunteers needed" name="a" noun="volunteers needed" initial={4} />
            <Stepper label="Volunteers needed" name="b" noun="volunteers needed" initial={6} floor={6} />
            <Stepper label="How many needed" name="c" noun="needed" initial="" hint="Cookies (2 dozen)" />
          </div>
        </Card>
        <Card>
          <h2 className="font-semibold">Overview rows</h2>
          <OverviewList
            rows={[
              { id: "a", name: "Parking lot", ...jobStatus(BOOK_FAIR.jobs[0], true), href: "#" },
              { id: "b", name: "Ticket table", line: "Full", needs: false, full: true, warn: false, href: "#" },
              { id: "c", name: draftJob.name, ...jobStatus({ ...draftJob, shifts: [] }, false), href: "#" },
              { id: "d", name: "Cleanup crew", ...jobStatus(FIELD_DAY.jobs[1], false), note: "No Coordinator yet", href: "#" },
            ]}
            total="Example rows"
            label="rows"
          />
        </Card>
        <section className="lg:col-span-2">
          <h2 className="font-semibold">Short pinned bar: every state (full width, as on a phone)</h2>
          <div className="mt-2 space-y-3 [&_[data-setup-bar]]:static [&_[data-setup-bar]]:rounded-lg [&_[data-setup-bar]]:border-2 lg:[&_[data-setup-bar]]:mx-0">
            <ShortBar status="idle" next={{ label: "Next up: Publish", href: "#", ready: true }} />
            <ShortBar status="saving" next={{ label: "Next up: Publish", href: "#", ready: true }} />
            <ShortBar status="saved" next={{ label: "Next up: Publish", href: "#", ready: true }} />
            <ShortBar status="failed" next={{ label: "Next up: Publish", href: "#", ready: true }} />
            <ShortBar status="unadded" next={{ label: "Next up: Publish", href: "#", ready: false }} />
            <ShortBar status="todo" todo="Add a name to save a draft" next={{ label: "Next up: Jobs and shifts", short: "Next up: Jobs", href: "#", ready: false }} />
          </div>
        </section>
        <Card className="lg:col-span-2">
          <h2 className="font-semibold">Compact card: sign-up states</h2>
          <div className="mt-3 space-y-2 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <Badge tone="live">Sign-up open</Badge> Changes reach volunteers right away
            </p>
            <p className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">Sign-up opens Mon, Jan 4</Badge> Volunteers can see the shifts, not sign up yet
            </p>
            <p className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">Sign-up closed</Badge> Everyone signed up keeps their spot
            </p>
          </div>
        </Card>
      </div>
    </Shell>
  );
}
