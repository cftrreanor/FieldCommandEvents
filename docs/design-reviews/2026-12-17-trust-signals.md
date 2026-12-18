# Design review: trust signals on public sign-up and registration pages and emails

| | |
|---|---|
| **What was reviewed** | Mock-ups: volunteer sign-up (top, Your details, volunteer-history variant), parent check-in, meeting booking, director registration (with the opt-out, checked and unchecked), "How we handle your info", the link preview, the volunteer confirmation email, and the sender and footer of the other confirmation emails |
| **Stage** | Mock-ups before building |
| **Size** | Mock-up panel: UX, UI, Content, Engineer, consultant, plus Marketing (sign-up pages and emails) |
| **Date** | 2026-12-17 |
| **Not reviewed** | The rest of each page and email, dark mode, tablet and desktop, organizer screens, the attorney's privacy page |

Canvas: https://claude.ai/artifact/7Ac1dTdYaJS5sVsx9QFkGm. Scope: every public sign-up and registration page and its
emails shows who runs it, who sees what, when it's deleted, and which emails come, with no promotion of the product.

## The consultant's verdict

Build after fixes. The design is calm and honest: the group's name sits where people look, deletion dates are real
dates, the phone hints fit each kind of event, and nothing sells the product to organizers. The fixes matter because a
trust line that turns out wrong costs more than no line. The change that helps most: make every "Nothing else" and
"What else we'll send" line match the emails the app really sends.

## Blocks people (severity 3)

### 1. "Nothing else" leaves out emails the app sends · found by 5 of 6
- **Where:** 02 email hint, 08 footer, 06 "What we email you", 05 email hint, 09 director footer.
- **What happens:** volunteers can also get a file the organizer shares and a heads-up when someone they signed up
  changes; directors get files, finals and rooms posted, and next year's invitation (the reason details are kept 2
  years); groups with volunteer tracking may invite volunteers back.
- **Who it hurts:** volunteers and directors, who get an email they were told wouldn't come.
- **Standard:** principle 4, brand-voice claims.
- **Suggested fix:** list them. Volunteers: "…a day-before reminder, and any change, file, or urgent news about this
  event. Nothing else." Directors: add "and, unless you opt out, an invitation to their next contest." History groups:
  "Oak Hill PTO may also thank you or invite you back."
