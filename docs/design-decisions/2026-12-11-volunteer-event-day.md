# Decisions: volunteer event day, the Coordinator page (2026-12-11)

Spec: docs/design-specs/2026-12-11-volunteer-event-day.md
Review: not run yet (mock-ups first)

| # | Question | Decision | Notes |
|---|---|---|---|
| EV1 | May a Coordinator mark someone as here, or only the volunteer desk? | Coordinators may, with Undo | Owner, 2026-12-11: "Yes, with Undo". Only for people on their own job's shifts. It shows on the desk too. Needs a database function and a security test |
| EV2 | Also show group check-in and a band contest stop? | Draw a band contest's Parking stop (Bands and Volunteers sides) and a festival group moving along its path | Owner, 2026-12-11: "checking in choirs or in the festival event type as people move along a designated journey"; "Both sides" for Parking. Mock-ups only so far |
| EV3 | Phone numbers on screen | None on phones: the ⋯ menu has Call (left, outlined) and Text (right, filled). On tablet and desktop, "Show number" in the ⋯ menu shows one at a time. No Copy number | Owner, 2026-12-12 (canvas): "wherever somebody will see a number on a screen is an opportunity for them to copy down a number"; "text CTA the primary"; "side by side with text on the right and call on the left"; "I like the idea of show number instead of having it on there" |
| EV4 | Mark as no-show | In the ⋯ menu in red, at every size, for everyone who can check people in (Account Host, hosts, co-hosts, Volunteer Leads, and Coordinators for their own jobs). Kept in volunteer history for accounts that use it | Owner, 2026-12-12: "there should be a mark as no show ... for all roles that can check somebody in ... in red"; "we do need to keep that tracked for those that use the volunteer history functionality". Needs DB columns, history changes, and security tests. The sign-up notice wording change is proposed, not yet approved |
| EV5 | Away, coming back | Asks when they'll be back, with an optional note; the band turns Late after that time | Owner, 2026-12-12: "a modal that pops up that asks for when they are coming back so that we can track that better" |
| EV6 | Undo banner length | 10 seconds, the same as festivals | Owner: "15 seconds at the most" |
| EV7 | Leads only one job | No job switch. The Bands / Volunteers switch stays whenever the job has duties besides volunteer check-in. A volunteer-only job has no switch | Owner, 2026-12-12: "if they are in charge of a coordinating spot that requires a check-in or has additional responsibilities ... toggle back and forth between seeing their event responsibility and volunteer management"; the job switch is for leading two jobs, such as concessions and parking. Replaces the one-page layout in screens 43–44 |
