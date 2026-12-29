import type { Metadata } from "next";
import Link from "next/link";
import { Callout } from "@/components/callout";
import { Badge, Card } from "@/components/ui";
import { LINK } from "@/lib/button-classes";
import { requirePlatformAdmin } from "@/lib/admin";
import { botCheckConfigured } from "@/lib/bot-check";
import { isSchemaError } from "@/lib/schema-check";
import { createAdminClient } from "@/lib/supabase/server";
import { PageHeader } from "../kit";
import { PasskeySwitch } from "./passkeys";
import { SignUpSwitch } from "./switch";

export const metadata: Metadata = { title: "Self sign-up" };

/** Whether people can create their own account. Off until the owner turns it on. */
export default async function SelfSignUpPage() {
  await requirePlatformAdmin();
  const { data, error } = await createAdminClient().from("site_settings").select("self_signup_on").maybeSingle();
  if (isSchemaError(error))
    return (
      <div>
        <PageHeader title="Self sign-up" />
        <p className="text-sm">
          This page needs a database update. Run <code>supabase/migrations/20270316000000_self_sign_up.sql</code> in the Supabase SQL Editor.
        </p>
      </div>
    );
  if (error) throw new Error(`Reading the self sign-up switch failed: ${error.message}`);
  const on = Boolean(data?.self_signup_on);
  const { data: passkeys, error: passkeyError } = await createAdminClient().from("site_settings").select("passkey_site").maybeSingle();
  if (passkeyError && !isSchemaError(passkeyError)) throw new Error(`Reading the passkey switch failed: ${passkeyError.message}`);
  const site = passkeys?.passkey_site as string | null | undefined;
  return (
    <div className="max-w-2xl">
      <PageHeader title="Self sign-up" />
      <Card>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg leading-tight font-semibold">People can create their own account</h2>
          <Badge tone={on ? "live" : "neutral"}>{on ? "On" : "Off"}</Badge>
        </div>
        <p className="mt-2 text-sm">
          {on
            ? "The website, the TMEA page, prize pages, and the Sign in page link to it. New accounts show in the Pipeline under Set up."
            : "While it's off, the sign-up page and every link to it stay hidden. People use the request form, as they do today."}
        </p>
        {!botCheckConfigured() && (
          <Callout tone="warning" className="mt-3">
            The bot check isn&apos;t set up on this site, so the sign-up page says it&apos;s paused, even while this is on.
          </Callout>
        )}
        <SignUpSwitch on={on} />
        {on && (
          <Link href="/create-account" className={`${LINK} mt-2 inline-flex min-h-11 items-center text-sm`}>
            See the sign-up page
          </Link>
        )}
      </Card>
      <Card className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg leading-tight font-semibold">People can sign in with a passkey</h2>
          {!passkeyError && <Badge tone={site ? "live" : "neutral"}>{site ? "On" : "Off"}</Badge>}
        </div>
        {passkeyError ? (
          <p className="mt-2 text-sm">
            This needs a database update. Run <code>supabase/migrations/20270317000000_package_choice_and_passkeys.sql</code> in the Supabase SQL Editor.
          </p>
        ) : (
          <>
            <p className="mt-2 text-sm">
              {site
                ? `The Sign in page, the sign-up form, My events, and the Account page offer one on ${site}. Turning this off hides them, and passwords and email links keep working.`
                : "A passkey signs people in with their face, fingerprint, or phone passcode. While this is off, it stays hidden, and passwords and email links work as they do today."}
            </p>
            <PasskeySwitch on={Boolean(site)} />
          </>
        )}
      </Card>
    </div>
  );
}
