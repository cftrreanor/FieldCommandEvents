import Link from "next/link";
import type { ReactNode } from "react";
import { HeaderBar } from "@/components/logo";
import { LINK } from "@/lib/button-classes";

/** Every sign-up screen: the logo, a title, and nothing else to tap away to. */
export function SignUpShell({ title, sub, subClass = "", back, children }: { title: string; sub?: ReactNode; subClass?: string; back?: { href: string; label: string }; children: ReactNode }) {
  return (
    <>
      <HeaderBar maxWidth="max-w-2xl" />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-4 sm:py-8">
        {back && (
          <Link href={back.href} className="flex min-h-11 items-center text-sm text-muted hover:text-foreground">
            ← {back.label}
          </Link>
        )}
        <h1 className="text-3xl leading-tight font-medium tracking-tight">{title}</h1>
        {sub && <p className={`mt-1 ${subClass}`}>{sub}</p>}
        <div className="mt-4 space-y-4">{children}</div>
      </main>
    </>
  );
}

export const SignInLine = () => (
  <p className="text-center text-sm">
    Have an account?{" "}
    <Link href="/login" className={`${LINK} inline-flex min-h-11 items-center`}>
      Sign in
    </Link>
  </p>
);
