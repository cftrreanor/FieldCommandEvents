import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { HeaderBar, headerLinkClass } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { CONFERENCES_PAGE, MEETINGS_PAGE, STUDENT_PRIVACY_PAGE, audiences } from "@/lib/audiences";
import { brand } from "@/lib/brand";
import { ADULT_SIGNS_UP_UNDER } from "@/lib/group-signup";
import { SPONSOR_PROMISE } from "@/lib/sponsors";

// The header, menu, and footer link to Prices once the owner switches that page on (src/lib/site-pricing.ts).
export const revalidate = 60;

// The public answer to "how do you handle student data?", for district
// technology and legal teams. Keep it in step with docs/DATA-PRIVACY.md; every
// statement must match what the database actually does.

export const metadata: Metadata = {
  title: "Data Privacy",
  description: `What ${brand.name} collects about students, families, volunteers, and organizers, who can see it, where it's stored, and when it's deleted.`,
  alternates: { canonical: STUDENT_PRIVACY_PAGE.path },
};

/** Shown at the top, for reviewers. Change it whenever this page changes. */
const UPDATED = "December 17, 2026";

const linkClass = "font-medium text-brand underline underline-offset-4";

const glance: { key: string; text: ReactNode }[] = [
  { key: "none", text: "Band contests, group festivals, fairs, and meetings ask for no student information." },
  { key: "needs", text: "Where an event needs it: a child's name, and only what that event needs, like a teacher and grade or a volunteer's age" },
  {
    key: "deleted",
    text: (
      <>
        Deleted on a schedule, most within 10 to 30 days after the event. A few records are{" "}
        <a href="#deleted" className={linkClass}>
          kept longer
        </a>
        , including a permanent record of permission for each volunteer under 18.
      </>
    ),
  },
  { key: "owned", text: "Owned by your school or organization, never sold, and never used for ads" },
  { key: "stored", text: "Stored in the United States, with access rules enforced inside the database" },
];

const sectionLinks = [
  ["collect", "What we collect"],
  ["see", "Who can see it"],
  ["deleted", "When it's deleted"],
  ["owns", "Who owns it"],
  ["sponsors", "Sponsors on event pages"],
  ["stored", "Where it's stored"],
  ["cookies", "Cookies and IP addresses"],
  ["protected", "How it's protected"],
  ["agreements", "Data privacy agreements"],
] as const;

const collected = [
  {
    event: `${audiences.bands.name} and group festivals`,
    students: "None, only headcounts",
    adults:
      "Directors' and assistant directors' names, the head director's email address and phone number, the school's address and contact email, any accessibility or staging needs, and meal orders with an optional meal note",
  },
  {
    event: audiences.volunteers.name,
    students:
      "Volunteers under 18: their name with the last name cut to its initial (like Maya O.), their age as entered (to match shifts with a minimum age), and their own email address and phone number if whoever signs them up adds them. See the rules below",
    adults:
      "Volunteers' names, email addresses, and phone numbers, shift check-in times, and what they signed up to bring, and for anyone under 18, the name and email address of whoever signed them up and the words they confirmed",
  },
  { event: audiences.fairs.name, students: "None", adults: "Booth partners' contact name, email address, and phone number" },
  {
    event: audiences.parents.name,
    students: "Each child's name, teacher, and grade",
    adults:
      "Each adult's first and last name, the registering parent's email address and optional phone number, door check-in times and who checked each adult in, and whether a Host asked the door to send an adult to the front office (yes or no, with who set it and when, and no reason)",
  },
  {
    event: CONFERENCES_PAGE.name,
    students: "The child's name, the parent's optional note to the teacher, and whether the meeting took place",
    adults: "Up to four parents' names and email addresses, with optional phone numbers, and for phone calls, the number the teacher calls",
  },
  {
    event: MEETINGS_PAGE.name,
    students: "None asked for (anyone with the link can book, so a student may book for themselves)",
    adults: "Up to four people's names and email addresses, with optional phone numbers, an optional note about what to talk about, and for phone calls, the number to call",
  },
  {
    event: "Organizer, team, and director sign-in accounts",
    students: "None",
    adults: "Name, email address, optional phone number, and sign-in history",
  },
  {
    event: "Feedback and requests sent to us",
    students: "None asked for",
    adults:
      "Feedback: what you write, the page, your browser, an optional screenshot, and an email address for our reply. If you're signed in, your name and account are included. Requests from our website's pilot sign-up and pricing forms: name, email address, group name, and what you asked about. Requests from a sign-up offer page like /tmea: name, email address, school, an optional phone number, program, role, and the package picked, with no student information",
  },
];

