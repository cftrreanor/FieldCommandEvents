import type { Metadata } from "next";
import Link from "next/link";
import { HeaderBar, headerLinkClass } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { ZOOM_HELP_PAGE } from "@/lib/audiences";
import { brand } from "@/lib/brand";

// How to add, use, and remove Zoom (the documentation link Zoom's App Marketplace shows next to our app). Wording
// approved by the owner after a Content and Marketing light check: docs/design-reviews/2026-12-20-zoom-help-copy.md.
// Every statement must match what the app does (src/lib/video-*.ts).

export const metadata: Metadata = {
  title: "Using Zoom",
  description: `Connect your Zoom account, and ${brand.name} makes a separate Zoom meeting for each family or person who books a video time with you.`,
  alternates: { canonical: ZOOM_HELP_PAGE.path },
};

const h2 = "mt-12 scroll-mt-20 text-2xl font-medium leading-tight tracking-tight sm:text-3xl";
const p = "mt-3 leading-7";
const list = "mt-3 list-disc space-y-2 pl-5 leading-7";
const steps = "mt-3 list-decimal space-y-2 pl-5 leading-7";

export default function ZoomHelpPage() {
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
        <h1 className="text-4xl font-medium leading-tight tracking-tight sm:text-5xl">Using Zoom with {brand.name}</h1>
        <p className="mt-4 text-lg leading-8 text-muted">
          Connect your Zoom account, and {brand.name} makes a separate Zoom meeting for each family or person who books a video time with you. If
          they reschedule or cancel, we move or delete it for you.
        </p>

        <h2 id="what" className={h2}>
          What it does
        </h2>
        <p className={p}>
          When you choose <strong>A Zoom meeting for each family</strong> (or <strong>each person</strong>) on a conference or meeting&apos;s{" "}
          <strong>Where you&apos;ll meet</strong> step, we make a separate Zoom meeting in your Zoom account for every video booking.
        </p>
        <ul className={list}>
          <li>
            Each meeting has a waiting room and a passcode, and doesn&apos;t record automatically. People wait in the waiting room until you start
            the meeting and let them in.
          </li>
          <li>If someone reschedules, we move their meeting. If they cancel, we delete it.</li>
          <li>Their confirmation email, calendar invite, and booking page carry a link made just for them. Other families never see it.</li>
        </ul>

        <h2 id="need" className={h2}>
          What you need
        </h2>
        <ul className={list}>
          <li>A {brand.name} organizer account</li>
          <li>A Zoom account (a free one works, but Zoom ends free meetings after 40 minutes)</li>
          <li>
            If your school or district manages your Zoom account, your Zoom admin may need to approve the app first. If Zoom says you can&apos;t add
            it, ask them.
          </li>
        </ul>

        <h2 id="connect" className={h2}>
          Connect Zoom
        </h2>
        <ol className={steps}>
          <li>
            In {brand.name}, open <strong>Account</strong>, then <strong>Video accounts</strong>, and select <strong>Connect</strong> next to Zoom.
            You can also connect from a conference or meeting&apos;s <strong>Where you&apos;ll meet</strong> step.
          </li>
          <li>
            Sign in to Zoom if it asks, then select <strong>Allow</strong>.
          </li>
          <li>
            You&apos;re back in {brand.name} with <strong>Zoom connected</strong>.
          </li>
        </ol>
        <p className={p}>
          Started from Zoom&apos;s App Marketplace instead? Select <strong>Add</strong>, then sign in to {brand.name} with your organizer account. We
          take you through the same steps.
        </p>

        <h2 id="use" className={h2}>
          Use it
        </h2>
        <ol className={steps}>
          <li>
            On <strong>Where you&apos;ll meet</strong>, check <strong>Video</strong> and choose <strong>A Zoom meeting for each family</strong> (or{" "}
            <strong>each person</strong>).
          </li>
          <li>
            Publish the event. Each person who books by video gets their own link in their confirmation. If Zoom is slow, the link usually follows by
            email within a few minutes.
          </li>
          <li>
            On <strong>Your meetings</strong>, each booking shows <strong>Link ready</strong>, with <strong>Copy link</strong> and{" "}
            <strong>Resend link</strong>. If a link couldn&apos;t be made, it shows <strong>Link needed</strong>, with <strong>Try again now</strong>{" "}
            and <strong>Paste their link</strong>.
          </li>
          <li>
            On the day, select <strong>Start on Zoom</strong> on the next meeting. It opens that meeting as host. End it when you&apos;re done, then
            come back to <strong>Your meetings</strong> for the next one.
          </li>
        </ol>

        <h2 id="data" className={h2}>
          What Zoom gets, and what we keep
        </h2>
        <ul className={list}>
          <li>
            <strong>Zoom gets:</strong> a meeting title with your name (&ldquo;Conference with Ms. Ruiz&rdquo;), the time, the length, and the
            meeting settings above, but never a family&apos;s, a child&apos;s, or a guest&apos;s name or contact details.
          </li>
          <li>
            <strong>We keep:</strong> Zoom&apos;s permission for us to make meetings in your account (stored encrypted), your Zoom account&apos;s
            email address, and each meeting&apos;s link and passcode. 30 days after each meeting, we delete its link and passcode with the rest of
            the booking, and remove the meeting from your Zoom account.
          </li>
          <li>
            We use Zoom only to make, move, and delete the meetings for your bookings. We don&apos;t read your other meetings, recordings, or
            contacts.
          </li>
        </ul>

        <h2 id="remove" className={h2}>
          Remove Zoom
        </h2>
        <p className={p}>Either way works:</p>
        <ul className={list}>
          <li>
            <strong>In {brand.name}:</strong> <strong>Account</strong>, then <strong>Video accounts</strong>, then <strong>Disconnect</strong> next to
            Zoom.
          </li>
          <li>
            <strong>In Zoom:</strong> sign in at zoom.us, open the <strong>App Marketplace</strong>, select <strong>Manage</strong>, then{" "}
            <strong>Added Apps</strong>, and select <strong>Remove</strong> next to {brand.name}.
          </li>
        </ul>
        <p className={p}>What happens when you remove it:</p>
        <ul className={list}>
          <li>
            We stop making meetings in your Zoom account right away, and delete Zoom&apos;s permission and your Zoom account&apos;s details.
          </li>
          <li>
            Meetings we already made stay in your Zoom account, and the links you&apos;ve sent keep working. We can&apos;t delete those meetings for
            you once Zoom is removed, so delete them in Zoom if you don&apos;t want them. We still delete each meeting&apos;s link and passcode on
            our side 30 days after the meeting.
          </li>
          <li>
            Your events set to <strong>A Zoom meeting for each family</strong> (or <strong>each person</strong>) say &ldquo;Zoom was
            disconnected&rdquo;. People who book by video are told their link is on its way, so reconnect Zoom or switch the event to{" "}
            <strong>One link for everyone</strong>.
          </li>
        </ul>

        <h2 id="questions" className={h2}>
          Questions
        </h2>
        <p className={p}>
          Email{" "}
          <a href={`mailto:${brand.supportEmail}?subject=${encodeURIComponent("Zoom")}`} className="font-medium text-brand underline underline-offset-4">
            {brand.supportEmail}
          </a>
          . A real person replies within a day.
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}
