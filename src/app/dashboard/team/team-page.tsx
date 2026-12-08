"use client";

// My team, phone first (owner decision 16; approved screens: docs/design-reviews/2026-12-06-my-team-mockups, round 4).
// The page shows what the server loaded (load.ts, worked out once: L1); every change goes through team-actions.ts,
// and the database decides who may do what. One drawer (SetupDrawer: from the bottom on phones, from the side from
// 820 px) shows a person, an invitation, Invite, or a confirm, one at a time.

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { SetupDrawer } from "@/components/setup-drawer";
import { CopyLink } from "@/components/copy-link";
import { EmailLink } from "@/components/email-words";
import { Field, Input } from "@/components/ui";
import { toast } from "@/components/toaster";
import type { ActionState } from "@/lib/action-state";
import { formatPhone } from "@/lib/phone";
import {
  CO_HOST_POWERS,
  SUBJECT_LICENSES,
  SUBJECT_STAFF,
  canAddNow,
  endedShortLine,
  freesWords,
  leaveBackWords,
  roomWords,
  toGo,
  undoWords,
  type SpotsNow,
} from "@/lib/team-words";
import { formatDate, formatTime, utcToZonedDate } from "@/lib/time";
import {
  acceptAccountHost,
  cancelTeamInvitation,
  changeCoHost,
  declineAccountHost,
  inviteToTeam,
  leaveEvent,
  offerAccountHost,
  removeAccountCoHost,
  removeFromEvents,
  resendAccountHostOffer,
  resendTeamInvitation,
  stopCohosting,
  type ResendState,
  undoRemoval,
  withdrawAccountHostOffer,
  type TeamInviteState,
} from "../team-actions";
import { Bar } from "../my-events-ui";
import type {
  EventJobs,
  HelperView,
  Host,
  HostView,
  Invite,
  MyRole,
  MyTeam,
  Person,
  Removal,
  RoleOn,
  StaffRole,
  TeamAccount,
  TeamEvent,
} from "./load";
import {
  BackTo,
  CALM_NOTE,
  Diamond,
  DrawerError,
  EventFold,
  EventHead,
  Facts,
  Fold,
  Foot,
  InfoLine,
  LINK,
  List,
  More,
  Notify,
  Points,
  Privacy,
  RADIO,
  Row,
  dangerFilled,
  dangerOutline,
  filledBtn,
  first,
  listAnd,
  outlineBtn,
  plural,
} from "./team-parts";

const ROLE: Record<StaffRole, string> = {
  volunteer_director: "Volunteer Lead",
  section_lead: "Coordinator",
  co_host: "Co-host",
};
const ORDER: Record<StaffRole, number> = {
  co_host: 0,
  volunteer_director: 1,
  section_lead: 2,
};
const LINK_DAYS = 30;
/** "Sat, Dec 12", with the year when it isn't this year ("Tue, Jan 5, 2027"), as the approved screens write every date. */
const when = (date: string) =>
  formatDate(date, {
    year:
      date.slice(0, 4) === String(new Date().getFullYear())
        ? undefined
        : "numeric",
  });
/** The same, for when something happened or ends ("Invited Mon, Nov 30", "until Tue, Dec 8"). */
const day = when;
const dayOf = (iso: string, tz: string) => day(utcToZonedDate(iso, tz));
/** "Mar 13, 2027" (no weekday): an event in a dropdown, so the year fits on a phone (built check row 21). */
const whenShort = (date: string) =>
  formatDate(date, {
    weekday: undefined,
    year:
      date.slice(0, 4) === String(new Date().getFullYear())
        ? undefined
        : "numeric",
  });
const nameOf = (p: { full_name: string; email: string }) =>
  p.full_name || p.email || "Team member";
const ACCOUNT_PAGE = (
  <Link href="/dashboard/account#plan" className={LINK}>
    see your package on the Account page
  </Link>
);

/** Run a server action from a drawer: one at a time (safe to tap twice), its error kept to show. */
function useRun() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // A second tap before the first one's re-render sees `pending` still false, so a ref holds the button too (row 13).
  const busy = useRef(false);
  const run = (
    fn: () => Promise<ActionState>,
    done?: (r: ActionState) => void,
  ) => {
    if (pending || busy.current) return;
    busy.current = true;
    setError(null);
    start(async () => {
      try {
        const r = await fn();
        if (r?.error) setError(r.error);
        else done?.(r);
      } finally {
        busy.current = false;
      }
    });
  };
  return { pending, error, setError, run };
}

/** The drawer that's open, if any: who or what it's about. */
type D =
  | { k: "person"; id: string; from?: string }
  | { k: "remove"; id: string; from?: string }
  | { k: "change"; id: string }
  | { k: "host"; id: string }
  | { k: "offer"; id: string }
  | { k: "withdraw"; id: string }
  | { k: "removeHost"; id: string }
  | { k: "stop" }
  | { k: "invite"; start?: InviteStart }
  | {
      k: "sent";
      invited: NonNullable<TeamInviteState["invited"]>;
      what: string;
      where: string;
    }
  | { k: "inv"; id: string; resent?: { how: "sent" | "recent"; note: string } }
  /** Right after a removal: what happened, and Undo where the person is looking (L41). */
  | { k: "removed"; email: string; name: string; undone?: string }
  | { k: "cancel"; id: string }
  | { k: "make" }
  | { k: "past"; id: string; eventId: string }
  | { k: "pastRemove"; id: string; eventId: string }
  | { k: "gone"; id: string }
  | { k: "leave"; eventId: string };

type RoleKey = "every" | "one" | "lead" | "coord";
type InviteStart = {
  email?: string;
  role?: RoleKey;
  eventId?: string;
  job?: string;
  gap?: boolean;
};

// ---------------------------------------------------------------------------------------------

/** My team, for whoever's looking: hosts and co-hosts, or the people on an account's event teams. */
export function MyTeamPage({
  team,
  becameHost = false,
}: {
  team: MyTeam;
  becameHost?: boolean;
}) {
  const body = team.host ? (
    <HostPage view={team.host} me={team.me} becameHost={becameHost} />
  ) : team.helper && team.myRoles.length ? (
    <HelperPage
      roles={team.myRoles}
      helper={team.helper}
      account={team.current}
      me={team.me}
    />
  ) : (
    <div className="space-y-2">
      <Title sub="Nothing here yet" />
      <p className="text-sm leading-6">
        When someone invites you to help run an event, it shows here.
      </p>
    </div>
  );
  if (team.accounts.length < 2) return body;
  // On more than one account: today's switcher, one line on phones, a menu on the left from 768 px.
  return (
    <div className="gap-8 md:grid md:grid-cols-[13rem_minmax(0,1fr)]">
      <AccountMenu accounts={team.accounts} current={team.current} />
      <div className="min-w-0">{body}</div>
    </div>
  );
}

const ACCOUNT_ROLE = {
  owner: "Account Host",
  admin: "Co-host",
  team: "Event team",
} as const;

