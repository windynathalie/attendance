begin;
select plan(38);

select has_table('public', 'attendance_photo_metadata', 'attendance photo metadata exists');
select has_table('public', 'correction_requests', 'correction requests persist original corrections');
select has_table('public', 'email_batches', 'targeted email batches are tracked');
select has_table('public', 'email_recipients', 'individual email delivery attempts are tracked');
select has_table('public', 'notification_outbox', 'notification intents use an outbox');
select has_table('public', 'payroll_periods', 'payroll periods are versioned and lockable');
select has_table('public', 'payroll_lines', 'payroll lines preserve worker and attendance snapshots');
select has_table('public', 'payroll_adjustments', 'locked payroll corrections use adjustments');

select ok((select relrowsecurity from pg_class where oid = 'public.attendance_photo_metadata'::regclass), 'photo metadata has RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.correction_requests'::regclass), 'correction requests have RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.notification_outbox'::regclass), 'outbox has RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.payroll_lines'::regclass), 'payroll lines have RLS');
select ok((select bool_and(relrowsecurity) from pg_class where oid in (
  'public.attendance_photo_metadata'::regclass, 'public.correction_requests'::regclass,
  'public.email_batches'::regclass, 'public.email_recipients'::regclass,
  'public.notification_outbox'::regclass, 'public.payroll_periods'::regclass,
  'public.payroll_lines'::regclass, 'public.payroll_adjustments'::regclass
)), 'all operational tables have RLS enabled');
select ok(not exists (
  select 1 from information_schema.role_table_grants
  where grantee in ('anon','authenticated') and table_schema = 'public'
    and table_name in ('attendance_photo_metadata','correction_requests','email_batches','email_recipients',
      'notification_outbox','payroll_periods','payroll_lines','payroll_adjustments')
    and privilege_type in ('INSERT','UPDATE','DELETE')
), 'no client role can directly mutate operational data');

select ok(not has_table_privilege('authenticated', 'public.correction_requests', 'INSERT'), 'workers cannot directly insert correction requests');
select ok(not has_column_privilege('authenticated', 'public.correction_requests', 'token_hash', 'SELECT'), 'token hashes are not exposed to authenticated clients');
select ok(has_table_privilege('authenticated', 'public.correction_requests_public', 'SELECT'), 'authenticated clients can read the token-free correction view');
select ok(not has_table_privilege('authenticated', 'public.payroll_lines', 'UPDATE'), 'authenticated users cannot mutate payroll snapshots');
select ok(not has_table_privilege('anon', 'public.payroll_periods', 'SELECT'), 'anonymous users cannot read payroll');

select ok(exists (
  select 1 from pg_constraint where conrelid = 'public.correction_requests'::regclass
    and conname = 'correction_requests_token_hash_check'
), 'correction tokens must be stored as 32-byte hashes');
select ok(exists (
  select 1 from pg_indexes where schemaname = 'public'
    and indexname = 'correction_requests_one_active_per_day'
), 'only one active correction request exists per attendance day');
select ok(exists (
  select 1 from pg_constraint where conrelid = 'public.notification_outbox'::regclass
    and conname = 'notification_outbox_recipient_id_key'
), 'each recipient has one outbox intent');
select ok(exists (
  select 1 from pg_constraint where conrelid = 'public.payroll_lines'::regclass
    and conname = 'payroll_lines_payroll_period_id_attendance_day_id_key'
), 'attendance is represented once per payroll version');
select ok(exists (
  select 1 from pg_constraint where conrelid = 'public.payroll_adjustments'::regclass
    and conname = 'payroll_adjustments_correction_request_id_key'
), 'a correction creates at most one payroll adjustment');
select ok(exists (
  select 1 from pg_constraint where conrelid = 'public.attendance_events'::regclass
    and conname = 'attendance_events_photo_metadata_fkey'
), 'attendance events can reference only matching worker photo metadata');

select ok(exists (select 1 from storage.buckets where id = 'attendance-evidence' and public = false), 'attendance evidence bucket is private');
select ok(exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'attendance_evidence_insert_own'), 'workers may upload evidence only through owner-scoped policy');
select ok(exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'attendance_evidence_read_own'), 'evidence reads are owner scoped');
select ok(not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'attendance_evidence_delete_own'), 'workers cannot delete attendance evidence');

select ok(not has_table_privilege('authenticated', 'public.email_recipients', 'UPDATE'), 'authenticated users cannot forge delivery state');
select ok(not has_table_privilege('authenticated', 'public.notification_outbox', 'DELETE'), 'authenticated users cannot delete notification intents');
select ok(exists (
  select 1 from pg_indexes where schemaname = 'public'
    and indexname = 'notification_outbox_dispatch_idx'
), 'outbox has an index for pending dispatch');
select ok(exists (
  select 1 from pg_constraint where conrelid = 'public.notification_outbox'::regclass
    and conname = 'notification_outbox_payload_refs_only'
), 'outbox payload cannot persist correction tokens or arbitrary URLs');

select ok(exists (
  select 1 from pg_policies where schemaname = 'public' and tablename = 'payroll_lines'
    and policyname = 'payroll_lines_read_self_or_admin'
), 'payroll lines are scoped to the worker or an admin');
select ok(exists (
  select 1 from pg_policies where schemaname = 'public' and tablename = 'correction_requests'
    and policyname = 'correction_requests_read_self'
), 'workers can read only their correction requests');

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-worker-one@example.test', 'unused-test-hash', now(), '{}'::jsonb,
   '{"full_name":"RLS Worker One"}'::jsonb, now(), now()),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-worker-two@example.test', 'unused-test-hash', now(), '{}'::jsonb,
   '{"full_name":"RLS Worker Two"}'::jsonb, now(), now());
insert into public.admin_memberships (user_id)
values ('10000000-0000-0000-0000-000000000002');

create temporary table worker_one_visible_workers (id uuid);
create temporary table admin_visible_workers (id uuid);
grant insert on worker_one_visible_workers, admin_visible_workers to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
insert into pg_temp.worker_one_visible_workers select id from public.workers;
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
insert into pg_temp.admin_visible_workers select id from public.workers;
reset role;

select is((select count(*)::integer from worker_one_visible_workers), 1, 'worker RLS exposes its own linked profile only');
select ok(not exists (select 1 from worker_one_visible_workers where id = '10000000-0000-0000-0000-000000000002'), 'worker RLS hides another worker profile');
select is((select count(*)::integer from admin_visible_workers), 2, 'active admin RLS exposes the worker directory');

select * from finish();
rollback;
