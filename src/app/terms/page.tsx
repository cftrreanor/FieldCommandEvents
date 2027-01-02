import type { Metadata } from "next";
import Link from "next/link";
import { HeaderBar, headerLinkClass } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { PRIVACY_POLICY_PAGE } from "@/lib/audiences";
import { brand } from "@/lib/brand";

// The Terms of Service (owner and attorney, 2026-12-29): the starter draft with the attorney's four changes, word for
// word. Changing this wording needs the attorney, unless the owner says otherwise (Section 8's refund line, owner,
// 2027-01-01). Change EFFECTIVE whenever the Terms change (Section 17 promises 30
// days' notice of material changes).

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `The agreement between ${brand.legalName} and the schools and organizations that use ${brand.name}.`,
  alternates: { canonical: "/terms" },
};

/** When this version took effect. Change it whenever the Terms change. */
const EFFECTIVE = "February 1, 2027";

const h2 = "mt-12 scroll-mt-20 text-2xl font-medium leading-tight tracking-tight sm:text-3xl";
const p = "mt-3 leading-7";
const list = "mt-3 list-disc space-y-2 pl-5 leading-7";
const ordered = "mt-3 list-decimal space-y-2 pl-5 leading-7";
const linkClass = "font-medium text-brand underline underline-offset-4";

const contents = [
  ["agreement", "1. Agreement to these Terms"],
  ["definitions", "2. Definitions"],
  ["accounts", "3. Accounts"],
  ["responsibilities", "4. Subscriber responsibilities"],
  ["participants", "5. Participants and minors"],
  ["acceptable-use", "6. Acceptable use"],
  ["integrations", "7. Third-party integrations"],
  ["fees", "8. Fees and payment"],
  ["data", "9. Data and privacy"],
  ["ip", "10. Intellectual property and feedback"],
  ["availability", "11. Availability and changes to the Services"],
  ["termination", "12. Term, suspension, and termination"],
  ["disclaimers", "13. Disclaimers"],
  ["liability", "14. Limitation of liability"],
  ["indemnification", "15. Indemnification"],
  ["disputes", "16. Governing law and disputes"],
  ["changes", "17. Changes to these Terms"],
  ["contact", "18. Contact"],
] as const;

function H2({ id }: { id: (typeof contents)[number][0] }) {
  const label = contents.find(([k]) => k === id)![1];
  return (
    <h2 id={id} className={h2}>
      {label}
    </h2>
  );
}

const email = (
  <a href={`mailto:${brand.supportEmail}`} className={linkClass}>
    {brand.supportEmail}
  </a>
);

const privacyLink = (
  <Link href={PRIVACY_POLICY_PAGE.path} className={linkClass}>
    Privacy Policy
  </Link>
);

