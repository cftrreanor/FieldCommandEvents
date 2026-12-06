# Design review: My team redesign (mock-ups, round 2)

- **Date:** 2026-12-06
- **Level:** Mock-up panel (owner, 2026-12-06 `docs/design-decisions/2026-12-06-panel-size.md`): UX, UI, Content,
  Software Engineer, and the usability consultant
- **Material:**
  - Screenshots in `docs/design-reviews/2026-12-06-my-team-mockups/`: 25 states at 390 and 1440, a dark set, and 820 for 02 and 03
  - Spec: `docs/design-specs/2026-12-06-my-team.md`
  - Owner decisions so far: `docs/design-decisions/2026-12-06-my-team.md` (rows 1–9)
- **Consultant's verdict:** build after fixes, with no rethink needed. The one change to make first is a "Needs you" list at the top of the Account Host's page.
- This is an AI review, not testing with real people. Before launch, have two or three Account Hosts try the over-the-limit page.

## What's working well (all reviewers)
- **Drawers:** one drawer for every action, with no windows on top. Confirms say what will happen, who gets emailed, and which job is left empty, and their buttons say what they do.
- **Expired and resent invitations:** the best states. The reason comes first, the fix is the main button, and "Copy link" is the fallback.
- **Pages sized to each role:** Coordinators, Volunteer Leads, and co-hosts of one event get short pages about their own events.
- **Phone basics:**
  - Invite and the team sit in the top half on every Account Host page.
  - Nothing scrolls sideways.
  - Status never relies on color alone.
  - Dark mode holds.
- **Database coverage:** every action has an existing database rule behind it, and the privacy line ("Who sees these details") is true.

## Findings
The number after each title is how many reviewers raised it.

### Severity 3

**1. On a big team, what needs attention is buried (consultant, UX, UI: 3)**
- **What's wrong:** an expired invitation and "Ring toss has no Coordinator" sit about 2,400 px down the phone page, inside one card. Folded cards never show a problem.
- **Fix:**
  - Show "Needs you · 2" under the license line only when something waits. Each row opens its drawer.
  - Add "· 1 needs you" to a folded card's line.
  - Put the gap at the top of its card, with the ◆ and an "Invite a Coordinator" button.

**2. Over the limit: the numbers seem not to add up, and the fix can't be undone (all 5)**
- **What's wrong:**
  - "Free includes 2", then "get down to 1 by removing 5". The real rule needs a spare spot for the new person, but the page never says so.
  - Removing a Volunteer Lead or Coordinator is permanent on Free, yet that's the main advice.
  - "A license opens up" shows while the team is still over the limit.
  - No row says who uses a license.
- **Fix:**
  - Open "What you can do" with "You don't need to do anything. Everyone keeps their access."
  - Then: "To add someone, write to us about a package with more licenses. Or make room: Free includes 2 licenses and you're using 6. Remove 5 people or invitations, and you'll have 1 spot for someone new. Cancel open invitations first: removing a Volunteer Lead or Coordinator is permanent on Free."
  - After each removal, show "4 more to go".
  - Mark rows "Uses a license" in the full and over states.
  - The same sentence also comes from the database message (PR 384), so change it there too.

**3. When the team is full, Invite disappears and an unexplained button takes its place (consultant, UX, Content: 3)**
- **Fix:**
  - Keep Invite. When the team is full, it opens a drawer that says "Your team is full. To invite someone, remove someone or cancel an invitation first.", with the open invitations listed.
  - Explain the co-host button in one line: "Co-hosts run every event and don't add a license."
  - Call it "Send co-host invitation" throughout.

**4. Invite offers roles the database refuses (Engineer)**
- **What's wrong:** a co-host is offered "Co-host of one event", but only the Account Host can invite any co-host.
- **Fix:**
  - The drawer shows only the roles each person may invite.
  - Event shows only for one-event roles, and Job only for Coordinators.
  - On Free, Volunteer Lead and Coordinator are closed, with a one-line reason.
  - Change "Uses 1 license" to "Uses 1 license unless they're already on your team".

**5. Promises that are false on the Free package (Engineer)**
- **What's wrong:** "Ask Dana to invite you again" and "Invite again" can't work on Free. The page also can't tell a Coordinator which package the account is on.
- **Fix:**
  - Add one small database function that says only whether new Volunteer Leads and Coordinators can be added, with a security test.
  - Use it to word the leave and remove drawers, and hide "Invite again" when needed.

