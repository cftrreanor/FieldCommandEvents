# Roadmap

Each step ends with something you can show a real school, PTO, or booster club.
Last updated October 2026.

**Open work now lives in GitHub issues** (owner, 2026-12-08), labeled `priority: now`, `priority: next`, or
`priority: later` by docs/priority-rating.md. Issues 390–413 were made from the Next, Before the pilot ends, and Later
lists below; new out-of-scope work goes straight to an issue.

## Built

**Foundation**
- Website and app (Next.js on Vercel), database and sign-in (Supabase)
- Privacy rules enforced inside the database, with automated security tests for every rule
- Emails from fieldcommandevents.com (Resend), with calendar invites that update themselves

**Accounts and teams**
- Sign in with an emailed link (or a password)
- Every account by invitation (pilot form, then an admin approves); free teacher accounts for conferences
- Teams per event: Hosts and Co-hosts, Volunteer Leads, Section Leads, Station Coordinators
- Demo mode for showing any event type as any role

**Kinds of event**
- **Volunteer events:** stations and shifts set up step by step; public sign-up with no account
  (including family members and under-18 helpers); confirmations, calendar invites, and
  day-before reminders; "My shifts"; check-in desk with walk-ups; Section Lead rosters
- **Band contests:** director registration with saved details; performance order and finals
  (with a finalist reveal); contest-day check-in stations from parking to the gate; push the
  schedule back; live order for spectators; each director's contest-day card
- **Choir and group festivals:** rooms and a schedule builder; Arrived / Done taps on the day;
  directors and families follow each room live
- **School fairs and fundraisers:** booths and partners by zone, partner check-in, a public
  "What's at the event" page
- **Parent and visitor check-in:** registration with each child, teacher, and grade; photo ID
  reminders; door check-in; details deleted 30 days after
- **Parent-teacher conferences:** meeting times and breaks; families book, change, or cancel from
  their own link; reminders; the teacher's meetings page with Met / No-show, a printable summary,
  and cancel-with-email
- Spreadsheet import for bands, volunteers, and parents

**Communication**
- Event-day pages that update on their own: every 10 seconds on check-in screens, right away when a
  phone wakes up, with "Updated just now" and a clear note when there's no connection
- Event banners for day-of messages (delays, band switches, emergencies), each to the groups you
  choose; emergencies are emailed right away too
- Company banners from the admin dashboard
- File sharing (maps, packets) with exactly the people who need them

**Admin dashboard**
- A CRM for the pilot: pipeline, accounts, people, private notes and follow-ups, email templates,
  sign-in history
- Teacher accounts: upgrade to a full account, or suspend

**Privacy, security, and reliability**
- Deletion schedule run by the daily job (volunteers 10 days after, children's details 30 days
  after, and more)
- Penetration test and fixes (October 2026, docs/SECURITY-REVIEW-2026-10.md)
- Error alerts (Sentry), with no personal details sent
- Bot protection on public forms (Cloudflare Turnstile)
- Reminders that printed and copied information is the school's or organization's record

**Website**
- Homepage and a page for each kind of event, each with "How it works" screenshots
- Parent-teacher conferences page with "Free for teachers"
- A page for principals and district administrators, with its card on the homepage
- A Student data privacy page for districts, and a district packet with draft Texas agreement exhibits
  (docs/DATA-PRIVACY.md)
- Copy follows the brand voice (docs/brand-voice.md)

## Next
0. **Critical, decide by mid-November 2026: how someone gets a plan.** Nobody can buy or add a
   plan in the app yet, so after a free period ends the setup screens can only say "write to us".
   Decide what the "get a plan" step is (self-serve checkout, a request form, or "ask your Account
   Host"), whether one-time event passes are offered on those screens, and the wording. Until then
   the setup redesign uses honest placeholder wording. Raised by the design review panel
   (docs/design-reviews/2026-10-30-setup-redesign-mockup.md, finding 1).
1. **Privacy policy and terms of service pages**, once the attorney's review is done; swap the
   attorney's wording into the school-records reminders (src/lib/records.ts)
2. **Volunteer fixes** (owner, 2026-12-08): done in PR 389 (edit names in place, copy feedback); the Later list stays open:
   - **Fix a typo right where you made it.** While building a job or an item to bring, anything just typed or added can
     be edited right then and there, in place, without deleting it and starting over.
   - **Later (owner VF5, 2026-12-08):** fix a Coordinator's mistyped email (sends to the right address, old link stops
     working), Undo after "Save and add another job", a preview of pasted job names, and duties on shift rows. Mock-ups
     and panel findings: docs/design-reviews/2026-12-08-volunteer-fixes-mockups(.md). Also later (owner P5, 2026-12-08):
     Undo an import of volunteers from a spreadsheet (docs/design-reviews/2026-12-08-more-options-mockups.md, S5).
   - **Import volunteers cleanup** (owner BC5, 2026-12-08), next after More options: a parent and a teen on one email
     stay two people (E15), Email optional with a count of rows without one (BC1), stacked rows instead of sideways tables
     on phones, an "Add shifts on Jobs and shifts" button when there are no shifts, the approved help text, a real
     "Choose file" button, "Cell phone" and "Full name", row messages that quote the sheet, the skipped-rows box below the
     success box, and result screenshots from the real page (docs/design-reviews/2026-12-08-more-options-mockups.md,
     built-page check). Until then, rows sharing an email are skipped with a reason.
   - **A parent or guardian for teens who sign up alone** (owner N7, 2026-12-08): when someone 13–17 signs up on their own, ask for a parent or guardian's name and cell phone, deleted with their details 10 days after the event; its own short design and privacy-wording check, after More options.
   - **Say when something is copied.** Every "Copy" and "Copy link" gives clear feedback that it worked, where the
     person is looking.

