"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { BOT_CHECK_FAILED, botCheckMissingLive, passesBotCheck } from "@/lib/bot-check";
import { brand } from "@/lib/brand";
import { loadCampaignPage, offerOpen } from "@/lib/campaign";
import { getOrigin } from "@/lib/data";
import { endKioskAfterSignIn } from "@/lib/kiosk";
import { loadTiers } from "@/lib/package-names";
import { newPasswordProblem } from "@/lib/password-strength";
import { passkeysOn } from "@/lib/passkeys";
import { checkSignUp, cleanEmail, EMAIL_PROBLEM, FIRST_EVENT, fixSignUp, isEmail, type SignUpAnswers } from "@/lib/sign-up";
import {
  clearSignUpCookie,
  hashPassword,
  keyHash,
  newKey,
  passwordMatches,
  readSignUpCookie,
  readSignUpLink,
  sendSignUpEmail,
  setSignUpCookie,
  signUpPackages,
  type SignUpKind,
} from "@/lib/sign-up-server";
import { createAnonClient } from "@/lib/site-pricing";
import { slugify } from "@/lib/slug";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const TRY_AGAIN = `Something went wrong on our side. Please try again, or email us at ${brand.supportEmail}.`;
const NOT_SENT = "We couldn't send the email. Please try again in a minute.";
const OFTEN = "We've sent this address several emails already. Look in your spam or junk folder, or try again in an hour.";
const BUSY = `A lot of people are signing up right now. Please try again in an hour, or email us at ${brand.supportEmail}.`;
const PAUSED = `Sign-ups are paused for a moment. Write to us at ${brand.supportEmail}.`;

export type StartResult = { ok: true } | { ok: false; error: string; errors?: Partial<Record<keyof SignUpAnswers, string>>; request?: boolean };

/**
 * The form. It saves what they typed, with the password scrambled one way, and emails a link: no account and no sign-in
 * exist until that link is tapped. The answer is the same whether or not the email already has an account.
 */
export async function startSignUp(form: FormData): Promise<StartResult> {
  if (botCheckMissingLive()) return { ok: false, error: PAUSED };
  // Bot traps, as on the request form.
  const startedAt = Number(form.get("startedAt"));
  if (String(form.get("website") ?? "") || form.get("touched") !== "1" || !startedAt || Date.now() - startedAt < 2500)
    return { ok: false, error: "Please wait a moment, then try again." };
  const offer = String(form.get("offer") ?? "");
  const load = offer ? await loadCampaignPage(createAnonClient(), offer) : null;
  const c = load?.status === "ok" && offerOpen(load.page, load.page.today) ? load.page : null;
  const packages = signUpPackages(await loadTiers(), c?.packages.map((p) => p.code)).map((t) => t.code);
  const passkey = form.get("passkey") === "1" && (await passkeysOn());
  const { answers: a, errors } = checkSignUp(form, packages, passkey);
  const n = Object.keys(errors).length;
  if (n) return { ok: false, error: fixSignUp(n), errors };
  if (!(await passesBotCheck(form))) return { ok: false, error: BOT_CHECK_FAILED };

  const [secret, token, hash] = [newKey(), newKey(), passkey ? null : await hashPassword(a.password)];
  const admin = createAdminClient();
  const start = (id: string) =>
    admin.rpc("start_signup", {
      p_id: id,
      p_email: a.email,
      p_name: a.name,
      p_school: a.school,
      p_role: a.role,
      p_package: a.package,
      p_campaign: c?.key ?? null,
      p_password_hash: hash,
      p_device_hash: keyHash(secret),
      p_token_hash: keyHash(token),
      p_source: String(form.get("source") ?? ""),
      p_passkey: passkey,
    });
  const typedId = String(form.get("requestId") ?? "");
  let id = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(typedId) ? typedId : randomUUID();
  let { data, error } = await start(id);
  // The same form, sent again with another email: a new sign-up.
  if (data?.status === "again") ({ data, error } = await start((id = randomUUID())));
  if (error || !data) {
    console.error("start_signup failed", error);
    return { ok: false, error: TRY_AGAIN };
  }
  const res = data as { status: string; kind?: SignUpKind };
  if (res.status === "off") return { ok: false, error: PAUSED };
  if (res.status === "package") return { ok: false, error: fixSignUp(1), errors: { package: "Choose your package" } };
  if (res.status === "request") return { ok: false, error: "", request: true };
  if (res.status === "often") return { ok: false, error: OFTEN };
  if (res.status === "busy") return { ok: false, error: BUSY };
  if (res.status === "saved") {
    const sent = await sendSignUpEmail({ kind: res.kind!, to: a.email, name: a.name, token, origin: await getOrigin() });
    if (!sent) {
      // Nothing to wait for: the next try is a fresh one.
      await admin.from("signups").delete().eq("id", id).is("opened_at", null);
      return { ok: false, error: NOT_SENT };
    }
  }
  await setSignUpCookie(id, secret);
  return { ok: true };
}

export type ResendResult = { ok: true; email: string } | { ok: false; error: string; wait?: number };