**6. The Remove button doesn't follow the choice above it (Content, UX, Engineer: 3)**
- **Fix:**
  - Options: "All 4 events" and "Winter Concert Volunteers only", with nothing preselected.
  - The button and bullets change to match: "Remove from all 4 events" or "Remove from Winter Concert Volunteers".

### Severity 2
7. **The note colors are backwards (UI, consultant).** "Team full" is warning amber, while "over the limit" is calm blue. Use calm blue for both, since nobody loses access. Turn the license bar amber at 100% and keep it in the over state.
8. **No Undo after removing (consultant, Engineer).** Today's page offers Undo for 10 minutes after a removal. Keep it, as "Colin removed from Winter Concert Volunteers. Undo".
9. **A co-host of one event sees less than a Volunteer Lead (consultant).** Show their event's team card, with Invite limited to that event.
10. **Volunteer Leads and Coordinators find "who to ask" last (consultant, UX).**
    - Put "Questions? Contact Dana Whitfield, Account Host" under the title.
    - Put Leave in each card, and drop the repeated "Your roles" list.
11. **Wrong numbers in the sample data (Content, Engineer).**
    - An expired invitation was counted, so the total should be 35, not 36.
    - The resent link should run until Jan 5, 2027.
    - Lucy's link expired Nov 30.
12. **Wording (Content).**
    - Full note: "Your team is full. Remove someone, or move to Event Command for more."
    - Invite roles: "Runs every event. Can't invite or remove co-hosts, or delete events" and "Runs one event. Can't invite or remove co-hosts, or delete events".
    - Past events ⓘ: "Helpers on finished events don't use a license. They keep access for 10 days after the event, then it ends."
    - Past event card: "Helpers can see this until Tue, Dec 8".
    - Removed ⓘ: "People you removed, or who left, in the last 90 days." Per the Engineer, someone removed from one event may still help with another.
13. **The pilot line doesn't use the decided words (UX, Content, consultant: 3).** It should read "Your free Event Command pilot ended Nov 30. You're now on the Free package." Draw the other endings too:
    - a trial
    - a sign-up offer
    - a lapsed paid package
    - a co-host's version ("ask your Account Host")
14. **Drawers re-load the whole page (Engineer).** Open drawers from what's already on the page, and let Back close a drawer. Return focus to the row that opened it, stop the page behind from scrolling, and test the Invite form with an iPhone keyboard.
15. **Missing screens.**
    - Invite errors (an email already on the team, a bad email) and "sent"
    - Search with no match
    - The Lead's Coordinator drawer and Removed or left rows
    - Passing the Account Host role to someone else
    - What happens after a removal
    - A Coordinator after their event ends
    - Loading and failed loads
16. **Tap targets (UX).** Text links look under 44 px tall. The UI Designer and consultant measured `min-h-11` in the source, so this is a build check, not a design change. Make Leave an outlined button.
17. **The build waits on PR 384 (Engineer).** It changes the same files, so build on top of it after it merges.

### Severity 1 (fix all)
- **Wrapping:** "co-hosts" breaks across lines, so the Account Host row becomes "Everything on the account". Event card headers wrap to four lines at 390.
- **Back link:** it shows a focus ring on touch. Show the ring only on keyboard focus, and focus the drawer heading instead.
- **Co-host drawer:** "Send co-host invitation" is disabled until someone is picked.
- **Leave:** shown as red text, apart from Team setup.
- **Wording:**
  - "Resend" becomes "Resend invitation", and "Keep as is" becomes "Keep Rachel".
  - "Team setup" becomes "Edit this event's team", and "Your roles" becomes "Your events".
  - "Helpers" becomes "a Volunteer Lead or Coordinator".
  - Periods are used consistently.
- **Empty account:** an "Invite someone" button inside "It's just you so far". The "Passing the account" ⓘ moves under Hosts.
- **Pending invitations:** "To change this, cancel and invite again".
- **Co-host of every event:** one line saying why there is no Leave.
- **Layout:** ⓘ boxes are full column width at 1440, and phone sheets are capped at 90% of the screen.
- **Screen readers:** the limit notes aren't announced on every visit.

## Screenshots opened
- **UI Designer and consultant:** every shot except `r1-vs-r2-*`.
- **UX, Content, and Engineer:** each state at 390, plus some 1440 and dark shots. The Engineer did not open 21–23 or most 1440 and dark shots, and checked those in the source instead.

## Owner decisions
See `docs/design-decisions/2026-12-06-my-team.md`, panel check.

## Light check after round 3 (same day)
- **Reviewers:** the four whose findings were fixed: UX, Content, Engineer, and the consultant.
- **Verdict:** close, but fix first. Almost every finding is fixed. The leftovers are listed below.

