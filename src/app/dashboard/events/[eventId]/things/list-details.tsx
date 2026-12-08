"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { FILLED, LINK, OUTLINE } from "@/components/setup-parts";
import { Textarea } from "@/components/ui";
import { NEW_DATE } from "@/lib/report-to";
import { requestFor, savedEmailLine } from "@/lib/change-email";
import { newRequestId } from "@/lib/request-id";
import type { SetupList } from "@/lib/volunteer-setup-data";
import { saveJobOptions, type OptionChanges } from "@/app/dashboard/volunteer-options-actions";
import { removeCoordinator } from "@/app/dashboard/volunteer-steps-actions";

// A list's details on Items to bring (spec 2026-12-08, 12a; screens 28–34, 53): Instructions, Drop-off, and Age rule
// rows, all opening one drawer with Save (draft and published alike). Published with people bringing, a change to the
// instructions or drop-off offers to email them (P1). A Coordinator from before stays with Remove only (N2).

const INSTRUCTIONS_MAX = 2000;
const PLACE_MAX = 200;

export type DetailsEdit = { save: () => Promise<boolean> } | null;

export function ListDetails({
  eventId,
  list,
  live,
  people,
  minors,
  onEdit,
}: {
  eventId: string;
  list: SetupList;
  /** Published: a change can email the people bringing. */
  live: boolean;
  /** The addresses a "what changed" email reaches (job_email_reach, the send's own count), and under-18s bringing. */
  people: number;
  minors: number;
  /** The drawer open with a change: the page's bar says "List details not saved", and Next saves them. */
  onEdit: (edit: DetailsEdit) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(list.instructions ?? "");
  const [place, setPlace] = useState(list.location ?? "");
  const [adultsOnly, setAdultsOnly] = useState(Boolean(list.adultsOnly));
  const [notify, setNotify] = useState(true);
  const [asking, setAsking] = useState(false);
  const [problems, setProblems] = useState<{ note?: string; place?: string; other?: string }>({});
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const busy = useRef(false);
  // One request id per exact save (E2): a retry of the same change emails once; another change gets its own.
  const request = useRef<{ key: string; id: string } | null>(null);
  // After a save that offered the email: what was actually queued (built check, Content 1).
  const [result, setResult] = useState<string | null>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const placeRef = useRef<HTMLTextAreaElement>(null);

  const changes: OptionChanges = {};
  if (note.trim() !== (list.instructions ?? "").trim()) changes.instructions = note.trim();
  if (place.trim() !== (list.location ?? "").trim()) changes.location = place.trim();
  if (adultsOnly !== Boolean(list.adultsOnly)) changes.adults_only = adultsOnly;
  const dirty = Object.keys(changes).length > 0;
  const told = live && people > 0 && (changes.instructions !== undefined || changes.location !== undefined);

  const reset = () => {
    setResult(null);
    setNote(list.instructions ?? "");
    setPlace(list.location ?? "");
    setAdultsOnly(Boolean(list.adultsOnly));
    setNotify(true);
    setProblems({});
    setAsking(false);
    request.current = null;
  };
  const shut = () => {
    reset();
    setOpen(false);
  };
  const close = () => (dirty ? setAsking(true) : shut());

  const save = async (): Promise<boolean> => {
    if (busy.current) return false;
    const n = note.trim().length;
    const p = place.trim().length;
    const next = {
      note: n > INSTRUCTIONS_MAX ? `${n.toLocaleString("en-US")} characters. Keep it to 2,000 or fewer` : undefined,
      place: p > PLACE_MAX ? `${p.toLocaleString("en-US")} characters. Keep it to 200 or fewer` : undefined,
    };
    setProblems(next);
    if (next.note) {
      noteRef.current?.focus();
      return false;
    }
    if (next.place) {
      placeRef.current?.focus();
      return false;
    }
    if (!dirty) {
      shut();
      return true;
    }
    busy.current = true;
    setSaving(true);
    const asked = told && notify;
    const key = JSON.stringify([changes, asked]);
    const retried = request.current?.key === key;
    request.current = requestFor(request.current, key, newRequestId);
    const r = await saveJobOptions(eventId, list.id, changes, asked, request.current.id).catch(() => ({
      ok: false as const,
      error: "Couldn't save. Check your connection",
      field: undefined,
    }));
    busy.current = false;
    setSaving(false);
    if (!r.ok) {
      setProblems(r.field === "instructions" ? { note: r.error } : r.field === "location" ? { place: r.error } : { other: r.error });
      return false;
    }
    setOpen(false);
    setAsking(false);
    request.current = null;
    setResult(savedEmailLine({ offered: told, asked, emailed: r.emailed, retried: retried && !r.changed.length }));
    router.refresh();
    return true;
  };
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    onEdit(open && dirty ? { save: () => saveRef.current() } : null);
  }, [open, dirty, onEdit]);
  useEffect(() => () => onEdit(null), [onEdit]);

  // A copy's "[new date]" link, or an old link to the list's settings, opens the drawer (#new-date-instructions-<id>).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (window.location.hash === `#new-date-instructions-${list.id}`) setOpen(true);
  }, [list.id]);

  const act = (has: boolean) => (has ? "Change" : "Add");
  // Two lines, then "…": the padding sits on the wrapper, so no half of a third line shows (built check).
  const row = (label: string, value: string | null, action: string, aria: string, clamp = false) => (
    <div className="flex items-start justify-between gap-x-3 text-sm">
      <div className="min-w-0 py-3">
        <p className={`text-muted [overflow-wrap:anywhere] ${clamp ? "line-clamp-2" : ""}`}>
          {label}: {value || "not added yet"}
        </p>
      </div>
      <button type="button" onClick={() => setOpen(true)} aria-label={aria} className={`${LINK} inline-flex min-h-11 shrink-0 items-center`}>
        {action}
      </button>
    </div>
  );
  const name = list.name;
  const newDate = (list.instructions ?? "").includes(NEW_DATE) || (list.location ?? "").includes(NEW_DATE);
  return (
    <div className="mt-1">
      <p role="status" className={result ? "mb-1 rounded-md bg-brand-soft px-3 py-2 text-sm" : "sr-only"}>
        {result && (
          <>
            <span aria-hidden className="text-success">
              ✓{" "}
            </span>
            {result}
          </>
        )}
      </p>
      {row("Instructions", list.instructions, act(Boolean(list.instructions)), `${act(Boolean(list.instructions))} instructions for ${name}`, true)}
      {newDate && (
        <p data-new-date={`instructions-${list.id}`} className="-mt-2 mb-1 flex gap-1.5 text-sm font-medium text-warning">
          <span aria-hidden>◆</span>
          <span>
            Add the new date where it says <span className="whitespace-nowrap">&ldquo;{NEW_DATE}&rdquo;</span>
          </span>
        </p>
      )}
      {row("Drop-off", list.location ?? null, act(Boolean(list.location)), `${act(Boolean(list.location))} where to drop off for ${name}`)}
      {row("Age rule", list.adultsOnly ? "adults only (18+)" : "none", "Change", `Change the age rule for ${name}`)}
      {(list.leads ?? []).map((l) => (
        <div key={l.userId ?? l.invitationId ?? l.name} className="flex items-start justify-between gap-x-3 text-sm">
          <p className="min-w-0 py-3 text-muted [overflow-wrap:anywhere]">Coordinator: {l.name}</p>
          <button
            type="button"
            aria-label={`Remove ${l.name} as ${name}'s Coordinator`}
            aria-disabled={removing === l.name || undefined}
            onClick={async () => {
              if (removing) return;
              setRemoving(l.name);
              const r = await removeCoordinator(eventId, list.id, { userId: l.userId, invitationId: l.invitationId }).catch(() => ({ ok: false as const }));
              setRemoving(null);
              if (r.ok) router.refresh();
            }}
            className={`${LINK} inline-flex min-h-11 shrink-0 items-center`}
          >
            {removing === l.name ? "Removing…" : "Remove"}
          </button>
        </div>
      ))}

      <SetupDrawer
        open={open}
        title={`Details for ${name}`}
        onClose={close}
        asking={
          asking ? (
            <div className="space-y-3">
              <p className="text-sm">
                <span className="font-semibold">Discard your changes to {name}&apos;s details?</span> They aren&apos;t saved
              </p>
              <div className="flex gap-3 [&>*]:flex-1">
                <button type="button" onClick={shut} className={OUTLINE}>
                  Discard
                </button>
                <button type="button" onClick={() => setAsking(false)} className={FILLED}>
                  Keep editing
                </button>
              </div>
            </div>
          ) : undefined
        }
        foot={
          <DrawerFoot
            note={
              problems.other ? (
                <p role="alert" className="text-sm font-semibold text-danger">
                  <span aria-hidden>▲ </span>
                  {problems.other}
                </p>
              ) : undefined
            }
          >
            <button type="button" onClick={close} className={OUTLINE}>
              Cancel
            </button>
            <button type="button" onClick={() => void save()} aria-disabled={saving || undefined} className={FILLED}>
              {saving ? "Saving…" : "Save"}
            </button>
          </DrawerFoot>
        }
      >
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor={`list-note-${list.id}`} className="text-sm font-semibold">
              Instructions (optional)
            </label>
            <Textarea
              ref={noteRef}
              id={`list-note-${list.id}`}
              rows={3}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setAsking(false);
                if (problems.note && e.target.value.trim().length <= INSTRUCTIONS_MAX) setProblems((p) => ({ ...p, note: undefined }));
              }}
              aria-invalid={problems.note ? true : undefined}
              aria-describedby={problems.note ? `list-note-problem-${list.id} list-note-hint-${list.id}` : `list-note-hint-${list.id}`}
            />
            {problems.note && (
              <p id={`list-note-problem-${list.id}`} className="flex items-start gap-1.5 text-sm font-semibold text-danger">
                <span aria-hidden>▲</span>
                <span>{problems.note}</span>
              </p>
            )}
            <p id={`list-note-hint-${list.id}`} className="text-sm text-muted">
              Like when to bring them. On the sign-up page and in their email
            </p>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`list-drop-${list.id}`} className="text-sm font-semibold">
              Where to drop off (optional)
            </label>
            <Textarea
              ref={placeRef}
              id={`list-drop-${list.id}`}
              rows={1}
              value={place}
              enterKeyHint="go"
              onChange={(e) => {
                const text = e.target.value.replace(/[\r\n]+/g, " ");
                setPlace(text);
                setAsking(false);
                if (problems.place && text.trim().length <= PLACE_MAX) setProblems((p) => ({ ...p, place: undefined }));
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                void save();
              }}
              aria-invalid={problems.place ? true : undefined}
              aria-describedby={problems.place ? `list-drop-problem-${list.id} list-drop-hint-${list.id}` : `list-drop-hint-${list.id}`}
              className="min-h-11! resize-none [field-sizing:content]"
            />
            {problems.place && (
              <p id={`list-drop-problem-${list.id}`} className="flex items-start gap-1.5 text-sm font-semibold text-danger">
                <span aria-hidden>▲</span>
                <span>{problems.place}</span>
              </p>
            )}
            <p id={`list-drop-hint-${list.id}`} className="text-sm text-muted">
              Shown as &ldquo;Drop-off&rdquo; next to the list
            </p>
          </div>
          <div className="border-t border-border pt-3">
            <p className="text-sm font-semibold">Age rule</p>
            <label className="mt-1 flex min-h-11 items-start gap-3 py-1 text-sm">
              <input
                type="checkbox"
                checked={adultsOnly}
                onChange={(e) => {
                  setAdultsOnly(e.target.checked);
                  setAsking(false);
                }}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
                aria-describedby={adultsOnly && !list.adultsOnly && minors > 0 ? `list-minors-${list.id}` : undefined}
              />
              <span>
                <span className="font-medium">Adults only (18+)</span>
                <span className="block text-muted">No one under 18 can sign up to bring from this list</span>
              </span>
            </label>
            {adultsOnly && !list.adultsOnly && minors > 0 && (
              <p id={`list-minors-${list.id}`} className="mt-1 rounded-md bg-brand-soft px-3 py-2 text-sm">
                <span className="font-semibold">
                  {minors} under 18 {minors === 1 ? "is" : "are"} signed up to bring from {name}.
                </span>{" "}
                They keep their items. New sign-ups must be 18 or older
              </p>
            )}
          </div>
          {told && (
            <div className="grid gap-1">
              <label className="flex min-h-11 items-start gap-3 py-1 text-sm">
                <input
                  type="checkbox"
                  checked={notify}
                  onChange={(e) => setNotify(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
                  aria-describedby={`list-email-${list.id}`}
                />
                <span className="font-medium">
                  Email the {people} {people === 1 ? "volunteer" : "volunteers"} about this change
                </span>
              </label>
              <p id={`list-email-${list.id}`} className="pl-8 text-sm text-muted">
                Unchecked, they see it on My sign-ups but aren&apos;t told
              </p>
            </div>
          )}
        </div>
      </SetupDrawer>
    </div>
  );
}
