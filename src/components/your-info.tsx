import type { ReactNode } from "react";
import { brand } from "@/lib/brand";
import { DIRECTOR_KEEP_YEARS, HISTORY_YEARS, KEEP_DAYS } from "@/lib/trust";

// "How we handle your info": the short, plain-language page every sign-up form and confirmation email links to
// (trust signals, 2026-12-17). Its own page (src/app/your-info), and the same words in the shared window over a form
// (src/components/info-link.tsx). Keep it in step with docs/DATA-PRIVACY.md and the Data privacy page.

const link = "font-medium text-brand underline underline-offset-4";

function Section({ title, children, headingLevel }: { title: string; children: ReactNode; headingLevel: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <section className="mt-8">
      <H className="text-xl font-medium tracking-tight">{title}</H>
      <div className="mt-2 leading-7">{children}</div>
    </section>
  );
}

const ROWS: [string, string][] = [
  ["Volunteers", `${KEEP_DAYS.volunteers} days after the event`],
  ["School visits", `${KEEP_DAYS.schoolVisit} days after the event`],
  ["Conferences and meetings", `${KEEP_DAYS.conference} days after the conference ends, or after your meeting for weekly times, or right away if you cancel`],
  ["Band directors", `${DIRECTOR_KEEP_YEARS} years after the contest, so you can be invited back`],
];

/** The page's words. `headingLevel` 3 inside the shared window, whose title is the page's h2. */
export function YourInfo({ headingLevel = 2 }: { headingLevel?: 2 | 3 }) {
  return (
    <>
      <p className="leading-7">
        {brand.name} runs sign-ups and registration for the group that sent you the link. Most people don&apos;t need an
        account. Band directors confirm with a code we email, and we keep a sign-in for them so they can come back to their
        registration. We never show ads, and we never sell your details.
      </p>
      <Section title="What we ask for" headingLevel={headingLevel}>
        <p>
          Only what the organizer needs for their event, like your name, email, and phone. Some events ask for a little
          more: a child&apos;s name, teacher, and grade for school visits, a child&apos;s name and an optional note for
          conferences, your band and school for contests, and the age of volunteers under 18.
        </p>
      </Section>
      <Section title="Who sees it" headingLevel={headingLevel}>
        <p>
          The organizer running the event and the people helping them. Helpers on the day see phone numbers only on event
          day, and door staff at a school visit only from the day before. Other volunteers and families never see your
          details.
        </p>
      </Section>
      <Section title="What we email you" headingLevel={headingLevel}>
        <p>
          About the event you signed up for: your confirmation, a reminder the day before (not for band directors), any
          change, a file, or an urgent message from the organizer. Groups that keep your details longer (below) may invite
          you back. No newsletters and no marketing.
        </p>
      </Section>
      <Section title="When it's deleted" headingLevel={headingLevel}>
        <dl>
          {ROWS.map(([who, when]) => (
            <div key={who} className="border-t border-border py-3">
              <dt className="font-medium">{who}</dt>
              <dd className="mt-1">{when}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3">
          Your confirmation email gives your exact date. Two things are kept longer: groups that track volunteers keep
          adults&apos; names, emails, and shift counts for {HISTORY_YEARS} years, and the permission given for each volunteer
          under 18 is kept permanently, as proof.
        </p>
      </Section>
      <Section title="Who owns it" headingLevel={headingLevel}>
        <p>The group running the event. We store it for them, in the United States.</p>
      </Section>
      <Section title="Questions?" headingLevel={headingLevel}>
        <p>
          Ask the organizer, or email{" "}
          <a href={`mailto:${brand.supportEmail}`} className={link}>
            {brand.supportEmail}
          </a>
          . A real person replies within a day.
        </p>
        <p className="mt-3">
          {/* STUDENT_PRIVACY_PAGE in src/lib/audiences.ts, written out: that file reaches sponsor code (sponsor-scope check). */}
          <a href="/student-data-privacy" className={link}>
            Read the full details on our Data privacy page
          </a>
        </p>
      </Section>
    </>
  );
}