### Severity 3
- **A. "3 more to go" is off by one (all 4).** After cancelling one invitation, 4 removals are still needed, so show "4 more to go". When room opens, say "You have room for 1 more".
- **B. Invitation rows in the side drawer print on top of each other at 1440 (consultant, UX).** Inside a drawer, use the stacked phone row at every width.
- **C. Undo is promised on Free, where it would fail (Engineer).** The words follow whether the package includes Volunteer Leads and Coordinators, and whether the team is still at the limit. They don't follow "over".
  - **Removing a Lead or Coordinator on Free:** "You can't undo this. On the Free package, you can't add a Volunteer Lead or Coordinator back"
  - **Another removal while the team stays at or over the limit:** "You can undo this only if your team ends up under the limit"
  - "Invite again…" shows only when the new database check says yes.

### Severity 2
- **The co-host line is wrong (3).** Make it "Making someone already on your team a co-host doesn't use another license"
- **The make-room spot can only go to a new co-host (consultant).** Make it "…and you'll have 1 spot for a new co-host".
- **A co-host's version of the over-the-limit note (3):**
  - "You don't need to do anything. Everyone keeps their access. To add someone, ask Dana Whitfield about a package with more licenses."
  - Invite when over adds "Or write to us about a package with more licenses."
- **The reassurance is visible without opening the note (UX, Content).** The visible note reads "Everyone keeps their access. You're now on the Free package."
- **Invite opened from Needs you (UX, consultant).**
  - Title it "Invite a Coordinator for Ring toss", with a fixed event and job line.
  - Fold the role list to Coordinator, with a "Change" link.
- **A Coordinator sees only one Volunteer Lead (consultant).** List them all.
- **"Already on the team" (Content, consultant, Engineer).**
  - "Use a different email, or open their row to make changes."
  - Check against what the viewer can already see. For anyone else, say "This person is already on the team".
- **Full and over drawers (UX).** Add "See everyone on your team".
- **Cancelling an invitation on Free (UX, Engineer).** Add "On the Free package you can't send a new one", and Undo where the database allows it.
- **Co-host Invite on Free (Engineer).** Close Volunteer Lead and Coordinator there too.
- **A Lead's "Edit this event's team" (Engineer).** It points to a page Leads can't open, so link to volunteer setup instead.
- **"Ring toss has no Coordinator · Kevin Shaw left" (Engineer).** The page can't know who left a job. Drop the name: "Ring toss has no Coordinator". Skip jobs that have an open invitation.
- **A Coordinator in the 10 days after their event (Engineer).** Today's page and contact lookup drop ended events. Load events up to 10 days past, and widen the contact lookup to match, with a security test.
- **Missing screens (consultant, Engineer).**
  - loading and failed loads
  - "invitation saved but the email didn't go out"
  - "already has an invitation waiting"
  - the account picker for people on two accounts
  - a Lead leaving their event
- **Build notes (Engineer):**
  - drawers open from what's on the page
  - Back closes a drawer
  - focus resets per drawer and returns to the row
  - the page behind doesn't scroll
  - email errors are announced

### Severity 1
- **Wording:**
  - 40: "Check the email address. It should look like name@example.org."
  - 42: "On Holiday Craft Fair's team, marked Invited Sun, Dec 6"
  - 32: "Your account is on the Free package, which doesn't include Coordinators, so you can't be invited back."
  - 46: put the line that can't be undone first. "Priya has 14 days to accept. Nothing changes until she does"
  - 09: "Not now", plus "Rachel is already on the team, so this takes effect right away."
  - 44: "Remove from my events…"
  - 30: "On Free, you can't add new Volunteer Leads or Coordinators." plus "To add them, see your package on the Account page."
  - Use "the Free package includes 2" everywhere.
  - "Helpers" becomes "Volunteer Leads and Coordinators".
  - 14: "…so 4 more to go".
  - Invite when full: "To invite someone new, …"
  - A co-host leaving names the Volunteer Lead who gets emailed.
- **Buttons and actions:**
  - 43: add an Invite button.
  - 30: nothing preselected.
  - Send invitation isn't ready until there's an email and a role ("Add an email and choose a role").
  - Desktop drawer buttons stack with the main button on top.
  - Co-hosts don't see "Cancel invitation…" on co-host invitations.
- **Build notes:**
  - The second Remove option is the card they came from.
  - The job list resets when the event changes.
  - Undo notes are per person and disappear when they end.
