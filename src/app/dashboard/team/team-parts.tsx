"use client";

// My team's parts, phone first (owner decision 16, docs/design-reviews/2026-12-06-my-team-mockups, round 4): a section
// that folds, an event's team as a card that folds, one row shape for people and invitations, the ⓘ that opens in
// place, and the small pieces drawers share. The drawer itself is the shared SetupDrawer.

import { useId, useState, type ReactNode } from "react";
import { LineIcon } from "@/components/line-icon";
import { Chevron, DateTile } from "../my-events-ui";

export const LINK = "font-medium text-brand underline underline-offset-4 dark:text-foreground";
export const CALM_NOTE = "rounded-lg border border-brand/40 bg-brand-soft px-4 py-3 text-sm";
export const filledBtn =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover aria-disabled:cursor-not-allowed aria-disabled:bg-border aria-disabled:text-disabled";
export const outlineBtn = "inline-flex min-h-11 items-center justify-center rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";
/** Leave and Remove…: outlined, red words (round 2 panel), apart from Edit this event's team. */
export const dangerOutline =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-danger bg-surface px-4 text-sm font-semibold text-danger hover:bg-danger/5";
/** Remove, Leave, and Cancel invitation once confirmed: filled red. */
export const dangerFilled =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-danger px-4 text-sm font-semibold text-danger-foreground hover:brightness-90 aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const listAnd = (xs: string[]) => (xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")}, and ${xs.at(-1)}`);
export const first = (name: string) => name.split(/[\s@]/)[0] || name;
export const initials = (name: string) =>
  name.includes("@")
    ? name.slice(0, 1).toUpperCase()
    : name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]!.toUpperCase())
        .join("");

/** ◆, only where something waits on someone (L9). */
export const Diamond = () => (
  <span aria-hidden className="text-warning">
    ◆
  </span>
);

