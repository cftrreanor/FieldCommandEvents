"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { keepInView } from "@/components/keyboard-inset";
import { setPending } from "@/components/pending-edits";
import { Input } from "@/components/ui";

// "Edit" beside a name, where it shows (spec docs/design-specs/2026-12-08-volunteer-fixes.md, section 1; light check
// C1–C3, C7, C9, C10): an item's name on Items to bring, and a job's name on its page. Volunteer events only.
//
// Tapping Edit turns the name into its box in place: the label, the box (cursor at the end), what's kept while it's
// open, then Save and Cancel. Enter saves; Escape cancels. One error look, shown only once Save, Enter, or a way out has
// been tried: a red border, then "▲" and two lines under the box, said once (role="alert").
//
// Every way out of the page (Next, the step bar and its links, "← All jobs", the published back link, the phone's Back
// on a job) calls `leaveOpenNames()` (B3, C2):
//   - while setting up, an open, changed name is saved if it passes the same checks as Save; if it can't be, the page
//     stays, the field says why, and the bar says "Fix the name first" (or "Try again above" after a dropped
//     connection);
//   - on a published event, it asks first, inside the box: "Save the new name?" with Save name, Don't save, and Keep
//     editing (Escape keeps editing too; built check B6, lesson L3).
// An open box whose name hasn't changed just closes.
//
// The box, its error, its help, and its buttons are kept above the pinned bar and the keyboard: when it opens, when an
// error or the question shows, and when the keyboard moves (built check B1, lesson L40).

import { hasOpenNames, leaveOpenNames, nameNextWords, openNames, useOpenNames, type NameHint } from "@/components/open-names";

export { hasOpenNames, leaveOpenNames, nameNextWords, useOpenNames, type NameHint };

type Why = "empty" | "long" | "duplicate" | "gone" | "denied";
export type RenameResult = { ok: true; name: string } | { ok: false; error: string; why: Why };
type Problem = { head: string; sub: string; retry?: boolean };

const LINK = "inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground";
const FILLED = "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover";
const QUIET = "inline-flex min-h-11 items-center px-2 text-sm font-semibold text-muted underline underline-offset-4";

/** The box and its parts above the pinned bar and keyboard, once the page has laid them out (B1). */
function keepClear(box: { current: HTMLElement | null }) {
  requestAnimationFrame(() => {
    if (box.current) keepInView(box.current);
  });
}

