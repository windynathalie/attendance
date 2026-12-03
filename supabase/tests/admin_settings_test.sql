begin;
select plan(9);

insert into auth.users (id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated',
  'settings-admin@example.test','unused-test-hash',now(),'{}'::jsonb,'{"full_name":"Settings Admin"}'::jsonb,now(),now()),
  ('30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated',
  'settings-worker@example.test','unused-test-hash',now(),'{}'::jsonb,'{"full_name":"Settings Worker"}'::jsonb,now(),now());
insert into public.admin_memberships(user_id) values ('30000000-0000-0000-0000-000000000001');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-0000-0000-000000000002","role":"authenticated"}',true);
select throws_ok(
  $$select public.admin_save_site_settings((now() at time zone 'Asia/Jakarta')::date,'Test site',-6.2,106.8,100,30,'Asia/Jakarta','08:00','17:00',480,480,'[{"label":"Lunch","starts_at_local":"12:00","ends_at_local":"13:00","is_paid":false}]'::jsonb,100000,80000)$$,
  '42501','Administrator access required','site settings require an admin membership'
);

select set_config('request.jwt.claims','{"sub":"30000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
select lives_ok(
  $$select public.admin_save_site_settings((now() at time zone 'Asia/Jakarta')::date,'Test site',-6.2,106.8,100,30,'Asia/Jakarta','08:00','17:00',480,480,'[{"label":"Lunch","starts_at_local":"12:00","ends_at_local":"13:00","is_paid":false}]'::jsonb,100000,80000)$$,
  'admin can save a site, schedule, break, and category wages atomically'
);
reset role;

select is((select count(*)::integer from public.site_config_versions where site_name='Test site'),1,'one effective site version is stored');
select is((select count(*)::integer from public.schedule_versions),1,'one schedule version is stored');
select is((select count(*)::integer from public.schedule_breaks),1,'the schedule break is stored');
select is((select count(*)::integer from public.wage_rate_versions where worker_id is null),2,'both category wages are stored');
select ok(not has_function_privilege('authenticated','public.worker_record_attendance(uuid,text,double precision,double precision,double precision,text,text,text,text,integer)','EXECUTE'),'authenticated callers cannot bypass server-side photo validation');
select ok(has_function_privilege('service_role','public.worker_record_attendance(uuid,text,double precision,double precision,double precision,text,text,text,text,integer)','EXECUTE'),'the server role can record verified attendance');
select ok(not has_function_privilege('anon','public.admin_save_site_settings(date,text,double precision,double precision,integer,integer,text,time,time,integer,integer,jsonb,bigint,bigint)','EXECUTE'),'anonymous callers cannot change settings');
select * from finish();
rollback;
