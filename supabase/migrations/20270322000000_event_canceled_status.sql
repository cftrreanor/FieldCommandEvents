-- An event can be canceled (docs/design-decisions/2026-12-31-refund-list.md, RL2). The new status is on its own here:
-- Postgres can't use a new value in the same step that adds it. 20270323000000_cancel_events.sql does the rest, so run
-- this one first. Safe to run twice.
alter type public.event_status add value if not exists 'canceled';
