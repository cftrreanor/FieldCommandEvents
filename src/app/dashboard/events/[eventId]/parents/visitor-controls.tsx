"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { confirmDialog } from "@/components/confirm-dialog";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { ChoiceRows, FILLED as FILLED_BUTTON, LINK, OUTLINE } from "@/components/setup-parts";
import { Button, Field, Input } from "@/components/ui";
import { likelySplits, type NameSplit } from "@/lib/name-split";
import { plural, SENT_TO_OFFICE } from "@/lib/visitor-words";
import { confirmParentReportCopy, saveParentAdultName, undoParentReportCopy } from "./actions";

// Parent Registration's visitor tools (docs/design-decisions/2026-11-14-visitor-attendance.md): the downloads,
// the names to check, the front-office badge, and "Our school has a copy". Each one changes data through a
// Host/Co-host-only database function.

const FILLED = "bg-brand text-brand-foreground hover:bg-brand-hover";
const OUTLINED = "border border-field-border bg-surface hover:border-brand hover:bg-background";

/**
 * A download built on the server (and noted in the download log). Once the file has started, the page refreshes so
 * "last downloaded" and the new-since counts are current. A visitor list download (`namesToCheck` given) first asks
 * when names still need checking, since the file goes to the school's visitor system.
 */
export function DownloadLink({
  href,
  primary = false,
  namesToCheck,
  onCheckNames,
  className,
  children,
}: {
  href: string;
  primary?: boolean;
  /** Visitor list downloads: how many names still need checking. */
  namesToCheck?: number;
  /** "Check names first": opens the names, one at a time. */
  onCheckNames?: () => void;
  /** In place of the button's look (a row in the Lists and report window). */
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const refreshSoon = () => window.setTimeout(() => router.refresh(), 2500);
  async function onClick(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!namesToCheck) {
      refreshSoon();
      return;
    }
    e.preventDefault();
    const ok = await confirmDialog({
      title: "Download before the names are checked?",
      message: "The school's visitor system may check these adults under the wrong last name.",
      bullets: [`${plural(namesToCheck, "name isn't", "names aren't")} checked yet. The file marks ${namesToCheck === 1 ? "it" : "them"} "Check first and last name"`],
      // The safe choice is the main button.
      cancelLabel: "Check names first",
      confirmLabel: "Download anyway",
      cancelIsMain: true,
    });
    if (!ok) {
      onCheckNames?.();
      return;
    }
    window.location.assign(href);
    refreshSoon();
  }
  return (
    <a
      href={href}
      download
      onClick={onClick}
      className={className ?? `inline-flex min-h-11 w-full items-center justify-center rounded-md px-4 text-center text-sm font-semibold transition active:translate-y-px sm:w-auto ${primary ? FILLED : OUTLINED}`}
    >
      {children}
    </a>
  );
}

export type NameToCheck = { id: string; typed: string; first: string; last: string };

/**
 * Names the app split from one box, where the split could be wrong, one at a time: which part is the last name. Nothing
 * is chosen to start with, so a wrong guess is never one tap away. The one just saved can still be changed.
 */
