"use client";

// Parent registration once the event is published (owner, 2026-12-24): one card saying where things stand, with the one
// thing to do now; a few rows that open what's needed less; then the families. No tabs, on any screen size. The server
// page (page.tsx) works out the facts; this draws them and holds the windows.

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { InfoLine, LINK } from "@/app/dashboard/team/team-parts";
import { LineIcon } from "@/components/line-icon";
import { SetupDrawer } from "@/components/setup-drawer";
import { FILLED, OUTLINE } from "@/components/setup-parts";
import { Badge, Card } from "@/components/ui";
import { VolunteerCopyButton } from "@/components/volunteer-copy-button";
import type { ActionState } from "@/lib/action-state";
import type { ReportSummary, VisitorListStatus } from "@/lib/visitor-lists";
import { joinNames, plural } from "@/lib/visitor-words";
import { ActionButton } from "../forms";
import { setParentRegistrationOpen } from "./actions";
import { Chevron, Families, type ListedFamily } from "./families-list";
import { SettingsDrawer, type RegistrationValues } from "./settings-form";
import { CopyConfirmButton, CopyUndoButton, DownloadLink, NamesDrawer, type NameToCheck } from "./visitor-controls";

export type RegistrationFacts = {
  eventId: string;
  link: string;
  slug: string;
  zone: string;
  /** Where the event is: weeks ahead, the day before, today, or over. */
  phase: "before" | "eve" | "day" | "after";
  /** Null while registration takes families; otherwise why it doesn't. */
  closed: "over" | "closed" | "deadline" | null;
  deadlinePassed: boolean;
  /** "Wed, Mar 10, 5:00 PM" */
  closesOn: string | null;
  values: RegistrationValues;
  families: ListedFamily[];
  summary: ReportSummary;
  /** The visitor list's last download and what's changed since; null if it couldn't be read. */
  list: VisitorListStatus | null;
  names: NameToCheck[];
  /** Days, ready to show. */
  days: { starts: string; opens: string; deletes: string; lastDownload: string | null; saved: string | null; copied: string | null };
  /** The Co-hosts, who can all download the lists; who can add one. */
  team: { cohosts: string[]; isAccountHost: boolean; accountHost: string };
  qr: { svg: string; png: string };
  settings: (prev: ActionState, formData: FormData) => Promise<ActionState>;
};

type Window = "settings" | "link" | "lists" | "names" | null;
const TITLE = "text-lg font-semibold leading-tight";
const WIDE = "w-full sm:w-auto";

export function ParentRegistration({ facts: f, startOpen }: { facts: RegistrationFacts; startOpen: Window }) {
  const [open, setOpen] = useState<Window>(startOpen);
  const base = `/dashboard/events/${f.eventId}/parents`;
  const close = () => setOpen(null);
  const after = f.phase === "after";
  const marks = after || f.phase === "day";
  const none = f.families.length === 0;
  const { summary: s } = f;
  const settingsLine =
    f.closed === "closed" && !f.deadlinePassed ? "Closed" : f.closesOn ? `${f.deadlinePassed ? "Closed" : "Closes"} ${f.closesOn}` : "No closing time";
  const settings = after ? null : <Row title="Registration settings" sub={settingsLine} onClick={() => setOpen("settings")} />;
  const reopenNote =
    f.deadlinePassed && (f.phase === "before" || f.phase === "eve")
      ? f.closed === "closed"
        ? "To reopen registration, change or remove the closing time and save. Then choose Reopen registration."
        : "To reopen registration, change or remove the closing time, then save."
      : null;
  return (
    <>
      <Status f={f} base={base} open={setOpen} />
      {!s.deleted && !(after && none) && (
        <ul className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {after && <Row title="Families" sub={`${s.checked_in ?? 0} of ${plural(s.adults ?? 0, "adult", "adults")} checked in`} href={`${base}/families`} />}
          {settings}
          {!none && (
            <Row
              title={marks ? "Download lists" : "Lists and report"}
              sub={marks ? "Visitor list and class list" : "Visitor list, class list, and check-in report"}
              onClick={() => setOpen("lists")}
            />
          )}
          {!marks && <Row title="Import families" sub="From a form or spreadsheet you already have" href={`${base}/import`} />}
        </ul>
      )}
      {!s.deleted && !after && (
        <section aria-labelledby="families" className="mt-6 space-y-3">
          <h2 id="families" className={TITLE}>
            Families
          </h2>
          {none ? (
            <p className="text-sm">{f.closed ? "None registered" : "None yet. They show here as they register."}</p>
          ) : (
            <Families
              eventId={f.eventId}
              families={f.families}
              canStop
              marks={marks}
              between={
                <Link href={`${base}/families`} className={`${OUTLINE} ${WIDE}`}>
                  {f.families.length === 1 ? "See the 1 family" : `See all ${f.families.length} families`}
                </Link>
              }
            />
          )}
        </section>
      )}

      {!after && (
        <SettingsDrawer
          open={open === "settings"}
          onClose={close}
          eventId={f.eventId}
          action={f.settings}
          initial={f.values}
          zone={f.zone}
          sub={f.closed ? (f.deadlinePassed ? `Closed ${f.closesOn}` : "Registration is closed") : f.closesOn ? `Open until ${f.closesOn}` : "Registration is open"}
          isOpen={!f.closed}
          reopenNote={reopenNote}
        />
      )}
      <LinkDrawer f={f} base={base} open={open === "link"} onClose={close} />
      <ListsDrawer f={f} base={base} open={open === "lists"} onClose={close} onNames={() => setOpen("names")} />
      <NamesDrawer open={open === "names"} onClose={close} eventId={f.eventId} names={f.names} />
    </>
  );
}