/** The rules for volunteers under 18, under the table (full sentences). */
const underEighteen = [
  `Only an adult can sign up a volunteer under ${ADULT_SIGNS_UP_UNDER}. We go by the age entered on the form and don't ask for proof.`,
  `Volunteers ${ADULT_SIGNS_UP_UNDER} to 17 who sign up on their own give a parent or guardian's email and cell phone instead of their own.`,
  "An adult signing up someone under 18 can add that volunteer's own email and phone, or leave them out. A volunteer under 18 who signs up another volunteer under 18 gives that volunteer's own email.",
  "Whoever signs up someone under 18 confirms they're the parent or guardian, or have a parent or guardian's permission. A teen signing up alone confirms a parent or guardian said yes. We keep a record of that permanently, as proof of permission.",
];

/** What's deleted and when. Only the time (`when`) is bold; `note` is a plain sentence after it. */
const deleted: { what: string; when: string; note?: string }[] = [
  {
    what: "Families' and children's details from visitor registration and check-in, including check-in times and front-office marks, and the visitor check-in report",
    when: "30 days after the event",
  },
  {
    what: "Parent-teacher conference and meeting bookings",
    when: "30 days after the conference or meeting, or for weekly hours, 30 days after each meeting, and right away when it's canceled",
  },
  {
    what: "Volunteers' details, including volunteers under 18: names, ages, email addresses, phone numbers, check-in times, and what they signed up to bring",
    when: "10 days after the event, or right away when they cancel everything they signed up for (once anyone they signed up has canceled too)",
  },
  {
    what: "A record of the permission given for each volunteer under 18: the volunteer's name with the last name cut to its initial, the event, the name and email address of whoever signed them up, the date and time, and the exact words they confirmed",
    when: "Kept permanently",
    note: "As proof of permission",
  },
  {
    what: "Only for organizers with volunteer tracking, and only for volunteers who signed up while it was on: adult volunteers' names, email addresses, and how many shifts they signed up for and checked in to (the organizer's volunteer history)",
    when: "2 years after their last event, or right away when the organizer removes them",
  },
  { what: "Files shared with an event", when: "30 days after the event" },
  { what: "Booth partners' contact details", when: "15 months after the event" },
  {
    what: "Band and group directors' contact details, their accessibility and staging needs, and their meal note",
    when: "2 years after the event, or 30 days after it if the director asks",
    note: "So a contest can invite them back",
  },
  {
    what: "Feedback sent to us, including any screenshot",
    when: "1 year after it's sent",
    note: "The copies in our issue tracker and team email are deleted by hand once we've dealt with them",
  },
  { what: "Requests from our website's pilot sign-up and pricing forms, and from a sign-up offer page like /tmea", when: "1 year after they're sent", note: "A request that became an account stays with the account" },
  { what: "Records of the emails we sent", when: "14 to 180 days after sending, or sooner when the details they were about are deleted" },
  { what: "Organizer and team sign-in accounts and their sign-in history", when: "90 days after the organizer's account is closed" },
  { what: "Directors' sign-in accounts", when: "With their contact details, unless they also help run an event, or when they ask" },
  {
    what: "Totals without names for visitor days: how many families, adults, and children registered, how many adults checked in, and how many were sent to the front office",
    when: "Kept with the event",
  },
  { what: "A closed account and everything in it, except the permission records for volunteers under 18", when: "90 days after it's closed" },
];

const providers = [
  { name: "Supabase", does: "Database, sign-in, and file storage, in the United States" },
  { name: "Vercel", does: "Hosts the website and app, with short-term logs" },
  { name: "Resend", does: "Sends confirmation and reminder emails" },
  {
    name: "Sentry",
    does: "Tells us when something breaks. Email addresses, phone numbers, private links, form contents, and any records quoted in an error message are removed first",
  },
  { name: "Cloudflare Turnstile", does: "The “not a robot” check on public forms, using the visitor's IP address and browser signals" },
  {
    name: "GitHub",
    does: "Tracks feedback we're working on. It gets what someone wrote, the page, the kind of device, and whether they were signed in, with their role, never their name, email address, or screenshot",
  },
  { name: "Google Maps Platform", does: "Venue address search for organizers, with no personal information" },
];

