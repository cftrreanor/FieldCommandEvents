"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { confirmDialog } from "@/components/confirm-dialog";
import { NumberInput } from "@/components/number-input";
import { flushPending, pendingCounts, setPending, settled, useLeaveGuard } from "@/components/pending-edits";
import { FILLED, LINK, OUTLINE, SetupBar, useOnline, type BarStatus } from "@/components/setup-parts";
import { Badge, Textarea } from "@/components/ui";
import { NEW_DATE } from "@/lib/report-to";
import { requestFor, savedEmailLine } from "@/lib/change-email";
import { newRequestId } from "@/lib/request-id";
import { saveJobOption, saveJobOptions, type OptionChanges, type OptionResult } from "@/app/dashboard/volunteer-options-actions";

// A volunteer job's More options (spec 2026-12-08, sections 3–7; screens 03–16, 51). A draft saves as you go, one field
// at a time (S1, E12: each save sends only its own field, and an older answer never overwrites a newer one); a live
// job saves with Save changes, offers to email the volunteers about a new place (P1), and says who an age rule leaves
// signed up (L43). A place saved before this page shows to volunteers only once it's saved here (P3).

type OptionsJob = { id: string; name: string; location: string; locationChecked: boolean; adultsOnly: boolean; minAdults: number | null };
type Shift = { people: number; minors: number; adultsOnly: boolean };
type Field = "location" | "adults_only" | "min_adults";

const PLACE_MAX = 200;
const PIN = "more-options";
const plural = (n: number | string, one: string, many = `${one}s`) => (String(n) === "1" ? one : many);
/** The object without one key. */
const without = <T extends object>(o: T, key: keyof T): T => {
  const copy = { ...o };
  delete copy[key];
  return copy;
};
const toNumber = (s: string) => (s.trim() === "" || Number(s) === 0 ? null : Number(s));

function FieldProblem({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-1.5 text-sm font-semibold text-danger">
      <span aria-hidden>▲</span>
      <span>{children}</span>
    </p>
  );
}

/** A plain notice: tinted, no border, so it never looks like a box to type in (panel, severity 2). */
function Notice({ id, children, className = "" }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <p id={id} className={`rounded-md bg-brand-soft px-3 py-2 text-sm ${className}`}>
      {children}
    </p>
  );
}