const ChevronDown = ({ open }: { open: boolean }) => (
  <svg aria-hidden viewBox="0 0 20 20" className={`size-5 ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M5 7.5l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// ---- The ⓘ that opens in place: a 44 × 44 button named "About …", the text right under its line ----

// `brandInDark`: stay brand-colored in dark mode, like the volunteer sign-up's other links.
export function InfoButton({
  name,
  open,
  controls,
  onClick,
  brandInDark = false,
}: {
  name: string;
  open: boolean;
  controls: string;
  onClick: () => void;
  brandInDark?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={name}
      aria-expanded={open}
      aria-controls={controls}
      onClick={onClick}
      className={`-my-3 -mr-2.5 ml-0.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full align-middle text-brand hover:bg-brand-soft ${brandInDark ? "" : "dark:text-foreground"}`}
    >
      {/* Filled while open, as drawn (built check: open and closed looked the same). */}
      <span
        className={`inline-flex size-7 items-center justify-center rounded-full ${open ? "bg-brand text-brand-foreground dark:bg-foreground dark:text-background" : ""}`}
      >
        <LineIcon name="info" className="size-5" />
      </span>
    </button>
  );
}

export function InfoPanel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div id={id} className="mt-2 rounded-lg border border-border bg-surface px-4 py-3 text-sm leading-6 [&_p+p]:mt-2">
      {children}
    </div>
  );
}

/** A line with an ⓘ at its end; what it opens sits right under the line. */
export function InfoLine({ name, line, children, className = "" }: { name: string; line: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={className}>
      <div className="flex min-h-6 items-center">
        <div className="min-w-0">{line}</div>
        <InfoButton name={name} open={open} controls={id} onClick={() => setOpen(!open)} />
      </div>
      {open && <InfoPanel id={id}>{children}</InfoPanel>}
    </div>
  );
}

/** Who sees these details: one line with a lock, the rest behind its ⓘ (L16). */
export function Privacy({ children }: { children: ReactNode }) {
  return (
    <InfoLine
      className="text-sm"
      name="About who sees these details"
      line={
        <p className="flex items-center gap-2 text-muted">
          <LineIcon name="lock" className="size-4" />
          Who sees these details
        </p>
      }
    >
      {children}
    </InfoLine>
  );
}

/** "What you can do": the rest of a must-act-on note, opened in place under its short version. */
export function More({ label = "What you can do", open, onToggle, children }: { label?: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="-mb-2 -ml-2 inline-flex min-h-11 items-center gap-1 rounded-md px-2 font-medium text-brand underline underline-offset-4 dark:text-foreground"
      >
        {label}
        <ChevronDown open={open} />
      </button>
      {open && (
        <div id={id} className="mt-1 border-t border-brand/30 pt-2 [&_p+p]:mt-2">
          {children}
        </div>
      )}
    </>
  );
}

/** A section with a count that folds (My events' look). `info`: an ⓘ after the heading, [its name, what it opens]. */
export function Fold({
  id,
  title,
  count,
  open: initial,
  canFold = true,
  folded,
  info,
  children,
}: {
  id: string;
  title: string;
  count?: ReactNode;
  open: boolean;
  canFold?: boolean;
  folded?: ReactNode;
  info?: [string, ReactNode];
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initial);
  const [about, setAbout] = useState(false);
  const aboutId = useId();
  const shown = open || !canFold;
  return (
    <section aria-labelledby={`${id}-h`} className="scroll-mt-6">
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border">
        <div className="flex min-w-0 items-center">
          <h2 id={`${id}-h`} tabIndex={-1} className="text-lg leading-tight font-semibold outline-none">
            {title}
            {count !== undefined && <span className="font-normal text-muted"> · {count}</span>}
          </h2>
          {info && <InfoButton name={info[0]} open={about} controls={aboutId} onClick={() => setAbout(!about)} />}
        </div>
        {canFold && (
          <button
            type="button"
            aria-expanded={shown}
            onClick={() => setOpen(!open)}
            className="-mr-2 flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-medium text-brand dark:text-foreground"
          >
            {shown ? "Hide" : "Show"}
            <span className="sr-only"> {title}</span>
            <ChevronDown open={shown} />
          </button>
        )}
      </div>
      {info && about && <InfoPanel id={aboutId}>{info[1]}</InfoPanel>}
      {!shown && folded && <div className="mt-2 text-sm">{folded}</div>}
      {shown && <div className="mt-2 space-y-3 sm:mt-3 sm:space-y-4">{children}</div>}
    </section>
  );
}

/** One event's team as a card that folds; the toggle is a named 44 × 44 chevron, so the name keeps its width. */
export function EventFold({ name, head, folded, open: initial, children }: { name: string; head: ReactNode; folded: ReactNode; open: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initial);
  return (
    <article className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
      <div className="flex items-start gap-1 p-4 pr-2">
        <div className="min-w-0 flex-1">{head}</div>
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${open ? "Hide" : "Show"} ${name} team`}
          onClick={() => setOpen(!open)}
          className="-mt-1 flex size-11 shrink-0 items-center justify-center rounded-md text-brand hover:bg-brand-soft dark:text-foreground"
        >
          <ChevronDown open={open} />
        </button>
      </div>
      {open ? children : <div className="-mt-2 px-4 pb-4 pl-[5.25rem] text-sm">{folded}</div>}
    </article>
  );
}

