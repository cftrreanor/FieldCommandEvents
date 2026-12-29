// Self sign-up's form: its roles, each package in one line, the last free day it promises, and its checks. The database says the
// same about the day (signup_free_until, 20270316000000_self_sign_up.sql) and decides. Brief:
// docs/design-briefs/2026-12-24-self-sign-up.md. Safe in client components; only relative imports, so `npm test` runs it.
import { newPasswordProblem } from "./password-strength.ts";
import { SCHEDULE_PILOT_END, SCHOOL_PILOT_END } from "./pilot.ts";
import { listWords } from "./plan.ts";
import { sortKinds, teamWords } from "./pricing.ts";

export type SignUpRole = "teacher" | "director" | "booster" | "staff" | "other";
export const WEBSITE_ROLES: { value: SignUpRole; label: string }[] = [
  { value: "teacher", label: "Teacher or director" },
  { value: "booster", label: "PTO, PTA, or booster volunteer" },
  { value: "staff", label: "Other school staff" },
  { value: "other", label: "Someone else" },
];
/** From a convention's offer or prize page. */
export const OFFER_ROLES: { value: SignUpRole; label: string }[] = [
  { value: "director", label: "Program director" },
  { value: "booster", label: "Booster lead" },
  { value: "staff", label: "Other school staff" },
  { value: "other", label: "Someone else" },
];
/** What the booth's form calls each role, as this form's. */
export const roleFromBooth = (r: string): SignUpRole => (r === "director" || r === "booster" ? r : r === "assistant" || r === "administrator" ? "staff" : "other");

/** `website`: a role from the website's form, on a Pipeline card. */
export const signUpRoleLabel = (role: string | null | undefined, website: boolean) => (website ? WEBSITE_ROLES : OFFER_ROLES).find((r) => r.value === role)?.label ?? null;

const NOUNS: Record<string, [many: string, one: string]> = {
  band_contest: ["band contests", "band contest"],
  group_event: ["festivals", "festival"],
  volunteer: ["volunteer events", "volunteer event"],
  fair: ["school fairs", "school fair"],
  school_visit: ["visitor check-in", "visitor check-in event"],
  meeting: ["meetings", "meeting"],
  conference: ["parent-teacher conferences", "parent-teacher conference"],
};
/** "One volunteer event at a time, and meetings. 2 licenses.", from the package's own settings in admin. */
export function packageLine(t: { event_types: string[]; one_at_a_time: string[]; max_team: number | null }): string {
  const order = ["band_contest", "group_event"];
  const kinds = [...order.filter((k) => t.event_types.includes(k)), ...sortKinds(t.event_types).filter((k) => !order.includes(k))];
  const one = kinds.filter((k) => t.one_at_a_time.includes(k)).map((k) => `one ${NOUNS[k]?.[1] ?? k}`);
  const many = kinds.filter((k) => !t.one_at_a_time.includes(k)).map((k) => NOUNS[k]?.[0] ?? k);
  const words = one.length ? [`${listWords(one)} at a time`, listWords(many)].filter(Boolean).join(", and ") : listWords(many);
  return `${words.replace(/^./, (c) => c.toUpperCase())}. ${teamWords(t.max_team)}.`;
}

/**
 * The last free day for these answers on `today` (Chicago dates), or null: they send a request instead (owner, 2026-12-29).
 * An open offer's own date; February 1, 2027 for groups that aren't schools and for Schedule Command; June 30 for schools, PTOs, and booster clubs.
 */
export function signUpFreeUntil(o: { offerFree: string | null; pkg: string | null; role: string | null; today: string }): string | null {
  const day = o.offerFree ?? (o.role === "other" || o.pkg === "schedule" ? SCHEDULE_PILOT_END : SCHOOL_PILOT_END);
  return day >= o.today ? day : null;
}

/** Where a new account starts. */
export const FIRST_EVENT = "/dashboard/events/new?first=1";

export type SignUpAnswers = { name: string; email: string; school: string; role: string; package: string; password: string };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const cleanEmail = (v: unknown) => String(v ?? "").trim().toLowerCase();
export const isEmail = (v: string) => v.length <= 254 && EMAIL.test(v);
export const EMAIL_PROBLEM = "Enter an email like name@school.org";

/**
 * Every answer checked at once, in the form's order: in the browser before sending, and again on the server. `passkey`: they
 * chose to sign in with one, so there's no password.
 */
export function checkSignUp(form: FormData, packages: readonly string[], passkey = false): { answers: SignUpAnswers; errors: Partial<Record<keyof SignUpAnswers, string>> } {
  const text = (k: string) => String(form.get(k) ?? "").trim().replace(/\s+/g, " ");
  const answers: SignUpAnswers = { name: text("name"), email: cleanEmail(form.get("email")), school: text("school"), role: text("role"), package: text("package"), password: String(form.get("password") ?? "") };
  const errors: Partial<Record<keyof SignUpAnswers, string>> = {};
  if (answers.name.length < 2 || answers.name.length > 120) errors.name = "Enter your name";
  if (!isEmail(answers.email)) errors.email = EMAIL_PROBLEM;
  if (answers.school.length < 2 || answers.school.length > 120) errors.school = "Enter your school or program";
  if (![...WEBSITE_ROLES, ...OFFER_ROLES].some((r) => r.value === answers.role)) errors.role = "Choose your role";
  if (!packages.includes(answers.package)) errors.package = "Choose your package";
  const pw = passkey ? null : newPasswordProblem(answers.password, answers);
  if (pw) errors.password = pw;
  return { answers, errors };
}

/** "Fix 4 answers below, then create your account" */
export const fixSignUp = (n: number) => `Fix ${n} ${n === 1 ? "answer" : "answers"} below, then create your account`;
/** How our email greets them: their first name when it reads like one, so nobody can put a web address in our emails. */
export function greetingName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return /^[\p{L}\p{M}'’-]{1,40}\.?$/u.test(first) ? first : "there";
}
/** "0:42" */
export const waitClock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
