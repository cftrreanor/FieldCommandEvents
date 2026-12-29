import "server-only";

// "Your password was changed" and "Your passkeys were changed" (owner, 2026-12-29), to the account's own email. The button
// opens the Account page ready to secure it (?secure=1), after a sign-in: an email link works even if the password was
// changed by someone else.
import { emailLayout, sendEmail } from "@/lib/email";
import { brand } from "@/lib/brand";
import { getOrigin } from "@/lib/data";
import { greetingName } from "@/lib/sign-up";
import { customWords, loadSystemEmail } from "@/lib/system-email-overrides";
import { systemEmail, systemEmailWords } from "@/lib/system-emails";

/** "December 28 at 2:14 PM Central" */
export function centralWhen(at = new Date()): string {
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", ...o }).format(at);
  return `${f({ month: "long", day: "numeric" })} at ${f({ hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ")} Central`;
}

/** Never throws: the change is already made, so a failed email is only logged. */
export async function sendSecurityEmail(v: { to: string; name: string } & ({ what: "password" } | { what: "passkey"; change: "added to" | "removed from" })) {
  try {
    const key = v.what === "password" ? "password_changed" : "passkey_changed";
    const email = systemEmail(key)!;
    const vars: Record<string, string> = { first_name: greetingName(v.name), when: centralWhen(), ...(v.what === "passkey" ? { change: v.change } : {}) };
    const words = customWords(key, await loadSystemEmail(key), vars) ?? systemEmailWords(email, email.starting, { brand: brand.name, ...vars });
    const { html, text } = emailLayout({
      heading: words.heading,
      paragraphs: words.paragraphs,
      button: { label: words.button || email.starting.button_label!, url: `${await getOrigin()}/login?next=${encodeURIComponent("/dashboard/account?secure=1")}` },
      buttonNote: email.locked[0],
    });
    if (!(await sendEmail({ to: v.to, subject: words.subject, html, text, fromApp: true }))) console.error("A security email didn't go out", { what: v.what });
  } catch (e) {
    console.error("A security email failed", { what: v.what, message: e instanceof Error ? e.message : String(e) });
  }
}
