begin;
select plan(9);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'admin-worker-test@example.test', 'unused-test-hash', now(), '{}'::jsonb,
   '{"full_name":"Test Admin"}'::jsonb, now(), now()),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'approval-worker-test@example.test', 'unused-test-hash', now(), '{}'::jsonb,
   '{"full_name":"Approval Worker"}'::jsonb, now(), now()),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rejection-worker-test@example.test', 'unused-test-hash', now(), '{}'::jsonb,
   '{"full_name":"Rejection Worker"}'::jsonb, now(), now());
insert into public.admin_memberships (user_id)
values ('20000000-0000-0000-0000-000000000001');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$select public.admin_decide_worker((select id from public.workers where auth_user_id = '20000000-0000-0000-0000-000000000002'),'approve','builder',null)$$,
  '42501', 'Administrator access required', 'a non-admin cannot approve a registration'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select throws_ok(
  $$select public.admin_decide_worker((select id from public.workers where auth_user_id = '20000000-0000-0000-0000-000000000002'),'approve',null,null)$$,
  '22023', 'Approval requires a valid worker category', 'approval requires a category'
);
select is(
  public.admin_decide_worker((select id from public.workers where auth_user_id = '20000000-0000-0000-0000-000000000002'),'approve','builder',null),
  (select id from public.workers where auth_user_id = '20000000-0000-0000-0000-000000000002'),
  'admin can approve a pending worker'
);
reset role;

select is((select status from public.workers where auth_user_id = '20000000-0000-0000-0000-000000000002'), 'active', 'approval activates the worker');
select is((select worker_type from public.workers where auth_user_id = '20000000-0000-0000-0000-000000000002'), 'builder', 'approval assigns the selected category');
select is((select count(*)::integer from public.audit_events where entity_id = (select id from public.workers where auth_user_id = '20000000-0000-0000-0000-000000000002') and event_type = 'worker_registration_approved'), 1, 'approval writes an audit event');
select is((select count(*)::integer from public.notification_outbox o join public.email_recipients r on r.id = o.recipient_id where r.worker_id = (select id from public.workers where auth_user_id = '20000000-0000-0000-0000-000000000002')), 1, 'approval queues one notification intent');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"20000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select throws_ok(
  $$select public.admin_decide_worker((select id from public.workers where auth_user_id = '20000000-0000-0000-0000-000000000003'),'reject',null,null)$$,
  '22023', 'Rejection requires a reason', 'rejection requires an explanation'
);
select public.admin_decide_worker((select id from public.workers where auth_user_id = '20000000-0000-0000-0000-000000000003'),'reject',null,'Duplicate registration');
reset role;
select is((select rejection_reason from public.workers where auth_user_id = '20000000-0000-0000-0000-000000000003'), 'Duplicate registration', 'rejection records its reason');

select * from finish();
rollback;
