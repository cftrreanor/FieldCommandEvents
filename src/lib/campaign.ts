// Sign-up offers (the /tmea page for TMEA 2027): what campaign_page() returns (20270214000000_tmea_campaign.sql),
// the page's dates and states, the offer's words, savings worked out from each package's own prices, the request
// form's checks, and the admin's "Possible same school" rule. Brief: docs/design-briefs/2026-12-04-tmea-page.md;
// decisions: docs/design-decisions/2026-12-04-tmea-page.md. Safe in client components; only relative imports, so
// `npm test` runs it directly.

import type { SupabaseClient } from "@supabase/supabase-js";
import { dollars, listWords } from "./plan.ts";
import { freeKindsWords, kindFullNoun } from "./pricing.ts";

// ---------------------------------------------------------------------------------------------------------------
// What campaign_page() returns
// ---------------------------------------------------------------------------------------------------------------

export type CampaignPackage = {
  code: string;
  name: string;
  event_types: string[];
  one_at_a_time: string[];
  weekly_hours: boolean;
  /** Licenses; null is unlimited. */
  max_team: number | null;
  event_staff: boolean;
  volunteer_history: boolean;
  /** Null: no price set ("Ask us"). */
  price_year_cents: number | null;
  price_month_cents: number | null;
  best_for: string | null;
  recommended: boolean;
  sort: number;
};

export type FreeContents = {
  code: string;
  name: string;
  event_types: string[];
  one_at_a_time: string[];
  weekly_hours: boolean;
  max_team: number | null;
  event_staff: boolean;
  volunteer_history: boolean;
};

export type CampaignPage = {
  key: string;
  /** "TMEA 2027" */
  short_name: string;
  page_path: string;
  offer_ends_on: string;
  free_through: string;
  convention_starts_on: string;
  convention_ends_on: string;
  city: string;
  booth: string | null;
  call_link: string | null;
  pdf: { pages: number | null; bytes: number } | null;
  /** /pricing is switched on: only then does the page link to it (decision 6). */
  pricing_live: boolean;
  /** Today in Central time, by the database's clock. */
  today: string;
  packages: CampaignPackage[];
  free: FreeContents | null;
};

export type CampaignLoad = { status: "ok"; page: CampaignPage } | { status: "none" } | { status: "missing" } | { status: "error" };

const SCHEMA_CODES = new Set(["42703", "42883", "42P01", "PGRST202", "PGRST204", "PGRST205"]);

export async function loadCampaignPage(supabase: SupabaseClient, path: string): Promise<CampaignLoad> {
  const { data, error } = await supabase.rpc("campaign_page", { p_path: path });
  if (error) {
    if (error.code && SCHEMA_CODES.has(error.code)) return { status: "missing" };
    console.error("campaign_page failed", error.message);
    return { status: "error" };
  }
  return data ? { status: "ok", page: data as CampaignPage } : { status: "none" };
}

// ---------------------------------------------------------------------------------------------------------------
// Dates (Central time) and the page's states (L31: every word tied to a date switches on that date)
// ---------------------------------------------------------------------------------------------------------------

/** Today as YYYY-MM-DD in Central time. */
export function centralToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(now);
}

/** A moment (ISO) as its Central date. */
export const utcToCentralDate = (iso: string) => centralToday(new Date(iso));

