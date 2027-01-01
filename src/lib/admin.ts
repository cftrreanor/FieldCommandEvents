import "server-only";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";
import { formatDate, utcToZonedDate } from "@/lib/time";
import { dollars, packageLabel, rateLabel } from "@/lib/plan";
import { passLabel, passWords } from "@/lib/pricing";
import { invitePackageLabel, inviteStatusLabel } from "@/lib/invitation-plan";
import { systemEmail } from "@/lib/system-emails";

/**
 * For every admin page and action: a FieldCommand admin (platform_admins), or
 * "not found". Pages load with the server's key after this check.
 */
export async function requirePlatformAdmin() {
  const user = await requireUser();
  const { data, error } = await (await createClient()).rpc("is_platform_admin");
  if (error) missing();
  if (!data) notFound();
  return user;
}

/** The plans, in the words the dashboard uses. Pilot and Trial have a last free day. */
export const PLANS = [
  { value: "comped", label: "Pilot (free)", free: true },
  { value: "trialing", label: "Trial", free: true },
  { value: "active", label: "Paid", free: false },
  { value: "past_due", label: "Paid · payment late", free: false },
  { value: "canceled", label: "Canceled", free: false },
  { value: "none", label: "No plan", free: false },
] as const;
export type PlanStatus = (typeof PLANS)[number]["value"];

/** The plan's label; an account from a sign-up offer on its free period says the offer, "TMEA 2027 (free)" (UI U5). */
export const planLabel = (status: string, offer?: string | null) =>
  status === "comped" && offer ? `${offer} (free)` : (PLANS.find((p) => p.value === status)?.label ?? status);
export const isFreePlan = (status: string) => PLANS.some((p) => p.value === status && p.free);

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);

/** Where a pilot or trial stands: "Free through Jan 1, 2027", "Ends in 12 days", "Ended Jan 1, 2027". */
export function freeStatus(org: { subscription_status: string; free_until: string | null; default_timezone: string }) {
  if (!isFreePlan(org.subscription_status) || !org.free_until) return null;
  const today = utcToZonedDate(new Date().toISOString(), org.default_timezone);
  const left = daysBetween(today, org.free_until);
  const day = formatDate(org.free_until, { weekday: undefined });
  if (left < 0) return { ended: true, soon: false, left, day, text: `Free period ended ${day}` };
  if (left <= 30)
    return { ended: false, soon: true, left, day, text: left === 0 ? "Free period ends today" : `Free period ends in ${left} day${left === 1 ? "" : "s"}` };
  return { ended: false, soon: false, left, day, text: `Free through ${day}` };
}

/** freeStatus with the day in full ("December 24, 2026"), for words a host reads (UI U14, TMEA built check). */
export function freeStatusLong(org: { subscription_status: string; free_until: string | null; default_timezone: string }) {
  const f = freeStatus(org);
  return f && org.free_until ? { ...f, day: formatDate(org.free_until, { weekday: undefined, month: "long" }) } : f;
}

export type AdminLogRow = {
  id: string;
  action: string;
  details: {
    // plan_changed: status and free_until; package_changed: package and rate.
    // package_details_changed: name and prices; pass_price_changed: cents.
    // package_created: the code of the package it was copied from.
    from?: { status?: string; free_until?: string | null; package?: string; rate?: string; name?: string } | number | string;
    to?: { status?: string; free_until?: string | null; package?: string; rate?: string; name?: string } | number;
    package?: string;
    event_type?: string;
    price_cents?: number;
    source?: string;
    plan_status?: string | null;
    free_until?: string | null;
    note?: string | null;
    email?: string;
    unpublished?: number;
    key?: string;
    /** package_edited, package_details_changed, pass_price_changed, package_created/retired/restored: the package or pass. */
    code?: string;
    /** payment_canceled: what was canceled, what went back (tax included), its last day, and why. */
    what?: string;
    refund_cents?: number;
    ends_on?: string | null;
    reason?: string | null;
    /** package_created, package_retired, package_restored: the package's name at the time. */
    name?: string;
    /** signup_change_emails_gave_up: how many emails ran out of tries, and the event (its name is `name`). */
    count?: number;
    event_id?: string;
    /** event_canceled: its first day, and whether people were emailed. */
    starts_on?: string;
    emailed?: boolean;
    /** campaign_changed: each changed field, from and to. */
    changes?: Record<string, { from: unknown; to: unknown }>;
    /** campaign_pdf_uploaded: the file's name. */
    file?: string;
    /** campaign_offer_given for an existing account. */
    existing_account?: boolean;
    /** card_payments_off: monthly payment was switched off with it. */
    monthly_too?: boolean;
    /** campaign_payment_setup: asks at first sign-in now. */
    on?: boolean;
  };
  created_at: string;
  admin: { full_name: string; email: string } | null;
  organization: { name: string } | null;
};