function Row({ title, sub, href, onClick }: { title: string; sub: string; href?: string; onClick?: () => void }) {
  const look = "flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-brand-soft";
  const words = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-muted">{sub}</span>
      </span>
      <Chevron />
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className={look}>
          {words}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={look}>
          {words}
        </button>
      )}
    </li>
  );
}

/** "6 new, 1 corrected, and 1 to remove" */
const changeWords = (l: VisitorListStatus) =>
  joinNames([l.new_adults ? `${l.new_adults} new` : "", l.changed_adults ? `${l.changed_adults} corrected` : "", l.removed_adults ? `${l.removed_adults} to remove` : ""].filter(Boolean));

function Status({ f, base, open }: { f: RegistrationFacts; base: string; open: (w: Window) => void }) {
  const { summary: s, list } = f;
  const adults = s.adults ?? 0;
  const none = f.families.length === 0;
  const report = `${base}/report`;
  const totals = `${plural(s.families ?? 0, "family", "families")} · ${plural(adults, "adult", "adults")} · ${plural(s.children ?? 0, "child", "children")}`;
  const share = (
    <button type="button" onClick={() => open("link")} className={`${OUTLINE} ${WIDE}`}>
      Link and QR code
    </button>
  );

  if (s.deleted)
    return (
      <Card className="mt-4 space-y-3">
        <div>
          <h2 className={TITLE}>Families&apos; details were deleted</h2>
          <p className="mt-1 text-sm">
            We keep them for 30 days after the event, as promised to families. They were deleted {f.days.deletes}, with the visitor check-in report. Copies you saved are your school&apos;s
            records.
          </p>
        </div>
        {s.families !== null && (
          <div className="border-t border-border pt-3 text-sm">
            <p className="font-semibold">Totals we kept, with no names</p>
            <p>{totals}</p>
            <p>
              {plural(s.checked_in ?? 0, "adult", "adults")} checked in · {s.sent_to_office ?? 0} sent to the front office
            </p>
          </div>
        )}
      </Card>
    );

  if (f.phase === "after") {
    if (adults === 0)
      return (
        <Card className="mt-4">
          <h2 className={TITLE}>The event is over</h2>
          <p className="mt-1 text-sm">No families registered, so there&apos;s no visitor check-in report.</p>
        </Card>
      );
    const result = `${s.checked_in ?? 0} of ${plural(adults, "adult", "adults")} checked in.`;
    if (s.copy_confirmed_at)
      return (
        <Card className="mt-4 space-y-3">
          <div>
            <h2 className={TITLE}>
              <span aria-hidden className="text-success">
                ✓{" "}
              </span>
              Your school has a copy
            </h2>
            <p className="mt-1 text-sm">
              {s.copy_confirmed_by_name ?? "Someone"} confirmed it {f.days.copied}. <CopyUndoButton eventId={f.eventId} />
            </p>
          </div>
          <p className="text-sm">
            {result} The report and families&apos; and children&apos;s details are deleted {f.days.deletes}.
          </p>
          <Link href={report} className={`${OUTLINE} ${WIDE}`}>
            Open the report
          </Link>
        </Card>
      );
    const saved = Boolean(s.saved_at);
    const openReport = (
      <Link href={report} className={`${saved ? OUTLINE : FILLED} ${WIDE}`}>
        Open the report
      </Link>
    );
    const confirm = <CopyConfirmButton eventId={f.eventId} deleteOn={f.days.deletes} primary={saved} wide />;
    return (
      <Card className="mt-4 space-y-3 border-brand">
        <div role="note" className="flex gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm leading-6">
          <LineIcon name="warning" className="mt-0.5 size-5 shrink-0 text-warning" />
          <div>
            <p className="font-semibold">{saved ? `The report is deleted ${f.days.deletes}` : `Save the visitor check-in report before ${f.days.deletes}`}</p>
            <p>{saved ? "Families' and children's details are deleted with it." : "It's deleted that day, with families' and children's details."}</p>
          </div>
        </div>
        <p className="text-sm">
          {saved
            ? `${s.saved_by_name ?? "Someone"} ${s.saved_kind === "report_download" ? "downloaded" : "printed"} the report ${f.days.saved}. Once it's where your school keeps its records, confirm it here.`
            : `The event is over. ${result} Nobody has printed or downloaded the report yet.`}
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
          {saved ? (
            <>
              {confirm}
              {openReport}
            </>
          ) : (
            <>
              {openReport}
              {confirm}
            </>
          )}
        </div>
      </Card>
    );
  }

  const hasPrev = Boolean(list?.last_at);
  const changes = list && hasPrev ? list.new_adults + list.changed_adults + list.removed_adults : 0;
  const toSend = Boolean(list) && (!hasPrev || changes > 0);
  const onlyNew = changes > 0 && list!.new_adults === changes;
  const unchecked = f.names.length;
  const whole = `${base}/download?list=visitor`;
  const checkNames = () => open("names");
  const download = (primary: boolean) =>
    changes > 0 ? (
      <DownloadLink href={`${whole}&only=new`} primary={primary} namesToCheck={unchecked} onCheckNames={checkNames}>
        {`Download ${onlyNew ? plural(changes, "new name", "new names") : plural(changes, "change", "changes")}`}
      </DownloadLink>
    ) : (
      <DownloadLink href={whole} primary={primary && !hasPrev} namesToCheck={unchecked} onCheckNames={checkNames}>
        {`Download all ${plural(adults, "adult", "adults")}${hasPrev ? " again" : ""}`}
      </DownloadLink>
    );
  const namesWarning = unchecked > 0 && (
    <p className="flex gap-2 text-sm">
      <LineIcon name="warning" className="size-5 shrink-0 text-warning" />
      <span>
        <span className="font-semibold">{unchecked === 1 ? "1 last name may be wrong." : `${unchecked} last names may be wrong.`}</span> The list you imported had full names in one box.
      </span>
    </p>
  );
  const namesButton = unchecked > 0 && (
    <button type="button" onClick={checkNames} className={`${f.phase === "day" ? OUTLINE : FILLED} ${WIDE}`}>
      Check {plural(unchecked, "name", "names")}
    </button>
  );

  if (f.phase === "day")
    return (
      <Card className="mt-4 space-y-3 border-brand">
        <div>
          <h2 className={TITLE}>Today is the event</h2>
          <p className="mt-1 text-sm">
            {adults > 0
              ? `${s.checked_in ?? 0} of ${plural(adults, "adult", "adults")} checked in so far${s.sent_to_office ? ` · ${s.sent_to_office} sent to the front office` : ""}`
              : "No families have registered"}
          </p>
          <p className="text-sm">{f.closed ? "Registration is closed" : `Registration is still open${f.closesOn ? ` until ${f.closesOn}` : ""}`}</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link href={`${base}/check-in`} className={`${FILLED} ${WIDE}`}>
            Open door check-in
          </Link>
          {adults > 0 && (
            <Link href={report} className={`${OUTLINE} ${WIDE}`}>
              Open the check-in report
            </Link>
          )}
          {!f.closed && share}
        </div>
        {adults > 0 && toSend && (
          <div className="space-y-3 border-t border-border pt-3">
            <p className="flex gap-2 text-sm">
              <LineIcon name="warning" className="size-5 shrink-0 text-warning" />
              <span>
                <span className="font-semibold">{hasPrev ? `${plural(changes, "change", "changes")} not downloaded yet.` : "Nobody has downloaded the visitor list yet."}</span> The school&apos;s
                visitor system may not have {hasPrev ? "them" : "these names"}.
              </span>
            </p>
            {download(false)}
          </div>
        )}
        {namesWarning && (
          <div className="space-y-3 border-t border-border pt-3">
            {namesWarning}
            {namesButton}
          </div>
        )}
      </Card>
    );

  // Published, but not open: before publishing opened it by itself, or closed by hand with nobody registered.
  if (none && f.closed === "closed")
    return (
      <Card className="mt-4 space-y-3 border-brand">
        <Badge>Not open</Badge>
        <div>
          <h2 className={TITLE}>Open registration</h2>
          <p className="mt-1 text-sm">
            {f.deadlinePassed
              ? `Its closing time, ${f.closesOn}, has passed. Change or remove it, then open registration.`
              : "Your event is published. Open registration, then share the link with families."}
          </p>
        </div>
        {f.deadlinePassed ? (
          <button type="button" onClick={() => open("settings")} className={`${FILLED} ${WIDE}`}>
            Change the closing time
          </button>
        ) : (
          <ActionButton action={setParentRegistrationOpen.bind(null, f.eventId, true)} pendingText="Opening…" className={WIDE}>
            Open registration
          </ActionButton>
        )}
        {share}
      </Card>
    );

  const reopenLook = "inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4 dark:text-foreground";
  const status = (
    <div className="space-y-1 text-sm">
      <p className="flex flex-wrap items-center gap-2">
        {f.closed ? <Badge>Registration closed</Badge> : <Badge tone="live">Registration open</Badge>}
        {f.closed ? f.deadlinePassed && f.closesOn : f.closesOn && `until ${f.closesOn}`}
      </p>
      <p>{totals}</p>
      {/* The day before, the names come first: a closing time that passed is changed in Registration settings. */}
      {f.closed &&
        (f.deadlinePassed ? f.phase === "before" && (
          <button type="button" onClick={() => open("settings")} className={reopenLook}>
            Reopen registration
          </button>
        ) : (
          <ActionButton
            className="mt-2"
            action={setParentRegistrationOpen.bind(null, f.eventId, true)}
            variant="secondary"
            pendingText="Opening…"
            confirmMessage={`Reopen parent registration? Families can register from the link again. Anyone new needs to go to your school's visitor system before ${f.days.starts}.`}
            confirmLabel="Reopen registration"
            cancelLabel="Cancel"
          >
            Reopen registration
          </ActionButton>
        ))}
    </div>
  );

  const practice = f.phase === "eve" && (
    <div className="border-t border-border pt-3">
      <p className="text-sm">Door check-in is on, so your team can practice. Practice check-ins are cleared when the event starts.</p>
      <Link href={`${base}/check-in`} className={`${OUTLINE} mt-3 ${WIDE}`}>
        Open door check-in
      </Link>
    </div>
  );

  if (none)
    return f.closed ? (
      <Card className="mt-4 space-y-3">{status}</Card>
    ) : (
      <Card className="mt-4 space-y-3 border-brand">
        <Badge tone="live">Registration open</Badge>
        <div>
          <h2 className={TITLE}>Share the link with families</h2>
          <p className="mt-1 text-sm">{f.closesOn ? `Registration closes ${f.closesOn}.` : "Registration stays open until you close it or the event ends."}</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <CopyLink url={f.link} />
          {share}
        </div>
        {f.team.cohosts.length === 0 && f.team.isAccountHost && (
          <div className="border-t border-border pt-3">
            <h3 className="font-semibold">Let your front office download the visitor list</h3>
            <p className="mt-1 text-sm">Add them as a Co-host. They can download it any time for the school&apos;s visitor system.</p>
            <Link href={addCohost(f.eventId)} className={`${OUTLINE} mt-3 ${WIDE}`}>
              Add your front office
            </Link>
          </div>
        )}
        {practice}
      </Card>
    );

  // The visitor list: what the front office still needs.
  const lastBy = list?.last_by_name ?? "Someone";
  const eveLate = f.phase === "eve" && toSend;
  const upToDate = Boolean(list) && hasPrev && changes === 0;
  const office =
    f.team.cohosts.length === 0 && f.team.isAccountHost ? (
      <>
        <Link href={addCohost(f.eventId)} className={LINK}>
          Add your front office as a Co-host
        </Link>{" "}
        so they can download it any time.{" "}
      </>
    ) : (
      "Your front office can download it any time. "
    );
  const words: ReactNode = !list ? (
    "What's changed since the last download didn't load. Reload this page to try again."
  ) : eveLate ? (
    <>
      The event is tomorrow, and {hasPrev ? `${plural(changes, "change hasn't", "changes haven't")} been downloaded` : "nobody has downloaded the visitor list"}. Ask your front office to download{" "}
      {hasPrev ? "them" : "it"}, or do it here.
    </>
  ) : upToDate ? (
    <>
      The school has the latest list. {lastBy} downloaded it {f.days.lastDownload}.
    </>
  ) : !hasPrev ? (
    <>{office}Nobody has downloaded it yet.</>
  ) : f.closed ? (
    <>
      Your front office can download the final changes for its visitor system before {f.days.starts}.
      <span className="mt-1 block">
        Since {lastBy}&apos;s download on {f.days.lastDownload}: {changeWords(list)}. Each one is marked in the file.
      </span>
    </>
  ) : (
    <>
      {office}
      {lastBy} last did on {f.days.lastDownload}, and {onlyNew ? `${plural(changes, "adult is", "adults are")} new since.` : `since then: ${changeWords(list)}.`}
    </>
  );
  return (
    <Card className={`mt-4 space-y-3 ${upToDate && !unchecked ? "" : "border-brand"}`}>
      {status}
      {!f.closed && share}
      <div className={f.closed ? "" : "border-t border-border pt-3"}>
        <h2 className={TITLE}>
          {eveLate ? (
            "The school needs the last names today"
          ) : upToDate ? (
            <>
              <span aria-hidden className="text-success">
                ✓{" "}
              </span>
              Nothing new to download
            </>
          ) : (
            "Visitor list for the school"
          )}
        </h2>
        <p className="mt-1 text-sm">{words}</p>
      </div>
      {namesWarning}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {namesButton}
        {download(unchecked === 0)}
      </div>
      {practice}
    </Card>
  );
}