- **Decision:** fixed on the spot (keeps the owner's ask true).

### 2. The meeting page says three different things about who sees the booking · 6 of 6
- **Where:** 04 phone hint, note hint, and "Who sees your details" box.
- **What happens:** "Only Ms. Patel and the people helping her" then a longer list. The database lets every Host and
  Co-host on the account see bookings (`is_conference_teacher` = `is_event_admin`, 20261228000000), so "only" is false;
  on a teacher's own account "the school's organizers" is false.
- **Who it hurts:** parents and teachers.
- **Suggested fix:** one sentence from the account type, used for both hints: school or PTO account "Ms. Patel and Oak
  Hill Elementary's organizers"; teacher account "Ms. Patel and anyone helping her"; add "and the people she picked to
  get booking emails" only when there are some. Remove the box; the two-week email record moves to 06.
- **Decision:** fixed on the spot.

### 3. The pinned bottom bar gets too tall · 4 of 6
- **Where:** 02 and 04, the deletion line inside the pinned bar (4–5 lines on 02b).
- **What happens:** with the keyboard open on a 390 × 844 phone, the field being typed in and its hint end up under it.
- **Standard:** WCAG 2.4.11, principle 1.
- **Suggested fix:** keep the bar to the status and the button; put the deletion line and link at the end of the page,
  right above the bar.
- **Scores:** Harm 1, Reach 3, Mistakes 2, Blocking 2 = 8, Next.
- **Decision:** Fix it differently (owner, 2026-12-17): on pages with a pinned bar, the deletion line sits just above the bar.

### 4. The director opt-out promise isn't true in the database yet · Engineer, plus 4 of 6 on the wording
- **Where:** 05 checked state, 09 opted-out email.
- **What happens:** the director clean-up blanks contact details but never the link to the director's account
  (`bands.director_user_id`, not null, on delete restrict), so director accounts are never deleted, even after 2 years.
  Every code sent also makes an account, including mistyped addresses. Before the code is entered we can't know whether
  the director has other registrations. The checked-box text is 5 small lines under the button, away from the box, and
  screen readers aren't told it changed.
- **Who it hurts:** band directors; a privacy promise.
- **Suggested fix:** in the clean-up, release the registration from the account and delete the account when nothing
  else needs it; delete accounts left by codes never entered; record the opt-out with a guarded function and a link
  from the email that asks before it acts; security tests. Show the result as the checkbox's own hint, two lines,
  announced: "We delete your details on November 23, 2027. Your account access ends the same day, so you can't get
  back into this registration."
- **Scores:** Harm 3, Reach 1, Mistakes 3, Blocking 1 = 8, Next (Harm 3 never below Next).
- **Decision:** Take the advice (owner, 2026-12-17): the director account clean-up is built in this piece. The checked-box hint says "Your account access to this registration ends when your details are deleted", true whether or not the account itself is kept for other registrations.

### 5. A printed deletion date goes stale when the event moves · Engineer
- **Where:** every "deleted on" line and email footer.
- **What happens:** the clean-up uses the event's current last day. If the organizer moves or extends the event, data
  is kept past the date we printed. Multi-day conferences are deleted 30 days after the last day, not after each
  meeting.
- **Suggested fix:** one database function works out the date and the clean-ups use it; change and reminder emails
  repeat the current date; each person's manage page shows it live.
- **Scores:** Harm 2, Reach 2, Mistakes 3, Blocking 1 = 8, Next.
- **Decision:** Fix it differently (owner, 2026-12-17): every deletion line shows the rule plus the date ("kept for 10 days after the event ends, then deleted on May 12"), so it stays true when the event moves. One database rule works out the date for the pages and the clean-ups; change emails don't repeat it.

### 6. Volunteer history is decided at clean-up, not at sign-up · Engineer
- **Where:** 02 and 02b.
- **What happens:** the page picks its wording from the group's package on the sign-up day; the clean-up checks the
  package on day 10. Items-only sign-ups are never kept, so 02b is wrong for them.
- **Suggested fix:** save on each volunteer what the page told them; the clean-up keeps only those. Show 02b only for
  shift sign-ups.
- **Decision:** fixed on the spot.

### 7. Under-18 sign-ups are told "deleted" but the permission record is permanent · Engineer, Content
- **Fix:** add "The permission you gave for Riley is kept as a record." **Decision:** fixed on the spot.

### 8. The info link leaves the form · UI (3), Marketing
- **Fix:** on form pages it opens in the shared window; the page has "Back to [event]". **Decision:** fixed on the spot.

### 9. The link-preview picture is unreadable at chat size · UI (3), UX, Content, consultant
- **Fix:** group name and line at 48 px or more, title 96 px, add the date; title "Spring Carnival · Oak Hill PTO";
  director links say "No password needed". **Decision:** fixed on the spot.

## Should fix (severity 2), fixed on the spot

- 06 "What we ask for" leaves out a child's name and note, and a band's details (4 of 6).
- 06 "You don't need an account" contradicts directors (3 of 6): "Most people don't need an account. Band directors
  confirm with a code, and we keep a sign-in for them."
- 06 meetings row: "30 days after the conference ends, or after your meeting for weekly hours, or right away if you
  cancel."
- 09 links touch; "Stop keeping my details" asks before it acts; "(opted out)" taken out of the subject (3 of 6).
- 03 the school's visitor list also carries the registering adult's phone and email: "The school may copy names, phone
  numbers, and emails into its own visitor system, under its own rules."
- 02 phone hint for events over several days: "Helpers running your job see it only on the day of your shift."
- The record of emails sent (kept 14 days) outlives "deleted on": each clean-up also removes that event's email records
  for people with no account.
- 02b wording: "Oak Hill PTO keeps your name, email, and shift count for 2 years."
- The director code email needs the event, so it comes from the group.
- First field below the top half on 03–05: tighten the trust block (14 px line, 8 px gaps).

## Polish (severity 1)

- "sign-ups by Field Command Events" stays on one line; "After you tap Register"; 06 heading wraps evenly; "2 weeks".
- 02: drop the "No account needed" line on step 2 (already said on step 1).

## Dropped as already decided or not true

- Add the 30-day opt-out to 06's directors row (owner, 2026-12-17).
- The top bar sends families to the sales homepage: it links to the event's own page.
- "Never sell" and "United States" wait for the attorney: both are already on the live Data Privacy page.
- "registration by" for directors: the owner gave "sign-ups by" as the words.

## Issues (out of scope)

- Phone fields have three names (Cell phone, Mobile phone, Head director's mobile). Later.

## What's working well

- Real dates, checked against the clean-up rules by four reviewers.
- Phone hints that name real people and days, and the door-staff window.
- "No password needed" for directors instead of "No account needed".
- The "What else we'll send" footer with real dates, and "Keep my details" to undo an opt-out.
- The school-visit line about the school's own visitor system.
- The sender name leads with the group, and nothing promotes the product.

## By role

- **UX Designer:** the meeting contradiction and the pinned bar; the director info-page contradiction.
- **UI Designer:** only one to rate the info link leaving the form and the preview size as 3; first field below the
  top half.
- **Content Manager:** one name for the helpers; "(opted out)" subject; the under-18 line.
- **Software Engineer:** everything the database doesn't yet keep true: meeting access, director accounts, stale
  dates, the history snapshot, email records.
- **Marketing Manager:** invite-back emails break "Nothing else".
- **Consultant:** the email promises are the one change that matters most.

## Limits

This is an AI review, not testing with real people. Before launch, show the director opt-out and the volunteer email
promise to two or three real directors and parents.
