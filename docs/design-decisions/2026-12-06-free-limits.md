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

## The words (team_add_reason, quoted on screens from src/lib/team-words.ts)

- Licenses, with invitations open: "Your team uses 6 licenses (4 people and 2 invitations), and the Free package
  includes 2. Everyone on it keeps their access, and invitations already sent still work. To add someone, remove people
  or cancel invitations until there's room, or write to us about a package with more licenses."
- Licenses, with none open: "Your team has 3 people, and the Free package includes 2 licenses. Everyone on it keeps
  their access. To add someone, remove people until there's room, or write to us about a package with more licenses."
- Volunteer Leads and Coordinators: "The Free package doesn't include Volunteer Leads and Coordinators. The ones you
  have keep their access. Write to us about a package that includes them." (The middle sentence only when the account
  has some.)
- Usage line on the Account page: "Licenses: 6 in use. Free includes 2"
