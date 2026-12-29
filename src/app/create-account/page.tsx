import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FILLED_WIDE, LINK } from "@/lib/button-classes";
import { getUser } from "@/lib/auth";
import { loadPrizePage } from "@/lib/booth-server";
import { botCheckMissingLive } from "@/lib/bot-check";
import { brand } from "@/lib/brand";
import { loadCampaignPage, monthWords, offerOpen, yearWords } from "@/lib/campaign";
import { loadTiers } from "@/lib/package-names";
import { passkeysOn } from "@/lib/passkeys";
import { OFFER_ROLES, packageLine, roleFromBooth, WEBSITE_ROLES } from "@/lib/sign-up";
import { signUpPackages } from "@/lib/sign-up-server";
import { createAnonClient, pilotToday, selfSignUpOn } from "@/lib/site-pricing";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SignUpForm, type Known } from "./form";
import { SignInLine, SignUpShell } from "./parts";

// The address can hold a prize page's private key, so no other site ever sees it.
export const metadata: Metadata = { title: "Create your account", robots: { index: false, follow: false }, referrer: "no-referrer" };

const TITLE = "Create your account";

/** What the booth already knows about them, so the form asks only for what's missing. */
async function fromPrizePage(token: string): Promise<Known | null> {
  const p = await loadPrizePage(token);
  if (!p) return null;
  const { data } = await createAdminClient().from("booth_entrants").select("name, email, school, role").eq("token", token).maybeSingle();
  return data ? { name: data.name, email: data.email, school: data.school, role: roleFromBooth(data.role) } : null;
}

/** People create their own account: from the website, from a convention's offer (?offer=tmea), or from a prize page (?prize=). */
export default async function CreateAccountPage({ searchParams }: PageProps<"/create-account">) {
  const { package: picked, offer: offerParam, prize } = await searchParams;
  if (!isSupabaseConfigured || !(await selfSignUpOn())) notFound();
  const user = await getUser();
  if (user) {
    const { data: mine } = await (await createClient()).from("organization_members")
      .select("organization_id, organizations!inner(closed_at)")
      .eq("user_id", user.id)
      .eq("role", "owner")
      .is("organizations.closed_at", null)
      .limit(1);
    if (mine?.length) redirect("/dashboard");
  }
  const path = offerParam === "tmea" || prize ? "tmea" : null;
  const [load, tiers, known] = await Promise.all([
    path ? loadCampaignPage(createAnonClient(), path) : null,
    loadTiers(),
    typeof prize === "string" ? fromPrizePage(prize) : null,
  ]);
  const page = load?.status === "ok" ? load.page : null;
  const c = page && offerOpen(page, page.today) ? page : null;
  const back = known && typeof prize === "string" ? { href: `/tmea/prize/${prize}`, label: "Back to your prize page" } : page ? { href: `/${page.page_path}`, label: `Back to the ${page.short_name} page` } : undefined;
  if (botCheckMissingLive())
    return (
      <SignUpShell title={TITLE} back={back}>
        <p>
          Sign-ups are paused for a moment. Write to us at{" "}
          <a href={`mailto:${brand.supportEmail}`} className={LINK}>
            {brand.supportEmail}
          </a>
          .
        </p>
        <SignInLine />
      </SignUpShell>
    );
  const packages = signUpPackages(tiers, c?.packages.map((p) => p.code)).map((t) => ({
    code: t.code,
    name: t.name,
    price: t.price_year_cents == null ? "Ask us for a price" : `${yearWords(t.price_year_cents)}${t.price_month_cents == null ? "" : ` or ${monthWords(t.price_month_cents)}`}`,
    line: packageLine(t),
  }));
  if (!packages.length)
    return (
      <SignUpShell title={TITLE} back={back}>
        <p>Tell us about your events, and a real person helps you get set up.</p>
        <Link href="/#join" className={FILLED_WIDE}>
          Send a request
        </Link>
        <SignInLine />
      </SignUpShell>
    );
  return (
    <SignUpShell title={TITLE} back={back}>
      <SignUpForm
        packages={packages}
        picked={packages.some((p) => p.code === picked) ? String(picked) : null}
        roles={path ? OFFER_ROLES : WEBSITE_ROLES}
        offer={c ? { path: c.page_path, freeThrough: c.free_through } : null}
        known={known}
        today={pilotToday()}
        requestHref={path ? "/tmea/request" : "/#join"}
        conferences={!path}
        passkeys={await passkeysOn()}
      />
    </SignUpShell>
  );
}
