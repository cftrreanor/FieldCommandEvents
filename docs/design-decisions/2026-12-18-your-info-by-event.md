# Decisions: "How we handle your info" by event, and trust wording (2026-12-18)

Review: docs/design-reviews/2026-12-18-your-info-by-event.md

| # | Finding | Severity | Decision | Notes |
|---|---|---|---|---|
| 1 | Pop-up over a form not designed; "Back to…" could lose the form | 3 | Take the advice | Shared window with Close, no Back link; "Back to [event]" only on the page |
| 2 | "Right away if you cancel" not true for volunteers | 3 | Take the advice | Owner: "Change volunteers first". A volunteer who cancels their last shift or item is deleted with it (20270309000000_cancel_deletes_volunteer.sql), kept while anyone they signed up is still on |
| 3 | Bold delete date next to a 2-year record | 3 | Take the advice | "Your phone and sign-ups are kept…, then deleted on [date]. [Group] keeps your name, email, and how many times you've helped for 2 years after your last event." |
| 4 | Two email queues never cleaned up | 3 | Take the advice | Owner: fix now. Purged with the person's details; sent rows after 7 days |
| 5 | "Who sees it" leaves people out | 3 | Take the advice | Organizers and lead volunteers; helpers running your job; people on your shift; the daily list when the group sends one |
| 6 | School visit cancel exceptions | 3 | Take the advice | The school is told so it can remove any copy; once someone is sent to the front office, ask the school to cancel |
| 7 | Severity 2 list in the report | 2 | Take the advice | All fixed in the mock-ups (owner took every fix) |

## Owner choices

- Cancelling: deleted right away for every kind, after the volunteer change (owner, 2026-12-18).
- Bookings get their own section, "Booking a conference or meeting" (owner, 2026-12-18).
- Trust wording update (same day, owner's second ask): the top line stays "No account needed, no ads, and no spam";
  email hints list every email and end "No spam or targeted ads."; link previews say "No account needed · Deleted
  after the event" (history groups "Phone deleted after the event", directors only "No password needed"); directors
  who keep their details see that they're kept so [group] can invite them back; the volunteer phone
  hint stays as approved, because organizers and lead volunteers see phones any day.

## Built differently from the mock-ups (owner to confirm at the PR)

1. Spacing on the 4 px grid: 8 px between answers and 12 px inside the light panel (mock-ups: 10 px); the promise
   line is 14 px so it stays on one line in the app's font.
2. To fit one phone screen in the app, the school visit's cancel sentence reads "Once someone is sent to the front
   office, ask the school to cancel." Directors' answers (not mocked) are shortened the same way.
3. "Privacy policy" points to the Data privacy page until the attorney's page is approved.
4. The public footer's "How we handle your info" on event pages now carries the event and opens the shared window.
5. Reminder emails get the same "How we handle your info" link, and drop the product line, like confirmations.
6. After someone cancels their last shift or item, the cancel email has no "View my other shifts" or "View my
   sign-ups" button, since that page is gone.
7. An organizer releasing a no-show keeps the volunteer's record until the 10-day clean-up; only the volunteer's own
   cancel deletes it.
8. With no group (a teacher's own account), the questions line asks the teacher.
9. After the code check, the class party's deletion answer reads "…then deleted on [date], or the day you cancel
   everything" in place of "Cancel everything and it's all deleted that day": the organizer's note that someone
   canceled keeps their name for a week, so "all" wasn't true. Without volunteer history it reads "Cancel everything
   and it's deleted that day, except the organizer's note that you canceled." To stay on one phone screen, "how many
   times you've helped" is "how often you've helped".
10. "Helpers running your job see your email and phone only on the day of your shift" (it said they see the email any
    day; the database shows both on the day only).
11. The director line under Register says "Your details are kept for 2 years after the contest, then deleted on
    [date], so [group] can invite you back." Before they register, they haven't chosen yet, so "You chose to keep" is
    left for after.
12. A band contest's or festival's main page links to the full page (it has both bands and volunteers), and a link
    asking for a role the event can't have shows that event's own answers.
