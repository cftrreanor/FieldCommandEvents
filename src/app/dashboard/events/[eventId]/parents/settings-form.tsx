"use client";

// When parent registration closes, and whether a family who misses it can still come: the same two questions on the
// setup step (which saves itself) and in the live page's Registration settings window (which saves with Save).

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { AutoBar } from "@/app/dashboard/events/_components/auto-bar";
import { ActionForm } from "@/components/action-form";
import { useAutosaveForm } from "@/components/autosave";
import { DateField } from "@/components/date-field";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { ChoiceRows, FILLED, LINK, OUTLINE } from "@/components/setup-parts";
import { TimeField } from "@/components/time-field";
import { toast } from "@/components/toaster";
import { Field } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { shortDate } from "@/lib/visitor-words";
import { setParentRegistrationOpen } from "./actions";
import { confirmDialog } from "@/components/confirm-dialog";

type Save = (prev: ActionState, formData: FormData) => Promise<ActionState>;
export type RegistrationValues = { date: string; time: string; late: "yes" | "no" };

/** "17:00" as "5:00 PM". */
const clock = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
/** Half a closing time isn't saved: what's left to add. */
const half = (v: RegistrationValues) => (v.date && !v.time ? "Add a time" : v.time && !v.date ? "Add a day" : null);

function RegistrationFields({ value, onChange, zone }: { value: RegistrationValues; onChange: (v: RegistrationValues) => void; zone: string }) {
  const { date, time, late } = value;
  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="font-semibold">When should registration close?</legend>
        <p className="mt-1 text-sm text-muted">Optional. You can also close it yourself. Times are {zone}.</p>
        <div className="mt-3 space-y-4 sm:max-w-sm">
          {/* One without the other is asked for (the mark says which). */}
          <Field label="Day">
            <DateField name="date" value={date} required={Boolean(time) && !date} onChange={(e) => onChange({ ...value, date: e.target.value })} />
          </Field>
          <Field label="Time">
            <TimeField name="time" value={time} required={Boolean(date) && !time} onChange={(e) => onChange({ ...value, time: e.target.value })} />
          </Field>
        </div>
        {(date || time) && (
          <button type="button" onClick={() => onChange({ ...value, date: "", time: "" })} className={`mt-1 inline-flex min-h-11 items-center text-sm ${LINK}`}>
            Remove the closing time
          </button>
        )}
      </fieldset>
      <ChoiceRows
        name="late"
        legend={<span className="text-base">If a family misses registration, can they still come?</span>}
        value={late}
        onChange={(v) => onChange({ ...value, late: v })}
        items={[
          { value: "yes", label: "Yes, through the front office", sub: "After it closes, the page tells them to bring a photo ID to the front office" },
          { value: "no", label: "No, registered families only", sub: "After it closes, the page tells them to contact the school" },
        ]}
      />
      <input type="hidden" name="walkIns" value={late} />
    </div>
  );
}

/** The Parent registration setup step: optional, and it saves itself. */
export function RegistrationStep({
  action,
  initial,
  zone,
  importHref,
  families,
  next,
}: {
  action: Save;
  initial: RegistrationValues;
  /** "Central Time" */
  zone: string;
  importHref: string;
  /** Already on the list (imported, or registered before it was unpublished). */
  families: { count: string; href: string } | null;
  next: { href: string; label: string };
}) {
  const auto = useAutosaveForm(true, "A change to parent registration");
  const [value, setValue] = useState(initial);
  const anchor = useRef<HTMLSpanElement>(null);
  const editedRef = useRef(auto.edited);
  useEffect(() => {
    editedRef.current = auto.edited;
  });
  // Every change goes through here, after the boxes have it: the pickers, the choices, and Remove the closing time.
  const seen = useRef(initial);
  useEffect(() => {
    if (seen.current === value) return;
    seen.current = value;
    const f = anchor.current?.closest("form");
    if (f) editedRef.current(f);
  }, [value]);
  return (
    <ActionForm action={action} resetOnSuccess={false} onSuccess={auto.saved} onError={auto.failed} quiet noToast messageInside enterNext className="flex flex-1 flex-col">
      <span ref={anchor} hidden />
      <div className="flex-1 pt-4 pb-6 lg:max-w-2xl">
        <RegistrationFields value={value} onChange={setValue} zone={zone} />
        <p className="mt-6 text-sm">
          Already have a list from a form?{" "}
          <Link href={importHref} className={`${LINK} inline-flex min-h-11 items-center`}>
            Import families
          </Link>
        </p>
        {families && (
          <p className="text-sm">
            {families.count} on the list.{" "}
            <Link href={families.href} className={`${LINK} inline-flex min-h-11 items-center`}>
              See them
            </Link>
          </p>
        )}
      </div>
      <AutoBar status={auto.status} retry={auto.retry} next={next} todo={half(value)} />
    </ActionForm>
  );
}

