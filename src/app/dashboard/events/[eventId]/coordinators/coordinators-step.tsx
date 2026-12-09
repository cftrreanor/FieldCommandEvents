"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LineIcon } from "@/components/line-icon";
import { DrawerFoot, SetupDrawer } from "@/components/setup-drawer";
import { FILLED, LINK, OFF, OUTLINE, SetupBar, useOnline, type BarStatus } from "@/components/setup-parts";
import { Field, Input } from "@/components/ui";
import { plural } from "@/lib/volunteer-setup";
import type { SetupJob, SetupLead } from "@/lib/volunteer-setup-data";
import { assignCoordinator, inviteCoordinatorFor, removeCoordinator } from "@/app/dashboard/volunteer-steps-actions";

// A volunteer event's Coordinators (step 4, optional; spec screens 16–19 and 39). Each job with "Add" or "Change"; the
// drawer starts with nobody picked, lists the team and "Someone new", says who we'll email, and can hand the same
// person other jobs ("Also coordinates"). It never blocks publishing.

export type TeamPerson = { id: string; name: string; line: string };

/** The ⓘ buttons: dark blue (light blue on the dark theme), with a 44 px target. */
const INFO = "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-brand dark:text-foreground";

/** "1 of 9 jobs has a Coordinator" with what a Coordinator is behind the ⓘ. */
function About({ jobs }: { jobs: SetupJob[] }) {
  const [open, setOpen] = useState(false);
  const done = jobs.filter((j) => j.leads.length).length;
  return (
    <div className="mt-1">
      <p className="flex flex-wrap items-center gap-x-1 text-sm text-muted tabular-nums">
        <span>
          {done} of {plural(jobs.length, "job")} {done === 1 ? "has" : "have"} a Coordinator
        </span>
        <button
          type="button"
          aria-expanded={open}
          aria-label="About Coordinators"
          onClick={() => setOpen(!open)}
          className={INFO}
        >
          <LineIcon name="info" className="size-6" />
        </button>
      </p>
      {open && (
        <p className="rounded-md border border-border bg-background p-3 text-sm">
          A Coordinator is another volunteer who runs one job. They see who&apos;s signed up for it, and volunteers&apos; phone numbers on event day.
        </p>
      )}
    </div>
  );
}

