begin;
select plan(12);

insert into auth.users (id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values
 ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','payroll-admin@example.test','unused',now(),'{}','{"full_name":"Payroll Admin"}',now(),now()),
 ('40000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','payroll-builder@example.test','unused',now(),'{}','{"full_name":"Payroll Builder"}',now(),now()),
 ('40000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','payroll-laborer@example.test','unused',now(),'{}','{"full_name":"Payroll Laborer"}',now(),now());
insert into public.admin_memberships(user_id) values ('40000000-0000-0000-0000-000000000001');
create temp table payroll_test_week as
select ((now() at time zone 'Asia/Jakarta')::date + ((8-extract(isodow from (now() at time zone 'Asia/Jakarta')::date)::integer)%7) + 7)::date as starts_on;
grant select on payroll_test_week to authenticated;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"40000000-0000-0000-0000-000000000003","role":"authenticated"}',true);
select throws_ok(
  $$select public.admin_build_payroll_period((select starts_on from payroll_test_week))$$,
  '42501','Administrator access required','non-admin cannot build payroll'
);
select set_config('request.jwt.claims','{"sub":"40000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
select lives_ok(
  $$select public.admin_save_site_settings((select starts_on from payroll_test_week),'Payroll test site',-6.2,106.8,100,30,'Asia/Jakarta','08:00','17:00',480,480,'[{"label":"Lunch","starts_at_local":"12:00","ends_at_local":"13:00","is_paid":false}]'::jsonb,100000,80000)$$,
  'admin can configure site rates for a future payroll week'
);
reset role;

update public.workers set status='active',worker_type='builder',approved_by='40000000-0000-0000-0000-000000000001',approved_at=now()
where auth_user_id='40000000-0000-0000-0000-000000000002';
update public.workers set status='active',worker_type='laborer',approved_by='40000000-0000-0000-0000-000000000001',approved_at=now()
where auth_user_id='40000000-0000-0000-0000-000000000003';
do $$
declare v_week date; v_site uuid; v_schedule uuid; v_rate uuid; v_builder uuid; v_laborer uuid;
begin
  select starts_on into v_week from payroll_test_week;
  select id into v_site from public.site_config_versions where site_name='Payroll test site' and effective_from=v_week;
  select id into v_schedule from public.schedule_versions where effective_from=v_week;
  select id into v_rate from public.wage_rate_versions where worker_type='builder' and effective_from=v_week and worker_id is null;
  select id into v_builder from public.workers where auth_user_id='40000000-0000-0000-0000-000000000002';
  select id into v_laborer from public.workers where auth_user_id='40000000-0000-0000-0000-000000000003';
  insert into public.attendance_days(worker_id,work_date,status,worker_type_snapshot,site_config_version_id,schedule_version_id,wage_rate_version_id,
    daily_wage_rupiah_snapshot,scheduled_payable_minutes_snapshot,clock_in_at,clock_out_at,actual_elapsed_seconds,counted_payable_seconds,below_minimum,earned_rupiah,reviewed_by,reviewed_at)
  values(v_builder,v_week,'approved','builder',v_site,v_schedule,v_rate,100000,480,(v_week+'08:00'::time) at time zone 'Asia/Jakarta',(v_week+'17:00'::time) at time zone 'Asia/Jakarta',32400,28800,false,90000,'40000000-0000-0000-0000-000000000001',now()),
    (v_laborer,v_week,'pending_review','laborer',v_site,v_schedule,v_rate,80000,480,(v_week+'08:00'::time) at time zone 'Asia/Jakarta',(v_week+'17:00'::time) at time zone 'Asia/Jakarta',32400,28800,false,72000,null,null);
end $$;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"40000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
select lives_ok($$select public.admin_build_payroll_period((select starts_on from payroll_test_week))$$,'admin builds a weekly snapshot');
select lives_ok($$select public.admin_lock_payroll_period(id) from public.payroll_periods where starts_on=(select starts_on from payroll_test_week)$$,'admin can atomically lock payroll');
reset role;

select is((select count(*)::integer from public.payroll_periods where starts_on=(select starts_on from payroll_test_week)),1,'one payroll version is created');
select is((select count(*)::integer from public.payroll_lines where payroll_period_id=(select id from public.payroll_periods where starts_on=(select starts_on from payroll_test_week))),1,'payroll includes only the approved attendance line');
select is((select sum(earned_rupiah)::bigint from public.payroll_lines where payroll_period_id=(select id from public.payroll_periods where starts_on=(select starts_on from payroll_test_week))),90000::bigint,'payroll retains the approved earned wage snapshot');
select is((select worker_name_snapshot from public.payroll_lines where payroll_period_id=(select id from public.payroll_periods where starts_on=(select starts_on from payroll_test_week))),'Payroll Builder','payroll freezes the worker name');
select is((select status from public.payroll_periods where starts_on=(select starts_on from payroll_test_week)),'locked','the period is locked');
select ok(not has_function_privilege('anon','public.admin_build_payroll_period(date)','EXECUTE'),'anonymous users cannot build payroll');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"40000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
select throws_ok($$select public.admin_lock_payroll_period((select id from public.payroll_periods where starts_on=(select starts_on from payroll_test_week)))$$,'P0001','Payroll period is already locked or does not exist','a locked period cannot be locked twice');
reset role;
select is((select count(*)::integer from public.payroll_lines l join public.workers w on w.id=l.worker_id where w.auth_user_id='40000000-0000-0000-0000-000000000003'),0,'pending attendance is not exported to payroll');
select * from finish();
rollback;