export default function TermsPage() {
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
        <h1 className="text-4xl font-medium leading-tight tracking-tight sm:text-5xl">Terms of Service</h1>
        <p className="mt-3 text-sm text-muted">Effective {EFFECTIVE}</p>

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

        <H2 id="agreement" />
        <p className={p}>
          These Terms of Service (&ldquo;Terms&rdquo;) are an agreement between {brand.legalName} (&ldquo;Company,&rdquo; &ldquo;we,&rdquo;
          &ldquo;us,&rdquo; or &ldquo;our&rdquo;) and the organization or person who creates an account (&ldquo;Subscriber&rdquo; or
          &ldquo;you&rdquo;). By creating an account or using the Services, you agree to these Terms and to our {privacyLink}. If you accept on
          behalf of an organization, you confirm you have authority to bind it.
        </p>

        <H2 id="definitions" />
        <ul className={list}>
          <li>
            <strong>Services:</strong> the {brand.name} website, web application, emails, and related features.
          </li>
          <li>
            <strong>Subscriber:</strong> the school, district, PTO, booster club, nonprofit, business, or other organization (or person) with an
            account.
          </li>
          <li>
            <strong>Authorized Users:</strong> people a Subscriber invites to help run its events, such as Hosts, Co-hosts, Volunteer Leads, and
            Coordinators.
          </li>
          <li>
            <strong>Participants:</strong> people who sign up, register, book, or check in through a Subscriber&rsquo;s event links, such as
            families, volunteers, visiting directors, and guests. Participants don&rsquo;t make accounts.
          </li>
          <li>
            <strong>Subscriber Data:</strong> information that a Subscriber, its Authorized Users, or Participants enter into the Services for the
            Subscriber&rsquo;s events.
          </li>
        </ul>

        <H2 id="accounts" />
        <ul className={list}>
          <li>You must give accurate information and keep it up to date.</li>
          <li>
            You are responsible for everything done under your account and by your Authorized Users, and for keeping access to your email account
            secure, since sign-in is by emailed link.
          </li>
          <li>Tell us at once at {email} if you believe your account has been used without permission.</li>
          <li>You must be at least 18 to create an account.</li>
        </ul>

        <H2 id="responsibilities" />
        <ul className={list}>
          <li>You decide what information your events collect and who on your team can see it, using the settings the Services provide.</li>
          <li>
            You are responsible for having the legal authority, notices, and consents needed to collect and use Subscriber Data, including any
            required under FERPA, COPPA, state student privacy laws, or your own policies.
          </li>
          <li>You are responsible for the content you publish, such as event descriptions, documents, sponsor listings, and messages.</li>
          <li>Copies of Subscriber Data that you print, download, or copy out of the Services are your own records, kept under your own policies.</li>
        </ul>

        <H2 id="participants" />
        <ul className={list}>
          <li>
            Participants use the Services only through a Subscriber&rsquo;s event, and the Subscriber is responsible for its event and its
            relationship with its Participants.
          </li>
          <li>
            Volunteers under 13 may be registered only by a parent or legal guardian. Volunteers under 18 must have appropriate parental or guardian
            permission. Subscriber is responsible for obtaining required permissions and consents, without limiting Company&rsquo;s independent
            obligations under applicable privacy laws. Company does not independently verify ages or parental authority.
          </li>
          <li>
            Students don&rsquo;t have accounts. Where an event asks for a child&rsquo;s information, it is limited to what that event needs, as
            described in our {privacyLink}.
          </li>
        </ul>

        <H2 id="acceptable-use" />
        <p className={p}>You and your Authorized Users agree not to:</p>
        <ol className={ordered}>
          <li>Break any law, or use the Services to harass, threaten, or discriminate against anyone.</li>
          <li>
            Collect information the Services don&rsquo;t ask for, such as Social Security numbers, health records, or payment card numbers, in
            free-text fields.
          </li>
          <li>Send spam or messages unrelated to your events through the Services.</li>
          <li>
            Try to get into accounts or data that aren&rsquo;t yours, test our security without our written permission, or disrupt the Services.
          </li>
          <li>Copy, resell, or reverse engineer the Services, or use automated tools to scrape them.</li>
          <li>Upload anything that infringes someone else&rsquo;s rights or contains malware.</li>
        </ol>

        <H2 id="integrations" />
        <ul className={list}>
          <li>
            You may connect accounts from other services, such as Zoom or Google, to have the Services make video meetings for
            your bookings. When you connect one, you authorize us to act in that account only as described on our help pages and in our{" "}
            {privacyLink}.
          </li>
          <li>
            Your use of a connected service is also governed by that service&rsquo;s own terms. We aren&rsquo;t responsible for its availability,
            actions, or changes.
          </li>
          <li>
            You can disconnect at any time in the Services or in the other service. Meetings already made stay in your account with that service.
          </li>
        </ul>

        <H2 id="fees" />
        <ul className={list}>
          <li>Some plans are free, including pilots. Paid plans are billed to the Subscriber at the prices shown when you choose them.</li>
          <li>
            Packages are billed in advance, and event passes are paid once. You can cancel any time from your Account page, which shows what
            you&rsquo;ll get back before you confirm. Otherwise, payments are non-refundable except where required by law or stated in an order
            form.
          </li>
          <li>We may change prices with at least 30 days&rsquo; notice; a change takes effect at your next billing period.</li>
          <li>Participants never pay us to sign up, register, or book.</li>
        </ul>

        <H2 id="data" />
        <ul className={list}>
          <li>
            Subscriber Data belongs to the Subscriber. You give us permission to host, process, and display it only to provide the Services to you,
            as described in our {privacyLink} and any written data protection agreement between us.
          </li>
          <li>
            Our {privacyLink} explains what we collect, who can see it, who helps us run the Services, and when it is deleted. It is part of these
            Terms.
          </li>
          <li>We don&rsquo;t sell Subscriber Data, use it for advertising, or send marketing to Participants.</li>
          <li>
            Where a district signs a student data privacy agreement with us, that agreement controls if it conflicts with these Terms.
          </li>
          <li>
            Company will maintain commercially reasonable administrative, technical, and physical safeguards to protect Subscriber Data and will
            notify affected Subscribers of confirmed data breaches as required by applicable law. Where applicable, Company will process student
            data under the Subscriber&rsquo;s direct control and solely for authorized educational or event-related purposes.
          </li>
        </ul>

        <H2 id="ip" />
        <ul className={list}>
          <li>
            We own the Services, including the software, design, and our trademarks. These Terms give you a limited, non-exclusive,
            non-transferable right to use the Services for your events while your account is active.
          </li>
          <li>If you send us ideas or feedback, we may use them without owing you anything.</li>
        </ul>

        <H2 id="availability" />
        <ul className={list}>
          <li>
            We work to keep the Services available and reliable, but we don&rsquo;t promise they will be uninterrupted or error-free.
          </li>
          <li>
            We may add, change, or remove features. If a change takes away something material from a paid plan, we will tell you in advance and
            offer a prorated refund upon written request.
          </li>
        </ul>

        <H2 id="termination" />
        <ul className={list}>
          <li>These Terms apply while you use the Services.</li>
          <li>You may close your account at any time by contacting us.</li>
          <li>
            We may suspend or close an account that breaks these Terms or puts the Services or other people at risk. Where we reasonably can, we
            will tell you first and give you a chance to fix the problem.
          </li>
          <li>
            When an account closes, its Subscriber Data is deleted 90 days later, as our {privacyLink} describes. Before then, you may ask us for
            an export.
          </li>
          <li>Sections 9, 10, and 13 to 16 continue after these Terms end.</li>
        </ul>

        <H2 id="disclaimers" />
        <p className={p}>
          THE SERVICES ARE PROVIDED &ldquo;AS IS&rdquo; AND &ldquo;AS AVAILABLE.&rdquo; TO THE EXTENT THE LAW ALLOWS, WE DISCLAIM ALL WARRANTIES,
          EXPRESS OR IMPLIED, INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. YOU ARE RESPONSIBLE FOR YOUR
          EVENTS, INCLUDING SUPERVISION, SAFETY, AND ANY DECISIONS MADE USING INFORMATION IN THE SERVICES.
        </p>

        <H2 id="liability" />
        <p className={p}>
          TO THE EXTENT THE LAW ALLOWS, NEITHER PARTY IS LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR LOST
          PROFITS OR DATA. OUR TOTAL LIABILITY FOR ANY CLAIM ABOUT THE SERVICES IS LIMITED TO THE GREATER OF THE FEES YOU PAID US IN THE 12 MONTHS
          BEFORE THE CLAIM OR $100. These limitations apply regardless of the legal theory asserted, except to the extent prohibited by applicable
          law. Subscriber&rsquo;s indemnification obligations are not subject to these limitations. Any separate liability limitations expressly
          negotiated in a signed data protection agreement shall control.
        </p>

        <H2 id="indemnification" />
        <p className={p}>
          You will defend and indemnify Company against claims from third parties arising from Subscriber Data you had no right to collect or
          share, content you published, or your breach of these Terms. Public school districts: this applies only to the extent your state law
          allows.
        </p>

        <H2 id="disputes" />
        <p className={p}>
          These Terms are governed by the laws of the State of Texas, without regard to its conflict of laws rules, and the Federal Arbitration
          Act.
        </p>
        <p className={p}>
          <strong>(a) Informal resolution first.</strong> Before starting arbitration or a court case, a party must send the other a written notice
          of the dispute, describing it and the relief sought, by email (to {brand.supportEmail} for Company, or to the Subscriber&rsquo;s account
          email). The parties will try in good faith to resolve it for 30 days after the notice.
        </p>
        <p className={p}>
          <strong>(b) Binding arbitration.</strong> If the dispute isn&rsquo;t resolved within that time, it will be settled by binding arbitration
          administered by the American Arbitration Association under its Commercial Arbitration Rules, or its Consumer Arbitration Rules where
          those rules are required to apply, before one arbitrator, in Collin County, Texas, or by video. The arbitrator&rsquo;s decision is
          final, and judgment on it may be entered in any court with jurisdiction. Each party pays its own attorneys&rsquo; fees, and the parties
          share the arbitration fees equally, unless the arbitrator decides otherwise or the rules require otherwise.
        </p>
        <p className={p}>
          <strong>(c) Individual claims only.</strong> Disputes are resolved only on an individual basis, not as a class, collective, or
          representative action, and the arbitrator may not combine more than one party&rsquo;s claims.
        </p>
        <p className={p}>
          <strong>(d) Exceptions.</strong> Either party may (1) bring an individual claim in small claims court, or (2) ask a court for an
          injunction to stop the misuse of its intellectual property, data, or the Services. Any such court case will be brought in the state or
          federal courts in Collin County, Texas.
        </p>
        <p className={p}>
          <strong>(e) Opting out.</strong> A Subscriber may opt out of arbitration by emailing {brand.supportEmail} within 30 days after first
          accepting these Terms. Disputes with a Subscriber who opts out are brought in the courts in (d).
        </p>
        <p className={p}>
          <strong>(f) Public entities.</strong> Where a public school district or governmental entity is legally prohibited from accepting
          arbitration, governing law, venue, indemnification, or other contractual provisions, those provisions shall apply only to the extent
          permitted by applicable law. Nothing in these Terms waives governmental immunity or mandatory statutory protections.
        </p>

        <H2 id="changes" />
        <p className={p}>
          We may update these Terms. We will post the new version with its effective date, and tell Subscribers of material changes by email or in
          the Services at least 30 days before they take effect. Using the Services after that means you accept the change.
        </p>

        <H2 id="contact" />
        <p className={p}>
          {brand.legalName}, {brand.city}, {brand.region}. Email {email}. A real person replies within a day.
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}
