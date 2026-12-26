import Link from "next/link";
import type { ReactNode } from "react";
import { requirePlatformAdmin } from "@/lib/admin";
import { BOOTH_PATH, type AdminBooth } from "@/lib/booth";
import type { BoothFloor } from "@/lib/booth-floor";
import { missing } from "@/lib/schema-check";
import { createClient } from "@/lib/supabase/server";

// The booth's own admin pages: made for one hand at a convention, so they're one column with full-size buttons.
export { BoothRow as RowLink } from "./row";
export { BOX, h2 } from "./ui";

/** Everything the booth pages show; sends the admin to "update needed" before the database has it. */
export async function loadAdminBooth(): Promise<AdminBooth> {
  await requirePlatformAdmin();
  const { data } = await (await createClient()).rpc("admin_booth", { p_path: BOOTH_PATH });
  if (!data) missing();
  return data as AdminBooth;
}

/** The laptop, the drawing, and everyone drawn. Null until the part 2 database update has run (`needed`: say so instead). */
export async function loadFloor(needed: true): Promise<BoothFloor>;
export async function loadFloor(needed?: false): Promise<BoothFloor | null>;
export async function loadFloor(needed = false): Promise<BoothFloor | null> {
  const { data, error } = await (await createClient()).rpc("admin_booth_floor", { p_path: BOOTH_PATH });
  if (error) console.error("admin_booth_floor failed", error);
  if (!data && needed) missing();
  return (data as BoothFloor | null) ?? null;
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
