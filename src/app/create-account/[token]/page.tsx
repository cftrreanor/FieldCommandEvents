import type { Metadata } from "next";
import Link from "next/link";
import { FILLED_WIDE } from "@/lib/button-classes";
import { Card } from "@/components/ui";
import { loadTiers } from "@/lib/package-names";
import { missing } from "@/lib/schema-check";
import { readSignUpLink } from "@/lib/sign-up-server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SignInLine, SignUpShell } from "../parts";
import { ConfirmOpen, EnterPassword, OpeningAccount, RenewLink } from "./open";

// The address is the key: search engines stay out, and no other site ever sees it.
export const metadata: Metadata = { title: "Finish your account", robots: { index: false, follow: false }, referrer: "no-referrer" };

/**
 * The emailed link. Loading this page changes nothing, because school mail filters open links by themselves: the browser that
 * filled in the form then opens the account, and any other asks for the password first, or for a tap when they chose a passkey. It works even if sign-up is switched
 * off after the email went out.
 */
export default async function SignUpLinkPage({ params }: PageProps<"/create-account/[token]">) {
  const { token } = await params;
  if (!isSupabaseConfigured) missing();
  const link = await readSignUpLink(token);
  const email = <strong className="font-semibold text-foreground [overflow-wrap:anywhere]">{link.email}</strong>;
  if (link.state === "used")
    return (
      <SignUpShell title="Your account is already open">
        <p>This link was used before. Sign in to pick up where you left off.</p>
        <Link href="/login" className={FILLED_WIDE}>
          Sign in
        </Link>
      </SignUpShell>
    );
  if (link.state === "none")
    return (
      <SignUpShell title="This link doesn't work">
        <p>If you asked for more than one email, use the newest. If your account is already open, sign in.</p>
        <Link href="/login" className={FILLED_WIDE}>
          Sign in
        </Link>
      </SignUpShell>
    );
  if (link.state === "expired")
    return (
      <SignUpShell title="This link has expired">
        <p>
          Links work for 24 hours. We can send a new one to {email}. Your answers are saved.
        </p>
        <RenewLink token={token} />
        <SignInLine />
      </SignUpShell>
    );
  if (link.state === "open")
    return (
      <SignUpShell title="Opening your account">
        <OpeningAccount token={token} />
      </SignUpShell>
    );
  if (link.state === "confirm" && link.passkey && link.kind === "new") {
    const packageName = (await loadTiers()).find((t) => t.code === link.package)?.name;
    return (
      <SignUpShell title="Finish opening your account" sub="One tap, then you'll set up your passkey on this device." subClass="text-muted">
        <Card>
          <p className="font-semibold">{link.name}</p>
          <p className="text-sm [overflow-wrap:anywhere]">{link.email}</p>
          <p className="mt-1 text-sm">{link.school}</p>
          {packageName && <p className="mt-1 text-sm">{packageName} package</p>}
        </Card>
        <ConfirmOpen token={token} label="Open my account" />
        <p className="text-sm text-muted">Didn&apos;t ask for this account? Close this page, and no account will open.</p>
      </SignUpShell>
    );
  }
  if (link.state === "confirm")
    return (
      <SignUpShell title="Finish opening your account">
        <p>
          You already sign in with {email}. This adds an account of your own for {link.school}.
        </p>
        <ConfirmOpen token={token} />
        <p className="text-sm text-muted">Didn&apos;t ask for this? Close this page, and nothing changes.</p>
      </SignUpShell>
    );
  return (
    <EnterPassword token={token} email={link.email!} name={link.name!} sameBrowser={Boolean(link.same_browser)} choose={!link.password_hash || !link.tries_left} />
  );
}
