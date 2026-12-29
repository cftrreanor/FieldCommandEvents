import "server-only";

// Self sign-up's server side (20270316000000_self_sign_up.sql). A sign-up waits in the database until its emailed link is
// tapped; the browser that started it has a cookie, so only that browser opens it without the password. Neither the
// cookie, the link's key, nor the password can be read back from what's stored.
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { brand } from "@/lib/brand";
import { emailLayout, sendEmail } from "@/lib/email";
import { tokenHash } from "@/lib/kiosk";
import { greetingName } from "@/lib/sign-up";
import { isOfferedPackage, type Tier } from "@/lib/package-names";
import { createAdminClient } from "@/lib/supabase/server";
import { customWords, loadSystemEmail } from "@/lib/system-email-overrides";
import { systemEmail, systemEmailWords } from "@/lib/system-emails";

/** The packages people can pick: the website's, or only an offer's. */
export const signUpPackages = (tiers: Tier[], only?: readonly string[]) => tiers.filter((t) => isOfferedPackage(t) && t.event_types.length > 0 && (!only || only.includes(t.code)));

export const newKey = () => randomBytes(32).toString("hex");
export const keyHash = tokenHash;
export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const passwordMatches = (pw: string, hash: string) => bcrypt.compare(pw, hash);

const COOKIE = "fc_signup";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** This browser started that sign-up. httpOnly, and only sent to the sign-up's own pages. */
export async function setSignUpCookie(id: string, secret: string) {
  (await cookies()).set(COOKIE, `${id}.${secret}`, { httpOnly: true, secure: true, sameSite: "lax", path: "/create-account", maxAge: 60 * 60 * 24 * 7 });
}
export async function clearSignUpCookie() {
  (await cookies()).set(COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/create-account", maxAge: 0 });
}
export async function readSignUpCookie(): Promise<{ id: string; device: string } | null> {
  const [id, secret] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  return UUID.test(id) && /^[0-9a-f]{64}$/.test(secret ?? "") ? { id, device: keyHash(secret) } : null;
}

/** The sign-up this browser is waiting on. */
export async function waitingSignUp(): Promise<{ email: string; sends: number; sentAt: string; opened: boolean; passkey: boolean } | null> {
  const mine = await readSignUpCookie();
  if (!mine) return null;
  const { data, error } = await createAdminClient().from("signups").select("email, sends, link_sent_at, opened_at, passkey").eq("id", mine.id).eq("device_hash", mine.device).maybeSingle();
  if (error) throw new Error(`Reading a sign-up failed: ${error.message}`);
  return data ? { email: data.email, sends: data.sends, sentAt: data.link_sent_at, opened: Boolean(data.opened_at), passkey: Boolean(data.passkey) } : null;
}

export type SignUpKind = "new" | "existing" | "finish";
export type SignUpLink = {
  state: "none" | "used" | "expired" | "open" | "confirm" | "password";
  id?: string;
  email?: string;
  name?: string;
  school?: string;
  package?: string;
  password_hash?: string | null;
  tries_left?: number;
  same_browser?: boolean;
  /** They chose to sign in with a passkey. */
  passkey?: boolean;
  kind?: SignUpKind;
  user_id?: string | null;
};
/** What an emailed link does in this browser. Reading it changes nothing. */
export async function readSignUpLink(token: string): Promise<SignUpLink> {
  if (!/^[0-9a-f]{64}$/.test(token)) return { state: "none" };
  const mine = await readSignUpCookie();
  const { data, error } = await createAdminClient().rpc("signup_link", { p_token_hash: keyHash(token), p_device_hash: mine?.device ?? null });
  if (error) throw new Error(`signup_link failed: ${error.message}`);
  return data as SignUpLink;
}

const EMAIL_KEY: Record<SignUpKind, string> = { new: "signup_verify", existing: "signup_existing", finish: "signup_finish" };
/** The email for what this address already is. The form's next screen never says which one went out. */
export async function sendSignUpEmail(v: { kind: SignUpKind; to: string; name: string; token: string; origin: string }): Promise<boolean> {
  const key = EMAIL_KEY[v.kind];
  const email = systemEmail(key)!;
  const vars = { first_name: greetingName(v.name) };
  const words = customWords(key, await loadSystemEmail(key), vars) ?? systemEmailWords(email, email.starting, { brand: brand.name, ...vars });
  const { html, text } = emailLayout({
    heading: words.heading,
    paragraphs: words.paragraphs,
    button: { label: words.button || email.starting.button_label!, url: v.kind === "existing" ? `${v.origin}/login` : `${v.origin}/create-account/${v.token}` },
    buttonNote: email.locked[0],
  });
  return Boolean(await sendEmail({ to: v.to, subject: words.subject, html, text, fromApp: true }));
}