export function NamesDrawer({ open, onClose, eventId, names }: { open: boolean; onClose: () => void; eventId: string; names: NameToCheck[] }) {
  // The names as they were when it opened, so the count and the order hold still while each one leaves the list.
  const [list, setList] = useState<NameToCheck[]>([]);
  const [saved, setSaved] = useState<Record<string, NameSplit>>({});
  const [at, setAt] = useState(0);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setList(names);
      setSaved({});
      setAt(0);
    }
  }
  const [choice, setChoice] = useState<string | null>(null);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forName, setForName] = useState<string | null>(null);
  const name = list[at];
  const splits = name ? likelySplits(name.typed) : [];
  if (open && name && forName !== `${name.id}:${at}`) {
    const done = saved[name.id];
    setForName(`${name.id}:${at}`);
    setChoice(done || !splits.length ? "edit" : null);
    setFirst(done?.first ?? name.first);
    setLast(done?.last ?? name.last);
    setError(null);
  }
  const title = useRef<HTMLParagraphElement>(null);
  const finished = open && list.length > 0 && at >= list.length;
  const picked: NameSplit | null = choice === "edit" ? { first: first.trim(), last: last.trim() } : choice === null ? null : (splits[Number(choice)] ?? null);
  const before = at > 0 ? list[at - 1] : null;
  const beforeSaved = before && saved[before.id];

  const save = async () => {
    if (!name || busy) return;
    if (!picked) return setError("Choose which part is the last name");
    if (!picked.first || !picked.last) return setError("Fill in both the first and last name");
    setBusy(true);
    setError(null);
    try {
      const r = await saveParentAdultName(eventId, name.id, picked.first, picked.last);
      if (r.error) return setError(r.error);
      setSaved((s) => ({ ...s, [name.id]: picked }));
      // Changing an earlier one goes on to the next that isn't saved yet.
      const next = list.findIndex((n, i) => i > at && !saved[n.id]);
      setAt(next < 0 ? list.length : next);
      requestAnimationFrame(() => title.current?.focus());
    } catch {
      setError("That didn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SetupDrawer
      open={open}
      guard={!finished && choice !== null}
      title={finished ? "Names checked" : "Which part is the last name?"}
      sub={finished || !name ? undefined : `Name ${at + 1} of ${list.length}`}
      onClose={onClose}
      onEnter={finished ? onClose : save}
      foot={
        finished ? (
          <DrawerFoot>
            <button type="button" onClick={onClose} className={FILLED_BUTTON}>
              Done
            </button>
          </DrawerFoot>
        ) : (
          <DrawerFoot
            note={
              error ? (
                <p role="alert" className="text-sm font-semibold text-danger">
                  {error}
                </p>
              ) : (
                <p className="text-sm text-muted">{at === list.length - 1 ? "Choose one, then save" : "Choose one, then save to see the next name"}</p>
              )
            }
          >
            <button type="button" onClick={onClose} className={OUTLINE}>
              Finish later
            </button>
            <button type="button" aria-disabled={busy} onClick={save} className={FILLED_BUTTON}>
              {busy ? "Saving…" : "Save name"}
            </button>
          </DrawerFoot>
        )
      }
    >
      <div className="space-y-4">
        {before && beforeSaved && (
          <p role="status" className="flex items-center justify-between gap-3 rounded-md bg-brand-soft px-3 text-sm">
            <span className="py-2 [overflow-wrap:anywhere]">
              <span aria-hidden className="text-success">
                ✓{" "}
              </span>
              Saved: {beforeSaved.first} · {beforeSaved.last}
            </span>
            <button type="button" aria-label={`Change ${beforeSaved.first} ${beforeSaved.last}`} onClick={() => setAt(at - 1)} className={`inline-flex min-h-11 items-center ${LINK}`}>
              Change
            </button>
          </p>
        )}
        {finished ? (
          <p className="text-sm">The visitor list has the right last names. You can download it now.</p>
        ) : (
          name && (
            <>
              <div>
                <p ref={title} tabIndex={-1} className="text-xl font-semibold outline-none [overflow-wrap:anywhere]">
                  {name.typed}
                </p>
                <p className="mt-1 text-sm">Your imported list had this name in one box. The school&apos;s visitor system checks people by last name.</p>
              </div>
              <ChoiceRows
                name="split"
                legend={<span className="sr-only">Last name</span>}
                value={choice}
                onChange={setChoice}
                items={[
                  ...splits.map((c, i) => ({
                    value: String(i),
                    label: `Last name: ${c.last}`,
                    sub: `First name: ${c.first}${i === 0 && c.first === name.first && c.last === name.last ? " · Our guess" : ""}`,
                  })),
                  { value: "edit", label: "Something else", sub: "Type the first and last name" },
                ]}
              >
                {(v) =>
                  v === "edit" && (
                    <div className="mt-3 space-y-4">
                      <Field label="First name">
                        <Input value={first} onChange={(e) => setFirst(e.target.value)} autoComplete="off" />
                      </Field>
                      <Field label="Last name">
                        <Input value={last} onChange={(e) => setLast(e.target.value)} autoComplete="off" />
                      </Field>
                    </div>
                  )
                }
              </ChoiceRows>
            </>
          )
        )}
      </div>
    </SetupDrawer>
  );
}

/** The badge on an adult sent to the front office: words and a strong ring, readable in both themes. */
export function FrontOfficeBadge() {
  return (
    <span className="inline-flex items-center rounded-full border-2 border-foreground bg-surface px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap">
      {SENT_TO_OFFICE}
    </span>
  );
}

/**
 * "Our school has a copy": after the event, a Host or Co-host confirms the school saved the report. The save warning
 * stays until then (for everyone on the event), and the week-before-deletion email is gentler after.
 */
export function CopyConfirmButton({ eventId, deleteOn, primary = false, wide = false }: { eventId: string; deleteOn: string; primary?: boolean; /** Full width on phones. */ wide?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  async function confirm() {
    const ok = await confirmDialog({
      title: "Does your school have a copy of the report?",
      bullets: [
        "A printed copy, a saved PDF, or the downloaded spreadsheet, kept where your school keeps its records",
        "The reminder to save it goes away for everyone on this event, and your name and today's date show in its place",
        "If it was a mistake, you can undo it until then",
        `The report is still deleted on ${deleteOn}`,
      ],
      cancelLabel: "Cancel",
      confirmLabel: "Our school has a copy",
    });
    if (!ok) return;
    start(async () => {
      setError(null);
      try {
        const r = await confirmParentReportCopy(eventId);
        if (r.error) setError(r.error);
      } catch {
        setError("That didn't save. Check your connection and try again.");
      }
    });
  }
  return (
    <div className={`flex flex-col gap-1 ${wide ? "sm:items-start" : "items-start"}`}>
      <Button type="button" variant={primary ? "primary" : "secondary"} disabled={pending} onClick={confirm}>
        {pending ? "Saving…" : "Our school has a copy"}
      </Button>
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** A small "Undo" on the "confirmed your school has a copy" line, until the deletion date (Hosts and Co-hosts). */
export function CopyUndoButton({ eventId }: { eventId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        aria-label="Undo: our school has a copy"
        onClick={() =>
          start(async () => {
            setError(null);
            try {
              const r = await undoParentReportCopy(eventId);
              if (r.error) setError(r.error);
            } catch {
              setError("That didn't go through. Check your connection and try again.");
            }
          })
        }
        // A 44 px tap area that doesn't push the sentence's lines apart.
        className="relative font-medium text-brand underline underline-offset-4 before:absolute before:-inset-x-1 before:-inset-y-3 before:content-[''] disabled:cursor-not-allowed disabled:text-disabled"
      >
        {pending ? "Undoing…" : "Undo"}
      </button>
      {error && (
        <span role="alert" className="block font-semibold text-danger">
          {error}
        </span>
      )}
    </>
  );
}
