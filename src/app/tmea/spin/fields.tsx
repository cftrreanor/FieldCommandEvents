"use client";

// The wheel's questions, the same on a visitor's phone (game.tsx) and on the booth laptop (../booth/laptop.tsx).
import { ChoiceRows, LINK } from "@/components/setup-parts";
import { Field, Input, Select } from "@/components/ui";
import { WhyWeAsk } from "@/components/why-we-ask";
import { BOOTH_LEVELS, BOOTH_PARTS, BOOTH_POLL, BOOTH_ROLES, boothRoleLabel, type BoothErrors, type BoothForm, type BoothRole } from "@/lib/booth";
import { h2 } from "./parts";

export type Details = Omit<BoothForm, "role">;
export type Quiz = { level: string; part: string; poll: string };
export const EMPTY: Details = { other: "", name: "", email: "", school: "", poll: "", news: false };
type Change = (patch: Partial<Details>) => void;

export function RoleChoices({ pick }: { pick: (r: BoothRole) => void }) {
  return (
    <fieldset className="mt-6">
      <legend className="text-sm font-semibold">I&apos;m a</legend>
      <div className="mt-2 space-y-2">
        {/* Buttons, not radio buttons: a choice opens the next part, so arrow keys mustn't pick one on the way. */}
        {BOOTH_ROLES.map((r) => (
          <button
            key={r.value}
            type="button"
            onClick={() => pick(r.value)}
            className="flex min-h-12 w-full items-center gap-3 rounded-lg border border-field-border px-3 py-2 text-left text-sm font-semibold hover:border-brand hover:bg-brand-soft"
          >
            <span aria-hidden className="size-5 shrink-0 rounded-full border-[1.5px] border-field-border bg-surface" />
            {r.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function RolePicked({ role, pick }: { role: BoothRole; pick: (r: null) => void }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-brand bg-brand-soft px-3 text-sm ring-1 ring-brand">
      <span className="font-semibold">{boothRoleLabel(role)}</span>
      <button type="button" onClick={() => pick(null)} className={`${LINK} min-h-11 text-sm`}>
        Change<span className="sr-only"> what you do</span>
      </button>
    </div>
  );
}

function PollSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="What would make contest day better?">
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose one</option>
        {BOOTH_POLL.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export function OtherField({ f, errors, change }: { f: Details; errors: BoothErrors; change: Change }) {
  return (
    <Field label="What do you do?" error={errors.other} errorId="booth-other-error">
      <Input id="booth-other" value={f.other} maxLength={80} aria-invalid={errors.other ? true : undefined} aria-describedby={errors.other ? "booth-other-error" : undefined} onChange={(e) => change({ other: e.target.value })} />
    </Field>
  );
}

/** `shared`: on the booth laptop, where the browser mustn't offer the last visitor's details. */
export function AdultFields({ f, errors, change, drawing, shared = false }: { f: Details; errors: BoothErrors; change: Change; drawing: boolean; shared?: boolean }) {
  return (
    <>
      <Field label="Name" error={errors.name} errorId="booth-name-error">
        <Input id="booth-name" autoComplete={shared ? "off" : "name"} value={f.name} maxLength={200} aria-invalid={errors.name ? true : undefined} aria-describedby={errors.name ? "booth-name-error" : undefined} onChange={(e) => change({ name: e.target.value })} />
      </Field>
      <Field label="Email" error={errors.email} errorId="booth-email-error">
        <Input id="booth-email" type="email" inputMode="email" autoComplete={shared ? "off" : "email"} value={f.email} maxLength={254} aria-invalid={errors.email ? true : undefined} aria-describedby={errors.email ? "booth-email-error" : undefined} onChange={(e) => change({ email: e.target.value })} />
      </Field>
      <Field label="School or program" error={errors.school} errorId="booth-school-error">
        <Input id="booth-school" autoComplete={shared ? "off" : "organization"} value={f.school} maxLength={200} aria-invalid={errors.school ? true : undefined} aria-describedby={errors.school ? "booth-school-error" : undefined} onChange={(e) => change({ school: e.target.value })} />
      </Field>
      {!shared && (
        <WhyWeAsk>
          <p>Your email is where your prize page goes. We only send news if you check the box below. Your poll answer is kept with your details.</p>
          {drawing && <p>If we draw your name, our booth screen shows your first name and last initial.</p>}
        </WhyWeAsk>
      )}
      <section className="space-y-2">
        <h2 className={h2}>Quick poll, optional</h2>
        <PollSelect value={f.poll} onChange={(poll) => change({ poll })} />
      </section>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-field-border px-3 py-2 text-sm">
        <input type="checkbox" className="size-5 shrink-0" checked={f.news} onChange={(e) => change({ news: e.target.checked })} />
        <span>Send me Field Command news and tips{drawing && " (+1 bonus entry)"}</span>
      </label>
    </>
  );
}

/** `wide`: the last question as a list to open, so it all fits on the laptop. */
export function StudentQuiz({ quiz, setQuiz, wide = false }: { quiz: Quiz; setQuiz: (q: Quiz) => void; wide?: boolean }) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className={h2}>Quick poll, totally anonymous</h2>
        <p className="mt-1 text-sm">Answer any, or skip straight to the wheel.</p>
      </div>
      <fieldset>
        <legend className="text-sm font-semibold">School level</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {BOOTH_LEVELS.map((v) => {
            const on = quiz.level === v.value;
            return (
              <button
                key={v.value}
                type="button"
                aria-pressed={on}
                onClick={() => setQuiz({ ...quiz, level: on ? "" : v.value })}
                className={`min-h-12 rounded-lg border px-1 text-sm font-semibold ${on ? "border-foreground bg-foreground text-background" : "border-field-border bg-surface hover:border-brand"}`}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <Field label="Instrument or voice part">
        <Select value={quiz.part} onChange={(e) => setQuiz({ ...quiz, part: e.target.value })}>
          <option value="">Choose one</option>
          {BOOTH_PARTS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
      {wide ? (
        <PollSelect value={quiz.poll} onChange={(poll) => setQuiz({ ...quiz, poll })} />
      ) : (
        <ChoiceRows name="booth-poll" legend="What would make contest day better?" items={[...BOOTH_POLL]} value={(quiz.poll || null) as (typeof BOOTH_POLL)[number]["value"] | null} onChange={(poll) => setQuiz({ ...quiz, poll })} />
      )}
      <p className="text-sm font-semibold">No name, email, or school</p>
    </section>
  );
}