const addCohost = (eventId: string) => `/dashboard/events/${eventId}/edit?section=team&tab=hosts`;

const CopyLink = ({ url }: { url: string }) => (
  <VolunteerCopyButton url={url} label="Copy link" spoken="Copy registration link" copiedWords="Registration link copied" boxLabel="Registration link" className={`${FILLED} ${WIDE}`} />
);

/** The link for families: copy it, see it as they do, or put its QR code on a flyer. */
function LinkDrawer({ f, base, open, onClose }: { f: RegistrationFacts; base: string; open: boolean; onClose: () => void }) {
  const row = "flex min-h-14 items-center justify-between gap-3 px-3 py-2 hover:bg-brand-soft";
  return (
    <SetupDrawer open={open} guard={false} title="Link and QR code" sub={<span className="[overflow-wrap:anywhere]">{f.link.replace(/^https?:\/\//, "")}</span>} onClose={onClose}>
      <div className="space-y-4">
        <div className="[&_button]:w-full">
          <CopyLink url={f.link} />
        </div>
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border text-sm font-semibold">
          <li>
            <a href={`/e/${f.slug}/parents`} target="_blank" className={row}>
              <span>
                Preview the page
                <span className="block font-normal text-muted">Opens in a new tab</span>
              </span>
              <Chevron />
            </a>
          </li>
          <li>
            <Link href={`${base}/check-in`} className={row}>
              <span>
                Door check-in page
                <span className="block font-normal text-muted">{f.phase === "before" ? `Its Check in buttons turn on ${f.days.opens}` : "For your team at the door"}</span>
              </span>
              <Chevron />
            </Link>
          </li>
        </ul>
        <section className="flex items-center gap-4 rounded-lg border border-border p-3">
          <div role="img" aria-label="QR code for the registration link" className="size-28 shrink-0 overflow-hidden rounded-lg border border-border bg-white [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: f.qr.svg }} />
          <div className="text-sm">
            <h3 className="font-semibold">QR code</h3>
            <p className="mt-1">For flyers and signs</p>
            <a href={f.qr.png} download={`${f.slug}-parent-registration-qr.png`} className={`${LINK} inline-flex min-h-11 items-center`}>
              Download
            </a>
          </div>
        </section>
      </div>
    </SetupDrawer>
  );
}

/** Every list and the report, with who else can open them. */
function ListsDrawer({ f, base, open, onClose, onNames }: { f: RegistrationFacts; base: string; open: boolean; onClose: () => void; onNames: () => void }) {
  const marks = f.phase === "day" || f.phase === "after";
  const adults = f.summary.adults ?? 0;
  const row = "flex min-h-14 w-full items-center gap-3 px-3 py-3 text-left text-sm";
  const words = (title: string, sub: string, on = true) => (
    <span className="min-w-0 flex-1">
      <span className={`block font-semibold ${on ? "" : "text-disabled"}`}>{title}</span>
      <span className="block text-muted">{sub}</span>
    </span>
  );
  const get = <span className="font-semibold text-brand underline underline-offset-4 dark:text-foreground">Download</span>;
  const { cohosts, isAccountHost, accountHost } = f.team;
  return (
    <SetupDrawer open={open} guard={false} title={marks ? "Download lists" : "Lists and report"} onClose={onClose}>
      <div className="space-y-4">
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          <li>
            <DownloadLink href={`${base}/download?list=visitor`} namesToCheck={f.names.length} onCheckNames={onNames} className={`${row} hover:bg-brand-soft`}>
              {words(
                `Visitor list: all ${plural(adults, "adult", "adults")}`,
                `For the school's visitor system. One row per adult per child${f.list ? ` (${plural(f.list.rows, "row", "rows")})` : ""}`,
              )}
              {get}
            </DownloadLink>
          </li>
          <li>
            <DownloadLink href={`${base}/download?list=class`} className={`${row} hover:bg-brand-soft`}>
              {words("Class list", "For teachers and planning. One row per child")}
              {get}
            </DownloadLink>
          </li>
          {!marks && (
            <li className={row}>
              {words("Visitor check-in report", `Opens ${f.days.starts}, the day of the event`, false)}
              <LineIcon name="lock" className="size-5 shrink-0 text-muted" />
            </li>
          )}
        </ul>
        <div className="text-sm">
          <p className="font-semibold">Your front office can download these</p>
          <p className="mt-1">
            {cohosts.length === 0
              ? "Once they're a Co-host. "
              : cohosts.length > 3
                ? `${cohosts.length} people are Co-hosts. `
                : `${joinNames(cohosts)} ${cohosts.length === 1 ? "is a Co-host" : "are Co-hosts"}. `}
            {isAccountHost ? (
              <Link href={addCohost(f.eventId)} className={LINK}>
                {cohosts.length ? "Add another Co-host" : "Add your front office"}
              </Link>
            ) : (
              `Ask ${accountHost} to add another.`
            )}
          </p>
        </div>
        <InfoLine
          className="text-sm"
          name="About who sees these details"
          line={
            <p className="flex items-center gap-2 text-muted">
              <LineIcon name="lock" className="size-4 shrink-0" />
              Only Hosts and Co-hosts can open these
            </p>
          }
        >
          <p>Your check-in team sees families&apos; names, children, and phone numbers at the door, from the day before the event through the event day. They never see email addresses.</p>
        </InfoLine>
      </div>
    </SetupDrawer>
  );
}