export const ADMIN_LOG_COLUMNS =
  "id, action, details, created_at, admin:profiles!admin_log_admin_id_fkey(full_name, email), organization:organizations!admin_log_organization_id_fkey(name)";

const planWithEnd = (p?: { status?: string; free_until?: string | null }) =>
  p ? `${planLabel(p.status ?? "?")}${p.free_until ? ` through ${formatDate(p.free_until, { weekday: undefined })}` : ""}` : "?";

/** ": Schedule Command, free pilot through Feb 1, 2027", or "" when nothing was chosen. */
function invitationChoices(r: AdminLogRow, names?: Record<string, string>) {
  const { package: pkg, plan_status: status, free_until: until } = r.details;
  const parts = [
    pkg ? invitePackageLabel(pkg, names) : null,
    status ? `${inviteStatusLabel(status).toLowerCase()}${until ? ` through ${formatDate(until, { weekday: undefined })}` : ""}` : null,
  ].filter(Boolean);
  return parts.length ? `: ${parts.join(", ")}` : "";
}

/** "Pilot (free) through Jan 1, 2027 → Paid" */
export function describeAdminLog(r: AdminLogRow, names?: Record<string, string>) {
  const fromObj = typeof r.details.from === "object" ? r.details.from : undefined;
  const toObj = typeof r.details.to === "object" ? r.details.to : undefined;
  if (r.action === "plan_changed") return `Plan: ${planWithEnd(fromObj)} → ${planWithEnd(toObj)}`;
  if (r.action === "invite_host") return `Invited ${r.details.email ?? "someone"} to host${invitationChoices(r, names)}`;
  if (r.action === "invitation_plan_changed") return `Changed ${r.details.email ?? "someone"}'s host invitation${invitationChoices(r, names) || ": nothing chosen"}`;
  if (r.action === "signup_change_emails_gave_up") {
    const n = r.details.count ?? 0;
    return `Couldn't email ${n === 1 ? "1 person" : `${n} people`} about canceled sign-ups for ${r.details.name ?? "an event"} (3 tries each)`;
  }
  if (r.action === "event_canceled")
    return `Canceled ${r.details.name ?? "an event"}${r.details.starts_on ? ` (${formatDate(r.details.starts_on, { weekday: undefined })})` : ""}${r.details.emailed ? " and emailed people" : ", without emailing people"}`;
  if (r.action === "event_cancel_emails_gave_up") {
    const n = r.details.count ?? 0;
    return `Couldn't send ${n === 1 ? "1 email" : `${n} emails`} about ${r.details.name ?? "an event"} being canceled (3 tries each)`;
  }
  if (r.action === "account_closed") return "Closed the account (deleted 90 days later)";
  if (r.action === "account_reopened") return "Reopened the account";
  if (r.action === "teacher_upgraded")
    return `Upgraded from a free teacher account to a full account${r.details.package ? ` on ${packageLabel(r.details.package, names)}` : ""}`;
  if (r.action === "package_changed") {
    const words = (p?: { package?: string; rate?: string }) => (p ? `${packageLabel(p.package ?? "?", names)}, ${rateLabel(p.rate ?? "?").toLowerCase()}` : "?");
    return `Package: ${words(fromObj)} → ${words(toObj)}${r.details.source === "payment" ? " (by payment)" : r.details.source === "host" ? " (by the Account Host)" : ""}`;
  }
  if (r.action === "package_asked") return `Asked for ${packageLabel(r.details.package ?? "?", names)}`;
  if (r.action === "pass_added")
    return `Added a ${r.details.event_type ? passWords(r.details.event_type) : "event pass"} (${dollars(r.details.price_cents ?? 0)})${r.details.source === "payment" ? " by payment" : ""}`;
  if (r.action === "payment_canceled") {
    const what = { monthly: "monthly", yearly: "a yearly payment", next: "a year paid ahead", pass: "an event pass", unpaid: "a payment that hadn't gone through" }[r.details.what ?? ""] ?? "a payment";
    const back = r.details.refund_cents ? ` and got ${dollars(r.details.refund_cents)} back` : "";
    return `The Account Host canceled ${what}${back}${r.details.ends_on ? `, ends ${formatDate(r.details.ends_on, { weekday: undefined })}` : ""}${r.details.reason ? `. Their reason: ${r.details.reason}` : ""}`;
  }
  if (r.action === "account_suspended")
    return `Suspended the account${r.details.unpublished ? ` (${r.details.unpublished} event${r.details.unpublished === 1 ? "" : "s"} taken offline)` : ""}`;
  if (r.action === "account_unsuspended") return "Lifted the suspension";
  if (r.action === "sponsors_turned_on") return "Turned on the Sponsors add-on";
  if (r.action === "sponsors_turned_off") return "Turned off the Sponsors add-on (sponsors kept)";
  if (r.action === "package_edited") return `Changed what ${packageLabel(r.details.code ?? "?", names)} includes`;
  if (r.action === "package_created")
    return `Created ${r.details.name ?? packageLabel(r.details.code ?? "?", names)}${typeof r.details.from === "string" ? `, copied from ${packageLabel(r.details.from, names)}` : ""}`;
  if (r.action === "package_retired") return `Retired ${r.details.name ?? packageLabel(r.details.code ?? "?", names)}`;
  if (r.action === "package_restored") return `Brought back ${r.details.name ?? packageLabel(r.details.code ?? "?", names)}`;
  if (r.action === "package_details_changed") {
    const from = typeof r.details.from === "object" ? r.details.from : undefined;
    const to = typeof r.details.to === "object" ? r.details.to : undefined;
    return from?.name && to?.name && from.name !== to.name ? `Renamed ${from.name} to ${to.name}` : `Changed ${packageLabel(r.details.code ?? "?", names)}'s prices`;
  }
  if (r.action === "pass_price_changed")
    return `${packageLabel(r.details.code ?? "?", names)}: ${dollars(Number(r.details.from ?? 0))} → ${dollars(Number(r.details.to ?? 0))}`;
  if (r.action === "package_website_changed") {
    const from = r.details.from as { show?: boolean; best_for?: string | null; recommended?: boolean } | undefined;
    const to = r.details.to as { show?: boolean; best_for?: string | null; recommended?: boolean } | undefined;
    const name = r.details.name ?? packageLabel(r.details.code ?? "?", names);
    const parts = [
      from?.show !== to?.show ? (to?.show ? "shown on the website" : "hidden from the website") : null,
      from?.recommended !== to?.recommended ? (to?.recommended ? "marked Recommended" : "no longer Recommended") : null,
      from?.best_for !== to?.best_for ? (to?.best_for ? `"Best for" set to "${to.best_for}"` : `"Best for" left blank`) : null,
    ].filter(Boolean);
    return `${name}: ${parts.join(", ") || "website settings saved"}`;
  }
  if (r.action === "pass_shown" || r.action === "pass_hidden")
    return `${r.details.event_type ? passLabel(r.details.event_type) : packageLabel(r.details.code ?? "?", names)}: ${r.action === "pass_shown" ? "shown on" : "hidden from"} the website`;
  if (r.action === "self_signup_on") return "Turned on self sign-up";
  if (r.action === "self_signup_off") return "Turned off self sign-up";
  if (r.action === "passkeys_on") return "Turned on passkeys";
  if (r.action === "passkeys_off") return "Turned off passkeys";
  if (r.action === "pricing_page_live") return "Put the pricing page live";
  if (r.action === "pricing_page_hidden") return "Hid the pricing page";
  if (r.action === "card_payments_on") return "Switched card payment on";
  if (r.action === "card_payments_off") return r.details.monthly_too ? "Switched card payment and monthly payment off" : "Switched card payment off";
  if (r.action === "monthly_payments_on") return "Switched monthly payment on";
  if (r.action === "monthly_payments_off") return "Switched monthly payment off";
  if (r.action === "sales_tax_on") return "Switched sales tax on";
  if (r.action === "sales_tax_off") return "Switched sales tax off";
  if (r.action === "pricing_request_handled") return `Marked ${r.details.email ?? "a"} pricing request handled`;
  if (r.action === "pricing_request_reopened") return `Moved ${r.details.email ?? "a"} pricing request back to To handle`;
  if (r.action === "system_email_changed") return `Changed the wording of the “${systemEmail(r.details.key ?? "")?.name ?? r.details.key}” email`;
  if (r.action === "system_email_reset") return `Reset the “${systemEmail(r.details.key ?? "")?.name ?? r.details.key}” email to its original wording`;
  if (r.action === "campaign_changed") return `${r.details.name ?? "Sign-up offer"}: ${campaignChanges(r.details.changes, names)}`;
  if (r.action === "campaign_payment_setup") return `${r.details.name ?? "Sign-up offer"}: ${r.details.on ? "asks" : "no longer asks"} for payment setup at first sign-in`;
  if (r.action === "campaign_pdf_uploaded") return `${r.details.name ?? "Sign-up offer"}: booster club overview uploaded${r.details.file ? ` (${r.details.file})` : ""}`;
  if (r.action === "campaign_pdf_removed") return `${r.details.name ?? "Sign-up offer"}: booster club overview removed`;
  if (r.action === "campaign_offer_given")
    return r.details.existing_account
      ? `Gave ${r.organization?.name ?? "an account"} the offer: free through ${r.details.free_until ? formatDate(r.details.free_until, { weekday: undefined }) : "?"}`
      : `${r.details.email ?? "A request"}: gives the offer`;
  if (r.action === "campaign_offer_not_given") return `${r.details.email ?? "A request"}: doesn't get the offer${r.details.note ? ` (${r.details.note})` : ""}`;
  if (r.action === "booth_prize_added") return `Added the booth prize ${r.details.name ?? ""}`;
  if (r.action === "booth_prize_changed") return `Changed the booth prize ${r.details.name ?? ""}`;
  if (r.action === "booth_prize_removed") return `Removed the booth prize ${r.details.name ?? ""}`;
  if (r.action === "booth_hours_changed") return `${r.details.name ?? "Booth"}: changed the booth's hours and drawing times`;
  if (r.action === "booth_laptop_started") return "Started booth mode on a laptop";
  if (r.action === "booth_screen_opened") return "Opened the booth screen";
  if (r.action === "booth_kit_won") return `Marked ${r.details.name ?? "someone"} as an Event Day Kit winner`;
  if (r.action === "campaign_cohost_invited") return `Invited ${r.details.email ?? "someone"} as a co-host on ${r.organization?.name ?? "an account"}`;
  return r.action.replaceAll("_", " ");
}