## Before the pilot ends
- **Stripe** subscription checkout and invoices for purchase orders (set up the business entity
  and bank account first)
- **Data privacy agreements:** attorney review of docs/DATA-PRIVACY.md (district packet and draft
  Texas agreement exhibits), then close its "Before signing" list
- Optional: **PostHog** product analytics; Sentry's source maps for readable alerts
- **Measure the plan path** (with PostHog, or a simple events table): the picker opened, "more kinds
  to try" opened, try-it events started and finished, and "Email us about a plan" clicks. Decide
  what success looks like before the free pilot ends (design review 2026-10-30, My events)
- **Owed confirmations:** people imported into a try-it event aren't emailed. Remember who is owed a
  confirmation and offer "Send confirmations" once the event can email (design review 2026-10-30)
- **One-call draft summary:** a database function that returns every draft's setup counts and
  publish reason at once, so My events can show the next step for every draft, not just the first six

## Later
- A visitor check-in event for non-school events (open houses, showcases), without the child, teacher,
  grade, and photo ID questions. Decided Oct 2026 not to do this yet.
- **Teacher free and Teacher paid accounts.** Free: one published conference at a time (today's
  pilot rule). Paid: more than one at a time, priced for a single teacher. Needs Stripe (above), a
  "Teacher paid" plan the database rule checks instead of "one per account", and the event page's
  "one at a time" note changed to offer the upgrade instead of "write to us"
- Emergency alerts by text message (needs carrier registration with the business's tax ID, people's
  consent at sign-up, and about $2 to $12 a month plus about 1¢ a text)
- Band entry-fee payments (Stripe Connect)
- Season dashboards, spreadsheet exports, and waitlists
- Instant (within a second) updates for event-team screens with Supabase live updates, if the
  10-second refresh isn't fast enough
- Only if testers ask: a "your conference summary is ready" email with a link (no names in the
  email)
- **When other event kinds get their phone-first redesign** (owner, 2026-12-07: the volunteer setup redesign stays
  volunteer-only; carry these over then, kind by kind):
  - "Copy event" instead of "Duplicate event" (and "Copied", not "Duplicated") everywhere
  - "check" instead of "tick" in every message, and US "canceled"
  - one label per field on Event settings and setup: "Runs more than one day" and "Place"
  - the shared step bar, pinned bottom bar, and drawers as built for volunteer setup (one filled button in the bar,
    status in words, "Now · Done", drawers from the bottom on phones with confirms inside)
  - the copy button with "✓ Copied" on the button, announced, with a fallback when copying is blocked (volunteer
    fixes, 2026-12-08; owner decision VF4: volunteer events first, then each event type or function as it's worked on)
  - the design and engineering lessons learned on volunteer setup (docs/design-lessons.md, docs/engineering-lessons.md)

## Decisions made
- **A video link for each booking** (owner, 2026-12-20; replaces "No built-in video"). Organizers connect Zoom or
  Google once and each booking gets its own meeting; pasting one link stays. Spec:
  docs/design-specs/2026-12-20-video-links.md.
- **"Host" stays** the in-app name for the account permission level; the website says "organizer".
- **Conference summaries are print or save-as-PDF**, never emailed with children's names, so the
  30-day deletion promise holds for what's in the app.
- **Two pilot end dates** (Dec 2026; replaces "the pilot ends January 1, 2027 for everyone", Oct 2026):
  schools, PTOs, and booster clubs are free through June 30, 2027 on every package except Schedule
  Command; Schedule Command on its own, and other groups (congregations, clubs, and the like), end
  January 1, 2027; Free Teacher is always free. The site says so, and the admin's invite and plan forms
  suggest the date for the package (`SCHOOL_PILOT_END` and `SCHEDULE_PILOT_END` in src/lib/pilot.ts).
  There's no organization-type field, so the admin decides per account
  (`docs/design-decisions/2026-12-02-pilot-dates.md`).
- **One published conference at a time during the pilot** (Oct 2026), for every account. The app
  says so before Publish, names the conference that's already up, and offers "write to us" for
  more. Upgrading isn't offered yet: the Teacher free / Teacher paid split above comes first.
- **After the pilot, without a plan** (Oct 2026): an account can publish one one-time
  parent-teacher conference at a time (not a weekly recurring one). During the pilot, every
  account gets the full Schedule Command package. The app never says "free during the pilot" next
  to "your free period ended".
- **Draft volunteer jobs** (Oct 2026): hidden from volunteers, enforced in the database. Hosts,
  Co-hosts, Volunteer Leads, and that job's own Coordinator can preview them, always labelled as a
  preview. A job can't go back to draft while anyone is signed up for it. Its spots can still be
  raised or lowered, but never below the number already signed up.
- **Type picker and drafts** (Oct 2026): drafts of every event type are allowed, and the plan is
  checked only at publish. The picker leads with the account's own package types; every other type
  is in a collapsed "Interested in more?" section, marked as something to try (set up and preview,
  publishing needs a plan). An event is saved to the account as soon as it has a name.
- **One conference at a time counts only conferences that haven't ended** (Oct 2026).
- **Kept as is after the security review:** sign-in links that work on any device; "already
  registered" messages on public forms; no per-person limit on the address search (a $5 Google
  budget alert is the safety net).
