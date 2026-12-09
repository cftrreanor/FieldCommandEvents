import { Badge, Card } from "@/components/ui";
import { LineIcon } from "@/components/line-icon";
import { InfoLine } from "@/app/dashboard/team/team-parts";
import type { ActionState } from "@/lib/action-state";
import { yourLeadLabel } from "@/lib/kind-words";
import { formatPhone } from "@/lib/phone";
import { formatTimeRange } from "@/lib/time";
import { ClampText } from "./clamp";
import { CancelItemButton, CancelShiftButton, SwitchShiftForm } from "./forms";

// My volunteering's cards, phone first (spec docs/design-specs/2026-12-09-volunteer-signup.md, screens 50-58): the same
// facts and actions as before, with 44 px buttons for Call, Text, Email, the calendar, and Cancel (L12).

export const OUTLINE =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";
export const FILLED =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover";
export const LINK = "inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground";
// A link inside a sentence: inline, so it never stretches its line; py-3 still gives it a 44 px tap area.
export const INLINE_LINK = "py-3 font-semibold text-brand underline underline-offset-4 dark:text-foreground";

export type ShiftCardRow = {
  timezone: string;
  station_name: string;
  station_location: string | null;
  instructions: string | null;
  shift_title: string;
  shift_description: string | null;
  starts_at: string;
  ends_at: string;
  lead_name: string | null;
  lead_phone: string | null;
  lead_email: string | null;
  checked_in_at: string | null;
  volunteer_name?: string;
  for_someone?: boolean;
};

/** The calendar buttons on a shift: Google (a new tab) and Apple / Outlook (a file). */
function CalendarButtons({ googleUrl, icsUrl, job }: { googleUrl: string; icsUrl: string; job: string }) {
  return (
    <div className="mt-1 grid grid-cols-2 gap-2">
      <a href={googleUrl} target="_blank" rel="noreferrer" aria-label={`Google Calendar, ${job}, opens in a new tab`} className={`${OUTLINE} px-2`}>
        Google
      </a>
      <a href={icsUrl} aria-label={`Apple or Outlook calendar, ${job}`} className={`${OUTLINE} px-2`}>
        Apple / Outlook
      </a>
    </div>
  );
}

