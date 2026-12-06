import type { Metadata } from "next";
import { freeStatus, isFreePlan, PLANS, planLabel, requirePlatformAdmin } from "@/lib/admin";
import { loadTiers } from "@/lib/package-names";
import { packageLabel } from "@/lib/plan";
import { ADMIN_TZ, ago, HEALTH_LABEL, HEALTH_ORDER, sortBy, type HealthLevel } from "@/lib/admin-crm";
import { formatDate, utcToZonedDate } from "@/lib/time";
import Link from "next/link";
import { bookingsByAccount, loadAccounts } from "../data";
import { campaignNames } from "@/lib/campaign-server";
import { EmptyRow, FilterBar, HealthPill, PageHeader, RecordLink, smallInput, SortTh, Table, Tag, Td, Tr } from "../kit";

export const metadata: Metadata = { title: "Accounts" };

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
/** Every value of a param that can repeat (checkboxes) or be comma-joined (sort links). */
const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []).flatMap((x) => x.split(",")).filter(Boolean);

/** Every host organization in one sortable table. */
export default async function AccountsPage({ searchParams }: PageProps<"/admin/accounts">) {
  await requirePlatformAdmin();
  const sp = await searchParams;
  const q = str(sp.q).trim().toLowerCase();
  const plan = str(sp.plan);
  // Every package as stored, new and retired ones included (an account can still be on a retired one).
  const tiers = (await loadTiers()).filter((t) => t.kind === "package");
  const codes = tiers.map((t) => t.code);
  const packages = list(sp.package).filter((p) => codes.includes(p));
  const health = str(sp.health);
  const kind = str(sp.kind);
  const offer = str(sp.offer);
  const offers = await campaignNames();
  const teachers = kind === "teacher";
  const sort = str(sp.sort) || "health";
  const dir = str(sp.dir) || "asc";
  const today = utcToZonedDate(new Date().toISOString(), ADMIN_TZ);

  const all = await loadAccounts();
  const names = Object.fromEntries(tiers.map((t) => [t.code, t.name]));
  const isTeacher = (a: { account_kind?: string }) => a.account_kind === "teacher";
  const rows = all
    .filter((a) => !kind || (kind === "teacher") === isTeacher(a))
    .filter((a) => !plan || a.subscription_status === plan)
    .filter((a) => !offer || a.campaign === offer)
    .filter((a) => !packages.length || packages.includes(a.package ?? ""))
    .filter((a) => !health || a.health.level === health)
    .filter(
      (a) =>
        !q ||
        a.name.toLowerCase().includes(q) ||
        (a.school ?? "").toLowerCase().includes(q) ||
        a.organization_members.some((m) => m.profiles?.email.toLowerCase().includes(q) || m.profiles?.full_name.toLowerCase().includes(q)),
    )
    .map((a) => ({
      ...a,
      published: a.events.filter((e) => e.status === "published").length,
      conferences: a.events.filter((e) => e.event_type === "conference").length,
      next: a.events.filter((e) => e.ends_on >= today).sort((x, y) => x.starts_on.localeCompare(y.starts_on))[0] ?? null,
    }));
  // Bookings are only shown (and counted) in the Teachers view.
  const bookings: Record<string, number> = teachers ? await bookingsByAccount(rows) : {};
  const sorted = sortBy(rows, sort, dir, {
    // The person first, like the Pipeline (issue #337): sort by the host's name, else the organization's.
    name: (a) => (a.owner?.full_name || a.name).toLowerCase(),
    plan: (a) => planLabel(a.subscription_status),
    package: (a) => (a.package ? codes.indexOf(a.package) : null),
    health: (a) => HEALTH_ORDER[a.health.level],
    events: (a) => a.events.length,
    next: (a) => a.next?.starts_on ?? null,
    signin: (a) => a.lastHostSignIn,
    joined: (a) => a.created_at,
    school: (a) => (a.school ?? "").toLowerCase(),
    conferences: (a) => a.conferences,
    bookings: (a) => bookings[a.id] ?? 0,
  });
  const params = Object.fromEntries(Object.entries({ q, plan, health, kind, offer, package: packages.join(",") }).filter(([, v]) => v));
  const th = { sort, dir, params };

  return (
    <div>
      <PageHeader
        title="Accounts"
        sub={`${all.length} host organization${all.length === 1 ? "" : "s"} · ${all.filter(isTeacher).length} free teacher account${all.filter(isTeacher).length === 1 ? "" : "s"} · ${all.filter((a) => a.health.level === "risk").length} at risk`}
      />
      <p className="-mt-2 mb-3 text-sm">
        <Link href="/admin/accounts/schools" className="font-medium text-brand hover:underline">
          Schools with teachers →
        </Link>
      </p>
      <FilterBar>
        <input name="q" defaultValue={q} placeholder="Name, school, or host email" aria-label="Search accounts" className={`${smallInput} w-56`} />
        <select name="kind" defaultValue={kind} aria-label="Account type" className={smallInput}>
          <option value="">All accounts</option>
          <option value="teacher">Teachers (free)</option>
          <option value="standard">Full accounts</option>
        </select>
        <select name="plan" defaultValue={plan} aria-label="Plan" className={smallInput}>
          <option value="">All plans</option>
          {PLANS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        <PackagePicker selected={packages} names={names} codes={codes} />
        {Object.keys(offers).length > 0 && (
          <select name="offer" defaultValue={offer} aria-label="Sign-up offer" className={smallInput}>
            <option value="">Any sign-up offer</option>
            {Object.entries(offers).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        )}
        <select name="health" defaultValue={health} aria-label="Health" className={smallInput}>
          <option value="">Any health</option>
          {(Object.keys(HEALTH_LABEL) as HealthLevel[]).map((h) => (
            <option key={h} value={h}>
              {HEALTH_LABEL[h]}
            </option>
          ))}
        </select>
      </FilterBar>
      {teachers ? (
        <Table>
          <thead>
            <tr>
              <SortTh label="Teacher" name="name" {...th} />
              <SortTh label="School" name="school" {...th} />
              <SortTh label="Signed up" name="joined" {...th} />
              <SortTh label="Last active" name="signin" {...th} />
              <SortTh label="Conferences" name="conferences" {...th} />
              <SortTh label="Bookings" name="bookings" {...th} />
            </tr>
          </thead>
          <tbody>
            {sorted.map((a) => (
              <Tr key={a.id}>
                <Td>
                  <RecordLink href={`/admin/accounts/${a.id}`}>{a.owner?.full_name || a.name}</RecordLink>
                  <KindTags account={a} hideTeacher offers={offers} />
                  <p className="text-xs text-muted">{a.owner ? a.owner.email : "No owner"}</p>
                </Td>
                <Td>{a.school || <span className="text-muted">—</span>}</Td>
                <Td className="whitespace-nowrap text-muted">{formatDate(utcToZonedDate(a.created_at, ADMIN_TZ), { weekday: undefined })}</Td>
                <Td className="whitespace-nowrap">{ago(a.lastHostSignIn)}</Td>
                <Td className="whitespace-nowrap">
                  {a.conferences}
                  <span className="text-muted"> · {a.published} published</span>
                </Td>
                <Td>{bookings[a.id] ?? 0}</Td>
              </Tr>
            ))}
            {sorted.length === 0 && <EmptyRow cols={6}>No teacher accounts match.</EmptyRow>}
          </tbody>
        </Table>
      ) : (
        <Table stack>
          <thead>
            <tr>
              <SortTh label="Host and account" name="name" {...th} />
              <SortTh label="Health" name="health" {...th} />
              <SortTh label="Package" name="package" {...th} />
              <SortTh label="Plan" name="plan" {...th} />
              <SortTh label="Next event" name="next" {...th} />
              <SortTh label="Last host sign-in" name="signin" {...th} />
            </tr>
          </thead>
          <tbody>
            {sorted.map((a) => {
              const free = freeStatus(a);
              return (
                <Tr key={a.id}>
                  <Td>
                    <RecordLink href={`/admin/accounts/${a.id}`}>{a.owner?.full_name || a.name}</RecordLink>
                    <KindTags account={a} offers={offers} hideCampaign={a.subscription_status === "comped"} />
                    {a.owner?.full_name && a.name !== a.owner.full_name && <p className="text-sm">{a.name}</p>}
                    <p className="text-xs text-muted">
                      {a.owner ? a.owner.email : "No owner"}
                      {a.organization_members.length > 1 ? ` +${a.organization_members.length - 1}` : ""}
                    </p>
                  </Td>
                  {/* "New" (joined in the last two weeks) explains itself; other reasons say why it needs a look. */}
                  <Td className="min-w-40" label="Health">
                    <HealthPill level={a.health.level} />
                    {a.health.level !== "new" && <p className="max-w-48 text-xs text-muted">{a.health.reasons[0]}</p>}
                  </Td>
                  <Td className="whitespace-nowrap" label="Package">
                    {a.package ? <Tag tone="neutral">{packageLabel(a.package, names)}</Tag> : <span className="text-muted">—</span>}
                  </Td>
                  <Td label="Plan">
                    <Tag tone={a.subscription_status === "active" ? "success" : isFreePlan(a.subscription_status) ? "brand" : a.subscription_status === "past_due" ? "danger" : "neutral"}>
                      {planLabel(a.subscription_status, a.campaign ? (offers[a.campaign] ?? a.campaign) : null)}
                    </Tag>
                    {free && free.text !== a.health.reasons[0] && (
                      <p className={`text-xs ${free.ended || free.soon ? "text-warning" : "text-muted"}`}>{free.text}</p>
                    )}
                  </Td>
                  <Td label="Next event">
                    {a.next ? (
                      <>
                        <span className="whitespace-nowrap">{formatDate(a.next.starts_on, { year: undefined })}</span>
                        <p className="max-w-48 truncate text-xs text-muted" title={a.next.name}>
                          {a.next.name}
                          {a.next.status !== "published" && " · draft"}
                        </p>
                      </>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap" label="Last host sign-in">
                    {ago(a.lastHostSignIn)}
                  </Td>
                </Tr>
              );
            })}
            {sorted.length === 0 && <EmptyRow cols={6}>No accounts match.</EmptyRow>}
          </tbody>
        </Table>
      )}
    </div>
  );
}

/** "Teacher (free)", the sign-up offer it came from ("TMEA 2027"), and "Suspended", after an account's name. */
function KindTags({
  account,
  hideTeacher = false,
  offers = {},
  hideCampaign = false,
}: {
  account: { account_kind?: string; suspended_at?: string | null; campaign?: string | null };
  hideTeacher?: boolean;
  offers?: Record<string, string>;
  /** The Plan column already says it ("TMEA 2027 (free)"). */
  hideCampaign?: boolean;
}) {
  const teacher = account.account_kind === "teacher" && !hideTeacher;
  const campaign = hideCampaign ? null : account.campaign;
  if (!teacher && !account.suspended_at && !campaign) return null;
  return (
    <span className="ml-1.5 inline-flex flex-wrap gap-1 align-middle">
      {teacher && <Tag tone="brand">Teacher (free)</Tag>}
      {campaign && <Tag tone="brand">{offers[campaign] ?? campaign}</Tag>}
      {account.suspended_at && <Tag tone="danger">Suspended</Tag>}
    </span>
  );
}

/** Packages to show, as checkboxes in a drop-down: none ticked shows every package. */
function PackagePicker({ selected, names, codes }: { selected: string[]; names: Record<string, string>; codes: string[] }) {
  const label =
    selected.length === 0 ? "All packages" : selected.length <= 2 ? selected.map((p) => packageLabel(p, names)).join(", ") : `${selected.length} packages`;
  return (
    <details className="relative">
      <summary className={`${smallInput} flex cursor-pointer list-none items-center gap-2 select-none [&::-webkit-details-marker]:hidden`}>
        <span className="sr-only">Package: </span>
        {label}
        <span aria-hidden className="text-[10px] text-muted">
          ▼
        </span>
      </summary>
      <fieldset className="absolute left-0 z-20 mt-1 w-60 rounded-md border border-border bg-surface p-2 shadow-elevated">
        <legend className="sr-only">Packages to show</legend>
        {codes.map((code) => (
          <label key={code} className="flex min-h-8 cursor-pointer items-center gap-2 rounded-sm px-2 text-sm hover:bg-background">
            <input type="checkbox" name="package" value={code} defaultChecked={selected.includes(code)} className="size-4 accent-[var(--brand)]" />
            {packageLabel(code, names)}
          </label>
        ))}
        <p className="mt-1 px-2 text-xs text-muted">Tick none for every package. Then select Apply.</p>
      </fieldset>
    </details>
  );
}