export function NameEdit({
  id,
  name,
  label,
  noun,
  editLabel,
  maxLength,
  others,
  sameWords,
  live,
  editing,
  onEditing,
  save,
  below,
  ownPending = false,
  view,
}: {
  /** Unique on the page. */
  id: string;
  name: string;
  /** "Item name" or "Job name": the box's label, and the bar's words ("Item name not saved"). */
  label: string;
  /** "item" or "job", for "Add the item's name". */
  noun: "item" | "job";
  /** The Edit link's spoken name: "Edit name: Casserole (1 pan)", "Edit job name: Ticket tabel" (C3). */
  editLabel: string;
  maxLength: number;
  /** The other names it can't take (the same list's items, the event's other jobs). */
  others: string[];
  /** The two lines for a name already used: ["Already on this list", "Use a different name"] (C9). */
  sameWords: [string, string];
  /** A published event: leaving with a changed name asks first (C2). */
  live: boolean;
  editing: boolean;
  onEditing: (open: boolean) => void;
  save: (name: string) => Promise<RenameResult>;
  /** Shown under the box while it's open: the helper, and what's kept in words ("4 needed · 3 signed up"). */
  below?: ReactNode;
  /** Registers its own "not saved" line for the step bar and the closing-tab check (a page without its own). */
  ownPending?: boolean;
  /**
   * The name as it shows when it isn't open, given the Edit link and the "✓ Renamed from …" line to place, and the name
   * to show (the new one straight after a save, before the page's refresh brings it; built check B12).
   */
  view: (edit: ReactNode, renamed: ReactNode, shown: string) => ReactNode;
}) {
  const uid = useId();
  const boxId = `${uid}-box`;
  const errId = `${uid}-err`;
  const helpId = `${uid}-help`;
  const [value, setValue] = useState(name);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [renamedFrom, setRenamedFrom] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  // The name just saved, shown until the page's own copy of it catches up (B12).
  const [saved, setSaved] = useState<string | null>(null);
  // Each refused try (Save, Enter, or a way out) shows the error afresh, so it's said again and seen to happen (B16).
  const [tries, setTries] = useState(0);
  // The page's name when that save was made: the saved one is the name (shown, and checked against) until the page's
  // own copy changes (built check B12; re-check R8).
  const [savedOver, setSavedOver] = useState<string | null>(null);
  const shownName = saved !== null && name === savedOver ? saved : name;
  const box = useRef<HTMLInputElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const question = useRef<HTMLDivElement>(null);
  const answer = useRef<((go: boolean) => void) | null>(null);
  const backToEdit = useRef(false);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const close = useCallback(() => {
    setProblem(null);
    setAsking(false);
    setSaving(false);
    openNames.remove(id);
    if (ownPending) setPending(`name-${id}`, null);
    backToEdit.current = true;
    onEditing(false);
  }, [id, onEditing, ownPending]);

  // Focus goes to the box when it opens (cursor at the end), scrolled clear of the pinned bar and the keyboard (C3,
  // C10), and back to Edit when it closes.
  const wasEditing = useRef(editing);
  useLayoutEffect(() => {
    if (editing && !wasEditing.current) {
      const el = box.current;
      if (el) {
        el.focus({ preventScroll: true });
        el.setSelectionRange(el.value.length, el.value.length);
        keepClear(box);
      }
    }
    if (!editing && wasEditing.current && backToEdit.current) {
      backToEdit.current = false;
      editButton.current?.focus();
    }
    wasEditing.current = editing;
  }, [editing]);

  // While open: the keyboard coming up or going down (or the window changing size) keeps it clear again, with room under
  // the page for the keyboard (globals.css, `data-name-open`) so the last row of a long list can get there (B1).
  useEffect(() => {
    if (!editing) return;
    const root = document.documentElement;
    root.dataset.nameOpen = "";
    const vv = window.visualViewport;
    const again = () => keepClear(box);
    vv?.addEventListener("resize", again);
    window.addEventListener("resize", again);
    return () => {
      if (!hasOpenNames()) delete root.dataset.nameOpen;
      vv?.removeEventListener("resize", again);
      window.removeEventListener("resize", again);
    };
  }, [editing]);
  // An error, or the question, takes room under the box: keep that clear too.
  useEffect(() => {
    if (editing && (problem || asking)) keepClear(box);
  }, [editing, problem, asking, tries]);

  const check = (v: string): Problem | null => {
    const t = v.trim();
    if (!t)
      return {
        head: `Add the ${noun}'s name`,
        sub: `Use Cancel to keep ${shownName}`,
      };
    if (t.length > maxLength)
      return {
        head: `Keep it to ${maxLength} characters`,
        sub: `Use Cancel to keep ${shownName}`,
      };
    if (t !== shownName.trim() && others.some((o) => o.trim().toLowerCase() === t.toLowerCase())) return { head: sameWords[0], sub: sameWords[1] };
    return null;
  };

  const setHint = useCallback(
    (hint: NameHint) => {
      openNames.hint(id, hint);
    },
    [id],
  );

  /** Save, Enter, or a way out while setting up: true once it's saved (or nothing changed). */
  const trySave = (): Promise<boolean> => {
    // A save already on its way: a way out waits for it rather than being ignored (B11).
    if (inFlight.current) return inFlight.current;
    const p = saveNow().finally(() => {
      inFlight.current = null;
    });
    inFlight.current = p;
    return p;
  };
  const refuse = (p: Problem, hint: NameHint) => {
    setProblem(p);
    setTries((n) => n + 1);
    setHint(hint);
    box.current?.focus();
  };
  const saveNow = async (): Promise<boolean> => {
    const t = value.trim();
    if (t === shownName.trim()) {
      close();
      return true;
    }
    const p = check(value);
    if (p) {
      refuse(p, "fix");
      return false;
    }
    // The bar says "Saving…" with the button (B4).
    setHint("saving");
    setSaving(true);
    let r: RenameResult | null = null;
    try {
      r = await saveRef.current(t);
    } catch {
      r = null;
    }
    setSaving(false);
    if (!r) {
      refuse({ head: "Couldn't save: the connection dropped", sub: "Your change is still here", retry: true }, "retry");
      return false;
    }
    if (!r.ok) {
      refuse(
        r.why === "duplicate"
          ? { head: sameWords[0], sub: sameWords[1] }
          : r.why === "empty" || r.why === "long"
            ? (check(r.why === "empty" ? "" : "x".repeat(maxLength + 1)) as Problem)
            : r.why === "gone"
              ? { head: `Couldn't save: this ${noun} was just removed`, sub: "Reload the page" }
              : { head: "Couldn't save", sub: r.error.replace(/\.$/, "") },
        "fix",
      );
      return false;
    }
    setSaved(r.name);
    setSavedOver(name);
    setRenamedFrom(shownName);
    setSaid(`Renamed from ${shownName}`);
    close();
    return true;
  };
  const trySaveRef = useRef(trySave);
  useEffect(() => {
    trySaveRef.current = trySave;
  });

  const cancel = () => {
    // Not while saving: the save would land anyway (re-check R3).
    if (saving) return;
    setValue(shownName);
    answer.current?.(true);
    answer.current = null;
    close();
  };
  /** The question's third way: stay, with the box as it was (B6). */
  const keepEditing = () => {
    setAsking(false);
    answer.current?.(false);
    answer.current = null;
    box.current?.focus();
  };

  /** A way out: save, or on a published event ask first. */
  const leave = useCallback(async (): Promise<boolean> => {
    const changed = (box.current?.value ?? "").trim() !== shownName.trim();
    if (!changed) {
      close();
      return true;
    }
    if (!live) return trySaveRef.current();
    setAsking(true);
    // The question takes focus and is scrolled into view, clear of the bar and keyboard, even when the box had been
    // scrolled off screen before Back (re-check R2).
    requestAnimationFrame(() => {
      const q = question.current;
      if (!q) return;
      q.focus({ preventScroll: true });
      const r = q.getBoundingClientRect();
      const vv = window.visualViewport;
      const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      if (r.top < 0 || r.bottom > bottom) q.scrollIntoView({ block: "center" });
      keepClear(question);
    });
    // Asked again (a second Back while the question shows): the earlier ask ends as "stay" (re-check R1).
    answer.current?.(false);
    return new Promise<boolean>((resolve) => {
      answer.current = resolve;
    });
  }, [close, live, shownName]);

  useEffect(() => {
    if (!editing) return;
    openNames.add(id, label, leave);
    if (ownPending) setPending(`name-${id}`, saving ? { kind: "saving" } : { kind: "unadded", line: `${label} not saved` });
  }, [editing, id, label, leave, ownPending, saving]);
  useEffect(
    () => () => {
      openNames.remove(id);
      if (ownPending) setPending(`name-${id}`, null);
      answer.current?.(false);
    },
    [id, ownPending],
  );

  const edit = (
    <button
      ref={editButton}
      type="button"
      aria-label={editLabel}
      onClick={() => {
        setValue(shownName);
        setProblem(null);
        setRenamedFrom(null);
        setSaid("");
        onEditing(true);
      }}
      className={`${LINK} shrink-0 px-2`}
    >
      Edit
    </button>
  );
  const renamed = renamedFrom && (
    <span aria-hidden className="block text-sm font-medium text-success [overflow-wrap:anywhere]">
      ✓ Renamed from {renamedFrom}
    </span>
  );
  const announcer = (
    <span role="status" className="sr-only">
      {said}
    </span>
  );

  // One live line for both states, so "Renamed from …" is said as the box closes (C3).
  return (
    <>
      {editing ? panel() : view(edit, renamed, shownName)}
      {announcer}
    </>
  );

  function panel() {
    return (
      <form
        ref={form}
        noValidate
        className="grid gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!asking) void trySave();
        }}
      >
        <label htmlFor={boxId} className="text-sm font-semibold">
          {label}
        </label>
        <Input
          ref={box}
          id={boxId}
          value={value}
          maxLength={maxLength}
          onChange={(e) => {
            setValue(e.target.value);
            // A new try: the bar stops saying "Fix the name first" until it's tried again (B12).
            if (problem && !saving) setHint("open");
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              if (asking) keepEditing();
              else cancel(); // does nothing while saving (R3)
            }
          }}
          aria-invalid={problem ? true : undefined}
          // The help under the box is always read with it, and the error first when there is one (B7).
          aria-describedby={[problem ? errId : "", below ? helpId : ""].filter(Boolean).join(" ") || undefined}
          autoComplete="off"
          enterKeyHint="done"
          className={problem ? "border-danger! focus:border-danger!" : undefined}
        />
        {problem && (
          <p key={tries} id={errId} role="alert" className="text-sm leading-5 text-danger">
            <span className="block font-semibold">
              <span aria-hidden>▲ </span>
              {problem.head}
            </span>
            <span className="block">{problem.sub}</span>
          </p>
        )}
        {below && (
          <div id={helpId} className="grid gap-1.5">
            {below}
          </div>
        )}
        {asking ? (
          <div
            ref={question}
            tabIndex={-1}
            role="group"
            aria-labelledby={`${uid}-ask`}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                keepEditing();
              }
            }}
            className="mt-1 grid gap-2 outline-none"
          >
            <p id={`${uid}-ask`} className="text-sm font-semibold">
              Save the new name?
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <button
                type="button"
                onClick={async () => {
                  setAsking(false);
                  const ok = await trySave();
                  answer.current?.(ok);
                  answer.current = null;
                }}
                className={FILLED}
              >
                Save name
              </button>
              <button type="button" onClick={cancel} className={QUIET}>
                Don&apos;t save
              </button>
              <button type="button" onClick={keepEditing} className={QUIET}>
                Keep editing
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            {/* The one filled button while the box is open (L13); "Saving…" stays focusable (L33). */}
            <button type="submit" aria-disabled={saving || undefined} className={`${FILLED} min-w-20 aria-disabled:opacity-70`}>
              {saving ? "Saving…" : problem?.retry ? "Try again" : "Save"}
            </button>
            <button type="button" onClick={cancel} aria-disabled={saving || undefined} aria-label={`Cancel editing ${shownName}`} className={`${QUIET} aria-disabled:opacity-70`}>
              Cancel
            </button>
          </div>
        )}
      </form>
    );
  }
}
