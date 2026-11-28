begin;

alter table public.attendance_days add column worker_name_snapshot text;
update public.attendance_days d set worker_name_snapshot=w.full_name from public.workers w where w.id=d.worker_id and d.worker_name_snapshot is null;
create or replace function private.set_attendance_worker_snapshot()
returns trigger language plpgsql set search_path = '' as $function$
begin
  if new.worker_name_snapshot is null then
    select full_name into new.worker_name_snapshot from public.workers where id=new.worker_id;
  end if;
  return new;
end;
$function$;
revoke all on function private.set_attendance_worker_snapshot() from public,anon,authenticated,service_role;
create trigger attendance_days_worker_name_snapshot before insert on public.attendance_days
  for each row execute function private.set_attendance_worker_snapshot();

create or replace function public.admin_build_payroll_period(p_starts_on date)
returns uuid language plpgsql security definer set search_path = '' as $function$
declare
  v_actor uuid:=auth.uid(); v_period_id uuid; v_timezone text; v_version integer;
begin
  if v_actor is null or not exists(select 1 from public.admin_memberships where user_id=v_actor and revoked_at is null) then raise exception using errcode='42501',message='Administrator access required'; end if;
  if extract(isodow from p_starts_on)<>1 then raise exception using errcode='22023',message='Payroll periods start on Monday'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_starts_on::text,0));
  select timezone into v_timezone from public.site_config_versions where effective_from<=p_starts_on and (effective_to is null or effective_to>p_starts_on) order by effective_from desc limit 1;
  if v_timezone is null then raise exception using errcode='P0001',message='Site timezone is not configured'; end if;
  select coalesce(max(version),0)+1 into v_version from public.payroll_periods where starts_on=p_starts_on and ends_on=p_starts_on+6;
  insert into public.payroll_periods(site_timezone,starts_on,ends_on,version,status)
    values(v_timezone,p_starts_on,p_starts_on+6,v_version,'open') returning id into v_period_id;
  insert into public.payroll_lines(payroll_period_id,worker_id,work_date,attendance_day_id,worker_name_snapshot,worker_type_snapshot,payable_seconds,daily_wage_rupiah,earned_rupiah)
    select v_period_id,d.worker_id,d.work_date,d.id,coalesce(d.worker_name_snapshot,w.full_name),d.worker_type_snapshot,d.counted_payable_seconds,
      d.daily_wage_rupiah_snapshot,d.earned_rupiah
    from public.attendance_days d join public.workers w on w.id=d.worker_id
    where d.work_date between p_starts_on and p_starts_on+6 and d.status='approved';
  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
    values(v_actor,'payroll_period_built','payroll_period',v_period_id,jsonb_build_object('starts_on',p_starts_on,'ends_on',p_starts_on+6,'version',v_version));
  return v_period_id;
end;
$function$;
revoke all on function public.admin_build_payroll_period(date) from public,anon,authenticated,service_role;
grant execute on function public.admin_build_payroll_period(date) to authenticated;

create or replace function public.admin_lock_payroll_period(p_period_id uuid)
returns void language plpgsql security definer set search_path = '' as $function$
declare v_actor uuid:=auth.uid(); v_period public.payroll_periods%rowtype;
begin
  if v_actor is null or not exists(select 1 from public.admin_memberships where user_id=v_actor and revoked_at is null) then raise exception using errcode='42501',message='Administrator access required'; end if;
  select * into v_period from public.payroll_periods where id=p_period_id for update;
  if not found or v_period.status<>'open' then raise exception using errcode='P0001',message='Payroll period is already locked or does not exist'; end if;
  update public.payroll_periods set status='locked',locked_by=v_actor,locked_at=clock_timestamp() where id=p_period_id;
  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
    values(v_actor,'payroll_period_locked','payroll_period',p_period_id,jsonb_build_object('line_count',(select count(*) from public.payroll_lines where payroll_period_id=p_period_id)));
end;
$function$;
revoke all on function public.admin_lock_payroll_period(uuid) from public,anon,authenticated,service_role;
grant execute on function public.admin_lock_payroll_period(uuid) to authenticated;

commit;
