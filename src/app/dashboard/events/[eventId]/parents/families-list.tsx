"use client";

// Families on Parent registration (owner, 2026-12-24): one joined list, one row per family. What a row says depends on
// what's useful now: the children before the day, who's checked in from the day on, or what a search matched. The rest
// (phone, email, and the front-office control) waits in the family's window.

import { useState, useTransition } from "react";
import { BackTo, Facts, InfoLine, LINK, Points } from "@/app/dashboard/team/team-parts";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { FILLED, OUTLINE } from "@/components/setup-parts";
import { Field, Input } from "@/components/ui";
import type { Child } from "@/lib/parents";
import { joinNames, letCheckIn, SEND_TO_OFFICE, shortDate } from "@/lib/visitor-words";
import { setParentFrontOffice } from "./actions";
import { FrontOfficeBadge } from "./visitor-controls";

export type ListedAdult = { id: string; name: string; firstName: string; lastName: string; sentToOffice: boolean; checkedIn: boolean };

export type ListedFamily = {
  id: string;
  adults: ListedAdult[];
  children: Child[];
  email: string;
  phone: string | null;
  /** "YYYY-MM-DD" in the event's time zone. */
  registeredOn: string;
};

/** What a row's second line says: the children's first names, the search's details, or who's checked in. */
export type RowLine = "kids" | "found" | "here";

const digits = (s: string) => s.replace(/\D/g, "");
export const Chevron = () => (
  <span aria-hidden className="text-xl text-muted">
    ›
  </span>
);

/** Families whose adults, children, teachers, email, or phone match what's typed. */
export function matching(families: ListedFamily[], query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return families;
  const number = /^[\d\s().+-]+$/.test(q) ? digits(q) : "";
  return families.filter(
    (f) =>
      [...f.adults.map((a) => a.name), f.email, ...f.children.flatMap((c) => [c.name, c.teacher])].some((x) => x.toLowerCase().includes(q)) ||
      (number.length > 2 && digits(f.phone ?? "").includes(number)),
  );
}

function Here({ family }: { family: ListedFamily }) {
  const sent = family.adults.filter((a) => a.sentToOffice);
  if (sent.length)
    return (
      <span className="block">
        {joinNames(sent.map((a) => a.firstName || a.name))} {sent.length === 1 ? "was" : "were"} sent to the front office
      </span>
    );
  const n = family.adults.filter((a) => a.checkedIn).length;
  if (n === family.adults.length)
    return (
      <span className="block font-semibold text-success">
        <span aria-hidden>✓ </span>Checked in
      </span>
    );
  return <span className="block text-muted">{n ? `${n} of ${family.adults.length} checked in` : "Not checked in"}</span>;
}

