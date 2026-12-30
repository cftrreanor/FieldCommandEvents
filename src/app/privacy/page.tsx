import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { HeaderBar, headerLinkClass } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { STUDENT_PRIVACY_PAGE, TERMS_PAGE } from "@/lib/audiences";
import { brand } from "@/lib/brand";
import { collected, deleted, providers, underEighteen } from "@/lib/privacy-facts";

// The Privacy Policy (owner and attorney, 2026-12-20): the attorney's sections word for word, with the plain facts from
// the Data privacy page in between (src/lib/privacy-facts.ts, shared so the two never disagree). Changing the
// attorney's wording needs the attorney; changing a fact needs the facts file and docs/DATA-PRIVACY.md.

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${brand.name} collects, uses, stores, and deletes personal information, and who it shares it with.`,
  alternates: { canonical: "/privacy" },
};

/** When this version took effect. Change it whenever the policy changes. */
const EFFECTIVE = "December 20, 2026";

const h2 = "mt-12 scroll-mt-20 text-2xl font-medium leading-tight tracking-tight sm:text-3xl";
const h3 = "mt-8 scroll-mt-20 text-lg font-semibold";
const p = "mt-3 leading-7";
const list = "mt-3 list-disc space-y-2 pl-5 leading-7";
const linkClass = "font-medium text-brand underline underline-offset-4";

const contents = [
  ["introduction", "1. Introduction"],
  ["collection", "2. Data collection"],
  ["detail", "3. Data collection in detail"],
  ["providers", "4. Third-party service providers"],
  ["retention", "5. Data retention and deletion"],
  ["incidents", "6. Security incidents"],
  ["changes", "7. Modification and acceptance"],
  ["contact", "8. Your choices and contacting us"],
] as const;

function Table({ head, rows }: { head: [string, string, string?]; rows: ReactNode[][] }) {
  return (
    <div className="mt-4 overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[36rem] border-collapse text-left text-sm leading-6">
        <thead className="bg-surface">
          <tr>
            {head.filter(Boolean).map((h) => (
              <th key={h} scope="col" className="border-b border-border px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="align-top">
              {r.map((c, j) => (
                <td key={j} className={`border-b border-border px-3 py-2 ${j === 0 ? "font-medium" : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PrivacyPolicyPage() {
  return (
    <div className="flex flex-1 flex-col">
      <HeaderBar maxWidth="max-w-3xl">
        <Link href="/" className={`hidden sm:block ${headerLinkClass}`}>
          All kinds of events
        </Link>
        <Link href="/login" className={headerLinkClass}>
          Sign in
        </Link>
      </HeaderBar>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="text-4xl font-medium leading-tight tracking-tight sm:text-5xl">Privacy Policy</h1>
        <p className="mt-3 text-sm text-muted">Effective {EFFECTIVE}</p>
        <p className="mt-4 max-w-2xl text-lg leading-8 text-muted">
          The short version for schools and districts is on our{" "}
          <Link href={STUDENT_PRIVACY_PAGE.path} className={linkClass}>
            Data privacy page
          </Link>
          .
        </p>

        <nav aria-labelledby="contents" className="mt-8 rounded-lg border border-border bg-surface p-5">
          <h2 id="contents" className="font-semibold">
            Contents
          </h2>
          <ol className="mt-2 space-y-1">
            {contents.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="inline-flex min-h-11 items-center text-brand underline-offset-4 hover:underline dark:text-foreground">
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <h2 id="introduction" className={h2}>
          1. Introduction
        </h2>
        <p className={p}>
          This Privacy Policy (&lsquo;Policy&rsquo;) describes how {brand.legalName} (&lsquo;Company,&rsquo; &lsquo;we,&rsquo; &lsquo;us,&rsquo; or
          &lsquo;our&rsquo;) collects, uses, processes, stores, and discloses Personal Data in connection with its SaaS event planning platform
          (&lsquo;Services&rsquo;).
        </p>
        <p className={p}>
          Company acts as a data controller with respect to Personal Data collected for its own business purposes, including account
          administration, billing, customer communications, and service management.
        </p>
        <p className={p}>
          When Subscribers upload, collect, or manage Personal Data through the Services, Company generally acts as a data processor or service
          provider on behalf of the Subscriber, who determines the purposes and authorized uses of such information.
        </p>
        <p className={p}>
          This Policy applies to all Subscribers, including businesses, nonprofit organizations, educational institutions, and other authorized
          users, subject to applicable laws and any additional written data protection agreements.
        </p>

        <h2 id="collection" className={h2}>
          2. Data collection
        </h2>
        <p className={p}>Company may collect and process Personal Data necessary to provide the Services, including:</p>
        <ol className="mt-3 space-y-2 pl-1 leading-7">
          <li>(a) Subscriber account information, names, email addresses, contact details, and billing information;</li>
          <li>
            (b) Event information, participant registrations, volunteer schedules, organizational information, sponsorship contacts, and related
            event logistics;
          </li>
          <li>(c) Student or minor-related information submitted by educational institutions, parents, guardians, or other authorized Subscribers;</li>
          <li>(d) Technical information, including IP addresses, device information, login records, and platform usage data, to the extent collected; and</li>
          <li>(e) Information processed through authorized third-party integrations, including Zoom and Google email, calendar, and video meeting services.</li>
        </ol>
        <p className={p}>
          Subscribers are responsible for ensuring they have the necessary legal authority to collect, upload, and process Personal Data through the
          Services.
        </p>
        <p className={p}>
          Company will process Subscriber-controlled Personal Data only as necessary to provide the Services, comply with applicable law, or fulfill
          other documented and lawful instructions from the Subscriber.
        </p>
        <p className={p}>Company will not sell Subscriber-controlled Personal Data or use such information for unrelated advertising or marketing purposes.</p>

        <h2 id="detail" className={h2}>
          3. Data collection in detail
        </h2>

        <h3 id="collected" className={h3}>
          3a. Event types and collected data
        </h3>
        <Table head={["Event", "About students", "About adults"]} rows={collected.map((c) => [c.event, c.students, c.adults])} />
        <p className={p}>Rules for volunteers under 18:</p>
        <ul className={list}>
          {underEighteen.map((u) => (
            <li key={u}>{u}</li>
          ))}
        </ul>
        <p className={p}>
          Company doesn&apos;t collect student ID numbers, dates of birth, addresses, grades or scores, attendance, health, discipline, or special
          education information, and students never have accounts.
        </p>

        <h3 id="see" className={h3}>
          3b. Who can see it
        </h3>
        <p className={p}>Access is enforced by the database itself, not just by the app&apos;s screens, and every rule has an automated test.</p>
        <ul className={list}>
          <li>
            Families&apos; and children&apos;s details from visitor days: only the event&apos;s Hosts and Co-hosts, and the check-in team around
            event day, never with email addresses.
          </li>
          <li>
            Conference and meeting bookings: the teacher or organizer who set them up, the event&apos;s Hosts and Co-hosts, and anyone they choose
            to get booking emails.
          </li>
          <li>
            Volunteers&apos; phone numbers and email addresses: the event&apos;s Hosts, Co-hosts, and Volunteer Leads. Coordinators see them on
            event day only.
          </li>
          <li>Visiting directors: see their own registration, never other schools&apos; contact details.</li>
          <li>
            The public: sees only what the organizer publishes, such as the schedule. Families never see who else booked or registered.
          </li>
          <li>Our staff: a small number of platform administrators can access accounts to provide support. Account changes they make are logged.</li>
        </ul>
        <p className={p}>
          The full rules are on the{" "}
          <Link href={`${STUDENT_PRIVACY_PAGE.path}#see`} className={linkClass}>
            Data privacy page
          </Link>
          .
        </p>

        <h3 id="stored" className={h3}>
          3c. Who else handles it
        </h3>
        <Table head={["Service provider", "What it does and receives"]} rows={providers.map((x) => [x.name, x.does])} />
        <p className={p}>Company doesn&apos;t use advertising, analytics, or tracking services.</p>

        <h3 id="education" className={h3}>
          3d. Educational records and children&apos;s privacy
        </h3>
        <p className={p}>
          (i) FERPA. Where Company processes personally identifiable information from education records on behalf of an educational institution
          subject to the Family Educational Rights and Privacy Act (&lsquo;FERPA&rsquo;), Company will process such information solely for authorized
          educational or institutional purposes, subject to applicable law and the institution&apos;s written instructions.
        </p>
        <p className={p}>
          Where the parties rely on FERPA&apos;s school-official exception, Company will operate under the educational institution&apos;s direct
          control concerning the use and maintenance of education records and comply with applicable restrictions on use and redisclosure.
        </p>
        <p className={p}>
          (ii) COPPA. Company will comply with applicable requirements of the Children&apos;s Online Privacy Protection Act (&lsquo;COPPA&rsquo;) when
          collecting Personal Data online from children under 13 in circumstances covered by COPPA.
        </p>
        <p className={p}>
          Where legally required, Company will provide appropriate notices and obtain verifiable parental consent or other legally permitted
          authorization before collecting such information.
        </p>
        <p className={p}>
          (iii) School Authorization. Where applicable law permits an educational institution to authorize the collection of children&apos;s
          information for educational purposes, Company will limit such processing to the authorized educational use and will not use the
          information for unrelated commercial purposes.
        </p>
        <p className={p}>
          (iv) Data Protection. Company will implement reasonable administrative, technical, and organizational safeguards designed to protect
          student and children&apos;s information against unauthorized access, use, disclosure, alteration, or destruction.
        </p>
        <p className={p}>
          (v) Deletion. Subject to applicable legal retention requirements, Company will provide reasonable procedures for authorized educational
          institutions, parents, or guardians to request access to or deletion of applicable information, consistent with their respective legal
          rights.
        </p>
        <p className={p}>
          Additional educational data protection terms may apply pursuant to a separate written agreement between Company and the educational
          institution.
        </p>

        <h2 id="providers" className={h2}>
          4. Third-party service providers
        </h2>
        <p className={p}>
          Company may engage third-party service providers to support hosting, payment processing, communications, analytics, integrations, and
          other functions necessary to operate the Services.
        </p>
        <p className={p}>
          Company will require service providers processing Personal Data on its behalf to maintain appropriate confidentiality and security
          protections and to process such information only for authorized purposes.
        </p>
        <p className={p}>
          Company will not disclose Subscriber-controlled Personal Data to third parties for unrelated commercial purposes without appropriate legal
          authorization.
        </p>

        <h2 id="retention" className={h2}>
          5. Data retention and deletion
        </h2>

        <h3 id="protected" className={h3}>
          5a. How it&apos;s protected
        </h3>
        <ul className={list}>
          <li>Encryption in transit (HTTPS everywhere) and at rest (our database provider encrypts stored data).</li>
          <li>
            Database privacy rules on every table, so one school can never read another&apos;s data, and signed-out visitors can&apos;t change
            anything, checked in our own security review in October 2026.
          </li>
          <li>Private links for families and volunteers use long random keys, not guessable numbers.</li>
          <li>Files (maps, packets) are stored privately and opened through links that expire within minutes.</li>
          <li>Keys that let us make meetings in an organizer&apos;s Zoom account are encrypted before they&apos;re stored.</li>
          <li>Abuse limits: bot protection on public forms, and limits on how often links and invitations can be re-sent.</li>
          <li>Pages can&apos;t be embedded in other sites, and the app sends standard security headers.</li>
        </ul>

        <h3 id="deleted" className={h3}>
          5b. When it&apos;s deleted
        </h3>
        <p className={p}>Deletion runs automatically every day.</p>
        <Table
          head={["Information", "Deleted"]}
          rows={deleted.map((d) => [
            d.what,
            <>
              <span className="font-semibold">{d.when}</span>
              {d.note ? `. ${d.note}.` : ""}
            </>,
          ])}
        />
        <p className={p}>
          An organizer can also delete an event at any time, which removes everything attached to it right away. Copies an organizer prints,
          downloads, or copies out of the app are the school&apos;s own records, kept under the school&apos;s policies.
        </p>

        <h3 id="retention-terms" className={h3}>
          5c. Data retention and deletion
        </h3>
        <p className={p}>
          Company will retain Personal Data only for as long as reasonably necessary to provide the Services, fulfill contractual obligations, comply
          with applicable legal requirements, resolve disputes, or enforce its agreements.
        </p>
        <p className={p}>
          Upon termination of a Subscriber&apos;s account, Company will provide applicable data export or deletion procedures in accordance with its
          contractual commitments and legal obligations.
        </p>
        <p className={p}>Personal Data retained for legitimate legal or compliance purposes will remain subject to appropriate security safeguards.</p>

        <h3 id="owns" className={h3}>
          5d. Ownership and how Company uses it
        </h3>
        <ul className={list}>
          <li>The school or organization owns the information. Company acts on their instructions.</li>
          <li>Company uses it only to run their events: sign-ups, confirmations, reminders, and check-in.</li>
          <li>Company never sells it, never uses it for advertising, and never sends marketing to families, students, or volunteers.</li>
          <li>Company doesn&apos;t build profiles of students or use student information to train AI models.</li>
        </ul>

        <h2 id="incidents" className={h2}>
          6. Security incidents
        </h2>
        <p className={p}>
          Company will maintain reasonable administrative, technical, and organizational safeguards appropriate to the nature and sensitivity of the
          Personal Data processed.
        </p>
        <p className={p}>
          In the event of a confirmed security incident involving unauthorized access to or disclosure of Subscriber-controlled Personal Data, Company
          will notify affected Subscribers without undue delay, consistent with applicable law and contractual obligations.
        </p>
        <p className={p}>
          Company will take reasonable steps to investigate, contain, and remediate such incidents and cooperate with affected Subscribers regarding
          legally required notifications.
        </p>

        <h2 id="changes" className={h2}>
          7. Modification and acceptance
        </h2>
        <p className={p}>
          Company may periodically update this Privacy Policy to reflect changes in its Services, data processing practices, or applicable legal
          requirements.
        </p>
        <p className={p}>Material changes will be communicated through the Services, by email, or through another reasonable notification method.</p>
        <p className={p}>The current version of this Policy will be made available through Company&apos;s website.</p>
        <p className={p}>This Policy describes Company&apos;s privacy practices and does not independently replace or modify the parties&apos; binding contractual obligations.</p>
        <p className={p}>
          Subscribers&apos; access to and use of the Services are governed by the applicable SaaS{" "}
          <Link href={TERMS_PAGE.path} className={linkClass}>
            Terms of Service
          </Link>{" "}
          and any additional written agreements between Company and Subscriber.
        </p>

        <h2 id="contact" className={h2}>
          8. Your choices and contacting us
        </h2>
        <p className={p}>
          To ask to see, correct, or delete information about you, or with any question about this Policy, email{" "}
          <a href={`mailto:${brand.supportEmail}?subject=${encodeURIComponent("Privacy")}`} className={linkClass}>
            {brand.supportEmail}
          </a>
          . A real person replies within a day. When a school or organization gave us your information, we may pass your request to them, since
          they control it.
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}
