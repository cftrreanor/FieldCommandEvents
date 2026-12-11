# Calendar invite for things to bring (2026-12-10)

**Scope (owner):** the owner signed up only to bring something and got no calendar invite. Claude explained that only
shifts get one ("Something they signed up to bring (no time, so no calendar invite)", src/lib/volunteer-emails.ts) and
offered an invite covering the event's hours or an all-day reminder on the event date. Owner: "Yes, send an invite for
the event day".

## Owner decisions

| # | Question | Owner's answer |
|---|---|---|
| II1 | Should people who only sign up to bring something get a calendar invite too? (event hours, or an all-day reminder on the event date) | "Yes, send an invite for the event day": an all-day invite on the event day |
| II2 | (Owner, with a screenshot of the public list: "Bringing: Kira (Green oranges 🤭)", "Bringing: Cleave") | "I really don't like people's names being public to all the volunteers of who signed up for what. Can we please take away that bringing line? It's okay for the host to see those notes and who's bringing it, but let's not make it public." Replaces 2026-12-06-volunteer-event.md decision 43 ("names kept"): the public list shows no names and no notes, and the database no longer gives them to the public; the event's team keeps "See who's bringing what" |
| II3 | Light check (Content 1, Engineer 1): when an organizer takes someone off an item, nobody is emailed, so the new invite would still remind them. Send a short email, or stay silent? | "Send a short email": "You're no longer bringing Brownies for Winter Carnival", with the invite removed or updated |

## Taken from what's already built (not new decisions)

- **Which day, for an event over several days:** the event's first day (`events.starts_on`), the day the existing
  "day before" item reminder counts from (src/app/api/cron/daily/route.ts). If the owner wants another day, that's a
  new question.
