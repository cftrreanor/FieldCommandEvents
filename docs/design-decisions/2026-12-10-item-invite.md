# Calendar invite for things to bring (2026-12-10)

**Scope (owner):** the owner signed up only to bring something and got no calendar invite. Claude explained that only
shifts get one ("Something they signed up to bring (no time, so no calendar invite)", src/lib/volunteer-emails.ts) and
offered an invite covering the event's hours or an all-day reminder on the event date. Owner: "Yes, send an invite for
the event day".

## Owner decisions

| # | Question | Owner's answer |
|---|---|---|
| II1 | Should people who only sign up to bring something get a calendar invite too? (event hours, or an all-day reminder on the event date) | "Yes, send an invite for the event day": an all-day invite on the event day |

## Taken from what's already built (not new decisions)

- **Which day, for an event over several days:** the event's first day (`events.starts_on`), the day the existing
  "day before" item reminder counts from (src/app/api/cron/daily/route.ts). If the owner wants another day, that's a
  new question.
