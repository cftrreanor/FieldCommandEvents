import type { Metadata } from "next";
import { HeaderBar } from "@/components/logo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LINK } from "@/lib/button-classes";
import { Card } from "@/components/ui";
import { getUser } from "@/lib/auth";
import { passkeysOn } from "@/lib/passkeys";
import { safeNext as safePath } from "@/lib/safe-next";
import { selfSignUpOn } from "@/lib/site-pricing";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, next, email, sent } = await searchParams;
  const safeNext = safePath(next) ?? undefined;
  if (isSupabaseConfigured && (await getUser())) redirect(safeNext ?? "/dashboard");

  const signUp = isSupabaseConfigured && (await selfSignUpOn());

  return (
    <>
    <HeaderBar maxWidth="max-w-md" />
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <Card>
          <h1 className="mb-6 text-2xl font-medium">Sign in</h1>
          {isSupabaseConfigured ? (
            <LoginForm
              linkError={error === "link"}
              next={safeNext}
              passkeys={await passkeysOn()}
              signUp={signUp}
              email={typeof email === "string" ? email : undefined}
              sentTo={sent === "1" && typeof email === "string" ? email : undefined}
            />
          ) : (
            <p className="text-muted">Sign-in isn&apos;t available yet: the database connection is not set up.</p>
          )}
        </Card>
        {signUp && (
          <p className="mt-4 text-center text-sm">
            New here?{" "}
            <Link href="/create-account" className={`${LINK} inline-flex min-h-11 items-center`}>
              Create an account
            </Link>
          </p>
        )}
      </div>
    </main>
    </>
  );
}