async function renew(args: { p_id?: string; p_device_hash?: string; p_old_token_hash?: string; p_email?: string }): Promise<ResendResult> {
  if (botCheckMissingLive()) return { ok: false, error: PAUSED };
  const token = newKey();
  const { data, error } = await createAdminClient().rpc("renew_signup", {
    p_id: args.p_id ?? null,
    p_device_hash: args.p_device_hash ?? null,
    p_old_token_hash: args.p_old_token_hash ?? null,
    p_new_token_hash: keyHash(token),
    p_email: args.p_email ?? null,
  });
  if (error || !data) {
    console.error("renew_signup failed", error);
    return { ok: false, error: TRY_AGAIN };
  }
  const res = data as { status: string; email?: string; name?: string; kind?: SignUpKind };
  if (res.status === "off") return { ok: false, error: PAUSED };
  if (res.status === "none") return { ok: false, error: "That sign-up isn't waiting any more. Start again, or sign in if your account is open." };
  if (res.status === "wait") return { ok: false, error: "We just sent one. Wait a minute, then try again.", wait: 60 };
  if (res.status === "often") return { ok: false, error: OFTEN };
  if (res.status === "busy") return { ok: false, error: BUSY };
  const sent = await sendSignUpEmail({ kind: res.kind!, to: res.email!, name: res.name!, token, origin: await getOrigin() });
  return sent ? { ok: true, email: res.email! } : { ok: false, error: NOT_SENT, wait: 60 };
}

/** From the "Verify your email address" screen: the same address, or a corrected one, which passes the bot check again. */
export async function resendSignUp(change?: FormData): Promise<ResendResult> {
  const mine = await readSignUpCookie();
  if (!mine) return { ok: false, error: "This browser isn't waiting on a sign-up. Start again, or sign in if your account is open." };
  const email = change && cleanEmail(change.get("email"));
  if (email !== undefined && !isEmail(email)) return { ok: false, error: EMAIL_PROBLEM };
  if (change && !(await passesBotCheck(change))) return { ok: false, error: BOT_CHECK_FAILED };
  return renew({ p_id: mine.id, p_device_hash: mine.device, p_email: email });
}

/** From an expired link: a new one to the same address. */
export async function renewExpiredLink(token: string): Promise<ResendResult> {
  const link = await readSignUpLink(token);
  if (link.state !== "expired") return { ok: false, error: "This link can't be renewed. Start again, or sign in if your account is open." };
  return renew({ p_old_token_hash: keyHash(token) });
}

export type OpenResult = { error: string; field?: boolean };

/**
 * Opens the account from the emailed link, then signs them in. `choose`: they forgot the password, or never typed one here, so
 * this one replaces it: having the email's link is proof enough, as it is for a password reset.
 */
export async function openSignUp(token: string, choose: boolean, _prev: OpenResult | null, form: FormData | null): Promise<OpenResult> {
  const link = await readSignUpLink(token);
  // Used, expired, or gone: the page says so.
  if (link.state === "none" || link.state === "used" || link.state === "expired") redirect(`/create-account/${token}`);
  const about = { email: link.email!, name: link.name! };
  const typed = String(form?.get("password") ?? "");
  let chosen: string | null = null;
  if (link.state === "password") {
    if (choose) {
      const problem = newPasswordProblem(typed, about);
      if (problem) return { error: problem, field: true };
      chosen = typed;
    } else {
      if (!typed) return { error: "Enter the password you chose", field: true };
      const { data: may } = await createAdminClient().rpc("signup_password_try", { p_token_hash: keyHash(token) });
      if (!may) return { error: "That's too many tries. Choose a new password below.", field: true };
      if (!link.password_hash || !(await passwordMatches(typed, link.password_hash))) return { error: "That's not the password you chose. Try again.", field: true };
      chosen = typed;
    }
  }

  const admin = createAdminClient();
  // A passkey sign-up has no password: they set up the passkey next, and an email link always works.
  const withPassword = !link.passkey;
  const metadata = { full_name: link.name!, ...(withPassword ? { has_password: true, password_set_at: new Date().toISOString() } : { has_password: false }) };
  let userId = link.user_id ?? null;
  if (!userId) {
    const { data, error } = await admin.auth.admin.createUser({
      email: link.email!,
      ...(!withPassword ? {} : chosen ? { password: chosen } : { password_hash: link.password_hash! }),
      email_confirm: true,
      user_metadata: metadata,
    });
    userId = data.user?.id ?? null;
    if (!userId) {
      // The link was opened twice at once, and the other tab made it.
      const now = await readSignUpLink(token);
      if (now.state === "used") redirect(`/create-account/${token}`);
      if (now.state !== "open" && now.state !== "confirm") {
        console.error("Creating a sign-in failed", error);
        return { error: TRY_AGAIN };
      }
      userId = now.user_id!;
    }
  } else if (chosen || (link.passkey && link.kind === "new")) {
    // A sign-in was started for this email but never proven: whatever password it has is replaced by theirs.
    // Proven first, which drops that password (drop_unproven_password), then theirs, if they chose one.
    const proven = await admin.auth.admin.updateUserById(userId, { email_confirm: true });
    const { error } = proven.error ? proven : await admin.auth.admin.updateUserById(userId, { ...(chosen ? { password: chosen } : {}), user_metadata: metadata });
    if (error) {
      console.error("Finishing a started sign-in failed", error);
      return { error: TRY_AGAIN };
    }
  }
  const { error: openError } = await admin.rpc("open_signup", { p_token_hash: keyHash(token), p_user: userId, p_slug: slugify(link.school!) });
  if (openError) {
    console.error("open_signup failed", openError);
    return { error: TRY_AGAIN };
  }

  // Signed in without another email. If that fails, the account is open all the same.
  const supabase = await createClient();
  const { data: magic, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email: link.email! });
  const { error: signInError } = linkError ? { error: linkError } : await supabase.auth.verifyOtp({ token_hash: magic.properties.hashed_token, type: "magiclink" });
  await clearSignUpCookie();
  const next = link.passkey && (await passkeysOn()) ? "/create-account/passkey" : FIRST_EVENT;
  if (signInError) {
    console.error("Signing in after a sign-up failed", signInError);
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }
  await endKioskAfterSignIn(supabase);
  redirect(next);
}