function FamilyRows({ list, onOpen, line, letters = false }: { list: ListedFamily[]; onOpen: (f: ListedFamily) => void; line: RowLine; letters?: boolean }) {
  const letterOf = (f?: ListedFamily) => (f ? (f.adults[0]?.lastName || f.adults[0]?.name || "#").slice(0, 1).toUpperCase() : null);
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
      {list.map((f, i) => (
        <li key={f.id}>
          {letters && letterOf(f) !== letterOf(list[i - 1]) && <h2 className="border-b border-border bg-brand-soft px-4 py-1 text-sm font-semibold">{letterOf(f)}</h2>}
          <button type="button" onClick={() => onOpen(f)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-brand-soft">
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <span className="block text-base font-semibold">{joinNames(f.adults.map((a) => a.name))}</span>
              {line === "kids" && <span className="block text-muted">{joinNames(f.children.map((c) => c.name.trim().split(/\s+/)[0]))}</span>}
              {line === "found" &&
                f.children.map((c, n) => (
                  <span key={n} className="block text-muted">
                    {c.name} · {c.grade} · {c.teacher}
                  </span>
                ))}
              {line === "here" && <Here family={f} />}
            </span>
            <Chevron />
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Finding a family, and the list. The main page (`all` off) shows results only while something's typed, and on the day
 * who was sent to the front office; its "See all" page (`all` on) shows everyone, in letter bands.
 */
export function Families({
  eventId,
  families,
  canStop,
  marks,
  all = false,
  between,
}: {
  eventId: string;
  families: ListedFamily[];
  canStop: boolean;
  /** From the event day on: rows say who's checked in. */
  marks: boolean;
  all?: boolean;
  /** Under the search while nothing's typed (the main page's "See all 62 families"). */
  between?: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const q = query.trim();
  const shown = matching(families, query);
  const sent = families.filter((f) => f.adults.some((a) => a.sentToOffice));
  const open = (f: ListedFamily) => setOpenId(f.id);
  return (
    <div className="space-y-3">
      <Field label="Find a family" className="sm:max-w-sm">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Adult, child, or teacher" autoComplete="off" enterKeyHint="search" />
      </Field>
      <p role="status" className={q ? "text-sm" : "sr-only"}>
        {q ? (shown.length === 0 ? "No families match" : shown.length === 1 ? "1 family matches" : `${shown.length} families match`) : ""}
      </p>
      {q ? (
        shown.length > 0 && <FamilyRows list={shown} onOpen={open} line="found" />
      ) : all ? (
        <FamilyRows list={families} onOpen={open} line={marks ? "here" : "kids"} letters />
      ) : (
        <>
          {marks && sent.length > 0 && (
            <>
              <h3 className="pt-1 text-sm font-semibold">Sent to the front office · {sent.reduce((n, f) => n + f.adults.filter((a) => a.sentToOffice).length, 0)}</h3>
              <FamilyRows list={sent} onOpen={open} line="here" />
            </>
          )}
          {between}
        </>
      )}
      <FamilyDrawer eventId={eventId} family={families.find((f) => f.id === openId) ?? null} canStop={canStop} marks={marks} onClose={() => setOpenId(null)} />
    </div>
  );
}

/** One family: its adults with the front-office control, the children, and how to reach them. */
function FamilyDrawer({ eventId, family, canStop, marks, onClose }: { eventId: string; family: ListedFamily | null; canStop: boolean; marks: boolean; onClose: () => void }) {
  // Its last family stays drawn while it closes.
  const [kept, setKept] = useState(family);
  if (family && family !== kept) setKept(family);
  const [askingId, setAskingId] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();
  const f = family ?? kept;
  if (!f) return null;
  const asking = f.adults.find((a) => a.id === askingId && !a.sentToOffice) ?? null;
  const close = () => {
    setAskingId(null);
    setError(null);
    onClose();
  };
  const change = (a: ListedAdult, on: boolean) => {
    if (busy) return;
    setBusy(a.id);
    setError(null);
    start(async () => {
      try {
        const r = await setParentFrontOffice(eventId, a.id, on);
        if (r.error) setError({ id: a.id, text: r.error });
        else setAskingId(null);
      } catch {
        setError({ id: a.id, text: "That didn't go through. Check your connection and try again." });
      } finally {
        setBusy(null);
      }
    });
  };
  const first = (a: ListedAdult) => a.firstName || a.name;
  const problem = (a: ListedAdult) =>
    error?.id === a.id && (
      <p role="alert" className="text-sm font-semibold text-danger">
        {error.text}
      </p>
    );
  const others = asking ? f.adults.filter((o) => o.id !== asking.id && !o.sentToOffice) : [];
  const registering = f.adults[0] ? first(f.adults[0]) : "Parent";
  const link = "inline-flex min-h-11 items-center text-left text-sm font-medium text-brand underline underline-offset-4 disabled:text-disabled dark:text-foreground";
  return (
    <SetupDrawer
      open={Boolean(family)}
      guard={false}
      title={asking ? `Send ${asking.name} to the front office?` : joinNames(f.adults.map((a) => a.name))}
      sub={asking ? undefined : `Registered ${shortDate(f.registeredOn)}`}
      above={asking ? <BackTo name="Back to family" onClick={() => setAskingId(null)} /> : undefined}
      onClose={close}
      foot={
        asking ? (
          <DrawerFoot stack note={problem(asking) || undefined}>
            <button type="button" onClick={() => setAskingId(null)} className={OUTLINE}>
              Cancel
            </button>
            <button type="button" aria-disabled={busy === asking.id} onClick={() => change(asking, true)} className={FILLED}>
              {busy === asking.id ? "Saving…" : SEND_TO_OFFICE}
            </button>
          </DrawerFoot>
        ) : undefined
      }
    >
      {asking ? (
        <Points
          items={[
            `At the door, a note asks ${first(asking)} to go there, in place of the Check in button`,
            ...(asking.checkedIn ? [`${first(asking)}'s check-in is cleared`] : []),
            `No reason is saved or shown, and ${first(asking)} isn't emailed`,
            ...(others.length ? [`${joinNames(others.map(first))} can still check in`] : []),
            `To undo it, choose “${letCheckIn(first(asking))},” here or at the door`,
          ]}
        />
      ) : (
        <div className="space-y-4">
          <section>
            <h3 className="text-sm font-semibold">Adults</h3>
            <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
              {f.adults.map((a) => (
                <li key={a.id} className="px-3 py-2 [overflow-wrap:anywhere]">
                  <p className="font-semibold">{a.name}</p>
                  {a.sentToOffice ? (
                    <p className="mt-1">
                      <FrontOfficeBadge />
                    </p>
                  ) : marks || a.checkedIn ? (
                    <p className={`text-sm ${a.checkedIn ? "font-semibold text-success" : "text-muted"}`}>
                      {a.checkedIn ? (
                        <>
                          <span aria-hidden>✓ </span>Checked in
                        </>
                      ) : (
                        "Not checked in"
                      )}
                    </p>
                  ) : null}
                  {canStop &&
                    (a.sentToOffice ? (
                      <button type="button" disabled={busy === a.id} onClick={() => change(a, false)} className={link}>
                        {busy === a.id ? "Saving…" : letCheckIn(first(a))}
                      </button>
                    ) : (
                      <button type="button" onClick={() => setAskingId(a.id)} aria-label={`Send ${a.name} to the front office`} className={link}>
                        {SEND_TO_OFFICE}
                      </button>
                    ))}
                  {problem(a)}
                </li>
              ))}
            </ul>
            {canStop && (
              <InfoLine className="mt-2 text-sm" name="When to send someone to the front office" line={<p className="text-muted">When to send someone to the front office</p>}>
                <p>If someone doesn&apos;t clear your school&apos;s check. The door then asks them to go to the front office instead of checking them in.</p>
              </InfoLine>
            )}
          </section>
          <section>
            <h3 className="text-sm font-semibold">Children</h3>
            <ul className="mt-1 space-y-1 text-sm">
              {f.children.map((c, i) => (
                <li key={i}>
                  <span className="font-medium">{c.name}</span>{" "}
                  <span className="text-muted">
                    · {c.grade} · {c.teacher}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          {(f.phone || f.email) && (
            <Facts
              items={[
                ...(f.phone
                  ? [
                      [
                        `${registering}'s phone`,
                        <a key="p" href={`tel:${digits(f.phone)}`} className={`${LINK} inline-flex min-h-11 items-center`}>
                          {f.phone}
                        </a>,
                      ] as [string, React.ReactNode],
                    ]
                  : []),
                ...(f.email
                  ? [
                      [
                        `${registering}'s email`,
                        <a key="e" href={`mailto:${f.email}`} className={`${LINK} inline-flex min-h-11 items-center`}>
                          {f.email}
                        </a>,
                      ] as [string, React.ReactNode],
                    ]
                  : []),
              ]}
            />
          )}
        </div>
      )}
    </SetupDrawer>
  );
}