const CAMPAIGN_FIELDS: Record<string, string> = {
  short_name: "short name",
  offer_ends_on: "offer ends",
  free_through: "free through",
  convention_starts_on: "convention starts",
  convention_ends_on: "convention ends",
  city: "city",
  booth: "booth number",
  call_link: "call link",
  packages: "packages in the offer",
};

/** "booth number set to 1234, free through Jul 31, 2027 → Aug 31, 2027" */
function campaignChanges(changes: unknown, names?: Record<string, string>): string {
  const all = (changes ?? {}) as Record<string, { from: unknown; to: unknown }>;
  const word = (k: string, v: unknown) => {
    if (v === null || v === undefined || v === "") return "blank";
    if (Array.isArray(v)) return v.length ? v.map((x) => packageLabel(String(x), names)).join(", ") : "none";
    if (/_on$|free_through/.test(k) && typeof v === "string") return formatDate(v, { weekday: undefined });
    return String(v);
  };
  const parts = Object.entries(all).map(([k, { from, to }]) =>
    from === null || from === undefined || from === "" ? `${CAMPAIGN_FIELDS[k] ?? k} set to ${word(k, to)}` : `${CAMPAIGN_FIELDS[k] ?? k} ${word(k, from)} → ${word(k, to)}`,
  );
  return parts.length ? parts.join("; ") : "settings saved";
}

/** Who made a logged change: the admin, or the app's own daily job for what it logs itself. */
export function adminLogBy(r: AdminLogRow) {
  return r.admin?.full_name || r.admin?.email || (r.action === "payment_canceled" ? "From their Account page" : r.action === "signup_change_emails_gave_up" ? "The daily job" : "Unknown admin");
}