function AccountMenu({
  accounts,
  current,
}: {
  accounts: TeamAccount[];
  current: TeamAccount | null;
}) {
  const role = (a: TeamAccount) =>
    a.role === "team" ? (a.label ?? "Event team") : ACCOUNT_ROLE[a.role];
  const list = (
    <ul className="flex flex-col gap-1">
      {accounts.map((a) => {
        const here = a.id === current?.id;
        return (
          <li key={a.id}>
            <Link
              href={`/dashboard/team?account=${a.id}`}
              aria-current={here ? "page" : undefined}
              className={`flex min-h-11 flex-col justify-center rounded-md border px-3 py-2 text-sm ${
                here
                  ? "border-brand/40 bg-brand-soft font-semibold"
                  : "border-transparent hover:border-border hover:bg-surface"
              }`}
            >
              <span className="[overflow-wrap:anywhere]">{a.name}</span>
              <span className="text-xs font-normal text-muted">{role(a)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
  return (
    <>
      <details className="group mb-6 rounded-lg border border-border bg-surface md:hidden">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-sm [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 [overflow-wrap:anywhere]">
            Account: <span className="font-semibold">{current?.name}</span>
          </span>
          <span className="font-medium text-brand dark:text-foreground">
            <span className="group-open:hidden">Switch</span>
            <span className="hidden group-open:inline">Close</span>
          </span>
        </summary>
        <nav aria-label="Your accounts" className="border-t border-border p-2">
          {list}
        </nav>
      </details>
      <nav
        aria-label="Your accounts"
        className="hidden md:sticky md:top-6 md:block md:self-start"
      >
        <p className="mb-2 text-sm font-semibold text-muted">Your accounts</p>
        {list}
      </nav>
    </>
  );
}

export function Title({ sub, action }: { sub: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
          My team
        </h1>
        <p className="mt-1 text-sm text-muted">{sub}</p>
      </div>
      {action}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// The Account Host's page, and a co-host of every event's
// ---------------------------------------------------------------------------------------------

function HostPage({
  view,
  me,
  becameHost,
}: {
  view: HostView;
  me: string;
  becameHost: boolean;
}) {
  const { org, spots, isAccountHost } = view;
  const s: SpotsNow = {
    used: spots.used,
    max: spots.max,
    plan: spots.plan ?? "",
    eventStaff: spots.eventStaff,
  };
  const full = s.max !== null && s.used >= s.max;
  const over = s.max !== null && s.used > s.max;
  const big = view.people.length > 15;
  const accountHost = view.accountHost
    ? nameOf(view.accountHost.profile)
    : "the Account Host";
  const [d, setD] = useState<D | null>(null);
  const [q, setQ] = useState("");
  const [canceled, setCanceled] = useState<string | null>(null);
  const tz = org.timezone;

  // What waits on someone: one list, worked out once (L1, L12). Jobs with no Coordinator, and expired invitations.
  const expired = [...view.coHostInvites, ...view.eventInvites].filter(
    (i) => i.expired,
  );
  const needs = [
    ...view.gaps.map((g) => ({
      key: `${g.event.id}-${g.job.id}`,
      date: g.event.starts_on,
      eventId: g.event.id,
      title: `${g.job.name} has no Coordinator`,
      line: g.event.name,
      open: () =>
        setD({
          k: "invite",
          start: {
            role: "coord",
            eventId: g.event.id,
            job: g.job.id,
            gap: true,
          },
        }),
    })),
    ...expired.map((i) => ({
      key: i.id,
      date: i.event?.starts_on ?? "",
      eventId: i.event?.id ?? null,
      title: i.email,
      line: `${i.event ? i.event.name : "Co-host of every event"} · Invitation link expired ${dayOf(i.expiresAt, tz)}`,
      open: () => setD({ k: "inv", id: i.id }),
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const match = (name: string, email: string) =>
    !q.trim() ||
    `${name} ${email}`.toLowerCase().includes(q.trim().toLowerCase());
  const people = view.people.filter((p) =>
    match(nameOf(p.profile), p.profile.email),
  );
  const invites = view.eventInvites.filter((i) => match("", i.email));
  const hosts = view.hosts.filter((h) =>
    match(nameOf(h.profile), h.profile.email),
  );
  const hostInvites = view.coHostInvites.filter((i) => match("", i.email));
  // Past events are searched too (re-check R2): someone removed in the 10 days after an event is still found.
  const searching = !!q.trim();
  const past = view.pastEvents
    .map((pe) => ({
      ...pe,
      people: pe.people.filter((p) =>
        match(nameOf(p.profile), p.profile.email),
      ),
    }))
    .filter((pe) => pe.people.length > 0);
  const noMatch =
    searching &&
    !people.length &&
    !invites.length &&
    !hosts.length &&
    !hostInvites.length &&
    !past.length;
  // Still on the team another way (another event): putting them back needs no license, as undo_team_removals rules.
  const onTeam = (email: string) =>
    [
      ...view.people.map((p) => p.profile.email),
      ...view.hosts.map((h) => h.profile.email),
    ].some((e) => e.toLowerCase() === email.toLowerCase());
  // After Done, a line where the row was, with Undo, until Undo ends (re-check R9). Not while searching.
  const stillUndoable = useUndoable(view.removed);
  const undoable = searching ? [] : undoGroups(stillUndoable);
  const wasHost = (r: Removal) => r.role === "co_host" && !r.oneEvent;
  const line = (rs: Removal[]) => (
    <RemovedLine
      key={rs[0].id}
      group={rs}
      can={canUndoGroup(rs, s, true, onTeam)}
    />
  );
  const goneOn = (eventId: string): Gone[] =>
    undoable.flatMap((rs) => {
      const r = rs.find((x) => x.event?.id === eventId && !wasHost(x));
      return r ? [{ role: r.role, name: r.name, node: line(rs) }] : [];
    });
  const goneHosts = undoable.filter((rs) => rs.some(wasHost)).map(line);
  // While searching, a section or event card shows only if someone in it matches.
  const staffEvents = view.upcoming.filter(
    (e) =>
      people.some((p) => p.roles.some((r) => r.event.id === e.id)) ||
      invites.some((i) => i.event?.id === e.id) ||
      goneOn(e.id).length > 0,
  );
  const showHosts = !searching || hosts.length > 0 || hostInvites.length > 0;
  const justYou =
    view.hosts.length === 1 &&
    !view.coHostInvites.length &&
    !view.people.length &&
    !view.eventInvites.length;
  const removeN = s.max !== null ? toGo(s.used, s.max) : 0;

  // "What you can do" opens by itself on this device's first visit after the package ended (owner rows 8 and 11).
  const [moreOpen, setMoreOpen] = useState(false);
  const endedKey = view.ended?.key;
  useEffect(() => {
    if (!endedKey || !over) return;
    try {
      const key = `team-more-seen:${endedKey}`;
      if (!localStorage.getItem(key)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMoreOpen(true);
        localStorage.setItem(key, "1");
      }
    } catch {
      // No storage (a private window): it stays folded.
    }
  }, [endedKey, over]);

  const here = (kind: D["k"], id: string) =>
    !!d && d.k === kind && "id" in d && d.id === id;
  const personHere = (id: string) =>
    here("person", id) || here("remove", id) || here("change", id);

  // Done after a removal: focus goes to the line left where their row was, with its Undo (re-check R9, L41), not to
  // the page (their row is gone).
  const lastD = useRef<D | null>(null);
  useEffect(() => {
    const was = lastD.current;
    lastD.current = d;
    if (d || was?.k !== "removed" || was.undone) return;
    const t = setTimeout(() => {
      const line = [
        ...document.querySelectorAll<HTMLElement>("[data-removed-line]"),
      ].find((x) => x.dataset.removedLine === was.email.toLowerCase());
      (line?.querySelector<HTMLElement>("button") ?? line)?.focus();
    }, 60);
    return () => clearTimeout(t);
  }, [d]);

  return (
    <>
      <div className="space-y-8">
        <div className="space-y-4">
          <Title
            sub={
              <>
                {org.name} ·{" "}
                <span className="whitespace-nowrap">
                  {isAccountHost
                    ? "You're the Account Host"
                    : "You're a co-host of every event"}
                </span>
              </>
            }
            action={
              <button
                type="button"
                onClick={() => setD({ k: "invite" })}
                className={`${filledBtn} shrink-0`}
              >
                Invite
              </button>
            }
          />
          {becameHost && isAccountHost && (
            <p
              role="status"
              className="rounded-lg border border-success/40 bg-success-soft px-4 py-3 text-sm leading-6"
            >
              <strong className="font-semibold">
                You&apos;re the Account Host for {org.name} now.
              </strong>{" "}
              You invite and remove co-hosts, and get and renew the package.
            </p>
          )}
          {view.offerToMe && (
            <OfferToMe offer={view.offerToMe} orgName={org.name} />
          )}
          {view.lastOffer && !view.offer && !becameHost && (
            <p
              role="status"
              className={
                view.lastOffer.outcome === "accepted"
                  ? "rounded-lg border border-success/40 bg-success-soft px-4 py-3 text-sm leading-6"
                  : CALM_NOTE
              }
            >
              {offerOutcome(view.lastOffer, isAccountHost)}
            </p>
          )}
          <JustRemoved
            removed={view.removed}
            tz={tz}
            spots={s}
            onTeam={onTeam}
          />
          {canceled && (
            <p role="status" className={CALM_NOTE}>
              Invitation to {canceled} canceled.
              {over ||
              (spots.ended && s.max !== null && s.used >= s.max - 1) ? (
                <>
                  {" "}
                  {/* What the number is for (L38). */}
                  <strong className="font-semibold">
                    {roomWords(removeN)}
                  </strong>
                </>
              ) : null}
            </p>
          )}
          <Licenses s={s} invited={spots.invited} />
          {over ? (
            // Must act on: two short lines, the rest under "What you can do". Not a live region (it'd be read out on
            // every visit).
            <div className={CALM_NOTE}>
              <p>
                {view.ended && (
                  <strong className="font-semibold">
                    {endedShortLine(view.ended)}{" "}
                  </strong>
                )}
                Everyone keeps their access. You&apos;re now on the {s.plan}{" "}
                package.
              </p>
              <More open={moreOpen} onToggle={() => setMoreOpen(!moreOpen)}>
                {/* Two short lines, "license" throughout (built check row 7): the package first, then the number to remove. */}
                {isAccountHost ? (
                  <p>
                    To add someone, write to us at{" "}
                    <EmailLink subject={SUBJECT_LICENSES} /> about a package
                    with more licenses. Or remove{" "}
                    {plural(
                      removeN,
                      "person or invitation",
                      "people or invitations",
                    )}{" "}
                    to make room for someone new.
                  </p>
                ) : (
                  <p>
                    To add someone, ask {accountHost} about a package with more
                    licenses.
                  </p>
                )}
                {!s.eventStaff && (
                  <p>
                    On the {s.plan} package, you can&apos;t add new Volunteer
                    Leads or Coordinators
                    {isAccountHost && spots.staff > 0
                      ? ", so one you remove can't come back. Cancel invitations before removing people."
                      : "."}{" "}
                    {isAccountHost ? (
                      <>
                        Write to us at <EmailLink subject={SUBJECT_STAFF} />{" "}
                        about a package that includes them.
                      </>
                    ) : (
                      `Ask ${accountHost} about a package that includes them.`
                    )}
                  </p>
                )}
              </More>
            </div>
          ) : (
            full && (
              // Calm blue, like the over note: nobody loses access. The bar turns amber instead.
              <div className={CALM_NOTE}>
                <p>
                  <strong className="font-semibold">Your team is full.</strong>{" "}
                  Remove someone
                  {spots.bigger
                    ? `, or move to ${spots.bigger} for more`
                    : ", or ask us about a bigger team"}
                  .
                </p>
                <More open={moreOpen} onToggle={() => setMoreOpen(!moreOpen)}>
                  <p>
                    An invitation uses a license as soon as it&apos;s sent.
                    Remove someone or cancel an invitation to free one.
                  </p>
                  {isAccountHost ? (
                    <p>
                      <Link href="/dashboard/account#plan" className={LINK}>
                        See your package on the Account page
                      </Link>
                      , or write to us at{" "}
                      <EmailLink subject={SUBJECT_LICENSES} /> to change
                      packages.
                    </p>
                  ) : (
                    <p>To change packages, ask {accountHost}.</p>
                  )}
                </More>
              </div>
            )
          )}
          {full &&
            isAccountHost &&
            (view.people.length > 0 || view.eventInvites.length > 0) && (
              <MakeCoHostButton onClick={() => setD({ k: "make" })} />
            )}
          {needs.length > 0 && (
            <section aria-labelledby="needs-h">
              <h2 id="needs-h" className="text-lg font-semibold">
                Needs you
                <span className="font-normal text-muted">
                  {" "}
                  · {needs.length}
                </span>
              </h2>
              <ul className="mt-2 divide-y divide-border overflow-hidden rounded-lg border border-warning/50 bg-surface shadow-card">
                {needs.map((n) => (
                  <li key={n.key} className="relative">
                    <div className="flex min-h-14 items-center gap-3 px-4 py-2.5">
                      <span className="flex w-5 shrink-0 justify-center">
                        <Diamond />
                      </span>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={n.open}
                          className="block text-left font-semibold leading-6 [overflow-wrap:anywhere] after:absolute after:inset-0 hover:underline"
                        >
                          {n.title}
                        </button>
                        <p className="text-sm leading-6 text-muted">{n.line}</p>
                      </div>
                      <ChevronRight />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {big && (
            <div className="max-w-md">
              <Field label="Find someone on your team">
                <Input
                  type="search"
                  name="find"
                  autoComplete="off"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </Field>
            </div>
          )}
        </div>

        {noMatch ? (
          <section
            aria-live="polite"
            className="rounded-lg border border-dashed border-field-border px-4 py-6 text-center"
          >
            <h2 className="font-semibold">
              No one on your team matches &ldquo;{q.trim()}&rdquo;
            </h2>
            <p className="mt-1 text-sm text-muted">
              Check the spelling, or invite them.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setQ("")}
                className={outlineBtn}
              >
                Clear search
              </button>
              <button
                type="button"
                onClick={() => setD({ k: "invite" })}
                className={outlineBtn}
              >
                Invite someone
              </button>
            </div>
          </section>
        ) : (
          <>
            {showHosts && (
              <Fold
                id="hosts"
                title="Hosts"
                count={view.hosts.length + view.coHostInvites.length}
                open
                canFold={big}
                info={["About hosts", <p key="h">{CO_HOST_POWERS}</p>]}
              >
                <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
                  <List>
                    {hosts.map((h) => (
                      <Row
                        key={h.userId}
                        onOpen={() => setD({ k: "host", id: h.userId })}
                        here={
                          here("host", h.userId) ||
                          here("offer", h.userId) ||
                          here("removeHost", h.userId) ||
                          here("withdraw", h.userId)
                        }
                        name={`${nameOf(h.profile)}${h.userId === me ? " (you)" : ""}`}
                        pill={h.role === "owner" ? "Account Host" : "Co-host"}
                        role={
                          <span className="text-muted">
                            {h.role === "owner"
                              ? "Everything on the account"
                              : "Every event"}
                          </span>
                        }
                        status={
                          view.offer?.userId === h.userId ? (
                            <span className="text-muted">
                              Offered the Account Host role{" "}
                              {day(view.offer.offeredOn)}
                            </span>
                          ) : undefined
                        }
                      />
                    ))}
                    {hostInvites.map((i) => (
                      <InviteRow
                        key={i.id}
                        inv={i}
                        tz={tz}
                        onOpen={() => setD({ k: "inv", id: i.id })}
                        here={here("inv", i.id) || here("cancel", i.id)}
                      />
                    ))}
                    {goneHosts}
                  </List>
                </div>
                {isAccountHost ? (
                  !view.offer && (
                    <InfoLine
                      className="text-sm leading-6"
                      name="About passing the account to someone new"
                      line={
                        <span className="font-medium">
                          Passing the account to someone new?
                        </span>
                      }
                    >
                      <p>
                        Invite them as a co-host first. Once they join, open
                        their row and choose Offer Account Host role. They take
                        over the package, and you stay on as a co-host.
                      </p>
                    </InfoLine>
                  )
                ) : (
                  <p className="text-sm leading-6 text-muted">
                    You&apos;re a co-host of every event, so there&apos;s no
                    Leave button on each one. To leave, open your row.
                  </p>
                )}
              </Fold>
            )}

            {justYou ? (
              <section
                aria-labelledby="just-you"
                className="rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6"
              >
                <h2 id="just-you" className="text-lg font-semibold">
                  It&apos;s just you so far
                </h2>
                <p className="mt-1 text-sm leading-6">
                  Invite a co-host to share every event, or{" "}
                  {s.eventStaff
                    ? "a Volunteer Lead or Coordinator"
                    : "a co-host"}{" "}
                  for one event.
                </p>
                <button
                  type="button"
                  onClick={() => setD({ k: "invite" })}
                  className={`${outlineBtn} mt-3 w-full sm:w-auto`}
                >
                  Invite someone
                </button>
              </section>
            ) : (
              staffEvents.length > 0 && (
                <Fold
                  id="events"
                  title="Event teams"
                  count={plural(staffEvents.length, "event", "events")}
                  open
                  canFold={false}
                >
                  <ul className="space-y-3">
                    {staffEvents.map((e, n) => {
                      const gaps = view.gaps.filter((g) => g.event.id === e.id);
                      return (
                        <li key={e.id}>
                          <EventTeam
                            event={e}
                            people={people}
                            invites={invites}
                            tz={tz}
                            open={!big || n < 2}
                            needs={needsLine(
                              gaps.length,
                              expired.filter((i) => i.event?.id === e.id)
                                .length,
                            )}
                            gaps={gaps.map((g) => ({
                              job: g.job.name,
                              invite: () =>
                                setD({
                                  k: "invite",
                                  start: {
                                    role: "coord",
                                    eventId: e.id,
                                    job: g.job.id,
                                    gap: true,
                                  },
                                }),
                            }))}
                            onPerson={(id) =>
                              setD({ k: "person", id, from: e.id })
                            }
                            onInvite={(id) => setD({ k: "inv", id })}
                            isHere={(id) =>
                              personHere(id) ||
                              here("inv", id) ||
                              here("cancel", id)
                            }
                            gone={goneOn(e.id)}
                          />
                        </li>
                      );
                    })}
                  </ul>
                </Fold>
              )
            )}

            {past.length > 0 && (
              <PastEvents
                pastEvents={past}
                searching={searching}
                goneOn={goneOn}
                onOpen={(id, eventId) => setD({ k: "past", id, eventId })}
                isHere={(id, eventId) =>
                  !!d &&
                  (d.k === "past" || d.k === "pastRemove") &&
                  d.id === id &&
                  d.eventId === eventId
                }
              />
            )}
            {view.removed.length > 0 && (
              <Gone
                removed={view.removed}
                tz={tz}
                info="People you removed, or who left, in the last 90 days. Someone removed from one event may still help with another."
                onOpen={(id) => setD({ k: "gone", id })}
                isHere={(id) => here("gone", id)}
              />
            )}
          </>
        )}

        <Privacy>
          <p>
            The Account Host and co-hosts see everyone&apos;s email and phone
            number. Volunteer Leads see their own event&apos;s team. People on
            an event&apos;s team see the names and emails of the Account Host
            and that event&apos;s Volunteer Lead, so they can ask questions.
          </p>
        </Privacy>
      </div>
      <HostDrawer
        d={d}
        setD={setD}
        view={view}
        me={me}
        s={s}
        onCanceled={setCanceled}
      />
    </>
  );
}

/** What waits on an event, on its folded card: "1 job needs a Coordinator · 1 invitation expired" (built check row 20). */
function needsLine(gaps: number, expired: number): string | null {
  const parts = [
    gaps
      ? plural(gaps, "job needs a Coordinator", "jobs need a Coordinator")
      : null,
    expired
      ? plural(expired, "invitation expired", "invitations expired")
      : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

const ChevronRight = () => (
  <svg
    aria-hidden
    viewBox="0 0 20 20"
    className="size-5 shrink-0 self-center text-muted"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <path d="M7.5 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function MakeCoHostButton({ onClick }: { onClick: () => void }) {
  return (
    <div>
      <button
        type="button"
        onClick={onClick}
        className={`${outlineBtn} w-full sm:w-auto`}
      >
        Make a team member a co-host
      </button>
      <p className="mt-1 text-sm text-muted">
        Making someone already on your team a co-host doesn&apos;t use another
        license.
      </p>
    </div>
  );
}

/** The license count: one short line, what a license is behind its ⓘ; the bar turns amber at 100% and stays. */
function Licenses({ s, invited }: { s: SpotsNow; invited: number }) {
  const people = s.used - invited;
  const now = `Now: ${plural(people, "person", "people")}, counting you${invited ? `, and ${plural(invited, "open invitation", "open invitations")}` : ""}.`;
  // One line on a phone (re-check R10): "35 licenses in use · Event Command package", "3 of 5 licenses · Volunteer
  // Command package".
  const line =
    s.max === null ? (
      <p>
        <strong className="font-semibold">
          {plural(s.used, "license", "licenses")} in use
        </strong>{" "}
        <span className="text-muted">· {s.plan} package</span>
      </p>
    ) : s.used > s.max ? (
      <p>
        <strong className="font-semibold">
          {plural(s.used, "license", "licenses")} in use
        </strong>{" "}
        <span className="text-muted">
          · the {s.plan} package includes {s.max}
        </span>
      </p>
    ) : (
      <p>
        <strong className="font-semibold">
          {s.used} of {plural(s.max, "license", "licenses")}
        </strong>{" "}
        <span className="text-muted">· {s.plan} package</span>
      </p>
    );
  return (
    <div className="text-sm leading-6">
      <InfoLine name="About licenses" line={line}>
        <p>
          Everyone on your team, and each open invitation, uses a license. {now}
        </p>
        <p>
          You, co-hosts, Volunteer Leads, and Coordinators each use one, and so
          does an invitation until it&apos;s accepted, canceled, or expired.
          Someone on several events uses one. After an event is over, its team
          doesn&apos;t use one.
        </p>
      </InfoLine>
      {s.max !== null && <Bar filled={s.used} cap={s.max} amberWhenFull />}
    </div>
  );
}

/**
 * The removals you can still undo. Each leaves when its 10 minutes end (build note, L19): the time it was last checked,
 * moved on by a timer at the next end. Before the page has loaded, every one the server sent counts.
 */
function useUndoable(removed: Removal[]): Removal[] {
  const [now, setNow] = useState<number | null>(null);
  const ends = removed.map((r) => r.undoUntil).filter((u): u is string => !!u);
  const nextEnd = ends
    .map((u) => new Date(u).getTime())
    .filter((t) => now === null || t > now)
    .sort((a, b) => a - b)[0];
  useEffect(() => {
    const tick = () => setNow(Date.now());
    if (now === null) {
      const t = setTimeout(tick, 0);
      return () => clearTimeout(t);
    }
    if (nextEnd === undefined) return;
    const t = setTimeout(tick, Math.max(0, nextEnd - Date.now()) + 50);
    return () => clearTimeout(t);
  }, [now, nextEnd]);
  return removed.filter(
    (r) =>
      r.undoUntil && (now === null || new Date(r.undoUntil).getTime() > now),
  );
}

/** One group per removal: the same person's roles removed together (within a few seconds). */
function undoGroups(mine: Removal[]): Removal[][] {
  const groups: Removal[][] = [];
  for (const r of [...mine].sort((a, b) =>
    a.removedAt.localeCompare(b.removedAt),
  )) {
    const g = groups.find(
      (x) =>
        x[0].email === r.email &&
        Math.abs(
          new Date(x[0].removedAt).getTime() - new Date(r.removedAt).getTime(),
        ) < 10_000,
    );
    if (g) g.push(r);
    else groups.push([r]);
  }
  return groups;
}

/** Undo needs a license when the team is at its limit, and a package with Volunteer Leads and Coordinators for them. */
function canUndoGroup(
  rs: Removal[],
  spots: SpotsNow | null,
  canUndo: boolean,
  onTeam?: (email: string) => boolean,
): boolean {
  const staff = rs.some((r) => r.role !== "co_host");
  return spots
    ? staff && !spots.eventStaff
      ? false
      : !!onTeam?.(rs[0].email) || canAddNow(spots, staff)
    : canUndo;
}

/** A removed person's line, with the role and name their row was sorted by. */
type Gone = { role: StaffRole; name: string; node: ReactNode };

/** An event's rows by role, then name (built check row 19), with each removed person's line where their row was. */
function inPlace<T extends { role: StaffRole; name: string }>(
  rows: T[],
  gone: Gone[] = [],
  draw: (row: T) => ReactNode,
): ReactNode[] {
  const all: ({ kind: "row"; x: T } | { kind: "gone"; x: Gone })[] = [
    ...rows.map((x) => ({ kind: "row" as const, x })),
    ...gone.map((x) => ({ kind: "gone" as const, x })),
  ];
  return all
    .sort(
      (a, b) =>
        ORDER[a.x.role] - ORDER[b.x.role] || a.x.name.localeCompare(b.x.name),
    )
    .map((it) => (it.kind === "row" ? draw(it.x) : it.x.node));
}

/** Where the row was, after Done (re-check R9): "Colin Reyes removed · Undo", until Undo ends. */
function RemovedLine({ group, can }: { group: Removal[]; can: boolean }) {
  const { pending, error, run } = useRun();
  const name = group[0].name;
  return (
    <li
      data-removed-line={group[0].email.toLowerCase()}
      tabIndex={-1}
      className="px-4 py-3 text-sm leading-6 outline-none"
    >
      <p className="flex min-h-10 flex-wrap items-center gap-x-1">
        <span className="font-medium [overflow-wrap:anywhere]">
          {name} removed
        </span>
        {can && (
          <>
            <span aria-hidden="true" className="text-muted">
              ·
            </span>
            <button
              type="button"
              aria-disabled={pending || undefined}
              aria-label={pending ? undefined : `Undo: put ${name} back`}
              onClick={() =>
                run(
                  () => undoRemoval(group.map((r) => r.id)),
                  (r) => r.message && toast(r.message),
                )
              }
              className={`-mx-1 inline-flex min-h-11 items-center px-1 ${LINK}`}
            >
              {pending ? "Undoing…" : "Undo"}
            </button>
          </>
        )}
      </p>
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

/** Right after removing someone: what was removed, and Undo until it's too late (undo_team_removals). */
function JustRemoved({
  removed,
  tz,
  spots,
  canUndo = true,
  onTeam,
}: {
  removed: Removal[];
  tz: string;
  spots: SpotsNow | null;
  canUndo?: boolean;
  /** Still on the team another way (another event): putting them back needs no license, as undo_team_removals rules. */
  onTeam?: (email: string) => boolean;
}) {
  const { pending, error, run } = useRun();
  const groups = undoGroups(useUndoable(removed));
  if (!groups.length) return null;
  return (
    <>
      {groups.map((rs) => {
        const until = rs.map((r) => r.undoUntil!).sort()[0];
        const what = rs.map((r) => (r.event ? r.event.name : "every event"));
        const can = canUndoGroup(rs, spots, canUndo, onTeam);
        return (
          <div
            key={rs[0].id}
            role="group"
            aria-label={`Just removed ${rs[0].name}`}
            className={`${CALM_NOTE} flex items-center justify-between gap-3`}
          >
            <div>
              <p>
                <strong className="font-semibold">{rs[0].name}</strong> removed
                from {listAnd(what)}.
              </p>
              {can && (
                <p className="text-muted">
                  You can undo this until {formatTime(until, tz)}.
                </p>
              )}
              {/* A refused Undo says why, in the database's words (built check row 15). */}
              {error && (
                <p role="alert" className="mt-1 font-medium text-danger">
                  {error}
                </p>
              )}
            </div>
            {can && (
              <button
                type="button"
                aria-disabled={pending || undefined}
                aria-label={`Undo: put ${rs[0].name} back`}
                onClick={() =>
                  run(
                    () => undoRemoval(rs.map((r) => r.id)),
                    (r) => r.message && toast(r.message),
                  )
                }
                className={`${outlineBtn} shrink-0`}
              >
                {pending ? "Undoing…" : "Undo"}
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}

function InviteRow({
  inv,
  tz,
  onOpen,
  here,
}: {
  inv: Invite;
  tz: string;
  onOpen: () => void;
  here?: boolean;
}) {
  const role = inv.asHost ? "Co-host" : ROLE[inv.role ?? "section_lead"];
  return (
    <Row
      onOpen={onOpen}
      name={inv.email}
      invite
      here={here}
      pill={role}
      role={
        <span className="text-muted">
          {inv.job
            ? `To lead ${inv.job}`
            : inv.asHost
              ? "Every event"
              : inv.role === "co_host"
                ? "This event only"
                : ""}
        </span>
      }
      status={
        inv.expired ? (
          <span>
            <Diamond /> Link expired {dayOf(inv.expiresAt, tz)}
          </span>
        ) : (
          <span className="text-muted">
            Invited {dayOf(inv.sentAt ?? inv.createdAt, tz)}
          </span>
        )
      }
    />
  );
}

/** One event's team: what waits at the top, then everyone on it by role, then invitations. */
function EventTeam({
  event: e,
  people: all,
  invites: allInvites,
  tz,
  open,
  needs = null,
  gaps = [],
  me,
  onPerson,
  onInvite,
  isHere,
  pill,
  foot,
  gone,
}: {
  event: TeamEvent;
  people: Person[];
  invites: Invite[];
  tz: string;
  open: boolean;
  /** What waits on it, for the folded card ("1 job needs a Coordinator"). */
  needs?: string | null;
  gaps?: { job: string; invite: () => void }[];
  me?: string;
  onPerson: (id: string) => void;
  onInvite: (id: string) => void;
  isHere: (id: string) => boolean;
  pill?: string;
  foot?: ReactNode;
  /** "Colin Reyes removed · Undo" where a row was, until Undo ends (re-check R9). */
  gone?: Gone[];
}) {
  const roleHere = (p: Person) => p.roles.find((r) => r.event.id === e.id)!;
  const people = all
    .filter((p) => p.roles.some((r) => r.event.id === e.id))
    .sort(
      (a, b) =>
        ORDER[roleHere(a).role] - ORDER[roleHere(b).role] ||
        nameOf(a.profile).localeCompare(nameOf(b.profile)),
    );
  const invites = allInvites.filter((i) => i.event?.id === e.id);
  const leads = people
    .filter((p) => roleHere(p).role === "volunteer_director")
    .map((p) => nameOf(p.profile));
  const coords = people.filter(
    (p) => roleHere(p).role === "section_lead",
  ).length;
  const count = [
    people.length ? plural(people.length, "person", "people") : null,
    invites.length ? plural(invites.length, "invitation", "invitations") : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <EventFold
      name={e.name}
      open={open}
      head={
        <EventHead
          name={e.name}
          date={e.starts_on}
          past={e.ended}
          pill={pill}
          meta={`${when(e.starts_on)}${count ? ` · ${count}` : ""}`}
        />
      }
      folded={
        <p>
          {leads.length
            ? `Volunteer Lead: ${listAnd(leads)}`
            : "No Volunteer Lead"}{" "}
          · {plural(coords, "Coordinator", "Coordinators")}
          {needs && (
            <strong className="font-semibold">
              {" "}
              · <Diamond /> {needs}
            </strong>
          )}
        </p>
      }
    >
      <div className="border-t border-border">
        {gaps.map((g) => (
          <div
            key={g.job}
            className="flex flex-col gap-2 border-b border-border bg-warning-soft/40 px-4 py-3 text-sm leading-6 sm:flex-row sm:items-center sm:justify-between"
          >
            <p>
              <Diamond /> <strong className="font-semibold">{g.job}</strong> has
              no Coordinator
            </p>
            <button
              type="button"
              onClick={g.invite}
              className={`${outlineBtn} shrink-0`}
            >
              Invite a Coordinator
            </button>
          </div>
        ))}
        <List>
          {inPlace(
            people.map((p) => ({
              role: roleHere(p).role,
              name: nameOf(p.profile),
              p,
            })),
            gone,
            ({ p }) => {
              const r = roleHere(p);
              const others = p.roles.filter(
                (x) => x.event.id !== e.id && !x.event.ended,
              ).length;
              return (
                <Row
                  key={p.userId}
                  onOpen={() => onPerson(p.userId)}
                  here={isHere(p.userId)}
                  name={`${nameOf(p.profile)}${p.userId === me ? " (you)" : ""}`}
                  pill={ROLE[r.role]}
                  role={
                    <span className="text-muted">
                      {r.role === "section_lead"
                        ? r.jobs.length
                          ? `Leads ${r.jobs.join(", ")}`
                          : "No job yet"
                        : r.role === "co_host"
                          ? "This event only"
                          : ""}
                    </span>
                  }
                  status={
                    others > 0 && !me ? (
                      <span className="text-muted">
                        Also on {plural(others, "other event", "other events")}
                      </span>
                    ) : undefined
                  }
                />
              );
            },
          )}
          {invites.map((i) => (
            <InviteRow
              key={i.id}
              inv={i}
              tz={tz}
              onOpen={() => onInvite(i.id)}
              here={isHere(i.id)}
            />
          ))}
        </List>
        {foot && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border px-4 py-3">
            {foot}
          </div>
        )}
      </div>
    </EventFold>
  );
}

function PastEvents({
  pastEvents,
  searching,
  goneOn,
  onOpen,
  isHere,
}: {
  pastEvents: HostView["pastEvents"];
  /** While searching, only the matches, shown open like the sections above (re-check R2). */
  searching: boolean;
  /** "Colin Reyes removed · Undo" where the row was (re-check R9). */
  goneOn: (eventId: string) => Gone[];
  onOpen: (userId: string, eventId: string) => void;
  isHere: (id: string, eventId: string) => boolean;
}) {
  const latest = pastEvents[0];
  return (
    <Fold
      id="past"
      title="Past events"
      // Events, like "Event teams · 5 events" beside it (L38).
      count={plural(pastEvents.length, "event", "events")}
      open={false}
      canFold={!searching}
      info={[
        "About past events",
        <p key="p">
          Volunteer Leads and Coordinators on finished events don&apos;t use a
          license. They keep access for 10 days after the event, then it ends.
          To end it sooner, open their row and choose Remove.
        </p>,
      ]}
      folded={
        latest.event.accessOpen ? (
          <p>
            {plural(latest.people.length, "person", "people")} can still see{" "}
            {latest.event.name} until{" "}
            <strong className="font-semibold whitespace-nowrap">
              {day(latest.event.accessUntil)}
            </strong>
          </p>
        ) : (
          <p>
            Most recent: {latest.event.name}, {when(latest.event.ends_on)}
          </p>
        )
      }
    >
      {pastEvents.map(({ event: e, people }) => (
        <article
          key={e.id}
          className="overflow-hidden rounded-lg border border-border bg-surface shadow-card"
        >
          <div className="p-4">
            <EventHead
              name={e.name}
              date={e.starts_on}
              past
              meta={
                <>
                  {when(e.starts_on)}
                  <span className="mt-1 block text-foreground">
                    {e.accessOpen
                      ? "Volunteer Leads and Coordinators can see this until"
                      : "Volunteer Leads and Coordinators could see this until"}{" "}
                    {day(e.accessUntil)}
                  </span>
                </>
              }
            />
          </div>
          <div className="border-t border-border">
            <List>
              {/* Volunteer Leads first, then Coordinators, as on an event's team (built check row 19). */}
              {inPlace(
                people.map((p) => ({
                  role: roleOn(p, e.id).role,
                  name: nameOf(p.profile),
                  p,
                })),
                goneOn(e.id),
                ({ p }) => {
                  const r = roleOn(p, e.id);
                  return (
                    <Row
                      key={p.userId}
                      onOpen={() => onOpen(p.userId, e.id)}
                      here={isHere(p.userId, e.id)}
                      name={nameOf(p.profile)}
                      pill={ROLE[r.role]}
                      role={
                        <span className="text-muted">
                          {r.jobs.length ? `Led ${r.jobs.join(", ")}` : ""}
                        </span>
                      }
                    />
                  );
                },
              )}
            </List>
          </div>
        </article>
      ))}
    </Fold>
  );
}

/** Someone's role on one event. */
const roleOn = (p: Person, eventId: string) =>
  p.roles.find((x) => x.event.id === eventId)!;

function Gone({
  removed,
  tz,
  info,
  onOpen,
  isHere,
  open = false,
}: {
  removed: Removal[];
  tz: string;
  info: string;
  onOpen: (id: string) => void;
  isHere: (id: string) => boolean;
  open?: boolean;
}) {
  const latest = removed[0];
  return (
    <Fold
      id="gone"
      title="Removed or left recently"
      count={removed.length}
      open={open}
      info={["About removed or left recently", <p key="g">{info}</p>]}
      folded={
        <p>
          Most recent: {latest.name}, {latest.left ? "left" : "removed"}{" "}
          {dayOf(latest.removedAt, tz)}
        </p>
      }
    >
      <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
        <List>
          {removed.map((g) => (
            <Row
              key={g.id}
              onOpen={() => onOpen(g.id)}
              here={isHere(g.id)}
              name={g.name}
              pill={ROLE[g.role]}
              role={
                <span className="text-muted">
                  {g.event ? g.event.name : "Every event"}
                </span>
              }
              status={
                <span className="text-muted">{`${g.left ? "Left" : "Removed"} ${dayOf(g.removedAt, tz)}`}</span>
              }
            />
          ))}
        </List>
      </div>
    </Fold>
  );
}

/** How your last offer of the Account Host role ended (shown for a week). */
function offerOutcome(
  o: NonNullable<HostView["lastOffer"]>,
  isAccountHost: boolean,
) {
  const on = day(o.on);
  const who = <strong className="font-semibold">{o.name}</strong>;
  const still = isAccountHost
    ? " You're still the Account Host, and can offer the role again any time."
    : "";
  switch (o.outcome) {
    case "accepted":
      return (
        <>
          {who} accepted your offer on {on} and is the Account Host now.
        </>
      );
    case "declined":
      return (
        <>
          {who} declined your offer of the Account Host role on {on}.{still}
        </>
      );
    case "expired":
      return (
        <>
          Your offer to {who} expired on {on}.{still}
        </>
      );
    case "left":
      return (
        <>
          Your offer to {who} ended on {on}, when they stopped being a co-host.
        </>
      );
    case "ended":
      return (
        <>
          Your offer to {who} ended on {on}, when you removed them for a moment.
          {still}
        </>
      );
  }
}

/** A co-host offered the Account Host role: what changes, and Accept or Decline right here. */
function OfferToMe({
  offer,
  orgName,
}: {
  offer: NonNullable<HostView["offerToMe"]>;
  orgName: string;
}) {
  const { pending, error, run } = useRun();
  const [asking, setAsking] = useState(false);
  return (
    <section
      aria-labelledby="offer-heading"
      className="space-y-3 rounded-lg border border-brand/40 bg-brand-soft px-4 py-4"
    >
      <h2 id="offer-heading" className="text-lg font-semibold">
        {offer.from} offered you the Account Host role
      </h2>
      <Points
        items={[
          `You'd invite and remove ${orgName}'s co-hosts, get and renew the package, and could hand the role on later`,
          "The package stays as it is until it ends. After that, renewing it is up to you",
          "Your access to events stays the same",
          `${offer.from} would become a co-host. Once you accept, they can't take the role back. Only you could offer it to them again`,
          `Nothing changes until you accept. The offer is open through ${when(offer.expiresOn)}`,
        ]}
      />
      <DrawerError error={error} />
      {asking ? (
        <div className="space-y-2">
          <p className="text-sm leading-6">
            Decline the Account Host role? {offer.from} stays the Account Host,
            and we&apos;ll let them know. You stay a co-host.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAsking(false)}
              className={outlineBtn}
            >
              Keep the offer open
            </button>
            <button
              type="button"
              aria-disabled={pending || undefined}
              onClick={() => run(() => declineAccountHost(offer.token))}
              className={filledBtn}
            >
              {pending ? "Declining…" : "Decline"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-disabled={pending || undefined}
            onClick={() => run(() => acceptAccountHost(offer.token))}
            className={filledBtn}
          >
            {pending ? "Accepting…" : "Accept and become Account Host"}
          </button>
          <button
            type="button"
            onClick={() => setAsking(true)}
            className={outlineBtn}
          >
            Decline…
          </button>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// The host page's drawers
// ---------------------------------------------------------------------------------------------

type DrawerView = {
  title: string;
  /** Above the title: a confirm's way back ("← Lena Okafor"), as drawn (owner decision B9). */
  top?: ReactNode;
  body: ReactNode;
  foot?: ReactNode;
  /** The form the keyboard's Send key submits (L40). */
  form?: string;
};

/**
 * The one drawer: its words come from what's open. Its heading takes focus when what's in it changes. `asking`: closing
 * with an invitation half filled in asks first, in the drawer's own foot (L3).
 */
function TeamDrawer({
  d,
  view,
  onClose,
  asking,
}: {
  d: D | null;
  view: DrawerView | null;
  onClose: () => void;
  asking?: ReactNode;
}) {
  const key = d ? JSON.stringify(d) : "";
  useEffect(() => {
    if (!key) return;
    document
      .querySelector<HTMLElement>("dialog[data-setup-drawer][open] h2")
      ?.focus();
  }, [key]);
  return (
    <SetupDrawer
      open={!!d && !!view}
      title={view?.title ?? ""}
      above={view?.top}
      onClose={onClose}
      foot={view?.foot}
      asking={asking}
      // The phone keyboard's Send key in the last box (the email) sends, as the drawer's button does (L40). When Send
      // isn't ready yet (no role chosen), the keyboard closes instead, so the choice and its reason are in view.
      onEnter={view?.form ? () => submitForm(view.form!) : undefined}
      enterHint="send"
    >
      <div data-team-drawer>{view?.body}</div>
    </SetupDrawer>
  );
}

/** Closing with an invitation half filled in (L3): asked in the same drawer, "Keep editing" first. */
function useDiscard(d: D | null, foot: FormFoot) {
  const [asking, setAsking] = useState(false);
  // `close` is the drawer's own (it resets this too).
  const filling = !!d && (d.k === "invite" || d.k === "make") && foot.dirty;
  // Close, Escape, a tap outside, and the phone's Back: ask first when something's typed or chosen. While asking, they
  // go back to the invitation.
  const tryClose = (close: () => void) => {
    if (asking) return setAsking(false);
    if (filling) return setAsking(true);
    close();
  };
  const ask = (close: () => void) =>
    asking && filling ? (
      <div role="alert" className="space-y-2">
        <p className="text-sm font-semibold">
          <Diamond /> Discard this invitation?
        </p>
        <p className="text-sm text-muted">
          What you typed and chose isn&apos;t sent or saved
        </p>
        <button
          type="button"
          onClick={() => setAsking(false)}
          className={`${filledBtn} w-full`}
        >
          Keep editing
        </button>
        <button
          type="button"
          onClick={() => {
            setAsking(false);
            close();
          }}
          className={`${dangerOutline} w-full`}
        >
          Discard invitation
        </button>
      </div>
    ) : undefined;
  return { tryClose, ask, reset: () => setAsking(false) };
}

function submitForm(formId: string) {
  const form = document.getElementById(formId);
  if (!(form instanceof HTMLFormElement)) return;
  // A Send that isn't ready moves focus to the first missing part itself (re-check R3), which closes the keyboard when
  // that's a choice (owner decision B8). Focus never drops to the page.
  form.requestSubmit();
}

const contact = (
  email: string,
  phone?: string | null,
): [string, ReactNode][] => [
  [
    "Email",
    <a key="e" href={`mailto:${email}`} className={LINK}>
      {email}
    </a>,
  ],
  ...(phone
    ? ([
        [
          "Phone",
          <a key="p" href={`tel:${phone}`} className={LINK}>
            {formatPhone(phone)}
          </a>,
        ],
      ] as [string, ReactNode][])
    : []),
];

const licenseWords = (max: number | null) =>
  `We'll email them a link that works for ${LINK_DAYS} days.${max !== null ? " Uses 1 license unless they're already on your team." : ""}`;

function HostDrawer({
  d,
  setD,
  view,
  me,
  s,
  onCanceled,
}: {
  d: D | null;
  setD: (d: D | null) => void;
  view: HostView;
  me: string;
  s: SpotsNow;
  onCanceled: (email: string) => void;
}) {
  const { org, isAccountHost } = view;
  const tz = org.timezone;
  const full = s.max !== null && s.used >= s.max;
  const over = s.max !== null && s.used > s.max;
  const accountHost = view.accountHost
    ? nameOf(view.accountHost.profile)
    : "the Account Host";
  const act = useRun();
  const [notify, setNotify] = useState(true);
  const [pick, setPick] = useState("");
  const [foot, setFoot] = useState<FormFoot>(NOT_READY);
  const discard = useDiscard(d, foot);
  const close = () => {
    act.setError(null);
    discard.reset();
    setFoot(NOT_READY);
    setD(null);
  };
  const go = (next: D) => {
    act.setError(null);
    discard.reset();
    setNotify(true);
    setPick("");
    setD(next);
  };
  const onTeam = (email: string) =>
    [
      ...view.people.map((p) => p.profile.email),
      ...view.hosts.map((h) => h.profile.email),
    ].some((e) => e.toLowerCase() === email.toLowerCase());

  const allInvites = [...view.coHostInvites, ...view.eventInvites];
  const findPerson = (id: string) => view.people.find((p) => p.userId === id);
  const findHost = (id: string) => view.hosts.find((h) => h.userId === id);
  const findInvite = (id: string) => allInvites.find((i) => i.id === id);
  const notifyFd = () => {
    const fd = new FormData();
    if (notify) fd.set("notify", "on");
    return fd;
  };

  let dv: DrawerView | null = null;
  if (d?.k === "invite") {
    dv = full
      ? fullInvite({ view, s, over, accountHost, tz, go, close })
      : inviteView({
          key: JSON.stringify(d.start ?? {}),
          orgId: org.id,
          tz,
          title: d.start?.gap
            ? `Invite a Coordinator for ${view.jobs[d.start.eventId!]?.find((j) => j.id === d.start!.job)?.name ?? "a job"}`
            : "Invite someone",
          roles: inviteRoles(
            isAccountHost
              ? ["every", "one", "lead", "coord"]
              : ["lead", "coord"],
            s.eventStaff,
            isAccountHost ? null : accountHost,
            s.plan || "Free",
          ),
          events: view.upcoming,
          jobs: view.jobs,
          start: d.start,
          max: s.max,
          onTeam: (email, role, eventId) =>
            onTeamWords(view, email, role, eventId),
          onDone: (invited, what, where) =>
            go({ k: "sent", invited, what, where }),
          onOpenInvite: (id) => go({ k: "inv", id }),
          onCancel: close,
          foot,
          onFoot: setFoot,
        });
  } else if (d?.k === "sent") {
    dv = sentView(d, tz, () => go({ k: "invite" }), close);
  } else if (d?.k === "make") {
    dv = {
      title: "Make a team member a co-host",
      foot: (
        <FormFootButtons
          formId="team-make-form"
          foot={foot}
          label="Send co-host invitation"
          onCancel={close}
        />
      ),
      body: (
        <MakeCoHost
          formId="team-make-form"
          onFoot={setFoot}
          orgId={org.id}
          people={[
            ...view.people.map((p) => ({
              key: p.profile.email,
              label: nameOf(p.profile),
              line: [...new Set(p.roles.map((r) => ROLE[r.role]))].join(
                " and ",
              ),
            })),
            ...view.eventInvites
              .filter((i) => !i.expired)
              .map((i) => ({
                key: i.email,
                label: i.email,
                line: `Invited as ${ROLE[i.role ?? "section_lead"]}`,
              })),
          ].filter(
            (x, n, all) =>
              x.key &&
              all.findIndex(
                (y) => y.key.toLowerCase() === x.key.toLowerCase(),
              ) === n,
          )}
          onDone={(invited) =>
            go({
              k: "sent",
              invited,
              what: "Co-host of every event",
              where: `Under Hosts, marked Invited ${dayOf(new Date().toISOString(), tz)}`,
            })
          }
        />
      ),
    };
  } else if (d?.k === "person" || d?.k === "remove" || d?.k === "change") {
    const p = findPerson(d.id);
    if (p) {
      const name = nameOf(p.profile);
      const f = first(name);
      const current = p.roles.filter((r) => !r.event.ended);
      if (d.k === "person") {
        const coHost = current.some((r) => r.role === "co_host");
        dv = {
          title: name,
          body: (
            <div className="space-y-4">
              <Facts items={contact(p.profile.email, p.profile.phone)} />
              <OnEvents
                roles={current}
                link={(e) => ({
                  href: `/dashboard/events/${e.id}/edit?section=team`,
                  label: "Open Team setup",
                })}
              />
            </div>
          ),
          foot: (
            <Foot>
              <button
                type="button"
                onClick={() => go({ k: "remove", id: p.userId, from: d.from })}
                className={dangerOutline}
              >
                Remove…
              </button>
              {coHost && isAccountHost && (
                <button
                  type="button"
                  onClick={() => go({ k: "change", id: p.userId })}
                  className={outlineBtn}
                >
                  Make co-host of every event…
                </button>
              )}
            </Foot>
          ),
        };
      } else if (d.k === "change") {
        const onlyOn = current
          .filter((r) => r.role === "co_host")
          .map((r) => r.event.name);
        dv = {
          title: `Make ${name} a co-host of every event?`,
          top: (
            <BackTo
              name={name}
              onClick={() => go({ k: "person", id: p.userId })}
            />
          ),
          body: (
            <div className="space-y-4">
              <p className="text-sm leading-6">
                Now: co-host of {listAnd(onlyOn)} only.
              </p>
              <p className="text-sm leading-6">
                {f} is already on the team, so this takes effect right away.
              </p>
              <Points
                items={[
                  `${f} sees and runs every event on the account, and any you add later`,
                  "No extra license",
                ]}
              />
              <Notify name={f} checked={notify} onChange={setNotify} />
              <DrawerError error={act.error} />
            </div>
          ),
          foot: (
            <Foot>
              <button
                type="button"
                onClick={() => go({ k: "person", id: p.userId })}
                className={outlineBtn}
              >
                Not now
              </button>
              <button
                type="button"
                aria-disabled={act.pending || undefined}
                onClick={() =>
                  act.run(
                    () =>
                      changeCoHost(
                        org.id,
                        p.userId,
                        name,
                        "every",
                        null,
                        {},
                        notifyFd(),
                      ),
                    (r) => (r.message && toast(r.message), close()),
                  )
                }
                className={filledBtn}
              >
                {act.pending ? "Saving…" : `Make ${f} a co-host of every event`}
              </button>
            </Foot>
          ),
        };
      } else {
        dv = removeView({
          person: p,
          roles: current,
          from: d.from,
          s,
          leadsOf: (ids) =>
            view.people
              .filter(
                (x) =>
                  x.userId !== p.userId &&
                  x.roles.some(
                    (r) =>
                      ids.includes(r.event.id) &&
                      r.role === "volunteer_director",
                  ),
              )
              .map((x) => nameOf(x.profile)),
          alsoTell: isAccountHost ? null : accountHost,
          leavesTeam: (picked) => picked.length === current.length,
          canReplace: s.eventStaff,
          pick,
          setPick,
          notify,
          setNotify,
          act,
          keep: () => go({ k: "person", id: p.userId, from: d.from }),
          done: () => go({ k: "removed", email: p.profile.email, name }),
        });
      }
    }
  } else if (
    d?.k === "host" ||
    d?.k === "offer" ||
    d?.k === "removeHost" ||
    d?.k === "withdraw"
  ) {
    const h = findHost(d.id);
    if (h)
      dv = hostView({
        d,
        h,
        view,
        me,
        s,
        act,
        notify,
        setNotify,
        notifyFd,
        go,
        close,
      });
  } else if (d?.k === "removed") {
    dv = removedView({
      d,
      removals: view.removed,
      tz,
      spots: s,
      canUndo: true,
      onTeam,
      act,
      go,
      close,
    });
  } else if (d?.k === "stop") {
    const name = nameOf(findHost(me)?.profile ?? { full_name: "", email: "" });
    dv = {
      title: "Stop being a co-host?",
      top: (
        <BackTo
          name={`${name} (you)`}
          onClick={() => go({ k: "host", id: me })}
        />
      ),
      body: (
        <div className="space-y-4">
          <Points
            items={[
              `You lose access to every ${org.name} event right away`,
              ...(s.max !== null ? ["A license opens up"] : []),
              ...(view.offerToMe
                ? ["This also ends the Account Host offer"]
                : []),
              `To come back, ask ${accountHost} to invite you again`,
            ]}
          />
          <DrawerError error={act.error} />
        </div>
      ),
      foot: (
        <Foot>
          <button
            type="button"
            onClick={() => go({ k: "host", id: me })}
            className={outlineBtn}
          >
            Stay a co-host
          </button>
          <button
            type="button"
            aria-disabled={act.pending || undefined}
            onClick={() => act.run(() => removeAccountCoHost(org.id, me, name))}
            className={dangerFilled}
          >
            {act.pending ? "Leaving…" : "Stop being a co-host"}
          </button>
        </Foot>
      ),
    };
  } else if (d?.k === "inv" || d?.k === "cancel") {
    const inv = findInvite(d.id);
    if (inv) {
      const canCancel = isAccountHost || !inv.asHost;
      dv =
        d.k === "inv"
          ? inviteDrawer({
              inv,
              tz,
              resent: d.resent,
              canCancel,
              limited: s.max !== null,
              blocked: inv.expired && full,
              act,
              onCancel: () => go({ k: "cancel", id: inv.id }),
              onResent: (r) =>
                go({
                  k: "inv",
                  id: inv.id,
                  resent: {
                    how: r.resend ?? "sent",
                    note: r.message ?? "Sent again.",
                  },
                }),
            })
          : cancelDrawer({
              inv,
              s,
              act,
              keep: () => go({ k: "inv", id: inv.id }),
              done: (email) => {
                onCanceled(email);
                close();
              },
            });
    }
  } else if (d?.k === "past" || d?.k === "pastRemove") {
    const event = view.pastEvents.find((p) => p.event.id === d.eventId);
    const p = event?.people.find((x) => x.userId === d.id);
    if (event && p) {
      const r = p.roles.find((x) => x.event.id === event.event.id)!;
      const name = nameOf(p.profile);
      const again = view.canAdd.staff && view.upcoming.length > 0;
      // During the 10 days after the event, the Account Host and co-hosts can end their access sooner (owner decision 18).
      const canRemove = event.event.accessOpen;
      dv =
        d.k === "pastRemove"
          ? pastRemoveView({
              person: p,
              role: r,
              s,
              stillOnTeam: view.people.some((x) => x.userId === p.userId),
              notify,
              setNotify,
              act,
              keep: () =>
                go({ k: "past", id: p.userId, eventId: event.event.id }),
              done: () => go({ k: "removed", email: p.profile.email, name }),
            })
          : {
              title: name,
              body: (
                <Facts
                  items={[
                    [
                      "Last time",
                      `${ROLE[r.role]} · ${event.event.name}${r.jobs.length ? ` · led ${r.jobs.join(", ")}` : ""}`,
                    ],
                    [
                      event.event.accessOpen
                        ? "Can see it until"
                        : "Could see it until",
                      day(event.event.accessUntil),
                    ],
                    ...contact(p.profile.email, p.profile.phone),
                  ]}
                />
              ),
              foot:
                again || canRemove ? (
                  <Foot>
                    {canRemove && (
                      <button
                        type="button"
                        onClick={() =>
                          go({
                            k: "pastRemove",
                            id: p.userId,
                            eventId: event.event.id,
                          })
                        }
                        className={dangerOutline}
                      >
                        Remove…
                      </button>
                    )}
                    {again && (
                      <button
                        type="button"
                        onClick={() =>
                          go({
                            k: "invite",
                            start: {
                              email: p.profile.email,
                              role:
                                r.role === "volunteer_director"
                                  ? "lead"
                                  : "coord",
                            },
                          })
                        }
                        className={filledBtn}
                      >
                        Invite again…
                      </button>
                    )}
                  </Foot>
                ) : undefined,
            };
    }
  } else if (d?.k === "gone") {
    const g = view.removed.find((x) => x.id === d.id);
    if (g) {
      const staff = g.role !== "co_host";
      const can = staff
        ? view.canAdd.staff && view.upcoming.length > 0
        : isAccountHost && view.canAdd.cohost;
      const start: InviteStart =
        g.role === "co_host"
          ? g.oneEvent && g.event && !g.event.ended
            ? { role: "one", eventId: g.event.id }
            : { role: "every" }
          : {
              role: g.role === "volunteer_director" ? "lead" : "coord",
              eventId: g.event && !g.event.ended ? g.event.id : undefined,
            };
      dv = goneDrawer(g, tz, can, () =>
        go({ k: "invite", start: { ...start, email: g.email } }),
      );
    }
  }
  return (
    <TeamDrawer
      d={dv ? d : null}
      view={dv}
      onClose={() => discard.tryClose(close)}
      asking={discard.ask(close)}
    />
  );
}

/** A person's events, each with its link. */
function OnEvents({
  roles,
  link,
  title,
}: {
  roles: RoleOn[];
  link: (e: TeamEvent) => { href: string; label: string };
  title?: string;
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold">
        {title ?? `On ${plural(roles.length, "event", "events")}`}
      </h3>
      <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
        {roles.map((r) => {
          const l = link(r.event);
          return (
            <li key={`${r.event.id}:${r.role}`}>
              <span className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 basis-48">
                  <span className="block font-semibold">{r.event.name}</span>
                  <span className="block text-muted">
                    {ROLE[r.role]} · {when(r.event.starts_on)}
                    {r.role === "section_lead" &&
                      (r.jobs.length
                        ? ` · leads ${r.jobs.join(", ")}`
                        : " · no job yet")}
                  </span>
                </span>
                <Link
                  href={l.href}
                  className={`${LINK} inline-flex min-h-11 shrink-0 items-center`}
                >
                  {l.label}
                </Link>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Remove someone: one role, or every event they're on as a checkbox, the one the row was on checked (built check row 2).
 * `pick`: the keys chosen ("eventId:role", joined by "|"); "" until the person changes it, "none" for none.
 */
function removeView({
  person: p,
  roles,
  from,
  s,
  leadsOf,
  alsoTell,
  leavesTeam,
  canReplace,
  pick,
  setPick,
  notify,
  setNotify,
  act,
  keep,
  done,
  canUndo = true,
}: {
  person: Person;
  roles: RoleOn[];
  from?: string;
  s: SpotsNow | null;
  leadsOf: (eventIds: string[]) => string[];
  alsoTell: string | null;
  leavesTeam: (picked: RoleOn[]) => boolean;
  /** The package includes Volunteer Leads and Coordinators, so a job left empty can get a new Coordinator. */
  canReplace: boolean;
  pick: string;
  setPick: (v: string) => void;
  notify: boolean;
  setNotify: (v: boolean) => void;
  act: ReturnType<typeof useRun>;
  keep: () => void;
  done: () => void;
  /** Without the account's licenses (a Volunteer Lead or co-host of one event): whether Undo will work. */
  canUndo?: boolean;
}): DrawerView {
  const name = nameOf(p.profile);
  const f = first(name);
  const keyOf = (r: RoleOn) => `${r.event.id}:${r.role}`;
  const pointsFor = (picked: RoleOn[]): ReactNode[] => {
    const all = picked.length === roles.length;
    const rest = roles.filter((r) => !picked.includes(r));
    const jobs = picked.flatMap((r) =>
      r.soleJobs.map((j) => ({ j, e: r.event.name })),
    );
    const byJob = [...new Set(jobs.map((x) => x.j))].map((j) => {
      const n = jobs.filter((x) => x.j === j).length;
      return n > 1
        ? `${j} on ${n} events`
        : picked.length > 1
          ? `${j} on ${jobs.find((x) => x.j === j)!.e}`
          : j;
    });
    const leads = leadsOf(picked.map((r) => r.event.id));
    const told = [
      ...(alsoTell ? [`${alsoTell}, the Account Host`] : []),
      ...(leads.length
        ? [
            `${listAnd(leads)}, the ${picked.length > 1 ? "events'" : "event's"} Volunteer Lead${leads.length > 1 ? "s" : ""}`,
          ]
        : []),
    ];
    const staff = picked.some((r) => r.role !== "co_host");
    const leaves = leavesTeam(picked);
    const undo = s
      ? undoWords(s, staff, leaves, 10)
      : canUndo
        ? {
            text: "You can undo this for 10 minutes, or invite them again later from Removed or left recently",
            strong: false,
          }
        : {
            text: "You can't undo this right now, and they can't be invited again",
            strong: true,
          };
    return [
      all
        ? `${f} loses access${picked.length > 1 ? ` to all ${picked.length} events` : ""} right away`
        : `${f} loses access to ${listAnd(picked.map((r) => r.event.name))} right away, and stays on ${rest.length === 1 ? rest[0].event.name : `the other ${plural(rest.length, "event", "events")}`}`,
      // On a package without Coordinators, nobody new can lead it (built check row 5).
      ...(byJob.length
        ? [
            canReplace
              ? `${listAnd(byJob)} will need a new Coordinator`
              : `${listAnd(byJob)} will have no Coordinator`,
          ]
        : []),
      ...(picked.some((r) => r.soleLead)
        ? [
            "The event will have no Volunteer Lead, so you and your co-hosts run its volunteers",
          ]
        : []),
      ...(!s || s.max === null
        ? []
        : leaves
          ? [freesWords(s)!]
          : [`${f} keeps their license`]),
      ...(told.length ? [`We'll email ${listAnd(told)}`] : []),
      undo.strong ? (
        <strong className="font-semibold">{undo.text}</strong>
      ) : (
        undo.text
      ),
    ];
  };
  const submit = (picked: RoleOn[]) => {
    const fd = new FormData();
    for (const r of picked) fd.append("pick", keyOf(r));
    if (notify) fd.set("notify", "on");
    act.run(() => removeFromEvents(p.userId, name, {}, fd), done);
  };
  const keepBtn = (
    <button type="button" onClick={keep} className={outlineBtn}>
      Keep {f}
    </button>
  );
  const top = <BackTo name={name} onClick={keep} />;
  if (roles.length === 1) {
    const r = roles[0];
    return {
      // Short enough for two lines on a phone (built check row 20).
      title: `Remove ${f} from ${r.event.name}?`,
      top,
      body: (
        <div className="space-y-4">
          <Points items={pointsFor(roles)} />
          <Notify name={f} checked={notify} onChange={setNotify} />
          <DrawerError error={act.error} />
        </div>
      ),
      foot: (
        <Foot>
          {keepBtn}
          <button
            type="button"
            aria-disabled={act.pending || undefined}
            onClick={() => submit(roles)}
            className={dangerFilled}
          >
            {act.pending ? "Removing…" : `Remove from ${r.event.name}`}
          </button>
        </Foot>
      ),
    };
  }
  const here = roles.find((r) => r.event.id === from);
  // Opened from an event: that one checked; from the team list: all of them, as before.
  const chosen =
    pick === ""
      ? here
        ? [keyOf(here)]
        : roles.map(keyOf)
      : pick === "none"
        ? []
        : pick.split("|");
  const picked = roles.filter((r) => chosen.includes(keyOf(r)));
  const toggle = (r: RoleOn) => {
    const next = chosen.includes(keyOf(r))
      ? chosen.filter((k) => k !== keyOf(r))
      : [...chosen, keyOf(r)];
    setPick(next.length ? next.join("|") : "none");
  };
  const button = !picked.length
    ? null
    : picked.length === roles.length
      ? `Remove from all ${roles.length} events`
      : picked.length === 1
        ? `Remove from ${picked[0].event.name}`
        : `Remove from ${picked.length} events`;
  return {
    title: `Remove ${name}?`,
    top,
    body: (
      <div className="space-y-4">
        <fieldset className="space-y-1">
          <legend className="mb-1 text-sm font-medium">Remove {f} from</legend>
          {roles.map((r) => (
            <label key={keyOf(r)} className={RADIO}>
              <input
                type="checkbox"
                checked={chosen.includes(keyOf(r))}
                onChange={() => toggle(r)}
                className="mt-1 size-4 shrink-0 accent-[var(--brand)]"
              />
              <span className="min-w-0">
                <span className="block font-medium">{r.event.name}</span>
                <span className="block text-muted">
                  {ROLE[r.role]} · {when(r.event.starts_on)}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        {picked.length ? (
          <>
            <Points items={pointsFor(picked)} />
            <Notify name={f} checked={notify} onChange={setNotify} />
          </>
        ) : (
          <p id="team-remove-why" className="text-sm text-muted">
            Choose at least one event
          </p>
        )}
        <DrawerError error={act.error} />
      </div>
    ),
    foot: (
      <Foot>
        {keepBtn}
        {button ? (
          <button
            type="button"
            aria-disabled={act.pending || undefined}
            onClick={() => submit(picked)}
            className={dangerFilled}
          >
            {act.pending ? "Removing…" : button}
          </button>
        ) : (
          <button
            type="button"
            aria-disabled
            aria-describedby="team-remove-why"
            className={filledBtn}
          >
            Remove
          </button>
        )}
      </Foot>
    ),
  };
}

/**
 * Remove someone from an event that ended in the last 10 days (owner decision 18): their access ends now instead of on
 * its last day. Nobody's job needs filling, so only they can be told; Undo puts them back as before.
 */
function pastRemoveView({
  person: p,
  role: r,
  s,
  stillOnTeam,
  notify,
  setNotify,
  act,
  keep,
  done,
}: {
  person: Person;
  role: RoleOn;
  s: SpotsNow;
  /** On an event that isn't over too: putting them back needs no license. */
  stillOnTeam: boolean;
  notify: boolean;
  setNotify: (v: boolean) => void;
  act: ReturnType<typeof useRun>;
  keep: () => void;
  done: () => void;
}): DrawerView {
  const name = nameOf(p.profile);
  const f = first(name);
  const e = r.event;
  // A past event's team doesn't use a license, so putting them back needs one free (undo_team_removals).
  const undo = !s.eventStaff
    ? {
        text: `You can't undo this. On the ${s.plan} package, you can't add a Volunteer Lead or Coordinator back.`,
        strong: true,
      }
    : stillOnTeam || canAddNow(s, true)
      ? { text: "You can undo this for 10 minutes", strong: false }
      : {
          text: "You can undo this only if your team ends up under the limit",
          strong: false,
        };
  const submit = () => {
    const fd = new FormData();
    fd.append("pick", `${e.id}:${r.role}`);
    if (notify) fd.set("notify", "on");
    act.run(() => removeFromEvents(p.userId, name, {}, fd), done);
  };
  return {
    title: `Remove ${f} from ${e.name}?`,
    top: <BackTo name={name} onClick={keep} />,
    body: (
      <div className="space-y-4">
        <Points
          items={[
            `${f}'s access to ${e.name} ends right away, not on ${day(e.accessUntil)}`,
            undo.strong ? (
              <strong className="font-semibold">{undo.text}</strong>
            ) : (
              undo.text
            ),
          ]}
        />
        <Notify name={f} checked={notify} onChange={setNotify} />
        <DrawerError error={act.error} />
      </div>
    ),
    foot: (
      <Foot>
        <button type="button" onClick={keep} className={outlineBtn}>
          Keep {f}
        </button>
        <button
          type="button"
          aria-disabled={act.pending || undefined}
          onClick={submit}
          className={dangerFilled}
        >
          {act.pending ? "Removing…" : `Remove from ${e.name}`}
        </button>
      </Foot>
    ),
  };
}

/**
 * Right after removing someone, in the drawer they're looking at (L41): what was removed, and Undo with its deadline.
 * Its heading takes focus, so a screen reader hears it. The note at the top of the page stays as the record.
 */
function removedView({
  d,
  removals,
  tz,
  spots,
  canUndo,
  onTeam,
  act,
  go,
  close,
}: {
  d: Extract<D, { k: "removed" }>;
  removals: Removal[];
  tz: string;
  spots: SpotsNow | null;
  canUndo: boolean;
  onTeam?: (email: string) => boolean;
  act: ReturnType<typeof useRun>;
  go: (d: D) => void;
  close: () => void;
}): DrawerView {
  if (d.undone)
    return {
      title: `${d.name} is back`,
      body: (
        <p
          role="status"
          className="rounded-lg border border-success/40 bg-success-soft px-4 py-3 text-sm leading-6"
        >
          {d.undone}
        </p>
      ),
      foot: (
        <Foot>
          <button type="button" onClick={close} className={filledBtn}>
            Done
          </button>
        </Foot>
      ),
    };
  // Their removals you can still undo, the latest together (removed within a few seconds of each other).
  const mine = removals
    .filter(
      (r) => r.undoUntil && r.email.toLowerCase() === d.email.toLowerCase(),
    )
    .sort((a, b) => b.removedAt.localeCompare(a.removedAt));
  const group = mine.filter(
    (r) =>
      Math.abs(
        new Date(r.removedAt).getTime() - new Date(mine[0].removedAt).getTime(),
      ) < 10_000,
  );
  const what = group.map((r) => (r.event ? r.event.name : "every event"));
  const staff = group.some((r) => r.role !== "co_host");
  const can =
    group.length > 0 &&
    (spots
      ? staff && !spots.eventStaff
        ? false
        : !!onTeam?.(d.email) || canAddNow(spots, staff)
      : canUndo);
  const until = group.map((r) => r.undoUntil!).sort()[0];
  return {
    title: `${d.name} removed`,
    body: (
      <div className="space-y-4">
        <p className="text-sm leading-6">
          {what.length ? `Removed from ${listAnd(what)}.` : "Removed."}
          {can && ` You can undo this until ${formatTime(until, tz)}.`}
        </p>
        <DrawerError error={act.error} />
      </div>
    ),
    foot: (
      <Foot>
        {can && (
          <button
            type="button"
            aria-disabled={act.pending || undefined}
            aria-label={act.pending ? undefined : `Undo: put ${d.name} back`}
            onClick={() =>
              act.run(
                () => undoRemoval(group.map((r) => r.id)),
                (r) => go({ ...d, undone: r.message ?? `${d.name} is back.` }),
              )
            }
            className={outlineBtn}
          >
            {act.pending ? "Undoing…" : "Undo"}
          </button>
        )}
        <button type="button" onClick={close} className={filledBtn}>
          Done
        </button>
      </Foot>
    ),
  };
}

function hostView({
  d,
  h,
  view,
  me,
  s,
  act,
  notify,
  setNotify,
  notifyFd,
  go,
  close,
}: {
  d: Extract<D, { k: "host" | "offer" | "removeHost" | "withdraw" }>;
  h: Host;
  view: HostView;
  me: string;
  s: SpotsNow;
  act: ReturnType<typeof useRun>;
  notify: boolean;
  setNotify: (v: boolean) => void;
  notifyFd: () => FormData;
  go: (d: D) => void;
  close: () => void;
}): DrawerView {
  const { org, isAccountHost } = view;
  const name = nameOf(h.profile);
  const f = first(name);
  const mine = h.userId === me;
  const offered = view.offer?.userId === h.userId ? view.offer : null;
  const top = (
    <BackTo name={name} onClick={() => go({ k: "host", id: h.userId })} />
  );
  const toastClose = (r: ActionState) => {
    if (r.message) toast(r.message);
    close();
  };
  if (d.k === "offer")
    return {
      title: `Offer ${name} the Account Host role?`,
      top,
      body: (
        <div className="space-y-4">
          <Points
            items={[
              `Once ${f} accepts, you can't take it back. Only ${f} could offer it to you again`,
              `${f} would invite and remove co-hosts, get and renew the package, and could hand the role on later`,
              "You'd become a co-host, with the same access to every event",
              `We'll email ${f} a link. ${f} has 14 days to accept. Nothing changes until ${f} does`,
              `The package stays as it is until it ends. After that, renewing it is up to ${f}`,
              ...(view.offer
                ? [
                    `This withdraws your open offer to ${view.offer.name}, and we'll let them know`,
                  ]
                : []),
            ]}
          />
          <DrawerError error={act.error} />
        </div>
      ),
      foot: (
        <Foot>
          <button
            type="button"
            onClick={() => go({ k: "host", id: h.userId })}
            className={outlineBtn}
          >
            Not now
          </button>
          <button
            type="button"
            aria-disabled={act.pending || undefined}
            onClick={() =>
              act.run(
                () => offerAccountHost(org.id, h.userId, name),
                toastClose,
              )
            }
            className={filledBtn}
          >
            {act.pending ? "Sending…" : "Send offer"}
          </button>
        </Foot>
      ),
    };
  if (d.k === "withdraw")
    return {
      title: `Withdraw your offer to ${name}?`,
      top,
      body: (
        <div className="space-y-4">
          <Points
            items={[
              `${f}'s link stops working, and we'll email them that you withdrew it`,
              "You stay the Account Host. You can offer the role again any time",
            ]}
          />
          <DrawerError error={act.error} />
        </div>
      ),
      foot: (
        <Foot>
          <button
            type="button"
            onClick={() => go({ k: "host", id: h.userId })}
            className={outlineBtn}
          >
            Keep the offer
          </button>
          <button
            type="button"
            aria-disabled={act.pending || undefined}
            onClick={() =>
              act.run(
                () => withdrawAccountHostOffer(org.id, h.userId, name),
                toastClose,
              )
            }
            className={filledBtn}
          >
            {act.pending ? "Withdrawing…" : "Withdraw offer"}
          </button>
        </Foot>
      ),
    };
  if (d.k === "removeHost") {
    const frees = freesWords(s);
    const undo = undoWords(s, false, true, 10);
    return {
      title: `Remove ${name} as co-host?`,
      top,
      body: (
        <div className="space-y-4">
          <Points
            items={[
              `${f} loses access to every event right away`,
              ...(frees ? [frees] : []),
              ...(offered ? ["This also ends the Account Host offer"] : []),
              undo.strong ? (
                <strong className="font-semibold">{undo.text}</strong>
              ) : (
                undo.text
              ),
            ]}
          />
          <Notify name={f} checked={notify} onChange={setNotify} />
          <DrawerError error={act.error} />
        </div>
      ),
      foot: (
        <Foot>
          <button
            type="button"
            onClick={() => go({ k: "host", id: h.userId })}
            className={outlineBtn}
          >
            Keep {f}
          </button>
          <button
            type="button"
            aria-disabled={act.pending || undefined}
            onClick={() =>
              act.run(
                () =>
                  removeAccountCoHost(org.id, h.userId, name, {}, notifyFd()),
                () => go({ k: "removed", email: h.profile.email, name }),
              )
            }
            className={dangerFilled}
          >
            {act.pending ? "Removing…" : `Remove ${f}`}
          </button>
        </Foot>
      ),
    };
  }
  return {
    title: mine ? `${name} (you)` : name,
    body: (
      <div className="space-y-4">
        <Facts
          items={[
            [
              "Role",
              h.role === "owner"
                ? "Account Host · everything on the account"
                : "Co-host · every event",
            ],
            ...contact(h.profile.email, h.profile.phone),
          ]}
        />
        {offered && (
          <div className="space-y-2 rounded-md border-l-2 border-brand/40 bg-brand-soft px-3 py-2 text-sm leading-6">
            <p>
              Offered the Account Host role {day(offered.offeredOn)}, open
              through {day(offered.expiresOn)}
            </p>
            {isAccountHost && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-disabled={act.pending || undefined}
                  onClick={() =>
                    act.run(
                      () => resendAccountHostOffer(org.id, name),
                      (r) => r.message && toast(r.message),
                    )
                  }
                  className={outlineBtn}
                >
                  Resend email
                </button>
                <button
                  type="button"
                  onClick={() => go({ k: "withdraw", id: h.userId })}
                  className={outlineBtn}
                >
                  Withdraw offer…
                </button>
              </div>
            )}
          </div>
        )}
        <DrawerError error={act.error} />
      </div>
    ),
    foot: mine ? (
      h.role === "admin" ? (
        <Foot>
          <button
            type="button"
            onClick={() => go({ k: "stop" })}
            className={dangerOutline}
          >
            Stop being a co-host…
          </button>
        </Foot>
      ) : undefined
    ) : isAccountHost && h.role === "admin" ? (
      <Foot>
        <button
          type="button"
          onClick={() => go({ k: "removeHost", id: h.userId })}
          className={dangerOutline}
        >
          Remove…
        </button>
        {!offered && (
          <button
            type="button"
            onClick={() => go({ k: "offer", id: h.userId })}
            className={outlineBtn}
          >
            Offer Account Host role…
          </button>
        )}
      </Foot>
    ) : undefined,
  };
}

/** An invitation: what it's for, its link, Resend or a new link, and Cancel invitation…. */
function inviteDrawer({
  inv,
  tz,
  resent,
  canCancel,
  limited,
  blocked,
  act,
  onCancel,
  onResent,
}: {
  inv: Invite;
  tz: string;
  /** Resend's answer: sent again, or nothing sent because one just went out. */
  resent?: { how: "sent" | "recent"; note: string };
  canCancel: boolean;
  limited: boolean;
  blocked: boolean;
  act: ReturnType<typeof useRun>;
  onCancel: () => void;
  onResent: (r: ResendState) => void;
}): DrawerView {
  const what = inv.asHost
    ? "Co-host of every event"
    : `${ROLE[inv.role ?? "section_lead"]} of ${inv.event?.name ?? "an event"}${inv.job ? `, to lead ${inv.job}` : ""}`;
  return {
    title: inv.email,
    body: (
      <div className="space-y-4">
        {resent?.how === "sent" && (
          <p
            role="status"
            className="rounded-lg border border-success/40 bg-success-soft px-4 py-3 text-sm leading-6"
          >
            <strong className="font-semibold">Sent again.</strong> Not there?
            Ask them to check spam, or copy the link and send it yourself.
          </p>
        )}
        {/* A tap that found an email just sent sends nothing, and never says it sent (E2). */}
        {resent?.how === "recent" && (
          <p role="status" className={CALM_NOTE}>
            {resent.note}
          </p>
        )}
        {inv.expired && !resent && (
          <p className="text-sm leading-6">
            <Diamond /> Expired before they accepted. A new link works for{" "}
            {LINK_DAYS} days.
          </p>
        )}
        <Facts
          items={[
            ["Invited as", what],
            [
              "Sent",
              inv.sentAt
                ? `${dayOf(inv.sentAt, tz)}${resent?.how === "sent" ? " (again)" : ""}`
                : "Not sent yet",
            ],
            [
              inv.expired ? "Link expired" : "Link works until",
              dayOf(inv.expiresAt, tz),
            ],
          ]}
        />
        {!inv.expired && (
          <p className="text-sm leading-6 text-muted">
            To change this, cancel and invite again.
          </p>
        )}
        {!inv.expired && limited && (
          <p className="text-sm leading-6 text-muted">
            Uses a license until they accept or you cancel it.
          </p>
        )}
        {blocked && (
          <p className="text-sm text-muted">
            Free a license to send a new link.
          </p>
        )}
        <DrawerError error={act.error} />
      </div>
    ),
    foot: (
      <Foot>
        {canCancel && (
          <button type="button" onClick={onCancel} className={dangerOutline}>
            Cancel invitation…
          </button>
        )}
        {!inv.expired && (
          <CopyLink
            url={inv.link}
            ariaLabel={`Copy link for ${inv.email}`}
            className={outlineBtn}
          />
        )}
        {!blocked && !resent && (
          <button
            type="button"
            aria-disabled={act.pending || undefined}
            onClick={() =>
              act.run(
                () => resendTeamInvitation(inv.id),
                (r) => onResent(r as ResendState),
              )
            }
            className={filledBtn}
          >
            {act.pending
              ? "Sending…"
              : inv.expired
                ? "Send a new link"
                : "Resend invitation"}
          </button>
        )}
      </Foot>
    ),
  };
}

function cancelDrawer({
  inv,
  s,
  act,
  keep,
  done,
  canAgain,
}: {
  inv: Invite;
  s: SpotsNow | null;
  act: ReturnType<typeof useRun>;
  keep: () => void;
  done: (email: string) => void;
  canAgain?: boolean;
}): DrawerView {
  const staff = !inv.asHost && inv.role !== "co_host";
  const frees = s ? freesWords(s) : null;
  const again = s ? canAddNow(s, staff, true) : (canAgain ?? true);
  return {
    title: `Cancel the invitation for ${inv.email}?`,
    top: <BackTo name={inv.email} onClick={keep} />,
    body: (
      <div className="space-y-4">
        <Points
          items={[
            "Their link stops working right away",
            ...(frees ? [frees] : []),
            again ? (
              "You can invite them again any time"
            ) : s && staff && !s.eventStaff ? (
              <strong className="font-semibold">
                You can&apos;t undo this. On the {s.plan} package you can&apos;t
                send a new one
              </strong>
            ) : (
              "You can invite them again once your team is under the limit"
            ),
          ]}
        />
        <DrawerError error={act.error} />
      </div>
    ),
    foot: (
      <Foot>
        <button type="button" onClick={keep} className={outlineBtn}>
          Keep invitation
        </button>
        <button
          type="button"
          aria-disabled={act.pending || undefined}
          onClick={() =>
            act.run(
              () => cancelTeamInvitation(inv.id),
              () => done(inv.email),
            )
          }
          className={dangerFilled}
        >
          {act.pending ? "Canceling…" : "Cancel invitation"}
        </button>
      </Foot>
    ),
  };
}

function goneDrawer(
  g: Removal,
  tz: string,
  can: boolean,
  again: () => void,
): DrawerView {
  const who = {
    co_host: "co-hosts",
    volunteer_director: "Volunteer Leads",
    section_lead: "Coordinators",
  }[g.role];
  return {
    title: g.name,
    body: (
      <div className="space-y-4">
        <Facts
          items={[
            [g.left ? "Left" : "Removed", dayOf(g.removedAt, tz)],
            [
              "Was",
              g.event
                ? `${ROLE[g.role]} of ${g.event.name}${g.jobs.length ? `, leading ${listAnd(g.jobs)}` : ""}`
                : "Co-host of every event",
            ],
            ...contact(g.email),
          ]}
        />
        {!can && (
          <p className="text-sm leading-6">
            You can&apos;t add {who} right now, so they can&apos;t be invited
            again.
          </p>
        )}
      </div>
    ),
    foot: can ? (
      <Foot>
        <button type="button" onClick={again} className={filledBtn}>
          Invite again…
        </button>
      </Foot>
    ) : undefined,
  };
}

/** Full or over: Invite says why, lists open invitations, and offers what still works. */
function fullInvite({
  view,
  s,
  over,
  accountHost,
  tz,
  go,
  close,
}: {
  view: HostView;
  s: SpotsNow;
  over: boolean;
  accountHost: string;
  tz: string;
  go: (d: D) => void;
  close: () => void;
}): DrawerView {
  const open = [...view.coHostInvites, ...view.eventInvites].filter(
    (i) => !i.expired,
  );
  const n = toGo(s.used, s.max!);
  return {
    title: "Invite someone",
    body: (
      <div className="space-y-4">
        <p className="text-sm leading-6">
          {over ? (
            <>
              Your team uses {s.used} licenses, and the {s.plan} package
              includes {s.max}. To invite someone new, remove{" "}
              {plural(n, "person or invitation", "people or invitations")}{" "}
              first.{" "}
              {view.isAccountHost ? (
                <>
                  Or write to us at <EmailLink subject={SUBJECT_LICENSES} />{" "}
                  about a package with more licenses.
                </>
              ) : (
                `Or ask ${accountHost} about a package with more licenses.`
              )}
            </>
          ) : (
            "Your team is full. To invite someone new, remove someone or cancel an invitation first."
          )}
        </p>
        {open.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold">
              Open invitations · {open.length}
            </h3>
            <ul className="mt-2 divide-y divide-border overflow-hidden rounded-lg border border-border">
              {open.map((i) => (
                <Row
                  key={i.id}
                  stack
                  onOpen={() => go({ k: "inv", id: i.id })}
                  name={i.email}
                  invite
                  pill={i.asHost ? "Co-host" : ROLE[i.role ?? "section_lead"]}
                  role={
                    <span className="text-muted">
                      {i.job
                        ? `To lead ${i.job}`
                        : (i.event?.name ?? "Every event")}
                    </span>
                  }
                  status={
                    <span className="text-muted">
                      Invited {dayOf(i.sentAt ?? i.createdAt, tz)}
                    </span>
                  }
                />
              ))}
            </ul>
          </div>
        )}
        {view.isAccountHost &&
          (view.people.length > 0 || view.eventInvites.length > 0) && (
            <MakeCoHostButton onClick={() => go({ k: "make" })} />
          )}
        <button
          type="button"
          onClick={() => {
            close();
            setTimeout(() => {
              const h =
                document.getElementById("events-h") ??
                document.getElementById("hosts-h");
              h?.scrollIntoView({ block: "start" });
              h?.focus();
            }, 50);
          }}
          className={`${LINK} inline-flex min-h-11 items-center text-sm`}
        >
          See everyone on your team
        </button>
      </div>
    ),
  };
}

function sentView(
  d: Extract<D, { k: "sent" }>,
  tz: string,
  again: () => void,
  close: () => void,
): DrawerView {
  const { invited } = d;
  const until = dayOf(invited.expiresAt, tz);
  return {
    // A title that follows a failure names the failure (L41).
    title: invited.sent ? "Invitation sent" : "Email didn't go out",
    body: (
      <div className="space-y-4">
        {invited.sent ? (
          <p
            role="status"
            className="rounded-lg border border-success/40 bg-success-soft px-4 py-3 text-sm leading-6"
          >
            <strong className="font-semibold">Sent to {invited.email}.</strong>{" "}
            Their link works until {until}.
          </p>
        ) : (
          <p
            role="alert"
            className="rounded-lg border border-warning/50 bg-warning-soft px-4 py-3 text-sm leading-6"
          >
            <Diamond />{" "}
            <strong className="font-semibold">
              The invitation is saved, but the email didn&apos;t send.
            </strong>{" "}
            Tap Copy link and send it to {invited.email} yourself.
          </p>
        )}
        <Facts
          items={[
            ["Invited as", d.what],
            ["Where they show", d.where],
            ...(invited.sent
              ? []
              : ([["Link works until", until]] as [string, ReactNode][])),
          ]}
        />
      </div>
    ),
    foot: invited.sent ? (
      <Foot>
        <button type="button" onClick={again} className={outlineBtn}>
          Invite someone else
        </button>
        <button type="button" onClick={close} className={filledBtn}>
          Done
        </button>
      </Foot>
    ) : (
      <Foot>
        <button type="button" onClick={close} className={outlineBtn}>
          Done
        </button>
        {invited.link && (
          <CopyLink
            url={invited.link}
            ariaLabel={`Copy link for ${invited.email}`}
            className={filledBtn}
          />
        )}
      </Foot>
    ),
  };
}

/** Someone already on the team, in words that point to their row (the viewer can see it); null when they aren't. */
function onTeamWords(
  view: HostView,
  email: string,
  role: RoleKey,
  eventId: string | null,
): string | null {
  const e = email.trim().toLowerCase();
  const host = view.hosts.find((h) => h.profile.email.toLowerCase() === e);
  if (host)
    return `${nameOf(host.profile)} is already ${host.role === "owner" ? "the Account Host" : "a co-host of every event"}. Use a different email, or open their row to make changes.`;
  if (role === "every") return null;
  const staffRole: StaffRole =
    role === "one"
      ? "co_host"
      : role === "lead"
        ? "volunteer_director"
        : "section_lead";
  const p = view.people.find((x) => x.profile.email.toLowerCase() === e);
  const r = p?.roles.find(
    (x) => x.event.id === eventId && x.role === staffRole,
  );
  return p && r
    ? `${nameOf(p.profile)} is already ${ROLE[r.role]} of ${r.event.name}. Use a different email, or open their row to make changes.`
    : null;
}

// ---------------------------------------------------------------------------------------------
// Invite: only the roles this person may invite, Event for one-event roles, Job for Coordinators
// ---------------------------------------------------------------------------------------------

/** Where Invite (or Make a co-host) stands, for its foot: Send isn't ready until there's what it needs. */
type FormFoot = {
  ready: boolean;
  pending: boolean;
  why: string | null;
  tried: boolean;
  /** Something typed or chosen (L3). */ dirty: boolean;
};
const NOT_READY: FormFoot = {
  ready: false,
  pending: false,
  why: null,
  tried: false,
  dirty: false,
};

type RoleChoice = {
  key: RoleKey;
  label: string;
  line: string;
  closed?: boolean;
  oneEvent?: boolean;
  job?: boolean;
};
const ROLES: Record<RoleKey, RoleChoice> = {
  every: {
    key: "every",
    label: "Co-host of every event",
    line: "Runs every event. Can't invite or remove co‑hosts, or delete events",
  },
  one: {
    key: "one",
    label: "Co-host of one event",
    line: "Runs one event. Can't invite or remove co‑hosts, or delete events",
    oneEvent: true,
  },
  lead: {
    key: "lead",
    label: "Volunteer Lead",
    line: "Runs volunteers for one event",
    oneEvent: true,
  },
  coord: {
    key: "coord",
    label: "Coordinator",
    line: "Leads one job on the day, like parking or the gate",
    oneEvent: true,
    job: true,
  },
};
/** The roles offered, with Volunteer Lead and Coordinator closed (still focusable) when the package doesn't include them. */
function inviteRoles(
  keys: RoleKey[],
  eventStaff: boolean,
  askName: string | null,
  plan = "Free",
) {
  const roles = keys.map((k) => ({
    ...ROLES[k],
    closed: !eventStaff && (k === "lead" || k === "coord"),
  }));
  const closedWhy = eventStaff ? null : askName ? (
    `On the ${plan} package, you can't add new Volunteer Leads or Coordinators. To add them, ask ${askName} about a package that includes them.`
  ) : (
    <>
      On the {plan} package, you can&apos;t add new Volunteer Leads or
      Coordinators. To add them, {ACCOUNT_PAGE}.
    </>
  );
  return { roles, closedWhy };
}

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function inviteView(o: {
  key: string;
  orgId: string;
  tz: string;
  title: string;
  roles: { roles: RoleChoice[]; closedWhy: ReactNode };
  events: TeamEvent[];
  jobs: EventJobs;
  fixedEvent?: string;
  start?: InviteStart;
  max: number | null;
  onTeam?: (
    email: string,
    role: RoleKey,
    eventId: string | null,
  ) => string | null;
  onDone: (
    invited: NonNullable<TeamInviteState["invited"]>,
    what: string,
    where: string,
  ) => void;
  onOpenInvite: (id: string) => void;
  onCancel: () => void;
  foot: FormFoot;
  onFoot: (f: FormFoot) => void;
}): DrawerView {
  const formId = "team-invite-form";
  return {
    title: o.title,
    form: formId,
    body: <InviteForm {...o} key={o.key} formId={formId} />,
    foot: (
      <FormFootButtons
        formId={formId}
        foot={o.foot}
        label="Send invitation"
        onCancel={o.onCancel}
      />
    ),
  };
}

/** A form's foot: Not now, and its Send, which says it isn't ready (aria-disabled) with the reason outside it (L33). */
function FormFootButtons({
  formId,
  foot,
  label,
  onCancel,
}: {
  formId: string;
  foot: FormFoot;
  label: string;
  onCancel: () => void;
}) {
  return (
    <Foot>
      <button type="button" onClick={onCancel} className={outlineBtn}>
        Not now
      </button>
      <button
        type="submit"
        form={formId}
        aria-disabled={!foot.ready || foot.pending || undefined}
        aria-describedby={foot.why ? `${formId}-why` : undefined}
        className={filledBtn}
      >
        {foot.pending ? "Sending…" : label}
      </button>
    </Foot>
  );
}

function InviteForm({
  formId,
  orgId,
  tz,
  roles: { roles, closedWhy },
  events,
  jobs,
  fixedEvent,
  start,
  max,
  onTeam,
  onDone,
  onOpenInvite,
  onFoot,
}: Parameters<typeof inviteView>[0] & { formId: string }) {
  const open = roles.filter((r) => !r.closed);
  const [role, setRole] = useState<RoleKey | "">(
    start?.role ?? (open.length === 1 && roles.length === 1 ? open[0].key : ""),
  );
  const [eventId, setEventId] = useState(
    fixedEvent ?? start?.eventId ?? (events.length === 1 ? events[0].id : ""),
  );
  const [job, setJob] = useState(start?.job ?? "");
  const [email, setEmail] = useState(start?.email ?? "");
  const [folded, setFolded] = useState(!!start?.gap);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [eventError, setEventError] = useState<string | null>(null);
  const [waitingId, setWaitingId] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, startSend] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const errId = useId();
  // What the drawer opened with, so closing asks only when the person typed or chose something (L3).
  const [opened] = useState(() => ({ role, eventId, job, email }));
  const dirty =
    email.trim() !== opened.email.trim() ||
    role !== opened.role ||
    eventId !== opened.eventId ||
    job !== opened.job;
  const r = roles.find((x) => x.key === role);
  const onlyOne = roles.length === 1;
  // Send is ready only with everything it needs, the event too (built check row 6).
  const needEvent = !!r?.oneEvent && !eventId;
  const ready = email.trim() !== "" && !!r && !r.closed && !needEvent;
  const missingParts = [
    email.trim() ? null : "add an email",
    !r || r.closed
      ? onlyOne
        ? null
        : "choose a role"
      : needEvent
        ? "choose an event"
        : null,
  ].filter((x): x is string => !!x);
  // "Choose an event to send this invitation" (re-check R7): the reason, not the dropdown's own words again.
  const why =
    ready || !missingParts.length
      ? null
      : `${missingParts.join(" and ").replace(/^./, (c) => c.toUpperCase())} to send this invitation`;
  // Cleared for a moment on each Send that isn't ready, so a screen reader reads the hint again (re-check R3).
  const [quiet, setQuiet] = useState(false);
  const ev = events.find((e) => e.id === eventId);
  const gapJob = start?.gap
    ? jobs[eventId]?.find((j) => j.id === start.job)
    : undefined;
  const fixedEv = fixedEvent ?? (start?.gap ? eventId : undefined);
  const fixed = events.find((e) => e.id === fixedEv);
  const jobChoices = (jobs[eventId] ?? [])
    .slice()
    .sort((a, b) => Number(a.led) - Number(b.led));

  // The send button sits in the drawer's foot: tell it where things stand.
  useEffect(
    () => onFoot({ ready, pending, why, tried, dirty }),
    [onFoot, ready, pending, why, tried, dirty],
  );

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTried(true);
    if (!ready || !r) {
      if (pending) return;
      // Focus goes to the first part that's missing, never to the page (re-check R3), and the hint is said again.
      const form = e.currentTarget;
      const first = !email.trim()
        ? form.querySelector<HTMLElement>(`#${CSS.escape(`${errId}-email`)}`)
        : !r || r.closed
          ? (form.querySelector<HTMLElement>(
              'input[name="role"]:not([aria-disabled="true"])',
            ) ?? form.querySelector<HTMLElement>('input[name="role"]'))
          : needEvent
            ? form.querySelector<HTMLElement>(
                `#${CSS.escape(`${errId}-event`)}`,
              )
            : null;
      first?.focus();
      setQuiet(true);
      window.setTimeout(() => setQuiet(false), 150);
      return;
    }
    if (pending) return;
    setEmailError(null);
    setEventError(null);
    setWaitingId(null);
    setError(null);
    const clean = email.trim().toLowerCase();
    if (!EMAIL_OK.test(clean))
      return setEmailError(
        "Check the email address. It should look like name@example.org.",
      );
    if (r.oneEvent && !eventId) return setEventError("Choose an event");
    const already = onTeam?.(clean, r.key, r.oneEvent ? eventId : null);
    if (already) return setEmailError(already);
    const fd = new FormData();
    fd.set("email", clean);
    fd.set("role", r.key);
    if (r.oneEvent) fd.set("eventId", eventId);
    if (r.job && job) fd.set("stationId", job);
    const jobName = r.job
      ? jobs[eventId]?.find((j) => j.id === job)?.name
      : undefined;
    const what =
      r.key === "every"
        ? "Co-host of every event"
        : `${r.key === "one" ? "Co-host" : r.label} of ${ev?.name ?? "the event"}${jobName ? `, to lead ${jobName}` : ""}`;
    const today = dayOf(new Date().toISOString(), tz);
    const where =
      r.key === "every"
        ? `Under Hosts, marked Invited ${today}`
        : `On ${ev?.name ?? "the event"}'s team, marked Invited ${today}`;
    startSend(async () => {
      const res = await inviteToTeam(orgId, {}, fd);
      if (res.error) {
        if (res.fieldErrors?.email) {
          setEmailError(res.fieldErrors.email);
          setWaitingId(res.waitingId ?? null);
        } else setError(res.error);
      } else if (res.invited) onDone(res.invited, what, where);
    });
  };

  return (
    <form id={formId} onSubmit={submit} noValidate className="space-y-5">
      <div>
        <label
          htmlFor={`${errId}-email`}
          className="mb-1.5 block text-sm font-semibold"
        >
          Their email
        </label>
        <Input
          id={`${errId}-email`}
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setEmailError(null);
            setWaitingId(null);
          }}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? errId : undefined}
        />
        {/* Always there, so a new error is read out (build notes: email errors are announced). */}
        <div aria-live="polite">
          {emailError && (
            <p
              id={errId}
              className="mt-1.5 text-sm leading-6 font-medium text-danger"
            >
              {emailError}{" "}
              {waitingId && (
                <button
                  type="button"
                  onClick={() => onOpenInvite(waitingId)}
                  className={`${LINK} inline-flex min-h-11 items-center`}
                >
                  Open their invitation
                </button>
              )}
            </p>
          )}
        </div>
      </div>
      {!onlyOne && folded && r && (
        <p className="flex min-h-11 flex-wrap items-center gap-x-3 text-sm leading-6">
          <span>
            <span className="font-medium">Role:</span> {r.label}
          </span>
          <button
            type="button"
            onClick={() => setFolded(false)}
            aria-label="Change the role"
            className={`-ml-2 inline-flex min-h-11 items-center px-2 ${LINK}`}
          >
            Change
          </button>
        </p>
      )}
      {!onlyOne && !folded && (
        <fieldset className="space-y-1">
          <legend className="mb-1 text-sm font-semibold">
            What will they do?
          </legend>
          {roles.map((x) => (
            <label
              key={x.key}
              className={`${RADIO} ${x.closed ? "cursor-not-allowed" : ""}`}
            >
              <input
                type="radio"
                name="role"
                value={x.key}
                checked={role === x.key}
                aria-disabled={x.closed || undefined}
                onChange={() => !x.closed && setRole(x.key)}
                className="team-radio mt-0.5"
              />
              <span className="min-w-0">
                <span
                  className={`block font-medium ${x.closed ? "text-disabled" : ""}`}
                >
                  {x.label}
                </span>
                <span
                  className={`block ${x.closed ? "text-disabled" : "text-muted"}`}
                >
                  {x.line}
                </span>
              </span>
            </label>
          ))}
          {closedWhy && (
            <p className="px-2 pt-1 text-sm leading-6">{closedWhy}</p>
          )}
        </fieldset>
      )}
      {r?.oneEvent &&
        (fixedEv && fixed ? (
          <p className="text-sm leading-6">
            <span className="font-medium">Event:</span> {fixed.name} ·{" "}
            {when(fixed.starts_on)}
          </p>
        ) : (
          <Field
            label="Event"
            error={eventError ?? undefined}
            errorId={`${errId}-ev`}
          >
            <select
              id={`${errId}-event`}
              value={eventId}
              onChange={(e) => {
                setEventId(e.target.value);
                setJob("");
                setEventError(null);
              }}
              aria-invalid={eventError ? true : undefined}
              aria-describedby={eventError ? `${errId}-ev` : undefined}
              className="min-h-11 w-full rounded-sm border border-field-border bg-surface px-3 text-base"
            >
              <option value="" disabled>
                Choose an event
              </option>
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} · {whenShort(e.starts_on)}
                </option>
              ))}
            </select>
          </Field>
        ))}
      {r?.job && gapJob && (
        <p className="text-sm leading-6">
          <span className="font-medium">Job:</span> {gapJob.name}
        </p>
      )}
      {r?.job && eventId && !gapJob && jobChoices.length > 0 && (
        <Field label="Job to lead (optional)">
          <select
            value={job}
            onChange={(e) => setJob(e.target.value)}
            className="min-h-11 w-full rounded-sm border border-field-border bg-surface px-3 text-base"
          >
            <option value="">Choose later</option>
            {jobChoices.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name} · {j.led ? "has a Coordinator" : "needs a Coordinator"}
              </option>
            ))}
          </select>
        </Field>
      )}
      <p className="text-sm leading-6 text-muted">{licenseWords(max)}</p>
      {/* Always a live region, so a screen reader hears what's missing (built check row 6, re-check R3). */}
      <div aria-live="polite">
        {why && !quiet && (
          <p
            id={`${formId}-why`}
            className={`text-sm ${tried ? "font-medium text-foreground" : "text-muted"}`}
          >
            {why}
          </p>
        )}
      </div>
      <DrawerError error={error} />
    </form>
  );
}

/** Make a team member a co-host: Send waits until someone is chosen. */
function MakeCoHost({
  formId,
  orgId,
  people,
  onDone,
  onFoot,
}: {
  formId: string;
  orgId: string;
  people: { key: string; label: string; line: string }[];
  onDone: (invited: NonNullable<TeamInviteState["invited"]>) => void;
  onFoot: (f: FormFoot) => void;
}) {
  const [who, setWho] = useState("");
  const [tried, setTried] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const why = who ? null : "Choose someone to send the invitation";
  useEffect(
    () => onFoot({ ready: !!who, pending, why, tried, dirty: !!who }),
    [onFoot, who, pending, why, tried],
  );
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!who || pending) return;
    const fd = new FormData();
    fd.set("email", who);
    fd.set("role", "every");
    setError(null);
    start(async () => {
      const r = await inviteToTeam(orgId, {}, fd);
      if (r.error) setError(r.error);
      else if (r.invited) onDone(r.invited);
    });
  };
  return (
    <form id={formId} onSubmit={send} className="space-y-4">
      <fieldset className="space-y-1">
        <legend className="mb-1 text-sm leading-6">
          Choose someone already on your team. They don&apos;t use another
          license.
        </legend>
        {people.map((p) => (
          <label key={p.key} className={RADIO}>
            <input
              type="radio"
              name="who"
              checked={who === p.key}
              onChange={() => setWho(p.key)}
              className="team-radio mt-0.5"
            />
            <span className="min-w-0">
              <span className="block font-medium [overflow-wrap:anywhere]">
                {p.label}
              </span>
              <span className="block text-muted">{p.line}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {why && (
        <p
          id={`${formId}-why`}
          className={`text-sm ${tried ? "font-medium text-foreground" : "text-muted"}`}
        >
          {why}
        </p>
      )}
      <p className="text-sm leading-6 text-muted">
        We&apos;ll email them a link. They become a co-host when they accept.
      </p>
      <InfoLine
        className="text-sm leading-6"
        name="About co-hosts"
        line={<span className="font-medium">What co-hosts can do</span>}
      >
        <p>{CO_HOST_POWERS}</p>
      </InfoLine>
      <DrawerError error={error} />
    </form>
  );
}

// ---------------------------------------------------------------------------------------------
// Someone on an account's event teams: a Volunteer Lead, a co-host of one event, a Coordinator
// ---------------------------------------------------------------------------------------------

function HelperPage({
  roles,
  helper,
  account,
  me,
}: {
  roles: MyRole[];
  helper: HelperView;
  account: TeamAccount | null;
  me: string;
}) {
  const [d, setD] = useState<D | null>(null);
  const tz = roles[0]?.event.timezone || "America/Chicago";
  const ah = helper.accountHost;
  const leads = roles.filter((r) => r.role === "volunteer_director");
  const coHosts = roles.filter((r) => r.role === "co_host");
  const managed = roles.filter((r) => r.team && !r.event.ended);
  const sub = leads.length
    ? "You're a Volunteer Lead"
    : coHosts.length
      ? coHosts.length === 1
        ? "You're a co-host of one event"
        : `You're a co-host of ${coHosts.length} events`
      : "The events you help run";
  const here = (kind: D["k"], id: string) =>
    !!d && d.k === kind && "id" in d && d.id === id;
  const isHere = (id: string) =>
    here("person", id) ||
    here("remove", id) ||
    here("inv", id) ||
    here("cancel", id);

  const leadsLine = (r: MyRole) =>
    r.leads.length ? (
      <>
        {r.leads.length > 1 ? "Volunteer Leads: " : "Volunteer Lead: "}
        {r.leads.map((l, i) => (
          <span key={l.email}>
            {i > 0 && (i === r.leads.length - 1 ? " and " : ", ")}
            <a href={`mailto:${l.email}`} className={LINK}>
              {l.name}
            </a>
          </span>
        ))}
      </>
    ) : (
      "No Volunteer Lead yet"
    );
  const leaveBtn = (r: MyRole) =>
    !r.event.ended && (
      <button
        type="button"
        onClick={() => setD({ k: "leave", eventId: r.event.id })}
        className={dangerOutline}
      >
        Leave this event…
      </button>
    );

  return (
    <>
      <div className="space-y-8">
        <div className="space-y-3">
          <Title
            sub={
              <>
                {account?.name} ·{" "}
                <span className="whitespace-nowrap">{sub}</span>
              </>
            }
            action={
              managed.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setD({ k: "invite" })}
                  className={`${filledBtn} shrink-0`}
                >
                  Invite
                </button>
              ) : undefined
            }
          />
          <JustRemoved
            removed={helper.removed}
            tz={tz}
            spots={null}
            canUndo={helper.canAddStaff}
          />
          {ah && (
            <p className="text-sm leading-6">
              Questions? Contact{" "}
              <a href={`mailto:${ah.email}`} className={LINK}>
                {ah.name}
              </a>
              , Account Host
            </p>
          )}
        </div>
        <Fold
          id="events"
          title="Your events"
          count={roles.length}
          open
          canFold={false}
        >
          <ul className="space-y-3">
            {roles.map((r, n) => {
              if (r.team && !r.event.ended) {
                const people = r.team.people;
                const coords = people.filter((p) =>
                  p.roles.some(
                    (x) =>
                      x.event.id === r.event.id && x.role === "section_lead",
                  ),
                );
                const invites = r.team.invites;
                if (r.role === "co_host")
                  return (
                    <li key={r.event.id}>
                      <EventTeam
                        event={r.event}
                        people={people}
                        invites={invites}
                        tz={tz}
                        open
                        me={me}
                        pill="Co-host"
                        onPerson={(id) =>
                          setD({ k: "person", id, from: r.event.id })
                        }
                        onInvite={(id) => setD({ k: "inv", id })}
                        isHere={isHere}
                        foot={
                          <>
                            <Link
                              href={`/dashboard/events/${r.event.id}/edit?section=team`}
                              className={`${LINK} inline-flex min-h-11 items-center text-sm`}
                            >
                              Open Team setup
                            </Link>
                            {leaveBtn(r)}
                          </>
                        }
                      />
                    </li>
                  );
                return (
                  <li key={r.event.id}>
                    <EventFold
                      name={r.event.name}
                      open={n < 2}
                      head={
                        <EventHead
                          name={r.event.name}
                          date={r.event.starts_on}
                          past={false}
                          pill="Volunteer Lead"
                          meta={`${when(r.event.starts_on)} · ${plural(coords.length, "Coordinator", "Coordinators")}${invites.length ? ` · ${plural(invites.length, "invitation", "invitations")}` : ""}`}
                        />
                      }
                      folded={
                        <p>
                          {coords.length
                            ? `${coords
                                .slice(0, 3)
                                .map((c) => nameOf(c.profile))
                                .join(
                                  ", ",
                                )}${coords.length > 3 ? `, and ${coords.length - 3} more` : ""}`
                            : "No Coordinators yet"}
                        </p>
                      }
                    >
                      <div className="border-t border-border">
                        <List>
                          {coords.map((p) => {
                            const x = p.roles.find(
                              (y) => y.event.id === r.event.id,
                            )!;
                            return (
                              <Row
                                key={p.userId}
                                onOpen={() =>
                                  setD({
                                    k: "person",
                                    id: p.userId,
                                    from: r.event.id,
                                  })
                                }
                                here={isHere(p.userId)}
                                name={nameOf(p.profile)}
                                pill="Coordinator"
                                role={
                                  <span className="text-muted">
                                    {x.jobs.length
                                      ? `Leads ${x.jobs.join(", ")}`
                                      : "No job yet"}
                                  </span>
                                }
                              />
                            );
                          })}
                          {invites.map((i) => (
                            <InviteRow
                              key={i.id}
                              inv={i}
                              tz={tz}
                              onOpen={() => setD({ k: "inv", id: i.id })}
                              here={isHere(i.id)}
                            />
                          ))}
                        </List>
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border px-4 py-3">
                          <Link
                            href={`/dashboard/events/${r.event.id}/volunteering`}
                            className={`${LINK} inline-flex min-h-11 items-center text-sm`}
                          >
                            Open volunteer setup
                          </Link>
                          {leaveBtn(r)}
                        </div>
                      </div>
                    </EventFold>
                  </li>
                );
              }
              return (
                <li key={`${r.event.id}:${r.role}`}>
                  <article className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
                    <div className="p-4">
                      <EventHead
                        name={r.event.name}
                        date={r.event.starts_on}
                        past={r.event.ended}
                        pill={ROLE[r.role]}
                        meta={`${when(r.event.starts_on)}${r.role === "section_lead" ? ` · ${r.jobs.length ? `${r.event.ended ? "led" : "leads"} ${r.jobs.join(", ")}` : "no job yet"}` : ""}`}
                      />
                      {r.event.ended && (
                        <p className="mt-2 pl-[4.25rem] text-sm">
                          <span className="font-semibold">Over.</span> You can
                          see this until{" "}
                          <span className="whitespace-nowrap">
                            {day(r.event.accessUntil)}
                          </span>
                        </p>
                      )}
                      <p className="mt-1 pl-[4.25rem] text-sm">
                        {leadsLine(r)}
                      </p>
                    </div>
                    {!r.event.ended && (
                      <div className="flex justify-end border-t border-border px-4 py-3">
                        {leaveBtn(r)}
                      </div>
                    )}
                  </article>
                </li>
              );
            })}
          </ul>
        </Fold>
        {helper.removed.length > 0 && (
          <Gone
            removed={helper.removed}
            tz={tz}
            info={
              coHosts.length
                ? "People removed from the events you co-host, or who left them, and Coordinators of the events you lead, in the last 90 days."
                : "Coordinators removed from your events, or who left them, in the last 90 days."
            }
            onOpen={(id) => setD({ k: "gone", id })}
            isHere={(id) => here("gone", id)}
            // Open, as drawn for Volunteer Leads (built check row 19).
            open
          />
        )}
        <Privacy>
          {coHosts.length ? (
            <p>
              The Account Host and co-hosts see the event team&apos;s emails and
              phone numbers. People on the team see the names and emails of the
              Account Host and the event&apos;s Volunteer Lead.
            </p>
          ) : leads.length ? (
            <p>
              Only the Account Host, co-hosts, and the event&apos;s Volunteer
              Leads see Coordinators&apos; emails and phone numbers.
            </p>
          ) : (
            <p>
              The Account Host and co-hosts see your email and phone number, and
              so do your event&apos;s Volunteer Leads. You see the names and
              emails of the Account Host and your event&apos;s Volunteer Leads,
              so you can ask questions.
            </p>
          )}
        </Privacy>
      </div>
      <HelperDrawer
        d={d}
        setD={setD}
        roles={roles}
        managed={managed}
        helper={helper}
        tz={tz}
        orgId={account?.id ?? ""}
        me={me}
      />
    </>
  );
}

function HelperDrawer({
  d,
  setD,
  roles,
  managed,
  helper,
  tz,
  orgId,
  me,
}: {
  d: D | null;
  setD: (d: D | null) => void;
  roles: MyRole[];
  managed: MyRole[];
  helper: HelperView;
  tz: string;
  orgId: string;
  me: string;
}) {
  const act = useRun();
  const [notify, setNotify] = useState(true);
  const [pick, setPick] = useState("");
  const [foot, setFoot] = useState<FormFoot>(NOT_READY);
  const router = useRouter();
  const ahName = helper.accountHost?.name ?? "the Account Host";
  const discard = useDiscard(d, foot);
  const close = () => {
    act.setError(null);
    discard.reset();
    setFoot(NOT_READY);
    setD(null);
  };
  const go = (next: D) => {
    act.setError(null);
    discard.reset();
    setNotify(true);
    setPick("");
    setD(next);
  };
  const people = new Map<string, Person>();
  for (const r of managed)
    for (const p of r.team!.people) {
      const had = people.get(p.userId);
      people.set(
        p.userId,
        had
          ? {
              ...had,
              roles: [
                ...had.roles,
                ...p.roles.filter(
                  (x) =>
                    !had.roles.some(
                      (y) => y.event.id === x.event.id && y.role === x.role,
                    ),
                ),
              ],
            }
          : p,
      );
    }
  const invites = managed.flatMap((r) => r.team!.invites);
  const isLead = managed.some((r) => r.role === "volunteer_director");
  const coHostOne = managed.find((r) => r.role === "co_host");
  const events = managed.map((r) => r.event);
  let dv: DrawerView | null = null;

  if (d?.k === "invite") {
    const keys: RoleKey[] = coHostOne ? ["lead", "coord"] : ["coord"];
    dv = inviteView({
      key: JSON.stringify(d.start ?? {}),
      orgId,
      tz,
      title: coHostOne ? "Invite someone" : "Invite a Coordinator",
      roles: inviteRoles(keys, helper.staffIncluded, ahName),
      events: coHostOne ? [coHostOne.event] : events,
      fixedEvent:
        coHostOne && managed.length === 1 ? coHostOne.event.id : undefined,
      jobs: helper.jobs,
      start: d.start ?? (keys.length === 1 ? { role: "coord" } : undefined),
      max: null,
      onDone: (invited, what, where) => go({ k: "sent", invited, what, where }),
      onOpenInvite: (id) => go({ k: "inv", id }),
      onCancel: close,
      foot,
      onFoot: setFoot,
    });
  } else if (d?.k === "sent") {
    dv = sentView(d, tz, () => go({ k: "invite" }), close);
  } else if (d?.k === "person" || d?.k === "remove") {
    const p = people.get(d.id);
    if (p) {
      const name = nameOf(p.profile);
      const current = p.roles.filter(
        (r) => !r.event.ended && events.some((e) => e.id === r.event.id),
      );
      const link = (e: TeamEvent) =>
        managed.some((m) => m.event.id === e.id && m.role === "co_host")
          ? {
              href: `/dashboard/events/${e.id}/edit?section=team`,
              label: "Open Team setup",
            }
          : {
              href: `/dashboard/events/${e.id}/volunteering`,
              label: "Open volunteer setup",
            };
      if (d.k === "person" && p.userId === me)
        // Your own row on an event you co-host: your details, and Leave this event (as on the hosts' page).
        dv = {
          title: `${name} (you)`,
          body: (
            <div className="space-y-4">
              <Facts items={contact(p.profile.email, p.profile.phone)} />
              <OnEvents roles={current} link={link} />
            </div>
          ),
          foot: d.from ? (
            <Foot>
              <button
                type="button"
                onClick={() => go({ k: "leave", eventId: d.from! })}
                className={dangerOutline}
              >
                Leave this event…
              </button>
            </Foot>
          ) : undefined,
        };
      else if (d.k === "person")
        dv = {
          title: name,
          body: (
            <div className="space-y-4">
              <Facts items={contact(p.profile.email, p.profile.phone)} />
              <OnEvents
                roles={current}
                title={
                  isLead && !coHostOne
                    ? `On ${plural(current.length, "of your events", "of your events")}`
                    : undefined
                }
                link={link}
              />
            </div>
          ),
          foot: (
            <Foot>
              <button
                type="button"
                onClick={() => go({ k: "remove", id: p.userId, from: d.from })}
                className={dangerOutline}
              >
                {isLead && !coHostOne ? "Remove from my events…" : "Remove…"}
              </button>
            </Foot>
          ),
        };
      else
        dv = removeView({
          person: p,
          roles: current,
          from: d.from,
          s: null,
          leadsOf: () => [],
          alsoTell: ahName,
          leavesTeam: () => false,
          canReplace: helper.staffIncluded,
          pick,
          setPick,
          notify,
          setNotify,
          act,
          keep: () => go({ k: "person", id: p.userId, from: d.from }),
          done: () => go({ k: "removed", email: p.profile.email, name }),
          canUndo: helper.canAddStaff,
        });
    }
  } else if (d?.k === "removed") {
    dv = removedView({
      d,
      removals: helper.removed,
      tz,
      spots: null,
      canUndo: helper.canAddStaff,
      act,
      go,
      close,
    });
  } else if (d?.k === "inv" || d?.k === "cancel") {
    const inv = invites.find((i) => i.id === d.id);
    if (inv)
      dv =
        d.k === "inv"
          ? inviteDrawer({
              inv,
              tz,
              resent: d.resent,
              canCancel: true,
              limited: false,
              blocked: false,
              act,
              onCancel: () => go({ k: "cancel", id: inv.id }),
              onResent: (r) =>
                go({
                  k: "inv",
                  id: inv.id,
                  resent: {
                    how: r.resend ?? "sent",
                    note: r.message ?? "Sent again.",
                  },
                }),
            })
          : cancelDrawer({
              inv,
              s: null,
              act,
              keep: () => go({ k: "inv", id: inv.id }),
              done: close,
              canAgain: helper.canAddStaff,
            });
  } else if (d?.k === "gone") {
    const g = helper.removed.find((x) => x.id === d.id);
    if (g)
      dv = goneDrawer(g, tz, helper.canAddStaff, () =>
        go({
          k: "invite",
          start: {
            email: g.email,
            role: g.role === "volunteer_director" ? "lead" : "coord",
            eventId: g.event && !g.event.ended ? g.event.id : undefined,
          },
        }),
      );
  } else if (d?.k === "leave") {
    const r = roles.find((x) => x.event.id === d.eventId && !x.event.ended);
    if (r) {
      const e = r.event;
      const coords =
        r.team?.people.filter((p) =>
          p.roles.some((x) => x.event.id === e.id && x.role === "section_lead"),
        ).length ?? 0;
      const back =
        r.role === "co_host"
          ? helper.backAsCoHost
            ? {
                text: `To come back, ask ${ahName} to invite you again`,
                strong: false,
              }
            : {
                text: `There's been a change to the account, so you can't be invited back right now. Ask ${ahName} if you have questions.`,
                strong: true,
              }
          : leaveBackWords({
              canComeBack: helper.backAsStaff,
              staffIncluded: helper.staffIncluded,
              role:
                r.role === "volunteer_director"
                  ? "Volunteer Lead"
                  : "Coordinator",
              accountHost: ahName,
            });
      const told = [ahName, ...r.leads.map((l) => l.name)];
      dv = {
        title: `Leave ${e.name}?`,
        body: (
          <div className="space-y-4">
            <Points
              items={[
                `You lose access to ${e.name} right away`,
                ...(r.jobs.length
                  ? [
                      `You stop leading ${listAnd(r.jobs)}, so ${r.jobs.length > 1 ? "they need" : "it needs"} a new Coordinator`,
                    ]
                  : []),
                ...(r.role === "volunteer_director" && !r.leads.length
                  ? [
                      `${e.name} will have no Volunteer Lead, so its co-hosts run its volunteers`,
                    ]
                  : []),
                ...(r.role === "volunteer_director" && coords
                  ? [
                      `Its ${plural(coords, "Coordinator stays", "Coordinators stay")} on`,
                    ]
                  : []),
                `We'll let ${listAnd(told)} know by email`,
                back.strong ? (
                  <strong className="font-semibold">{back.text}</strong>
                ) : (
                  back.text
                ),
              ]}
            />
            <DrawerError error={act.error} />
          </div>
        ),
        foot: (
          <Foot>
            <button type="button" onClick={close} className={outlineBtn}>
              Stay on this event
            </button>
            <button
              type="button"
              aria-disabled={act.pending || undefined}
              onClick={() =>
                act.run(
                  () =>
                    r.role === "co_host"
                      ? stopCohosting(e.id)
                      : leaveEvent(
                          e.id,
                          r.role as "volunteer_director" | "section_lead",
                          e.name,
                        ),
                  (res) => {
                    if (res.message) toast(res.message);
                    close();
                    router.refresh();
                  },
                )
              }
              className={dangerFilled}
            >
              {act.pending ? "Leaving…" : "Leave this event"}
            </button>
          </Foot>
        ),
      };
    }
  }
  return (
    <TeamDrawer
      d={dv ? d : null}
      view={dv}
      onClose={() => discard.tryClose(close)}
      asking={discard.ask(close)}
    />
  );
}
