-- The public bring list shows no names and no notes (owner decision II2, docs/design-decisions/2026-12-10-item-invite.md;
-- replaces 2026-12-06-volunteer-event.md decision 43). public_item_board(p_event_id) gave anyone (anon and
-- authenticated) each published item's sign-ups with the person's first name and their note. Its only caller was the
-- public sign-up page (src/app/e/[slug]/volunteer/page.tsx), which no longer asks, so it's dropped rather than kept for
-- the service role: nothing else calls it, and a function that hands out names is safer gone than unused.
--
-- The event's team keeps "See who's bringing what": that page reads item_signups and volunteers(full_name) under the
-- signed-in organizer's own row-level security, not through this function, so it's unchanged. "x of y still needed"
-- and "Covered" come from station_items.claimed_count, which the public still reads.
--
-- Safe to run twice: "if exists". Nothing is created, so there are no grants to give.

drop function if exists public.public_item_board(uuid);