export function ShiftCard({
  row: r,
  kind,
  googleUrl,
  icsUrl,
  dayWords,
  cancel,
  swap,
  switchTo,
  openSwitch,
}: {
  row: ShiftCardRow;
  /** The event's kind, for "Coordinator:" or "Your lead:". */
  kind?: string;
  googleUrl: string;
  icsUrl: string;
  /** "Sat, Feb 6", for the cancel question. */
  dayWords: string;
  cancel: () => Promise<ActionState>;
  swap?: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  /** Shifts they could switch to instead. */
  switchTo?: { id: string; label: string }[];
  openSwitch?: boolean;
}) {
  const tz = r.timezone;
  const whose = r.for_someone && r.volunteer_name ? r.volunteer_name.split(/\s+/)[0] : undefined;
  const about = [r.shift_description, r.instructions].filter(Boolean).join(" ");
  const contacts = [
    r.lead_phone ? { word: "Call", href: `tel:${r.lead_phone}`, icon: "phone" as const } : null,
    r.lead_phone ? { word: "Text", href: `sms:${r.lead_phone}`, icon: "phone" as const } : null,
    r.lead_email ? { word: "Email", href: `mailto:${r.lead_email}`, icon: "note" as const } : null,
  ].filter((c) => c !== null);
  return (
    <Card className="p-4 sm:p-6">
      {/* A shift for someone this person signed up with no email of their own (a parent's child). */}
      {r.for_someone && r.volunteer_name && (
        <p className="mb-1">
          <Badge tone="info">For {r.volunteer_name}</Badge>
        </p>
      )}
      <p className="text-lg leading-tight font-semibold tabular-nums">{formatTimeRange(r.starts_at, r.ends_at, tz)}</p>
      <p className="font-medium">
        {r.station_name} <span className="font-normal text-muted">· {r.shift_title}</span>
      </p>
      {r.station_location && (
        <p className="mt-1 text-sm">
          <span className="font-medium">Report to:</span> {r.station_location}
        </p>
      )}
      {about && <ClampText text={about} />}
      {r.lead_name && (
        <div className={`${about.length > 110 ? "mt-0" : "mt-3"} rounded-lg bg-background p-3 text-sm`}>
          <p>
            <span className="font-medium">{yourLeadLabel(kind)}</span> {r.lead_name}
            {r.lead_phone && (
              <>
                {" "}
                · <span className="tabular-nums">{formatPhone(r.lead_phone)}</span>
              </>
            )}
          </p>
          {contacts.length > 0 && (
            <div className={`mt-2 grid gap-2 ${contacts.length === 3 ? "grid-cols-3" : contacts.length === 2 ? "grid-cols-2" : "grid-cols-1"}`}>
              {contacts.map((c) => (
                <a key={c.word} href={c.href} aria-label={`${c.word} ${r.lead_name}`} className={`${OUTLINE} px-2`}>
                  <LineIcon name={c.icon} className="size-4" /> {c.word}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
      {/* Calendar buttons on every card, checked in or not. Someone they signed up with no email gets no invite of
          their own, so there's none to keep up to date, and no ⓘ. */}
      <div className="mt-3">
        {r.for_someone ? (
          <p className="text-sm text-muted">Add to calendar</p>
        ) : (
          <InfoLine name="About calendar copies" className="text-sm" line={<span className="text-muted">Add to calendar</span>}>
            <p>The invite in your confirmation email stays up to date automatically; copies added here don&apos;t.</p>
          </InfoLine>
        )}
        <CalendarButtons googleUrl={googleUrl} icsUrl={icsUrl} job={r.station_name} />
      </div>
      {r.checked_in_at ? (
        <p className="mt-3 -mb-3 flex min-h-11 items-center border-t border-border text-sm font-semibold">✓ Checked in</p>
      ) : (
        // Switch first, then the quieter Cancel, set apart at the other end. Opening Switch takes the whole row.
        <div className="mt-3 -mb-3 flex flex-wrap items-center justify-between gap-x-4 border-t border-border [&:has(details[open])>form]:hidden">
          {switchTo && swap && <SwitchShiftForm action={swap} options={switchTo} open={openSwitch} className="open:basis-full" />}
          <CancelShiftButton
            action={cancel}
            label={r.station_name}
            whose={whose}
            when={`${formatTimeRange(r.starts_at, r.ends_at, tz, { zone: false })} on ${dayWords}`}
          />
        </div>
      )}
    </Card>
  );
}

export type BringingRow = { signup_id: string; item_name: string; station_name: string; note: string | null; station_location: string | null; instructions: string | null };

/** "What you're bringing", before the shifts as today, with a 44 px Cancel. */
export function BringingList({ rows, cancel }: { rows: BringingRow[]; cancel: (signupId: string) => () => Promise<ActionState> }) {
  return (
    <div className="mt-2 rounded-lg border border-border bg-surface shadow-card">
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.signup_id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="font-medium">{r.item_name}</p>
              <p className="text-sm text-muted">{[r.station_name, r.note].filter(Boolean).join(" · ")}</p>
              {/* One block in one order, as the sign-up page and the email (12e, C10). */}
              {r.station_location && (
                <p className="mt-1 text-sm">
                  <span className="font-medium">Drop-off:</span> {r.station_location}
                </p>
              )}
              {r.instructions && <p className="mt-1 text-sm text-muted">{r.instructions}</p>}
            </div>
            <CancelItemButton action={cancel(r.signup_id)} label={r.item_name} />
          </li>
        ))}
      </ul>
    </div>
  );
}
