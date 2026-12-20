import { brand } from "@/lib/brand";
import type { EventInfo } from "@/lib/your-info";
import { INFO_INTRO, PRIVACY_POLICY_PATH, ROLE_SECTION, SECTIONS, STORAGE_LINE, type Answer, type InfoSection } from "@/lib/your-info-words";

// "How we handle your info" (design review 2026-12-18-your-info-by-event). With an event: that person's four answers,
// the promise, and who to ask, on one phone screen, then "How it works for other people at events" closed. With no
// event: every task's four answers. Its own page (src/app/your-info) and the shared window over a form
// (src/components/info-link.tsx). Words: src/lib/your-info-words.ts.

const link = "font-medium text-brand underline underline-offset-4";
const tap = `${link} inline-flex min-h-11 items-center`;

/** The answers, each label run in bold so the four fit one phone screen. */
function Answers({ answers }: { answers: Answer[] }) {
  return (
    <div className="flex flex-col gap-2 leading-[1.45]">
      {answers.map((a) => {
        const [before, after] = a.strong ? a.text.split("{date}") : [a.text, undefined];
        return (
          <p key={a.label}>
            <span className="font-semibold">{a.label}.</span> {before}
            {a.strong && (
              <>
                <strong className="font-semibold">{a.strong}</strong>
                {after}
              </>
            )}
          </p>
        );
      })}
    </div>
  );
}

function Section({ section: s, back, inWindow }: { section: InfoSection; back: boolean; inWindow: boolean }) {
  const H = inWindow ? "h4" : "h2";
  return (
    <section id={s.id} className="mt-6 scroll-mt-4 border-t border-border pt-6">
      <H className="text-[22px] font-medium leading-tight tracking-tight">{s.title}</H>
      <p className="mt-1 text-sm text-muted">{s.who}</p>
      <div className="mt-3">
        <Answers answers={s.answers} />
      </div>
      {back && (
        <p>
          <a href="#top" className={`${tap} text-[15px]`}>
            Back to top
          </a>
        </p>
      )}
    </section>
  );
}

function Sections({ skip, back, inWindow = false }: { skip?: string; back: boolean; inWindow?: boolean }) {
  const keep = SECTIONS.filter((s) => s.id !== skip);
  return (
    <>
      <ul className="mt-2">
        {keep.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} className={tap}>
              {s.title}
            </a>
          </li>
        ))}
      </ul>
      {keep.map((s) => (
        <Section key={s.id} section={s} back={back} inWindow={inWindow} />
      ))}
    </>
  );
}

function Bottom() {
  return (
    <>
      <p className="mt-6 text-sm text-muted">{STORAGE_LINE}</p>
      <p>
        <a href={PRIVACY_POLICY_PATH} className={tap}>
          Privacy policy
        </a>
      </p>
    </>
  );
}

/** One event's view. `inWindow`: inside the shared window over a form, whose title names the page. */
export function EventInfoView({ info, inWindow = false }: { info: EventInfo; inWindow?: boolean }) {
  // In the window its title is the h2, so the event is an h3 and the sections below h4s.
  const Title = inWindow ? "h3" : "h1";
  return (
    <>
      {!inWindow && <p className="text-[15px] font-semibold">How we handle your info</p>}
      <Title className={`text-balance font-medium leading-tight tracking-tight ${inWindow ? "text-2xl" : "mt-0.5 text-[28px]"}`}>
        {info.event}
      </Title>
      <p className="mt-0.5 text-sm text-muted">{info.byline}</p>
      <div className="mt-3">
        <Answers answers={info.answers} />
      </div>
      <div className="mt-3 rounded-xl bg-brand-soft p-3">
        <p className="text-sm font-semibold">{info.promise}</p>
        <p className="mt-0.5 text-sm">
          Questions? Ask {info.askWho}, or email{" "}
          <a href={`mailto:${brand.supportEmail}`} className={link}>
            {brand.supportEmail}
          </a>
        </p>
      </div>
      <details className="group mt-4 border-y border-border">
        <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 font-semibold text-brand [&::-webkit-details-marker]:hidden">
          How it works for other people at events
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="flex-none transition-transform group-open:rotate-180"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </summary>
        <div className="pb-2">
          <Sections skip={ROLE_SECTION[info.role]} back={false} inWindow={inWindow} />
        </div>
      </details>
      <Bottom />
    </>
  );
}

/** SPONSOR_PROMISE in src/lib/sponsors.ts, written out: the sponsor-scope check keeps sponsor code off this page. */
const SPONSOR_LINE =
  "Organizers can thank their own sponsors on their public event pages. Sponsors never show on sign-up or registration pages or in emails, and we never sell sponsorships or track who sees them.";

/** The full page, by task: no event attached. In the window, its title stands for the h1. */
export function FullInfo({ inWindow = false }: { inWindow?: boolean }) {
  const H = inWindow ? "h4" : "h2";
  return (
    <>
      {!inWindow && <h1 className="text-4xl font-medium leading-tight tracking-tight text-balance">How we handle your info</h1>}
      <p className={`${inWindow ? "" : "mt-3 "}leading-7`}>{INFO_INTRO}</p>
      <Sections back={!inWindow} inWindow={inWindow} />
      <section className="mt-6 border-t border-border pt-6">
        <H className="text-[22px] font-medium leading-tight tracking-tight">Questions?</H>
        <p className="mt-2">
          Ask the group running your event, or email{" "}
          <a href={`mailto:${brand.supportEmail}`} className={link}>
            {brand.supportEmail}
          </a>
          . A real person replies within a day.
        </p>
      </section>
      <p className="mt-6 text-sm text-muted">{SPONSOR_LINE}</p>
      <Bottom />
    </>
  );
}