const h2 = "text-2xl font-medium leading-tight tracking-tight sm:text-3xl";
const h3 = "mt-6 text-lg font-semibold";
const bullets = "mt-2 list-disc space-y-2 pl-5 leading-7";

/** Student data privacy: the facts a district asks for before signing up. */
export default function StudentDataPrivacyPage() {
  return (
    <div className="flex flex-1 flex-col">
      <HeaderBar maxWidth="max-w-4xl">
        <Link href="/" className={`hidden sm:block ${headerLinkClass}`}>
          All kinds of events
        </Link>
        <Link href="/login" className={headerLinkClass}>
          Sign in
        </Link>
      </HeaderBar>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-sm font-medium text-muted">{STUDENT_PRIVACY_PAGE.name}</p>
        <h1 className="mt-2 text-4xl font-medium leading-tight tracking-tight sm:text-5xl">Only what each event needs</h1>
        <p className="mt-4 max-w-2xl text-lg leading-8 text-muted">
          Band contests, group festivals, fairs, and meetings ask for no student information. Where an event needs it, it&apos;s limited to a child&apos;s name and what that
          event needs, like a teacher and grade for a visitor day or a volunteer&apos;s age, and most of it is deleted 10 to 30 days after the event.
        </p>
        <p className="mt-3 text-sm text-muted">Last updated {UPDATED}</p>

        <section aria-labelledby="glance" className="mt-10 rounded-lg border border-border bg-surface p-6 sm:p-8">
          <h2 id="glance" className="text-xl font-semibold">
            At a glance
          </h2>
          <ul className="mt-4 space-y-2 leading-7">
            {glance.map((g) => (
              <li key={g.key} className="flex gap-2">
                <span aria-hidden className="text-success">
                  ✓
                </span>
                <span>{g.text}</span>
              </li>
            ))}
          </ul>
          <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {sectionLinks.map(([id, label]) => (
              <a key={id} href={`#${id}`} className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline">
                {label}
              </a>
            ))}
          </nav>
        </section>

        <section id="collect" className="mt-12 scroll-mt-20">
          <h2 className={h2}>What we collect</h2>
          <ul className="mt-6 divide-y divide-border rounded-lg border border-border">
            {collected.map((c) => (
              <li key={c.event} className="grid gap-2 p-4 sm:grid-cols-[1fr_1fr_1.8fr] sm:gap-6">
                <h3 className="font-semibold">{c.event}</h3>
                <span>
                  <span className="block text-xs font-medium uppercase tracking-wide text-muted">About students</span>
                  {c.students}
                </span>
                <span>
                  <span className="block text-xs font-medium uppercase tracking-wide text-muted">About adults</span>
                  {c.adults}
                </span>
              </li>
            ))}
          </ul>
          <h3 className="mt-6 font-semibold">Volunteers under 18</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 leading-7">
            {underEighteen.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
          <p className="mt-4 leading-7 text-muted">
            We never collect student ID numbers, dates of birth, home addresses, report-card grades or test scores, school attendance, or health,
            discipline, or special education information, and students never have accounts.
          </p>
          <p className="mt-3 leading-7 text-muted">
            Three optional boxes could invite health details: a band&apos;s accessibility or staging needs, a band&apos;s meal note, and a
            parent&apos;s note to a teacher. Each one asks people to leave health details out.
          </p>
        </section>

        <section id="see" className="mt-12 scroll-mt-20">
          <h2 className={h2}>Who can see it</h2>
          <p className="mt-3 leading-7">Hosts and Co-hosts run an event. Volunteer Leads and Coordinators help on the day.</p>

          <h3 className={h3}>Families and children</h3>
          <ul className={bullets}>
            <li>
              Children&apos;s and families&apos; details from visitor days: the event&apos;s Hosts and Co-hosts while the details are kept (a Co-host
              of just that one event, until 10 days after it). The door team sees families&apos; names, children, and phone numbers only from the day
              before the event through the event day (Volunteer Leads), or on the event day (Coordinators), and never email addresses.
            </li>
            <li>
              Visitor lists and the visitor check-in report: only the event&apos;s Hosts and Co-hosts can download the lists or open the report. The
              visitor list has each adult&apos;s name with their children&apos;s names, for the school&apos;s own visitor system.
            </li>
            <li>
              &ldquo;Send to the front office&rdquo; on visitor days: a yes or no on one adult, with who set it and when, and no reason. Only Hosts and
              Co-hosts set or clear it. Hosts, Co-hosts, and the door team see it at the door, as a note asking that adult to go to the front office.
            </li>
            <li>Families never see who else registered or booked.</li>
          </ul>

          <h3 className={h3}>Volunteers</h3>
          <ul className={bullets}>
            <li>Volunteers&apos; phone numbers and email addresses: Hosts, Co-hosts, and Volunteer Leads. Coordinators see them on event day only.</li>
            <li>
              Whoever signs up someone with no email of their own on the sign-up page, like a parent signing up a child, sees, switches, and
              cancels that person&apos;s shifts with their own private link, and gets their reminder.
            </li>
            <li>
              Permission records for volunteers under 18: the event&apos;s Hosts and Co-hosts, and its Volunteer Leads until 10 days after it. No one
              can change or delete them.
            </li>
            <li>
              Items to bring: who&apos;s bringing what, and their note (like &ldquo;Brownies&rdquo;): the event&apos;s Hosts and Co-hosts,
              and its Volunteer Leads. The sign-up page shows only how many of each item are still needed, never a name or a note.
            </li>
            <li>
              An organizer&apos;s volunteer history (who volunteered and how many shifts they kept): that organizer&apos;s Hosts and Co-hosts, and the
              Co-hosts and Volunteer Leads of any of its events until 10 days after their event. Never other organizers.
            </li>
            <li>A Co-host of one event sees only that event, plus the organizer&apos;s volunteer history, and only until 10 days after it.</li>
          </ul>

          <h3 className={h3}>Bookings and email notices</h3>
          <ul className={bullets}>
            <li>
              Conference and meeting bookings, notes, and the number to call for phone calls: the teacher or organizer who set them up, the
              event&apos;s Hosts and Co-hosts, and anyone they choose to get booking emails (the booking page tells families). Hosts and Co-hosts can
              reschedule or cancel.
            </li>
            <li>
              Email notices: the event&apos;s Hosts and Co-hosts choose who gets booking, registration, and volunteer sign-up emails, including
              Volunteer Leads and up to five other email addresses. These emails can include a child&apos;s name.
            </li>
          </ul>

          <h3 className={h3}>Directors and copied events</h3>
          <ul className={bullets}>
            <li>Visiting directors see their own registration, never other schools&apos; contact details.</li>
            <li>
              Duplicating an event never copies volunteers, families, children, bands, or bookings. It copies the event&apos;s setup, including the
              contact person for directors, maps and documents, and Coordinators. A Coordinator who isn&apos;t already on the team gets no access until
              they accept their invitation.
            </li>
          </ul>

          <h3 className={h3}>Our staff</h3>
          <ul className={bullets}>
            <li>Feedback and requests sent to us: only our staff</li>
            <li>A small number of our team can see accounts to give support, and changes they make are logged.</li>
          </ul>

          <p className="mt-6 leading-7 text-muted">These rules are enforced inside the database, with an automated test for each one.</p>
        </section>

        <section id="deleted" className="mt-12 scroll-mt-20">
          <h2 className={h2}>When it&apos;s deleted</h2>
          <p className="mt-3 leading-7">
            Deletion runs automatically every day. The Account Host can also delete an event at any time. Permission records for volunteers under 18
            are kept even then.
          </p>
          <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
            {deleted.map((d) => (
              <li key={d.what} className="grid gap-1 p-4 sm:grid-cols-[1fr_16rem] sm:gap-6">
                <span>
                  <span className="sr-only">What: </span>
                  {d.what}
                </span>
                <span>
                  <span className="sr-only">When: </span>
                  <span className="font-semibold">{d.when}</span>
                  {d.note && <span className="block text-sm leading-6 text-muted">{d.note}.</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 leading-7 text-muted">
            Emails and calendar invites we send live in each recipient&apos;s own inbox and calendar, and anything your staff print or download,
            like visitor lists and the visitor check-in report, is your school&apos;s own record, kept under your policies.
          </p>
        </section>

        <section id="owns" className="mt-12 scroll-mt-20">
          <h2 className={h2}>Who owns it</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 leading-7">
            <li>The school or organization running the event owns the information, and we store it for them.</li>
            <li>We use it only to run their event: sign-ups, confirmations, reminders, and check-in.</li>
            <li>
              We never sell it,{" "}
              <a href="#sponsors" className="font-medium text-brand underline underline-offset-4">
                never show ads
              </a>
              , and never send marketing to families, students, or volunteers.
            </li>
          </ul>
        </section>

        <section id="sponsors" className="mt-12 scroll-mt-20">
          <h2 className={h2}>Sponsors on event pages</h2>
          <p className="mt-3 leading-7">{SPONSOR_PROMISE}</p>
          <ul className="mt-4 list-disc space-y-2 pl-5 leading-7">
            <li>
              What they show: a &ldquo;Presented by&rdquo; line under the event&apos;s name, a thank-you section, and on the day, one line on the
              live page
            </li>
            <li>Never on sign-up or registration pages, private links, or in emails</li>
            <li>
              Organizers find and arrange their own sponsors. We never sell or place sponsorships, and sponsors&apos; payments never go through {brand.name}.
            </li>
            <li>Sponsor logos are stored and served by us, so loading the page never contacts a sponsor.</li>
            <li>Nothing counts or tracks who sees or taps a sponsor. A sponsor&apos;s link opens their own website, which has its own privacy rules.</li>
            <li>Families&apos; and students&apos; information is never shared with sponsors.</li>
          </ul>
        </section>

        <section id="stored" className="mt-12 scroll-mt-20">
          <h2 className={h2}>Where it&apos;s stored, and who helps us run the service</h2>
          <p className="mt-3 leading-7">
            Data is stored in the United States. These providers handle it only to run the service. We don&apos;t use advertising, analytics,
            or tracking services. Our website counts its own visits, with no names, cookies, or IP addresses.
          </p>
          <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
            {providers.map((p) => (
              <li key={p.name} className="grid gap-1 p-4 sm:grid-cols-[12rem_1fr] sm:gap-6">
                <span className="font-semibold">{p.name}</span>
                <span>{p.does}</span>
              </li>
            ))}
          </ul>
        </section>

        <section id="cookies" className="mt-12 scroll-mt-20">
          <h2 className={h2}>Cookies and IP addresses</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 leading-7">
            <li>
              The only cookies keep people signed in, remember whether a band director folded away their contest information, keep the try-it demo
              on our website working, and let a volunteer&apos;s phone remember the sign-ups they made for up to 6 months.
            </li>
            <li>
              Your browser also keeps a few small choices on your device, like a closed notice or a folded section. Our visitor count keeps a note in
              that browser tab so a visit is only counted once. These notes aren&apos;t sent to us.
            </li>
            <li>
              Your IP address is used for the &ldquo;not a robot&rdquo; check, to stop the same form being sent over and over, in sign-in security
              records, and in short-term hosting logs. It&apos;s never used for ads or tracking.
            </li>
          </ul>
        </section>

        <section id="protected" className="mt-12 scroll-mt-20">
          <h2 className={h2}>How it&apos;s protected</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 leading-7">
            <li>Encrypted while it&apos;s sent, and stored by our database provider with encryption at rest</li>
            <li>Database rules that keep each organizer&apos;s information separate, checked in our own security review in October 2026</li>
            <li>Private links for families and volunteers that use long random keys</li>
            <li>Shared files opened through private links that expire within minutes</li>
            <li>Bot protection and sending limits on public forms</li>
          </ul>
        </section>

        <section id="agreements" className="mt-12 scroll-mt-20 rounded-lg border border-border bg-surface p-6 sm:p-8">
          <h2 className={h2}>Data privacy agreements</h2>
          <p className="mt-3 leading-7">
            We work with districts on their data privacy agreements, including the Texas Student Privacy Alliance&apos;s agreement. Email us
            and a person on our team will send our district packet and answer your team&apos;s questions.
          </p>
          <a
            href={`mailto:${brand.supportEmail}?subject=${encodeURIComponent("Data privacy agreement")}`}
            className="mt-6 inline-flex min-h-11 items-center rounded-md bg-brand px-5 font-semibold text-brand-foreground hover:bg-brand-hover"
          >
            Email {brand.supportEmail}
          </a>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
