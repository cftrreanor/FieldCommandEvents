# Writes supabase/checks/missing-updates.sql: a read-only query that lists the database updates (supabase/migrations)
# a live database is missing, by checking a few things each one creates that no later one removes or remakes, and the
# newest wording of each function. Run: python3 scripts/missing-db-updates.py supabase/migrations supabase/checks/missing-updates.sql
# (Written 2026-12-20, after the passcode update turned out never to have run in production.)
import re, sys, glob, os
files = sorted(glob.glob(sys.argv[1] + "/*.sql"))
ID = r'(?:public\.)?"?([a-z_][a-z0-9_]*)"?'
def clean(t):
    t = re.sub(r'--[^\n]*', '', t)
    t = re.sub(r'/\*.*?\*/', '', t, flags=re.S)
    t = re.sub(r'\$([a-z_]*)\$.*?\$\1\$', '', t, flags=re.S)  # function bodies
    return t.lower()
created = {}   # file -> list of markers
everywhere_created = {}
removed = set()
for f in files:
    t = clean(open(f).read())
    ms = []
    for stmt in t.split(';'):
        s = ' '.join(stmt.split())
        for m in re.finditer(r'create table (?:if not exists )?' + ID, s): ms.append(('table', m.group(1), ''))
        m = re.match(r'alter table (?:if exists )?(?:only )?' + ID + r'(.*)', s)
        if m:
            tbl, rest = m.group(1), m.group(2)
            for c in re.finditer(r'add column (?:if not exists )?"?([a-z_][a-z0-9_]*)', rest): ms.append(('column', tbl, c.group(1)))
            for c in re.finditer(r'drop column (?:if exists )?"?([a-z_][a-z0-9_]*)', rest): removed.add(('column', tbl, c.group(1)))
            for c in re.finditer(r'rename column "?([a-z_][a-z0-9_]*)', rest): removed.add(('column', tbl, c.group(1)))
            if re.search(r'rename to ', rest): removed.add(('table', tbl, ''))
        for m in re.finditer(r'create (?:or replace )?function ' + ID + r'\s*\(', s): ms.append(('function', m.group(1), ''))
        for m in re.finditer(r'create policy "([^"]+)" on ' + ID, s): ms.append(('policy', m.group(2), m.group(1)))
        for m in re.finditer(r'create (?:or replace )?trigger "?([a-z_][a-z0-9_]*)"? (?:before|after|instead)[^;]*? on (?:([a-z_]+)\.)?"?([a-z_][a-z0-9_]*)', s):
            if m.group(2) in (None, 'public'): ms.append(('trigger', m.group(3), m.group(1)))
        for m in re.finditer(r'create (?:unique )?index (?:concurrently )?(?:if not exists )?"?([a-z_][a-z0-9_]*)', s): ms.append(('index', m.group(1), ''))
        for m in re.finditer(r'drop table (?:if exists )?' + ID, s): removed.add(('table', m.group(1), ''))
        for m in re.finditer(r'drop function (?:if exists )?' + ID, s): removed.add(('function', m.group(1), ''))
        for m in re.finditer(r'drop policy (?:if exists )?"([^"]+)" on ' + ID, s): removed.add(('policy', m.group(2), m.group(1)))
        for m in re.finditer(r'drop trigger (?:if exists )?"?([a-z_][a-z0-9_]*)"? on ' + ID, s): removed.add(('trigger', m.group(2), m.group(1)))
        for m in re.finditer(r'drop index (?:if exists )?' + ID, s): removed.add(('index', m.group(1), ''))
        for m in re.finditer(r'alter index (?:if exists )?' + ID + r' rename', s): removed.add(('index', m.group(1), ''))
        for m in re.finditer(r'alter function ' + ID + r'[^;]* rename', s): removed.add(('function', m.group(1), ''))
    created[f] = ms
    for x in ms: everywhere_created.setdefault(x, []).append(f)
removed_tables = {r[1] for r in removed if r[0] == 'table'}
bodies = {}  # fn -> list of (file, body)
for f in files:
    raw = open(f).read()
    for m in re.finditer(r'create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?"?([A-Za-z_][A-Za-z0-9_]*)"?\s*\(.*?\bas\s+\$([a-z_]*)\$(.*?)\$\2\$', raw, flags=re.S|re.I):
        bodies.setdefault(m.group(1).lower(), []).append((f, m.group(3)))
latest = {}
for fn, defs in bodies.items():
    # Only when every definition was read: otherwise a later one we missed may have replaced it.
    if ('function', fn.lower(), '') in removed: continue
    if len({f for f, _ in defs}) != len(set(everywhere_created.get(('function', fn, ''), []))) or len(defs) != len({f for f, _ in defs}): continue
    f, body = defs[-1]
    earlier = [b for _, b in defs[:-1]]
    for line in body.split('\n'):
        l = line.strip()
        if '--' in l: l = l.split('--')[0].strip()
        if len(l) >= 25 and not any(l in b for b in earlier) and body.count(l) == 1:
            latest.setdefault(f, []).append(('body', fn, l)); break
rows = []
for f in files:
    picks = []
    for x in created[f]:
        if x in removed or x in picks: continue
        if x[0] in ('column', 'policy', 'trigger') and x[1] in removed_tables: continue
        if x[0] == 'table' and x[1] in removed_tables: continue
        if len(everywhere_created[x]) > 1: continue   # made again later: can't tell which file ran
        picks.append(x)
    picks = picks[:4] + latest.get(f, [])[:3]
    rows.append((os.path.basename(f), picks))
none = [n for n, p in rows if not p]
vals = []
for n, p in rows:
    for k, a, b in p: vals.append(f"('{n[:-4]}','{k}','{a}','{b.replace(chr(39), chr(39)*2)}')")
sql = """-- Which database updates (supabase/migrations) are missing here. Read-only: it only looks.
-- For each update, a few things it creates; an update shows below if any of them is missing.
with expected(migration, kind, a, b) as (values
  """ + ",\n  ".join(vals) + """
), found as (
  select e.*, case e.kind
    when 'table' then to_regclass('public.' || e.a) is not null
    when 'index' then to_regclass('public.' || e.a) is not null
    when 'column' then exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = e.a and c.column_name = e.b)
    when 'function' then exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = e.a)
    when 'policy' then exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = e.a and p.policyname = e.b)
    when 'body' then exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = e.a and position(e.b in p.prosrc) > 0)
    when 'trigger' then exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relname = e.a and t.tgname = e.b)
  end as here
  from expected e
)
select migration, count(*) filter (where not here) as missing, count(*) as checked,
  string_agg(case when not here then kind || ' ' || a || case when kind = 'body' then ' (older version)' else coalesce(nullif(' ' || b, ' '), '') end end, ', ') as what_is_missing
from found group by migration
having count(*) filter (where not here) > 0
order by migration;
"""
open(sys.argv[2], 'w').write(sql)
print(f"{len(rows)} migrations, {len(vals)} checks, {len(none)} with nothing checkable:", ', '.join(none), file=sys.stderr)