export function CoordinatorsStep({
  eventId,
  jobs,
  team,
  teamFull,
  packageName,
  off,
  next,
  openJob,
  viewerId,
  maxTeam,
}: {
  eventId: string;
  jobs: SetupJob[];
  team: TeamPerson[];
  teamFull: boolean;
  packageName: string | null;
  /** The package doesn't include Coordinators: a calm note, never a dead end. */
  off: boolean;
  next: { href: string; label: string } | null;
  /** Opened from a job's "Coordinator: none yet · Add" (?job=). */
  openJob: string | null;
  viewerId: string;
  maxTeam: number | null;
}) {
  const router = useRouter();
  const online = useOnline();
  const [drawer, setDrawer] = useState<string | null>(openJob && jobs.some((j) => j.id === openJob) ? openJob : null);
  const [saved, setSaved] = useState<string | null>(null);
  const status: BarStatus = !online ? { kind: "offline" } : { kind: "saved" };
  const job = jobs.find((j) => j.id === drawer) ?? null;
  return (
    <div className="flex min-h-[calc(100dvh-12rem)] flex-col" data-sp1>
      <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Coordinators</h1>
      {off ? (
        <div className="mt-3 mb-4 rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm">
          <p className="font-semibold">Your {packageName ? `${packageName} ` : ""}package doesn&apos;t include Coordinators</p>
          <p>You can still set up and publish this event without them.</p>
        </div>
      ) : jobs.length === 0 ? (
        <div className="mt-3 mb-4 rounded-lg border border-border bg-surface p-4 text-sm shadow-card">
          <p className="font-semibold">No jobs yet</p>
          <p className="text-muted">Add a job first. Then you can hand it to a Coordinator here</p>
          <Link href={`/dashboard/events/${eventId}/volunteering`} className={`${LINK} inline-flex min-h-11 items-center`}>
            Open Jobs and shifts
          </Link>
        </div>
      ) : (
        <div className="mb-4">
          <About jobs={jobs} />
          {saved && (
            <p role="status" className="mt-2 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm">
              <span aria-hidden className="text-success">
                ✓{" "}
              </span>
              {saved}
            </p>
          )}
          <ul className="mt-2 divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface sm:mt-3">
            {jobs.map((j) => (
              <li key={j.id} className={`flex min-h-11 items-center gap-3 px-4 py-2 ${j.id === drawer ? "bg-brand-soft ring-2 ring-brand ring-inset" : ""}`}>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold [overflow-wrap:anywhere]">{j.name}</span>
                  <span className="block text-sm text-muted [overflow-wrap:anywhere]">{j.leads.length ? leadWords(j.leads) : "No Coordinator yet"}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDrawer(j.id)}
                  aria-label={`${j.leads.length ? "Change the Coordinator" : "Add a Coordinator"} for ${j.name}`}
                  className={`${OUTLINE} shrink-0`}
                >
                  {j.leads.length ? "Change" : "Add"}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <SetupBar status={status} next={next ?? undefined} />
      {job && (
        <CoordinatorDrawer
          key={job.id}
          eventId={eventId}
          job={job}
          jobs={jobs}
          team={team}
          teamFull={teamFull}
          viewerId={viewerId}
          maxTeam={maxTeam}
          packageName={packageName}
          onClose={() => setDrawer(null)}
          onSaved={(words) => {
            setSaved(words);
            setDrawer(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

const leadWords = (leads: SetupLead[]) =>
  leads.map((l) => `${l.name}${l.state === "invited" ? " · invited" : l.state === "held" ? " · not emailed yet" : ""}`).join(", ");

function CoordinatorDrawer({
  eventId,
  job,
  jobs,
  team,
  teamFull,
  viewerId,
  maxTeam,
  packageName,
  onClose,
  onSaved,
}: {
  eventId: string;
  job: SetupJob;
  jobs: SetupJob[];
  team: TeamPerson[];
  teamFull: boolean;
  viewerId: string;
  maxTeam: number | null;
  packageName: string | null;
  onClose: () => void;
  onSaved: (words: string) => void;
}) {
  // Nobody is picked to start (finding 17).
  const [pick, setPick] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [also, setAlso] = useState<string[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // A problem with one answer goes under that field, with focus moved there.
  const [nameProblem, setNameProblem] = useState<string | null>(null);
  const [emailProblem, setEmailProblem] = useState<string | null>(null);
  const [about, setAbout] = useState(false);
  const [fullInfo, setFullInfo] = useState(false);
  const others = jobs.filter((j) => j.id !== job.id && j.leads.length === 0);
  const shownOthers = more ? others : others.slice(0, 3);
  const person = team.find((t) => t.id === pick);
  const who = pick === "new" ? name.trim() || "them" : person ? (person.id === viewerId ? null : person.name) : null;
  const save = async () => {
    if (busy) return;
    if (!pick) return setProblem("Pick someone to save");
    setProblem(null);
    if (pick === "new") {
      const bad = !name.trim() ? "name" : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) ? "email" : null;
      if (bad === "name") return fieldProblem("name", "Add their name");
      if (bad === "email") return fieldProblem("email", "Add an email address like name@example.com");
    }
    const ids = [job.id, ...also];
    setBusy(true);
    let r: { ok: boolean; error?: string };
    try {
      r = pick === "new" ? await inviteCoordinatorFor(eventId, ids, name, email) : await assignCoordinator(eventId, ids, pick);
    } catch {
      r = { ok: false, error: "Couldn't save. Your changes are still here." };
    }
    setBusy(false);
    if (!r.ok) {
      const message = r.error ?? "Couldn't save. Your changes are still here.";
      if (pick === "new" && /their name/i.test(message)) return fieldProblem("name", message);
      if (pick === "new" && /email address like|your own email|already have an invitation/i.test(message)) return fieldProblem("email", message);
      return setProblem(message);
    }
    const nameSaved = pick === "new" ? name.trim() : (person?.name ?? "");
    onSaved(`${nameSaved} coordinates ${ids.length === 1 ? job.name : plural(ids.length, "job")}${who ? `. We emailed ${who.split(" ")[0]}` : ""}`);
  };
  function fieldProblem(field: "name" | "email", message: string) {
    if (field === "name") setNameProblem(message);
    else setEmailProblem(message);
    requestAnimationFrame(() => document.getElementById(field === "name" ? "coord-name" : "coord-email")?.focus());
  }
  const people = [...team, ...(teamFull ? [] : [{ id: "new", name: "Someone new", line: "Invite them by email" }])];
  return (
    <SetupDrawer
      open
      title={`Coordinator for ${job.name}`}
      onClose={onClose}
      // Send on the keyboard (Their email) saves, as Save Coordinator does (keyboard spec, rule 4e).
      onEnter={save}
      enterHint="send"
      foot={
        <DrawerFoot
          note={
            problem ? (
              <p role="alert" className="text-sm font-semibold text-danger">
                {problem}
              </p>
            ) : pick ? (
              who ? (
                <p className="text-sm font-semibold">We&apos;ll email {who} now</p>
              ) : (
                <p className="text-sm text-muted">You coordinate it yourself</p>
              )
            ) : (
              <p className="text-sm text-muted">Pick someone to save</p>
            )
          }
        >
          <button type="button" onClick={onClose} className={OUTLINE}>
            Cancel
          </button>
          <button type="button" onClick={() => void save()} aria-disabled={!pick || busy || undefined} className={pick ? FILLED : OFF}>
            {busy ? "Saving…" : "Save Coordinator"}
          </button>
        </DrawerFoot>
      }
    >
      <p className="text-sm">Volunteers see your Coordinator&apos;s name and phone number.</p>
      {job.leads.length === 0 ? (
        <p className="mt-3 rounded-lg border border-border px-3 py-2 text-sm">
          <span className="font-semibold">Now:</span> No Coordinator yet
        </p>
      ) : (
        <div className="mt-3 rounded-lg border border-border px-3 py-2 text-sm">
          <p className="font-semibold">Now</p>
          <ul>
            {job.leads.map((l) => (
              <li key={l.userId ?? l.invitationId} className="flex flex-wrap items-center justify-between gap-x-3">
                <span className="[overflow-wrap:anywhere]">{leadWords([l])}</span>
                <button
                  type="button"
                  onClick={async () => {
                    setBusy(true);
                    const r = await removeCoordinator(eventId, job.id, { userId: l.userId, invitationId: l.invitationId }).catch(() => null);
                    setBusy(false);
                    if (!r?.ok) return setProblem(r?.error ?? "Couldn't save. Your changes are still here.");
                    onSaved(`${l.name} no longer coordinates ${job.name}`);
                  }}
                  className="inline-flex min-h-11 items-center font-semibold text-danger"
                >
                  Remove<span className="sr-only"> {l.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <fieldset className="mt-3">
        <legend className="text-sm font-semibold">Who coordinates {job.name}?</legend>
        <div className="mt-2 space-y-2">
          {people.map((t) => (
            <label
              key={t.id}
              className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${pick === t.id ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-field-border"}`}
            >
              <input
                type="radio"
                name="who"
                checked={pick === t.id}
                onChange={() => {
                  setPick(t.id);
                  setProblem(null);
                }} className="size-5 shrink-0 accent-[var(--color-brand)]" />
              <span className="text-sm">
                <span className="block font-semibold">{t.id === viewerId ? `${t.name} (you)` : t.name}</span>
                <span className="block text-muted">{t.line}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {teamFull && (
        <div className="mt-3 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-sm">
          <p className="flex items-start gap-1">
            <span className="min-w-0 flex-1 pt-2.5">
              <span className="font-semibold">
                <span aria-hidden className="text-warning">
                  ◆{" "}
                </span>
                Your team is full
              </span>
              , so you can&apos;t invite someone new
            </span>
            <button type="button" aria-expanded={fullInfo} aria-label="About licenses" onClick={() => setFullInfo(!fullInfo)} className={INFO}>
              <LineIcon name="info" className="size-6" />
            </button>
          </p>
          {fullInfo && (
            <p className="mt-1">
              Your {packageName ? `${packageName} ` : ""}package includes {maxTeam ?? "a set number of"} {maxTeam === 1 ? "license" : "licenses"}, and an invitation uses one as soon as it&apos;s sent. Remove someone or cancel an invitation on My team to free a license.
            </p>
          )}
          <Link href="/dashboard/team" className={`${LINK} inline-flex min-h-11 items-center`}>
            Open My team
          </Link>
        </div>
      )}
      {pick === "new" && (
        <div className="mt-4 grid gap-3">
          <Field label="Their name" error={nameProblem ?? undefined} errorId="coord-name-error">
            <Input
              id="coord-name"
              aria-required
              value={name}
              maxLength={80}
              aria-invalid={nameProblem ? true : undefined}
              aria-describedby={nameProblem ? "coord-name-error" : undefined}
              onChange={(e) => (setName(e.target.value), setNameProblem(null))}
              enterKeyHint="next"
              autoComplete="off"
            />
          </Field>
          <Field label="Their email" error={emailProblem ?? undefined} errorId="coord-email-error">
            <Input
              id="coord-email"
              type="email"
              inputMode="email"
              value={email}
              aria-invalid={emailProblem ? true : undefined}
              aria-describedby={emailProblem ? "coord-email-error" : undefined}
              onChange={(e) => (setEmail(e.target.value), setEmailProblem(null))}
              enterKeyHint="send"
              autoComplete="off"
            />
          </Field>
        </div>
      )}
      {pick && others.length > 0 && (
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold">Also coordinates</legend>
          <div className="mt-2 space-y-2">
            {shownOthers.map((o) => (
              <label key={o.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-field-border px-3 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={also.includes(o.id)}
                  onChange={(e) => setAlso(e.target.checked ? [...also, o.id] : also.filter((id) => id !== o.id))}
                  className="size-5 shrink-0 accent-[var(--color-brand)]"
                />
                <span className="[overflow-wrap:anywhere]">{o.name}</span>
              </label>
            ))}
            {!more && others.length > shownOthers.length && (
              <button type="button" onClick={() => setMore(true)} className={`${LINK} inline-flex min-h-11 items-center text-sm`}>
                Show {plural(others.length - shownOthers.length, "more job")}
              </button>
            )}
          </div>
        </fieldset>
      )}
      <div className="mt-4">
        <p className="flex flex-wrap items-center gap-x-1 text-sm text-muted">
          <span>The Coordinator sees who signs up for this job</span>
          <button type="button" aria-expanded={about} aria-label="About Coordinators" onClick={() => setAbout(!about)} className={INFO}>
            <LineIcon name="info" className="size-6" />
          </button>
        </p>
        {about && (
          <div className="rounded-md border border-border bg-background p-3 text-sm">
            <p>They see who&apos;s signed up for {job.name}, and volunteers&apos; phone numbers on event day.</p>
            <p>One tap on the email accepts the invitation. They also show in Event settings, Team.</p>
          </div>
        )}
      </div>
    </SetupDrawer>
  );
}
