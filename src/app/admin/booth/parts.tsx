import Link from "next/link";
import type { ReactNode } from "react";
import { requirePlatformAdmin } from "@/lib/admin";
import { BOOTH_PATH, type AdminBooth } from "@/lib/booth";
import { missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";

// The booth's own admin pages: made for one hand at a convention, so they're one column with full-size buttons.
export { BOX, h2 } from "./ui";

/** Everything the booth pages show; sends the admin to "update needed" before the database has it. */
export async function loadAdminBooth(): Promise<AdminBooth> {
  await requirePlatformAdmin();
  const { data } = await (await createClient()).rpc("admin_booth", { p_path: BOOTH_PATH });
  if (!data) missing();
  return data as AdminBooth;
}

export function BoothPageShell({ title, sub, back, children }: { title: string; sub?: ReactNode; back?: { href: string; label: string }; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-2xl lg:mx-0">
      {back && (
        <Link href={back.href} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground">
          ← {back.label}
        </Link>
      )}
      <h1 className="text-3xl font-medium leading-tight tracking-tight">{title}</h1>
      {sub && <p className="mt-1 text-muted">{sub}</p>}
      {children}
    </div>
  );
}

const row = "flex min-h-14 items-center gap-3 px-4 py-2 text-sm hover:bg-brand-soft";
/** A whole-row link. `file`: it downloads. */
export function RowLink({ href, title, sub, file = false }: { href: string; title: string; sub?: ReactNode; file?: boolean }) {
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">{title}</span>
        {sub && <span className="block text-muted">{sub}</span>}
      </span>
      <span aria-hidden className="text-xl text-muted">
        {file ? "↓" : "›"}
      </span>
    </>
  );
  return file ? (
    <a href={href} download className={row}>
      {inner}
    </a>
  ) : (
    <Link href={href} className={row}>
      {inner}
    </Link>
  );
}