export function Pill({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-foreground ring-1 ring-brand/25">{children}</span>;
}

/** An event's date tile, name (with a pill for your role), and one line under it. */
export function EventHead({ name, date, past, meta, pill }: { name: string; date: string; past: boolean; meta: ReactNode; pill?: string }) {
  return (
    <div className="flex gap-3">
      <DateTile date={date} look={past ? "past" : "plain"} />
      <div className="min-w-0">
        <h3 className="font-semibold leading-6 [overflow-wrap:anywhere] [text-wrap:pretty]">
          {name}
          {pill && (
            <>
              {" "}
              <Pill>{pill}</Pill>
            </>
          )}
        </h3>
        <p className="text-sm text-muted">{meta}</p>
      </div>
    </div>
  );
}

function Avatar({ name, muted = false }: { name: string; muted?: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
        muted ? "border border-dashed border-field-border text-muted" : "bg-brand-soft text-foreground"
      }`}
    >
      {initials(name)}
    </span>
  );
}

/**
 * One person or invitation. The name is the button, stretched over the row, so the whole row opens their drawer.
 * Phone: avatar, name and role, then where things stand. From 1024 px: who, role, status, chevron, unless `stack`
 * (inside a drawer).
 */
export function Row({
  onOpen,
  name,
  pill,
  role,
  status,
  here = false,
  invite = false,
  stack = false,
}: {
  onOpen: () => void;
  name: string;
  pill?: string;
  role?: ReactNode;
  status?: ReactNode;
  here?: boolean;
  invite?: boolean;
  stack?: boolean;
}) {
  const wide = !stack;
  return (
    <li className={`relative ${here ? "bg-brand-soft shadow-[inset_4px_0_0_var(--brand)]" : ""}`}>
      <div className={`flex min-h-11 items-center gap-3 px-4 py-2 ${wide ? "lg:grid lg:grid-cols-[2.5rem_minmax(0,15rem)_minmax(0,1fr)_minmax(0,15rem)_1.25rem] lg:gap-4" : ""}`}>
        <Avatar name={name} muted={invite} />
        <div className={`min-w-0 flex-1 ${wide ? "lg:contents" : ""}`}>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold leading-6">
            <button type="button" onClick={onOpen} className="text-left [overflow-wrap:anywhere] after:absolute after:inset-0 hover:underline">
              {name}
            </button>
            {pill && <span className={wide ? "lg:hidden" : ""}>{<Pill>{pill}</Pill>}</span>}
          </p>
          <div className={`text-sm ${wide ? "lg:flex lg:flex-wrap lg:items-center lg:gap-x-2" : ""}`}>
            {pill && wide && (
              <span className="hidden lg:inline">
                <Pill>{pill}</Pill>
              </span>
            )}
            {role}
          </div>
          <div className="text-sm">{status}</div>
        </div>
        <span className="flex w-5 shrink-0">
          <Chevron />
        </span>
      </div>
    </li>
  );
}

export const List = ({ children }: { children: ReactNode }) => <ul className="divide-y divide-border">{children}</ul>;

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-border rounded-lg border border-border">
      {items.map(([k, v]) => (
        <div key={k} className="flex min-h-11 flex-col justify-center px-3 py-2 text-sm">
          <dt className="text-xs font-semibold tracking-wide text-muted uppercase">{k}</dt>
          <dd className="[overflow-wrap:anywhere]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Points({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm">
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}

/** A drawer's buttons: stacked, the main one on top (as drawn). */
export function Foot({ children }: { children: ReactNode }) {
  // Stacked, main button on top, at every width (round 4). With little room (a phone on its side with the keyboard up,
  // data-room="short"), side by side with the main button on the right, so the box being typed in keeps its label (L40).
  return (
    <div className="flex flex-col-reverse gap-2 [&>*]:w-full [:root[data-room=short]_&]:flex-row [:root[data-room=short]_&>*]:w-auto [:root[data-room=short]_&>*]:flex-1">
      {children}
    </div>
  );
}

/** Back inside a drawer, to the drawer it came from. */
export function BackTo({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm font-medium text-brand outline-none focus-visible:outline-2 focus-visible:outline-[var(--focus)] dark:text-foreground"
    >
      <span aria-hidden>←</span> {name}
    </button>
  );
}

export function Notify({ name, checked, onChange }: { name: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 shrink-0 accent-[var(--brand)]" />
      Let {name} know by email
    </label>
  );
}

export const RADIO = "flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-2 py-2 text-sm hover:bg-background";

/** A problem from the server, said in the drawer, announced. */
export function DrawerError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
      {error}
    </p>
  );
}
