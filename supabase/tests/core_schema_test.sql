begin;
select plan(15);

select has_table('public', 'admin_memberships', 'admin membership table exists');
select has_table('public', 'workers', 'worker profile table exists');
select has_table('public', 'site_config_versions', 'site config history exists');
select has_table('public', 'schedule_versions', 'schedule history exists');
select has_table('public', 'wage_rate_versions', 'wage history exists');
select has_table('public', 'attendance_days', 'daily attendance table exists');
select has_table('public', 'attendance_events', 'attendance evidence table exists');
select has_table('public', 'audit_events', 'audit table exists');

select ok(
  exists (
    select 1 from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'auth' and c.relname = 'users'
      and t.tgname = 'auth_user_creates_pending_worker' and not t.tgisinternal
  ),
  'auth signup creates a pending worker profile'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_constraint c
    where c.conrelid = 'public.workers'::regclass
      and c.contype = 'u' and c.conname = 'workers_auth_user_id_key'
  ),
  'worker profile is unique per Auth user'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_constraint c
    where c.conrelid = 'public.attendance_days'::regclass
      and c.contype = 'u' and c.conname = 'attendance_days_worker_id_work_date_key'
  ),
  'attendance is unique per worker and work date'
);

select ok(
  (select bool_and(c.relrowsecurity)
   from pg_catalog.pg_class c
   join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r'),
  'RLS is enabled on all public base tables'
);

select ok(
  has_table_privilege('authenticated', 'public.workers', 'SELECT'),
  'authenticated role can query workers subject to RLS'
);
select ok(
  not has_table_privilege('authenticated', 'public.workers', 'INSERT'),
  'authenticated role cannot insert worker profiles'
);
select ok(
  not has_table_privilege('anon', 'public.workers', 'SELECT'),
  'anon role cannot query worker profiles'
);

select * from finish();
rollback;
