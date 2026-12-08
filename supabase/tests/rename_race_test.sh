#!/usr/bin/env bash
# Renames at the same moment (20270224000000_volunteer_rename.sql; built check B10, B15), in two sessions at once:
#   1. two items on one list renamed to the same name: the second waits for the first, then is refused;
#   2. two jobs in one event renamed to the same name: the same;
#   3. an item removed while its rename waits: the rename says it's gone, never "renamed".
# Usage: rename_race_test.sh <database>. Made-up people only; cleans up after itself.
set -euo pipefail
DB="$1"
q() { psql -X -q -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
ID() { printf 'ae000000-0000-0000-0000-0000000000%s' "$1"; }
HOST="set request.jwt.claims = '{\"sub\":\"$(ID 01)\",\"email\":\"race.host@example.com\"}'; set role authenticated;"

cleanup() {
  q -c "delete from public.events where organization_id = '$(ID a1)';
        delete from public.organization_members where organization_id = '$(ID a1)';
        delete from public.organizations where id = '$(ID a1)';
        delete from auth.users where id = '$(ID 01)';" >/dev/null 2>&1 || true
}
trap cleanup EXIT

q <<SQL
insert into auth.users (id, email, raw_user_meta_data) values ('$(ID 01)', 'race.host@example.com', '{"full_name":"Rae Host"}');
set session_replication_role = replica;
insert into public.organizations (id, name, slug, subscription_status, free_until) values
  ('$(ID a1)', 'Race Boosters', 'race-boosters', 'comped', current_date + 200);
insert into public.organization_members (organization_id, user_id, role) values ('$(ID a1)', '$(ID 01)', 'owner');
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address, uses_shifts, uses_items) values
  ('$(ID e1)', '$(ID a1)', 'Race Day Picnic', 'race-day-picnic', 'draft', 'volunteer', 'America/Chicago',
   current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 4 hours', '1 Elm St', true, true);
insert into public.stations (id, event_id, name, signup_kind, sort_order) values
  ('$(ID b1)', '$(ID e1)', 'Items to bring', 'items', 0),
  ('$(ID b2)', '$(ID e1)', 'Grill crew', 'shifts', 1),
  ('$(ID b3)', '$(ID e1)', 'Games table', 'shifts', 2);
insert into public.station_items (id, station_id, event_id, name, needed, sort_order) values
  ('$(ID c1)', '$(ID b1)', '$(ID e1)', 'Buns', 2, 0),
  ('$(ID c2)', '$(ID b1)', '$(ID e1)', 'Chips', 2, 1),
  ('$(ID c3)', '$(ID b1)', '$(ID e1)', 'Ice', 2, 2);
set session_replication_role = origin;
SQL

fail() { echo "FAIL: rename race: $1" >&2; exit 1; }

# 1. Two items, one name, at once.
q -c "$HOST begin; select public.rename_thing('$(ID c1)', 'Lemonade'); select pg_sleep(2); commit;" >/dev/null &
first=$!
sleep 0.7
if out=$(q -c "$HOST select public.rename_thing('$(ID c2)', 'LEMONADE');" 2>&1); then fail "two items took the same name at once"; fi
grep -q "already on this list" <<<"$out" || fail "the second item rename gave: $out"
wait "$first"

# 2. Two jobs, one name, at once.
q -c "$HOST begin; select public.rename_job('$(ID b2)', 'Snack bar'); select pg_sleep(2); commit;" >/dev/null &
first=$!
sleep 0.7
if out=$(q -c "$HOST select public.rename_job('$(ID b3)', 'snack bar');" 2>&1); then fail "two jobs took the same name at once"; fi
grep -q "already a job here" <<<"$out" || fail "the second job rename gave: $out"
wait "$first"

# 3. An item removed while its rename waits.
q -c "begin; delete from public.station_items where id = '$(ID c3)'; select pg_sleep(2); commit;" >/dev/null &
first=$!
sleep 0.7
if out=$(q -c "$HOST select public.rename_thing('$(ID c3)', 'Ice (bag)');" 2>&1); then fail "a removed item read as renamed"; fi
grep -q "removed a moment ago" <<<"$out" || fail "the removed item's rename gave: $out"
wait "$first"

echo "Rename race tests passed."
