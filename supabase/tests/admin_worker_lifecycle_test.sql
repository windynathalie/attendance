begin;
select plan(11);

insert into auth.users (id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values
  ('21000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','lifecycle-admin@example.test','unused',now(),'{}','{"full_name":"Lifecycle Admin"}',now(),now()),
  ('21000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','lifecycle-worker@example.test','unused',now(),'{}','{"full_name":"Lifecycle Worker"}',now(),now()),
  ('21000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','lifecycle-nonadmin@example.test','unused',now(),'{}','{"full_name":"Lifecycle Non Admin"}',now(),now());
insert into public.admin_memberships(user_id) values('21000000-0000-0000-0000-000000000001');
insert into public.site_config_versions(site_name,latitude,longitude,allowed_radius_meters,max_gps_accuracy_meters,timezone,effective_from)
values('Lifecycle test',-6.2,106.8,100,30,'Asia/Jakarta',(now() at time zone 'Asia/Jakarta')::date-2);
update public.workers set status='active',worker_type='laborer',approved_by='21000000-0000-0000-0000-000000000001',approved_at=now()
where auth_user_id='21000000-0000-0000-0000-000000000002';
insert into public.worker_category_history(worker_id,worker_type,effective_from,changed_by)
select id,'laborer',(now() at time zone 'Asia/Jakarta')::date-2,'21000000-0000-0000-0000-000000000001'
from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002';

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"21000000-0000-0000-0000-000000000003","role":"authenticated"}',true);
select throws_ok(
  $$select public.admin_manage_worker((select id from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'deactivate',null,null,'test')$$,
  '42501','Administrator access required','non-admin cannot change worker lifecycle'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"21000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
select is(public.admin_manage_worker((select id from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'deactivate',null,null,'Leave of absence'),
  (select id from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'admin deactivates an active worker');
reset role;
select is((select status from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'deactivated','deactivation removes active attendance access');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"21000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
select is(public.admin_manage_worker((select id from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'activate',null,null,'Returned to work'),
  (select id from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'admin reactivates a deactivated worker');
select is(public.admin_manage_worker((select id from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'change_category','builder',(now() at time zone 'Asia/Jakarta')::date+1,'Promotion'),
  (select id from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'admin schedules an effective-dated category change');
reset role;
select is((select status from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'active','reactivation restores worker access');
select is((select worker_type from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'laborer','future category does not rewrite current worker category early');
select is((select count(*)::integer from public.worker_category_history h join public.workers w on w.id=h.worker_id where w.auth_user_id='21000000-0000-0000-0000-000000000002' and h.worker_type='builder' and h.effective_from=(now() at time zone 'Asia/Jakarta')::date+1),1,'category history records the future category');
select is((select effective_to from public.worker_category_history h join public.workers w on w.id=h.worker_id where w.auth_user_id='21000000-0000-0000-0000-000000000002' and h.worker_type='laborer' order by effective_from desc limit 1),(now() at time zone 'Asia/Jakarta')::date+1,'prior category ends on the new effective date');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"21000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
select is(public.admin_manage_worker((select id from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'soft_delete',null,null,'Account closed'),
  (select id from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'admin can soft-delete a worker');
reset role;
select is((select status from public.workers where auth_user_id='21000000-0000-0000-0000-000000000002'),'deleted','soft-delete blocks further worker commands');

select * from finish();
rollback;
