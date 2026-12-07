# Decisions: Free's limits once a package or free period ends (2026-12-06)

Follows docs/design-decisions/2026-12-04-tmea-page.md decision 17 ("limit it later"). Built in claude/free-license-limit
(supabase/migrations/20270215000000_free_limits.sql).

Each account has a stored package and the package it's on now: Free once a paid package, pilot, trial, or sign-up offer
(such as TMEA 2027) has ended. Publishing already followed the package it's on now; the team limits followed the stored
package, so an account kept the old package's licenses (15, or unlimited) and could still add Volunteer Leads and
Coordinators, which Free doesn't include.

| # | Question | Decision | Notes |
|---|---|---|---|
| 1 | What happens to a team that's bigger than Free allows | Owner: **keep them, block new adds** | Everyone already on the team, and invitations already sent, keep their access (an invitation sent before still works when accepted). Nothing is removed or cancelled. Nobody new can be added (host, co-host, Volunteer Lead, Coordinator, invitation, a resend of an expired invitation, or Undo) until the team is within the limit of the package the account is on now. Someone already on the team still doesn't use another license |
| 2 | Which accounts and which limits | Owner: **all of it** | One rule for every account on Free now (TMEA, pilot, trial, ended paid package), covering the license count and Volunteer Leads and Coordinators. Accounts on Free or Free Teacher all along, and accounts whose package is active, are unchanged |
| 3 | Removing a Volunteer Lead or Coordinator on Free (light check P1, K1) | Owner: **warn, and lead with the package** | "On the Free package, you can't add a Volunteer Lead or Coordinator back after removing them" on each Remove confirmation for one and under the team list. The way forward names the package first, then the exact number to remove |
| 4 | Names (light check M1, C1, P8) | Owner: **add "package"** | "Your free pilot of the Event Command package ended …", "Want the Event Command package back?". Package names aren't product names, so they stay |
| 5 | Everything else from the light check | Owner: **as recommended** | docs/design-reviews/2026-12-06-free-limits.md: one calm blue note for every "can't add" message, mailto links with a subject, "Make a team member a co-host", "Resend", the Account note with a My team link |

## The words (team_add_reason, quoted on screens from src/lib/team-words.ts; after the light check)

- Licenses, with invitations open: "Your team uses 6 licenses (4 people and 2 invitations), and the Free package
  includes 2. Everyone on it keeps their access, and invitations already sent still work. To add someone, write to us
  about a package with more licenses, or get your team down to 1 license by removing 5 people or invitations."
- Licenses, with none open: "Your team has 3 people, and the Free package includes 2 licenses. Everyone on it keeps
  their access. To add someone, write to us about a package with more licenses, or get your team down to 1 license by
  removing 2 people." (Screens say "write to us at {email}" as a mailto link, subject "Package with more licenses".)
- Volunteer Leads and Coordinators: "You can't add Volunteer Leads or Coordinators on the Free package. The ones you
  have keep their access. Write to us about a package that includes them." (The middle sentence only when the account
  has some; subject "Package with Volunteer Leads and Coordinators". A co-host who isn't the Account Host, or a
  Volunteer Lead, reads "Ask {Account Host} about a package that includes them.")
- Removing: "On the Free package, you can't add a Volunteer Lead or Coordinator back after removing them"
- My team count: "6 licenses in use: 4 people and 2 open invitations (Volunteer Leads and Coordinators each use one).
  The Free package includes 2. A license is one spot on your team."
- Account: usage line "Licenses: 6 in use, and the Free package includes 2"; note "Nobody new can be added until your
  team is within 2 licenses. See My team"