/** Registration settings on the live page: the same questions, saved with Save. */
export function SettingsDrawer({
  open,
  onClose,
  eventId,
  action,
  initial,
  zone,
  sub,
  isOpen,
  reopenNote,
}: {
  open: boolean;
  onClose: () => void;
  eventId: string;
  action: Save;
  initial: RegistrationValues;
  zone: string;
  /** "Open until Wed, Mar 10, 5:00 PM" */
  sub: string;
  isOpen: boolean;
  /** How to reopen it from here, when its closing time has passed. */
  reopenNote: string | null;
}) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [, start] = useTransition();
  // Opened again, or saved somewhere else: start from what's saved.
  const [from, setFrom] = useState({ open, key: JSON.stringify(initial) });
  const key = JSON.stringify(initial);
  if (from.open !== open || from.key !== key) {
    setFrom({ open, key });
    if (from.key !== key || (open && !from.open)) {
      setValue(initial);
      setError(null);
    }
  }
  const time = value.date !== initial.date || value.time !== initial.time;
  const late = value.late !== initial.late;
  const dirty = time || late;
  const says = [
    time ? half(value)?.toLowerCase() ?? (value.date ? `closes ${shortDate(value.date)}, ${clock(value.time)}` : "no closing time") : null,
    late ? (value.late === "yes" ? "families who miss it can come" : "registered families only") : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const save = async () => {
    if (!dirty || busy) return;
    const missing = half(value);
    if (missing) return setError(`${missing}, or remove the closing time`);
    const data = new FormData();
    data.set("date", value.date);
    data.set("time", value.time);
    data.set("walkIns", value.late);
    setBusy(true);
    setError(null);
    try {
      const r = await action({}, data);
      if (r.error) return setError(r.error);
      toast("Registration settings saved");
      onClose();
    } catch {
      setError("That didn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };
  const closeNow = async () => {
    const ok = await confirmDialog({
      title: "Close parent registration?",
      message: "Parents won't be able to register.",
      confirmLabel: "Close registration",
      cancelLabel: "Cancel",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    start(async () => {
      try {
        const r = await setParentRegistrationOpen(eventId, false);
        if (r.error) return setError(r.error);
        toast("Registration is closed");
        onClose();
      } catch {
        setError("That didn't go through. Check your connection and try again.");
      } finally {
        setBusy(false);
      }
    });
  };
  const problem = error && (
    <p role="alert" className="text-sm font-semibold text-danger">
      {error}
    </p>
  );
  return (
    <SetupDrawer
      open={open}
      guard={dirty}
      title="Registration settings"
      sub={sub}
      onClose={onClose}
      onEnter={save}
      foot={
        dirty ? (
          <DrawerFoot
            note={
              problem || (
                <p role="status" className="text-sm font-semibold text-warning">
                  <span aria-hidden>◆ </span>Unsaved: {says}
                </p>
              )
            }
          >
            <button type="button" onClick={onClose} className={OUTLINE}>
              Cancel
            </button>
            <button type="button" aria-disabled={busy} onClick={save} className={FILLED}>
              {busy ? "Saving…" : "Save"}
            </button>
          </DrawerFoot>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {reopenNote && (
          <p role="note" className="rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm">
            {reopenNote}
          </p>
        )}
        <RegistrationFields value={value} onChange={setValue} zone={zone} />
        {isOpen && (
          <button type="button" disabled={busy} onClick={closeNow} className={`${OUTLINE} w-full`}>
            Close registration now
          </button>
        )}
        {!dirty && problem}
      </div>
    </SetupDrawer>
  );
}