export function MoreOptions({
  eventId,
  job,
  shifts,
  live,
  emails,
  badge,
  spots,
  minors: serverMinors,
  shiftsOver: serverOver,
  jobHref,
  seeWhoHref,
}: {
  eventId: string;
  job: OptionsJob;
  shifts: Shift[];
  /** Published, or people have signed up: changes save with Save changes. */
  live: boolean;
  /** Published only: the addresses a "what changed" email reaches (job_email_reach, the send's own count). */
  emails: number;
  badge: { tone: "live" | "neutral"; text: string } | null;
  spots: { filled: number; total: number };
  /** Under-18s signed up for the job, and shifts with more of them than Adults needed leaves room for. */
  minors: number;
  shiftsOver: number;
  jobHref: string;
  seeWhoHref: string;
}) {
  const router = useRouter();
  const online = useOnline();
  const biggest = Math.max(0, ...shifts.map((s) => s.people));

  // What's on screen, and what's saved.
  const [place, setPlace] = useState(job.location);
  const [adultsOnly, setAdultsOnly] = useState(job.adultsOnly);
  const [adults, setAdults] = useState(job.minAdults ? String(job.minAdults) : "");
  const [saved, setSaved] = useState({ location: job.location, adultsOnly: job.adultsOnly, adults: job.minAdults ? String(job.minAdults) : "" });
  const [checked, setChecked] = useState(job.locationChecked);
  const [kept, setKept] = useState({ minors: serverMinors, over: serverOver });

  // Saving: how many are on their way, which failed (Try again), and what can't save until it's fixed.
  const [inflight, setInflight] = useState(0);
  const [failed, setFailed] = useState<Partial<Record<Field, () => void>>>({});
  const [problems, setProblems] = useState<Partial<Record<"location" | "min_adults", string>>>({});
  const [gone, setGone] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [notify, setNotify] = useState(true);
  const [said, setSaid] = useState("");
  // After a save that offered the email: what was actually queued, shown in the bar (built check, Content 1).
  const [emailLine, setEmailLine] = useState<string | null>(null);
  // Each field's newest save: an older answer that comes back late is ignored (E12).
  const seq = useRef<Record<Field, number>>({ location: 0, adults_only: 0, min_adults: 0 });
  // Changes made while offline wait here, the newest per field, and go once back online.
  const waiting = useRef<Partial<Record<Field, string | boolean | number | null>>>({});
  const [queued, setQueued] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [typing, setTyping] = useState(false);
  // One request id per exact save (E2): a retry of the same change sends its email once; another change gets its own.
  const request = useRef<{ key: string; id: string } | null>(null);
  const placeRef = useRef<HTMLTextAreaElement>(null);
  const adultsRef = useRef<HTMLInputElement>(null);

  // A copy's place holding "[new date]": on open, the box takes focus with the marker selected, so typing replaces it
  // (screen 16, built check), whether or not the link carried #new-date-location.
  useEffect(() => {
    const box = placeRef.current;
    const at = job.location.indexOf(NEW_DATE);
    if (!box || at < 0) return;
    box.focus({ preventScroll: true });
    box.setSelectionRange(at, at + NEW_DATE.length);
  }, [job.location]);

  const placeProblem = (text: string) => (text.length > PLACE_MAX ? `${text.length.toLocaleString("en-US")} characters. Keep it to 200 or fewer` : null);
  const adultsProblem = (text: string) => {
    const n = toNumber(text);
    if (n === null) return null;
    if (n > 50) return "Use 50 or fewer";
    if (biggest > 0 && n > biggest) return `${job.name}'s biggest shift has ${biggest} ${plural(biggest, "spot")}. Use ${biggest} or fewer`;
    return null;
  };

  const afterSave = (r: Extract<OptionResult, { ok: true }>) => {
    setKept({ minors: r.minors, over: r.shiftsOver });
    setJustSaved(true);
  };

  // Try again sends the same save once more (through a ref, as the save names itself).
  const again = useRef<((field: Field, value: string | boolean | number | null) => Promise<void>) | null>(null);
  /** Draft: one field, sent on its own. */
  const saveField = useCallback(
    async (field: Field, value: string | boolean | number | null) => {
      const n = ++seq.current[field];
      if (!navigator.onLine) {
        waiting.current[field] = value;
        setQueued(Object.keys(waiting.current).length);
        return;
      }
      setInflight((c) => c + 1);
      setJustSaved(false);
      setEmailLine(null);
      let r: OptionResult;
      try {
        r = await saveJobOption(eventId, job.id, field, value);
      } catch {
        r = { ok: false, error: "Couldn't save. Check your connection", offline: true };
      }
      setInflight((c) => c - 1);
      // A newer save of this field went after this one: its answer is the one that counts.
      if (n !== seq.current[field]) return;
      if (r.ok) {
        setFailed((f) => without(f, field));
        setSaved((s) =>
          field === "location"
            ? { ...s, location: String(value ?? "") }
            : field === "adults_only"
              ? { ...s, adultsOnly: Boolean(value) }
              : { ...s, adults: value === null ? "" : String(value) },
        );
        if (field === "location") setChecked(true);
        afterSave(r);
        setSaid("Saved");
        router.refresh();
        return;
      }
      if (r.gone) return setGone(true);
      if (r.field === "location" || r.field === "min_adults") {
        const f = r.field;
        return setProblems((p) => ({ ...p, [f]: r.error }));
      }
      setFailed((f) => ({ ...f, [field]: () => void again.current?.(field, value) }));
    },
    [eventId, job.id, router],
  );
  useEffect(() => {
    again.current = saveField;
  }, [saveField]);

  // Back online: the waiting changes go, in the order of the fields.
  useEffect(() => {
    const back = () => {
      const w = waiting.current;
      if (!Object.keys(w).length) return;
      waiting.current = {};
      setQueued(0);
      for (const f of Object.keys(w) as Field[]) void saveField(f, w[f] ?? null);
    };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [saveField]);

  // The place saves 900 ms after the last letter, and when the box is left.
  const flushPlace = useCallback(() => {
    if (live || timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    setTyping(false);
    const text = placeRef.current?.value ?? "";
    // Too long: say so once typing stops, not only when the box is left (built check); nothing saves until it's fixed.
    const pp = placeProblem(text);
    if (pp) return setProblems((p) => ({ ...p, location: pp }));
    void saveField("location", text.trim());
  }, [live, saveField]);

  const changes: OptionChanges = {};
  if (place.trim() !== saved.location.trim()) changes.location = place.trim();
  if (adultsOnly !== saved.adultsOnly) changes.adults_only = adultsOnly;
  if (toNumber(adults) !== toNumber(saved.adults)) changes.min_adults = toNumber(adults);
  const changed = Object.keys(changes).length;
  const placeNew = place.includes(NEW_DATE);
  const checkPlace = Boolean(saved.location.trim()) && !checked && !placeNew;
  const fixing = (problems.location ? "Where volunteers report" : null) ?? (problems.min_adults ? "Adults needed" : null);
  const failing = Object.values(failed)[0] as (() => void) | undefined;

  // What leaving would lose: a save on its way, one that failed or can't go yet, or (live) a change not saved.
  useEffect(() => {
    const entry =
      failing || fixing
        ? { kind: "failed" as const }
        : inflight || queued || typing
          ? { kind: "saving" as const, flush: flushPlace }
          : live && (changed || checkPlace)
            ? { kind: "unadded" as const }
            : null;
    setPending(PIN, entry);
  }, [failing, fixing, inflight, queued, typing, live, changed, checkPlace, flushPlace]);
  useEffect(() => () => setPending(PIN, null), []);
  useLeaveGuard(fixing ?? "Your change", { keep: "Keep editing", unsavedTitle: "Leave without saving?" });

  // The phone's Back: tries the save, then asks, like every other way out (section 4).
  const unsaved = Boolean(failing || fixing || inflight || queued || typing || (live && (changed || checkPlace)));
  const guarded = useRef(false);
  useEffect(() => {
    if (!unsaved || guarded.current) return;
    guarded.current = true;
    history.pushState({ ...(history.state ?? {}), moreOptionsGuard: true }, "");
  }, [unsaved]);
  useEffect(() => {
    const onPop = () => {
      if (!guarded.current || history.state?.moreOptionsGuard) return;
      guarded.current = false;
      void (async () => {
        flushPending();
        const ok = (await settled()) && !pendingCounts().unadded && !pendingCounts().failed;
        const go =
          ok ||
          (await confirmDialog({
            title: pendingCounts().unadded ? "Leave without saving?" : "Leave before it saves?",
            message: pendingCounts().unadded ? "Something you changed isn't saved yet." : "Your change isn't saved.",
            confirmLabel: "Leave anyway",
            cancelLabel: "Keep editing",
          }));
        if (go) {
          setPending(PIN, null);
          history.back();
        } else {
          guarded.current = true;
          history.pushState({ ...(history.state ?? {}), moreOptionsGuard: true }, "");
        }
      })();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  /** Live: Save changes sends what changed in one call, with the email when asked (P1). Twice is safe (E2). */
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const saveAll = async () => {
    if (busy.current) return;
    const pp = placeProblem(place);
    const ap = adultsOnly ? null : adultsProblem(adults);
    setProblems({ ...(pp ? { location: pp } : {}), ...(ap ? { min_adults: ap } : {}) });
    if (pp) return placeRef.current?.focus();
    if (ap) return adultsRef.current?.focus();
    const send: OptionChanges = { ...changes };
    // A place saved before this page: saving it here as it is shows it to volunteers (P3).
    if (checkPlace && send.location === undefined) send.location = saved.location;
    if (!Object.keys(send).length) return;
    busy.current = true;
    setSaving(true);
    const offered = emailCount > 0;
    const asked = offered && notify && changes.location !== undefined;
    const key = JSON.stringify([send, asked]);
    const retried = request.current?.key === key;
    request.current = requestFor(request.current, key, newRequestId);
    let r: OptionResult;
    try {
      r = await saveJobOptions(eventId, job.id, send, asked, request.current.id);
    } catch {
      r = { ok: false, error: "Couldn't save. Check your connection", offline: true };
    }
    busy.current = false;
    setSaving(false);
    if (r.ok) {
      request.current = null;
      setFailed({});
      setSaved({ location: place.trim(), adultsOnly, adults: toNumber(adults) === null ? "" : String(toNumber(adults)) });
      setPlace(place.trim());
      setChecked(true);
      afterSave(r);
      const line = savedEmailLine({ offered, asked, emailed: r.emailed, retried: retried && !r.changed.length });
      setEmailLine(line);
      setSaid(line ?? "Saved");
      router.refresh();
      return;
    }
    if (r.gone) return setGone(true);
    if (r.field === "location" || r.field === "min_adults") {
      const f = r.field;
      return setProblems({ [f]: r.error });
    }
    setFailed({ location: () => void saveAll() });
  };

  // Notes for an age rule (section 4): before saving, what it does to who's signed up; after, the line that stays.
  const newMin = toNumber(adults);
  const overIfSaved = newMin ? shifts.filter((s) => !s.adultsOnly && s.minors > Math.max(s.people - newMin, 0)).length : 0;
  const ageNote =
    live && adultsOnly && !saved.adultsOnly && kept.minors > 0
      ? "only"
      : live && !adultsOnly && changes.min_adults !== undefined && overIfSaved > 0
        ? "over"
        : (saved.adultsOnly && adultsOnly && kept.minors > 0) || (!saved.adultsOnly && !adultsOnly && changes.min_adults === undefined && kept.over > 0)
          ? "kept"
          : null;
  // Only a published event emails anyone (built check): a draft with imported people doesn't offer it.
  const emailCount = changes.location !== undefined && saved.location.trim() ? emails : 0;

  const status: BarStatus = gone
    ? { kind: "held", head: "This job was deleted", sub: "Back to all jobs", warn: true }
    : !online || queued
      ? { kind: "offline" }
      : saving || inflight
        ? { kind: "saving" }
        : failing
          ? { kind: "failed", retry: failing, message: "Couldn't save. Check your connection" }
          : fixing
            ? { kind: "unadded", line: `${fixing} not saved`, next: "Fix it to save" }
            : live && changed
              ? { kind: "unadded", line: `${changed} ${plural(changed, "change")} not saved`, next: "Volunteers see it once you save" }
              : live && checkPlace
                ? { kind: "unadded", line: "Place not checked", next: "Volunteers see it once you save" }
                : justSaved
                  ? { kind: "saved", line: emailLine ?? undefined }
                  : { kind: "ready", line: live ? "" : "Saves as you go" };
  const back = (filled: boolean) => (
    <Link href={gone ? jobHref.replace(/\?job=.*$/, "") : jobHref} className={`${filled ? FILLED : OUTLINE} shrink-0`}>
      {gone ? "Back to all jobs" : `Back to ${job.name}`}
    </Link>
  );
  const action =
    live && (changed || checkPlace) && !gone ? (
      <button type="button" onClick={() => void saveAll()} aria-disabled={saving || undefined} className={`${FILLED} shrink-0`}>
        {saving ? "Saving…" : "Save changes"}
      </button>
    ) : (
      back(!live && !failing && !fixing)
    );

  const placeDescribed = [problems.location && "place-problem", placeNew && "place-new-date", checkPlace && "place-check", "place-hint"].filter(Boolean).join(" ");
  const adultsDescribed = [problems.min_adults && "adults-problem", "adults-hint"].filter(Boolean).join(" ");
  return (
    <div className="flex min-h-[calc(100dvh-12rem)] flex-col" data-sp1>
      <Link href={jobHref} className={`${LINK} inline-flex min-h-11 items-center self-start text-sm font-semibold [overflow-wrap:anywhere]`}>
        <span aria-hidden>←&nbsp;</span>
        {job.name}
      </Link>
      {/* Right under the back link: its own 12 px of air is the gap (spacing standard). */}
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">More options</h1>
      {live ? (
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted tabular-nums">
          {badge && <Badge tone={badge.tone}>{badge.text}</Badge>}
          <span className="[overflow-wrap:anywhere]">
            {job.name} · {spots.filled} of {spots.total} spots filled
          </span>
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">{job.name} · all optional, now or later</p>
      )}
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      <div className="mt-2 mb-4 flex-1 sm:mt-3">
        <div className="space-y-4 rounded-lg border border-border bg-surface p-4 shadow-card sm:p-6">
          <div className="grid gap-1">
            <label htmlFor="place" className="text-sm font-semibold">
              Where volunteers report (optional)
            </label>
            {/* One paragraph that grows as it fills (no new lines; Enter moves on): long places and "[new date]" stay in view (S11). */}
            <Textarea
              ref={placeRef}
              id="place"
              rows={1}
              value={place}
              autoComplete="off"
              enterKeyHint="next"
              aria-invalid={problems.location ? true : undefined}
              aria-describedby={placeDescribed}
              onChange={(e) => {
                const text = e.target.value.replace(/[\r\n]+/g, " ");
                setPlace(text);
                setSaid("");
                if (problems.location && !placeProblem(text)) setProblems((p) => without(p, "location"));
                if (live) return;
                clearTimeout(timer.current);
                timer.current = setTimeout(flushPlace, 900);
                setTyping(true);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                adultsRef.current?.focus();
              }}
              onBlur={() => {
                const pp = placeProblem(place);
                if (pp) {
                  clearTimeout(timer.current);
                  timer.current = undefined;
                  setTyping(false);
                  setProblems((p) => ({ ...p, location: pp }));
                  return;
                }
                flushPlace();
              }}
              className={`min-h-11! resize-none [field-sizing:content] ${placeNew || checkPlace ? "border-warning" : ""}`}
            />
            {problems.location && <FieldProblem id="place-problem">{problems.location}</FieldProblem>}
            {placeNew && (
              <p id="place-new-date" data-new-date="location" className="flex gap-1.5 text-sm font-medium text-warning">
                <span aria-hidden>◆</span>
                <span>
                  Type the new date over <span className="whitespace-nowrap">&ldquo;{NEW_DATE}&rdquo;</span>
                </span>
              </p>
            )}
            {checkPlace && (
              <div id="place-check" className="flex gap-1.5 text-sm font-medium text-warning">
                <span aria-hidden>◆</span>
                <span>
                  Check this place. Volunteers see it only after you save it here
                  {!live && (
                    <>
                      {" · "}
                      <button
                        type="button"
                        onClick={() => void saveField("location", place.trim())}
                        className={`${LINK} -my-3 inline-flex min-h-11 items-center align-middle`}
                      >
                        Use this place
                      </button>
                    </>
                  )}
                </span>
              </div>
            )}
            <p id="place-hint" className="text-sm text-muted">
              Like Craft tent or Front office. On the sign-up page, in their email, and on My sign-ups
            </p>
            {emailCount > 0 && (
              <div className="grid gap-1">
                <label className="flex min-h-11 items-start gap-3 py-1 text-sm">
                  <input
                    type="checkbox"
                    checked={notify}
                    onChange={(e) => setNotify(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
                    aria-describedby="place-email-hint"
                  />
                  <span className="font-medium">
                    Email the {emailCount} {plural(emailCount, "volunteer")} about the new place
                  </span>
                </label>
                <p id="place-email-hint" className="pl-8 text-sm text-muted">
                  Unchecked, they see it on My sign-ups but aren&apos;t told
                </p>
              </div>
            )}
          </div>

          <div className="border-t border-border pt-4">
            <h2 className="text-base font-semibold">Age rules</h2>
            <label className="mt-2 flex min-h-11 items-start gap-3 py-1 text-sm">
              <input
                type="checkbox"
                checked={adultsOnly}
                onChange={(e) => {
                  setAdultsOnly(e.target.checked);
                  setSaid("");
                  if (e.target.checked) setProblems((p) => without(p, "min_adults"));
                  if (!live) void saveField("adults_only", e.target.checked);
                }}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
                aria-describedby={ageNote ? "age-note" : undefined}
              />
              <span>
                <span className="font-medium">Adults only (18+)</span>
                <span className="block text-muted">No one under 18 can sign up or be added as a walk-up</span>
              </span>
            </label>
            {/* Always on the page, so a note that appears is announced (built check). */}
            <div aria-live="polite">
            {ageNote === "only" && (
              <Notice id="age-note" className="mt-1">
                <span className="font-semibold">
                  {kept.minors} under 18 {kept.minors === 1 ? "is" : "are"} signed up for {job.name}.
                </span>{" "}
                They keep their spots unless you release them. New sign-ups must be 18 or older
              </Notice>
            )}
            {ageNote === "over" && (
              <Notice id="age-note" className="mt-1">
                <span className="font-semibold">
                  {overIfSaved} {plural(overIfSaved, "shift already has", "shifts already have")} more under-18s than this allows.
                </span>{" "}
                They keep their spots unless you release them
              </Notice>
            )}
            {ageNote === "kept" && (
              <Notice id="age-note" className="mt-1">
                <span className="font-semibold">{kept.minors} under 18 signed up before this rule</span> ·{" "}
                <Link href={seeWhoHref} className={`${LINK} font-semibold`}>
                  See who
                </Link>
              </Notice>
            )}
            </div>
            <div className="mt-4 grid gap-1">
              <label htmlFor="adults" className="text-sm font-semibold">
                Adults needed per shift (optional)
              </label>
              <span className="flex items-center gap-2">
                {/* Adults only keeps the number (muted, still focusable) and gives it back when unchecked (panel). */}
                <NumberInput
                  ref={adultsRef}
                  id="adults"
                  maxLength={2}
                  value={adults}
                  readOnly={adultsOnly}
                  aria-disabled={adultsOnly || undefined}
                  enterKeyHint="done"
                  aria-invalid={problems.min_adults ? true : undefined}
                  aria-describedby={adultsDescribed}
                  onChange={(e) => {
                    setAdults(e.target.value);
                    setSaid("");
                    if (problems.min_adults && !adultsProblem(e.target.value)) setProblems((p) => without(p, "min_adults"));
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    e.currentTarget.blur();
                  }}
                  onBlur={() => {
                    if (adultsOnly) return;
                    const ap = adultsProblem(adults);
                    if (ap) return setProblems((p) => ({ ...p, min_adults: ap }));
                    if (!live && toNumber(adults) !== toNumber(saved.adults)) void saveField("min_adults", toNumber(adults));
                  }}
                  className={`w-24! ${adultsOnly ? "bg-background text-muted" : ""}`}
                />
                <span className="text-sm text-muted">{plural(adults || "2", "adult")}</span>
              </span>
              {problems.min_adults && <FieldProblem id="adults-problem">{problems.min_adults}</FieldProblem>}
              <p id="adults-hint" className="text-sm text-muted">
                {adultsOnly ? "Not used while Adults only is checked" : "Spots kept for adults, like adults watching teens. Under-18s can take the rest"}
              </p>
            </div>
          </div>
        </div>
      </div>
      <SetupBar status={status} action={action} />
    </div>
  );
}