const at = (d: string) => new Date(`${d}T12:00:00Z`);
/** "February 20, 2027" */
export const dayWords = (d: string) => at(d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
/** "Friday, February 12, 2027" */
export const longDayWords = (d: string) =>
  at(d).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
/** "Feb 12" */
export const shortDayWords = (d: string) => at(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** "February 11–13, 2027", "February 27–March 1, 2027", or "December 30, 2026–January 2, 2027". */
export function dayRangeWords(a: string, b: string): string {
  if (a === b) return dayWords(a);
  const A = at(a);
  const B = at(b);
  const month = (x: Date) => x.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  if (A.getUTCFullYear() !== B.getUTCFullYear()) return `${dayWords(a)}–${dayWords(b)}`;
  if (month(A) === month(B)) return `${month(A)} ${A.getUTCDate()}–${B.getUTCDate()}, ${B.getUTCFullYear()}`;
  return `${month(A)} ${A.getUTCDate()}–${month(B)} ${B.getUTCDate()}, ${B.getUTCFullYear()}`;
}

type Dates = Pick<CampaignPage, "offer_ends_on" | "convention_starts_on" | "convention_ends_on" | "booth">;

/** Requests count through 11:59 PM Central on the offer's last day (decision 2), from the day the page went live. */
export const offerOpen = (c: Pick<Dates, "offer_ends_on">, today: string) => today <= c.offer_ends_on;
/** The booth line: only with a booth number, and only through the convention's last day. */
export const boothShows = (c: Dates, today: string) => Boolean(c.booth) && today <= c.convention_ends_on;
/** "See us at TMEA 2027": only with a booth, through the convention's last day; else "The TMEA 2027 offer" (Content F6). */
export const seeUsShows = (c: Dates, today: string) => boothShows(c, today);

/** Which preview the admin sees: the moments the page switches between. */
export type Moment = "before" | "during" | "between" | "after";
export function momentOf(c: Dates, today: string): Moment {
  if (!offerOpen(c, today)) return "after";
  if (today < c.convention_starts_on) return "before";
  if (today <= c.convention_ends_on) return "during";
  return "between";
}

/** A day near the middle of each moment, for the admin's previews (worked out from the campaign's own dates). */
export function previewDay(c: Dates & { offer_ends_on: string }, m: "before" | "during" | "after"): string {
  const add = (d: string, n: number) => {
    const x = at(d);
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  };
  if (m === "before") return add(c.convention_starts_on, -7);
  if (m === "during") return c.convention_starts_on;
  return add(c.offer_ends_on, 1);
}

// ---------------------------------------------------------------------------------------------------------------
// Prices, savings, and licenses (decision 3)
// ---------------------------------------------------------------------------------------------------------------

type Priced = Pick<CampaignPackage, "price_year_cents" | "price_month_cents">;

/** Twelve monthly payments less one yearly payment, from the package's own prices; null unless both are set. */
export function savingCents(t: Priced): number | null {
  if (t.price_year_cents == null || t.price_month_cents == null) return null;
  return t.price_month_cents * 12 - t.price_year_cents;
}

/** Whole percent saved, rounded down so it's never more than true; null unless both prices are set. */
export function savingPercent(t: Priced): number | null {
  const s = savingCents(t);
  if (s == null || !t.price_month_cents) return null;
  return Math.floor((s / (t.price_month_cents * 12)) * 100);
}

/** "Save $213 a year": only when both prices exist and yearly really saves. */
export function saveWords(t: Priced): string | null {
  const s = savingCents(t);
  return s != null && s > 0 ? `Save ${dollars(s)} a year` : null;
}

/** "Pay yearly and save 30%": only when it's true for every card (the same whole percent, above zero). */
export function yearlySavingLine(tiers: readonly Priced[]): string | null {
  if (!tiers.length) return null;
  const pcts = tiers.map(savingPercent);
  if (pcts.some((p) => p == null)) return null;
  const first = pcts[0]!;
  return first > 0 && pcts.every((p) => p === first) ? `Pay yearly and save ${first}%` : null;
}

export const yearWords = (cents: number) => `${dollars(cents)} a year`;
export const monthWords = (cents: number) => `${dollars(cents)} a month`;

/** "15 licenses", "1 license", "Unlimited licenses". */
export const licenseWords = (max: number | null) => (max === null ? "Unlimited licenses" : max === 1 ? "1 license" : `${max} licenses`);

/** Who uses a license, said once (Content F17). */
export const LICENSE_LINE = "Each person who signs in to help run your events uses a license: you, co-hosts, Volunteer Leads, and Coordinators.";
/** Who never needs one (one phrasing everywhere: consultant 19). */
export const NO_LICENSE = "Volunteers, families, spectators, and visiting directors never need a license.";
/** Decision 4: yearly is one payment that doesn't renew; monthly renews until canceled. */
export const RENEW_LINE = "Yearly is one payment and never renews on its own. Monthly renews each month until you cancel.";
export const PRICES_PER_ACCOUNT = "Prices are per account.";

// ---------------------------------------------------------------------------------------------------------------
// The offer's words, from the campaign (one set, used on every screen and email)
// ---------------------------------------------------------------------------------------------------------------

/** What Free includes, from Free's own data: "parent-teacher conferences, one at a time, with 2 licenses" (Content F6). */
export function freeIncludes(free: FreeContents | null): string | null {
  if (!free) return null;
  const kinds = freeKindsWords(free, kindFullNoun);
  if (!kinds) return null;
  return `${kinds}, with ${licenseWords(free.max_team).toLowerCase()}`;
}

export function offerWords(c: Pick<CampaignPage, "short_name" | "offer_ends_on" | "free_through" | "free">) {
  const end = dayWords(c.offer_ends_on);
  const free = dayWords(c.free_through);
  const includes = freeIncludes(c.free);
  const freeName = c.free?.name ?? "Free";
  // "After July 31, 2027, you move to the Free package, which includes parent-teacher conferences, one at a time, with
  // 2 licenses." (PM 1, Marketing 4, decision 12): said from Free's own data.
  const freeIs = includes ? `the ${freeName} package, which includes ${includes},` : `the ${freeName} package`;
  return {
    /** The hero's offer. */
    offer: `Request your account by ${end}, and use your package free through ${free}.`,
    /** The form's cutoff, said exactly (Content F8). */
    cutoff: `Send this by 11:59 PM Central on ${end}, and your package is free through ${free}.`,
    /** Under the hero's button (consultant 16, decisions 8 and 9), shortened in the built check (Content F7): what Free
     * includes moves to the packages intro. */
    conditions: "One account per school program. A real person replies within a day to set up your account. Nothing you publish is taken down, and you're never charged unless you choose a package.",
    /** Who the offer is for (decision 9): existing accounts get the date too (Content F9). */
    existing: `Already have an account? Ask anyway, and it's free through ${free} too.`,
    /** One account per program (consultant 5). */
    perProgram: "One account per school program. If your director or booster club already asked, we'll add you to the same account.",
    /** The packages intro, with what Free includes (Content F7). */
    packagesIntro: `With the ${c.short_name} offer, your package is free through ${free}. After that, pay monthly or yearly, or move to ${freeIs.replace(/,$/, "")}.`,
    afterFree: `After ${free}, your account moves to ${freeIs} unless you choose a package. Your published events stay live, and you're never charged unless you choose one.`,
    ended: `The ${c.short_name} offer ended ${end}.`,
    freeThrough: `Free through ${free}`,
  };
}

/** The page's title and description for each state (Content F9). The share image has no dates (Engineer 10). */
export function pageMeta(c: Pick<CampaignPage, "short_name" | "offer_ends_on" | "free_through">, open: boolean) {
  return open
    ? {
        title: `${c.short_name} offer for fine arts programs`,
        description: `Request your account by ${dayWords(c.offer_ends_on)}, and use your package free through ${dayWords(c.free_through)}. Volunteers and families never need an account.`,
      }
    : {
        title: "Packages for fine arts programs",
        description: "Volunteer sign-ups, band contests, and festivals for fine arts programs and booster clubs",
      };
}

/** "Find us at booth 1234", "February 11–13, 2027", "San Antonio". */
export const boothParts = (c: Pick<CampaignPage, "booth" | "convention_starts_on" | "convention_ends_on" | "city">) =>
  [`Find us at booth ${c.booth}`, dayRangeWords(c.convention_starts_on, c.convention_ends_on), c.city] as const;

/** The overview's button: the same height as the call button, with its details on a small line (UI U9). */
export const PDF_LABEL = "Download the booster club overview";
/** "PDF, 1 page, 284 KB": the small line under the button, from the file's own data. */
export function pdfDetails(pdf: NonNullable<CampaignPage["pdf"]>): string {
  const pages = pdf.pages ? `, ${pdf.pages} page${pdf.pages === 1 ? "" : "s"}` : "";
  return `PDF${pages}, ${sizeWords(pdf.bytes)}`;
}
/** "284 KB", "1.2 MB" */
export const sizeWords = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);

/** The PDF's fixed address: it redirects to a link that works for a minute. */
export const pdfHref = (path: string) => `/${path}/booster-club-overview.pdf`;

// ---------------------------------------------------------------------------------------------------------------
// The request form
// ---------------------------------------------------------------------------------------------------------------

export const PROGRAMS = [
  { value: "band", label: "Band" },
  { value: "choir", label: "Choir" },
  { value: "orchestra", label: "Orchestra" },
  { value: "other", label: "Other fine arts" },
] as const;
export const ROLES = [
  { value: "director", label: "Program director" },
  { value: "booster", label: "Booster lead" },
  // Owner, built check (decision 13): teachers, assistants, and office staff who aren't a director or booster lead.
  { value: "staff", label: "Other school staff" },
] as const;
export const programLabel = (v: string) => PROGRAMS.find((p) => p.value === v)?.label ?? v;
// "Teacher" and "someone else" come only from self sign-up (src/lib/sign-up.ts).
export const roleLabel = (v: string | null | undefined) =>
  ROLES.find((r) => r.value === v)?.label ?? (v === "teacher" ? "Teacher or director" : v === "other" ? "Someone else" : "—");
/** "band and choir" */
export const programWords = (vs: readonly string[]) => listWords(PROGRAMS.filter((p) => vs.includes(p.value)).map((p) => p.label.toLowerCase()));

/** The value for "Not sure yet: help me choose" (saved as no package). */
export const NOT_SURE = "not-sure";

export type CampaignRequest = {
  name: string;
  email: string;
  school: string;
  phone: string;
  programs: string[];
  role: string;
  /** A package code, or null for "Not sure yet". */
  plan: string | null;
  saysHasAccount: boolean;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PLAN_CODE = /^[a-z0-9_]{1,60}$/;

/**
 * Checks every answer at once, so the browser can point at each problem before sending and the server can check
 * again (submit_campaign_request() checks a third time). Words from the review (Content F9).
 */
export function checkCampaignRequest(form: FormData): { request?: CampaignRequest; fieldErrors: Record<string, string> } {
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const name = text("name").replace(/\s+/g, " ");
  const email = text("email").toLowerCase();
  const school = text("school").replace(/\s+/g, " ");
  const phone = text("phone");
  const known = new Set<string>(PROGRAMS.map((p) => p.value));
  const programs = [...new Set(form.getAll("programs").map(String))].filter((v) => known.has(v));
  const role = text("role");
  const plan = text("package");

  const fieldErrors: Record<string, string> = {};
  if (name.length < 2 || name.length > 200) fieldErrors.name = "Enter your name";
  if (!EMAIL.test(email) || email.length > 254) fieldErrors.email = "Enter an email like name@school.org";
  if (school.length < 2 || school.length > 200) fieldErrors.school = "Enter your school";
  if (phone.length > 30) fieldErrors.phone = "Enter a phone number, or leave it blank";
  if (!programs.length) fieldErrors.programs = "Choose a program";
  if (!ROLES.some((r) => r.value === role)) fieldErrors.role = "Choose your role";
  if (plan && plan !== NOT_SURE && !PLAN_CODE.test(plan)) fieldErrors.package = "Choose a package, or “Not sure yet”";

  if (Object.keys(fieldErrors).length) return { fieldErrors };
  return {
    request: {
      name,
      email,
      school,
      phone,
      programs,
      role,
      plan: plan && plan !== NOT_SURE ? plan : null,
      saysHasAccount: form.get("hasAccount") === "1",
    },
    fieldErrors,
  };
}

/** "Fix the 5 answers marked below": the form's one list of problems, at its top (Content F2, UI U3, built check). */
export const fixWords = (n: number) => (n === 1 ? "Fix the answer marked below" : `Fix the ${n} answers marked below`);

/** What the server action hands back to the form once the request is in. */
export type CampaignSent = {
  email: string;
  /** Central date the server received it. */
  receivedOn: string;
  inTime: boolean;
  /** The free-through date saved with it. */
  freeThrough: string;
  /** The package's name, or null for "Not sure yet". */
  packageName: string | null;
  saysHasAccount: boolean;
};

// ---------------------------------------------------------------------------------------------------------------
// Admin: "Already has an account" and "Possible same school" (a defined rule, never a verdict: L9)
// ---------------------------------------------------------------------------------------------------------------

const SCHOOL_WORDS = /\b(high school|middle school|junior high|elementary|school|hs|ms|jh|isd|cisd|usd|academy)\b/g;

/** A school's name for comparing: lower case, no punctuation, without "High School", "HS", "ISD", and the like. */
export function cleanSchool(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(SCHOOL_WORDS, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type WarnRequest = {
  id: string;
  email: string;
  organization: string;
  programs: string[];
  program_role: string | null;
  campaign: string | null;
};

/**
 * Other requests from the same campaign that may be the same school program: the cleaned school names match, and
 * they share a program, or either is a booster lead (booster clubs match every program at the school). The same
 * email is the same person (its card counts the second send), so it isn't listed.
 */
export function sameSchool<T extends WarnRequest>(r: WarnRequest, all: readonly T[]): T[] {
  if (!r.campaign) return [];
  const key = cleanSchool(r.organization);
  if (!key) return [];
  return all.filter(
    (o) =>
      o.id !== r.id &&
      o.campaign === r.campaign &&
      o.email.toLowerCase() !== r.email.toLowerCase() &&
      cleanSchool(o.organization) === key &&
      // Someone who created their own account wasn't asked which program.
      (!r.programs.length || !o.programs.length || r.program_role === "booster" || o.program_role === "booster" || o.programs.some((p) => r.programs.includes(p))),
  );
}

/** This email is on the account's team: "Already has an account" (UX F3, built check). */
export const onTeam = (a: { emails: string[] }, email: string) => a.emails.some((e) => e.toLowerCase() === email.toLowerCase());

/** Accounts that may be this person's: they're on its team, or its name or school cleans to the same school. */
export function matchingAccounts<A extends { id: string; name: string; school: string | null; emails: string[] }>(
  r: Pick<WarnRequest, "email" | "organization">,
  accounts: readonly A[],
): A[] {
  const email = r.email.toLowerCase();
  const key = cleanSchool(r.organization);
  return accounts.filter(
    (a) => a.emails.some((e) => e.toLowerCase() === email) || (key && (cleanSchool(a.name) === key || (a.school && cleanSchool(a.school) === key))),
  );
}

/** The card's line: "Sent Feb 12, in time for the offer" or "Sent Feb 21, after the offer ended". */
export const sentWords = (receivedOn: string, inTime: boolean | null) =>
  `Sent ${shortDayWords(receivedOn)}, ${inTime ? "in time for the offer" : "after the offer ended"}`;
