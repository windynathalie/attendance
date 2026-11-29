begin;

-- Clock-in and clock-out are independent captured events. A day may therefore
-- have either timestamp while it is incomplete, or neither after an admin
-- explicitly marks the day absent.
do $migration$
declare
  constraint_row record;
begin
  for constraint_row in
    select conname from pg_catalog.pg_constraint
    where conrelid = 'public.attendance_days'::regclass and contype = 'c'
  loop
    execute format('alter table public.attendance_days drop constraint %I', constraint_row.conname);
  end loop;
end;
$migration$;

alter table public.attendance_days alter column clock_in_at drop not null;
alter table public.attendance_days add constraint attendance_days_status_check
  check (status in ('in_progress','needs_correction','pending_review','forgotten','approved','rejected','absent'));
alter table public.attendance_days add constraint attendance_days_worker_type_snapshot_check
  check (worker_type_snapshot in ('builder','laborer'));
alter table public.attendance_days add constraint attendance_days_daily_wage_snapshot_check
  check (daily_wage_rupiah_snapshot >= 0);
alter table public.attendance_days add constraint attendance_days_scheduled_minutes_snapshot_check
  check (scheduled_payable_minutes_snapshot > 0);
alter table public.attendance_days add constraint attendance_days_actual_elapsed_seconds_check
  check (actual_elapsed_seconds is null or actual_elapsed_seconds >= 0);
alter table public.attendance_days add constraint attendance_days_counted_payable_seconds_check
  check (counted_payable_seconds is null or counted_payable_seconds >= 0);
alter table public.attendance_days add constraint attendance_days_earned_rupiah_check
  check (earned_rupiah is null or earned_rupiah >= 0);
alter table public.attendance_days add constraint attendance_days_clock_order_check
  check (status = 'needs_correction' or clock_in_at is null or clock_out_at is null or clock_out_at > clock_in_at);
alter table public.attendance_days add constraint attendance_days_time_state_check
  check (
    (status = 'absent' and clock_in_at is null and clock_out_at is null)
    or (status = 'in_progress' and (clock_in_at is null or clock_out_at is null) and (clock_in_at is not null or clock_out_at is not null))
    or (status = 'forgotten' and clock_in_at is not null and clock_out_at is null)
    or (status in ('pending_review','approved','rejected') and clock_in_at is not null and clock_out_at is not null and clock_out_at > clock_in_at)
    or (status = 'needs_correction' and clock_in_at is not null and clock_out_at is not null and clock_out_at <= clock_in_at)
  );
alter table public.attendance_days add constraint attendance_days_rejected_reason_check
  check (status <> 'rejected' or nullif(btrim(rejection_reason), '') is not null);
alter table public.attendance_days add constraint attendance_days_review_actor_check
  check ((status in ('approved','rejected')) = (reviewed_by is not null and reviewed_at is not null));
alter table public.attendance_days add constraint attendance_days_review_pair_check
  check ((reviewed_by is null) = (reviewed_at is null));

create or replace function public.worker_record_attendance(
  p_event_kind text,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_meters double precision,
  p_idempotency_key text,
  p_object_key text,
  p_photo_sha256_hex text,
  p_content_type text,
  p_byte_size integer
) returns table(attendance_day_id uuid, attendance_status text, recorded_at timestamptz)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_worker public.workers%rowtype;
  v_site public.site_config_versions%rowtype;
  v_schedule public.schedule_versions%rowtype;
  v_rate public.wage_rate_versions%rowtype;
  v_day public.attendance_days%rowtype;
  v_now timestamptz := clock_timestamp();
  v_date date;
  v_worker_type text;
  v_distance double precision;
  v_start timestamptz;
  v_end timestamptz;
  v_overlap numeric;
  v_unpaid numeric;
  v_counted bigint;
  v_elapsed bigint;
  v_earned bigint;
  v_digest bytea;
begin
  if v_user is null then raise exception using errcode='42501', message='Sign in required'; end if;
  if p_event_kind not in ('clock_in','clock_out') then raise exception using errcode='22023', message='Invalid attendance action'; end if;
  if p_idempotency_key is null or length(p_idempotency_key)>100 then raise exception using errcode='22023', message='Invalid request key'; end if;
  if p_latitude is null or p_latitude not between -90 and 90 or p_longitude is null or p_longitude not between -180 and 180 or p_accuracy_meters is null or p_accuracy_meters<0 then
    raise exception using errcode='22023', message='Invalid device location'; end if;
  if p_content_type not in ('image/jpeg','image/png','image/webp') or p_byte_size not between 1 and 10485760 or p_photo_sha256_hex !~ '^[0-9a-fA-F]{64}$' then
    raise exception using errcode='22023', message='Invalid attendance evidence'; end if;

  select * into v_worker from public.workers where auth_user_id=v_user for update;
  if not found or v_worker.status<>'active' or v_worker.worker_type is null then raise exception using errcode='42501', message='Active approved worker required'; end if;
  if exists(select 1 from public.attendance_events e where e.worker_id=v_worker.id and e.idempotency_key=p_idempotency_key) then
    return query select d.id,d.status,e.server_recorded_at from public.attendance_events e
      join public.attendance_days d on d.id=e.attendance_day_id
      where e.worker_id=v_worker.id and e.idempotency_key=p_idempotency_key;
    return;
  end if;

  select * into v_site from public.site_config_versions s where s.effective_from<=(v_now at time zone s.timezone)::date
    and (s.effective_to is null or s.effective_to>(v_now at time zone s.timezone)::date) order by s.effective_from desc limit 1;
  if not found then raise exception using errcode='P0001', message='Site settings are not configured'; end if;
  v_date := (v_now at time zone v_site.timezone)::date;
  select h.worker_type into v_worker_type from public.worker_category_history h
    where h.worker_id=v_worker.id and h.effective_from<=v_date and (h.effective_to is null or h.effective_to>v_date)
    order by h.effective_from desc limit 1;
  v_worker_type := coalesce(v_worker_type,v_worker.worker_type);
  if p_accuracy_meters>v_site.max_gps_accuracy_meters then raise exception using errcode='P0001', message='GPS accuracy exceeds the allowed limit'; end if;
  v_distance := 6371000*2*asin(sqrt(power(sin(radians(p_latitude-v_site.latitude)/2),2)+cos(radians(v_site.latitude))*cos(radians(p_latitude))*power(sin(radians(p_longitude-v_site.longitude)/2),2)));
  if v_distance>v_site.allowed_radius_meters then raise exception using errcode='P0001', message='You are outside the attendance site boundary'; end if;
  select * into v_schedule from public.schedule_versions where effective_from<=v_date and (effective_to is null or effective_to>v_date) order by effective_from desc limit 1;
  if not found then raise exception using errcode='P0001', message='Work schedule is not configured'; end if;
  select * into v_rate from public.wage_rate_versions where worker_id=v_worker.id and effective_from<=v_date and (effective_to is null or effective_to>v_date) order by effective_from desc limit 1;
  if not found then select * into v_rate from public.wage_rate_versions where worker_type=v_worker_type and worker_id is null and effective_from<=v_date and (effective_to is null or effective_to>v_date) order by effective_from desc limit 1; end if;
  if not found then raise exception using errcode='P0001', message='Wage settings are not configured'; end if;
  if p_object_key !~ ('^'||v_user::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$') then raise exception using errcode='22023', message='Invalid evidence object'; end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='attendance-evidence' and o.name=p_object_key and o.owner_id=v_user::text) then raise exception using errcode='42501', message='Attendance evidence upload is missing'; end if;
  v_digest := decode(p_photo_sha256_hex,'hex');

  select * into v_day from public.attendance_days where worker_id=v_worker.id and work_date=v_date for update;
  if not found then
    insert into public.attendance_days(worker_id,work_date,status,worker_type_snapshot,site_config_version_id,schedule_version_id,wage_rate_version_id,
      daily_wage_rupiah_snapshot,scheduled_payable_minutes_snapshot,clock_in_at,clock_out_at)
    values(v_worker.id,v_date,'in_progress',v_worker_type,v_site.id,v_schedule.id,v_rate.id,v_rate.daily_wage_rupiah,v_schedule.scheduled_payable_minutes,
      case when p_event_kind='clock_in' then v_now else null end,
      case when p_event_kind='clock_out' then v_now else null end) returning * into v_day;
  else
    if v_day.status in ('pending_review','approved','rejected','forgotten','needs_correction','absent') then
      raise exception using errcode='P0001', message='Attendance for today is already complete or requires administrator correction';
    end if;
    if p_event_kind='clock_in' and v_day.clock_in_at is not null then raise exception using errcode='P0001', message='Clock-in is already recorded'; end if;
    if p_event_kind='clock_out' and v_day.clock_out_at is not null then raise exception using errcode='P0001', message='Clock-out is already recorded'; end if;

    update public.attendance_days set
      clock_in_at=case when p_event_kind='clock_in' then v_now else clock_in_at end,
      clock_out_at=case when p_event_kind='clock_out' then v_now else clock_out_at end,
      status='in_progress'
    where id=v_day.id returning * into v_day;
  end if;

  if v_day.clock_in_at is not null and v_day.clock_out_at is not null then
    if v_day.clock_out_at<=v_day.clock_in_at then
      update public.attendance_days set status='needs_correction',actual_elapsed_seconds=null,counted_payable_seconds=null,below_minimum=null,earned_rupiah=null
        where id=v_day.id returning * into v_day;
    else
      v_start := (v_date+v_schedule.starts_at_local) at time zone v_site.timezone;
      v_end := (v_date+v_schedule.ends_at_local) at time zone v_site.timezone;
      v_overlap := greatest(0,extract(epoch from (least(v_day.clock_out_at,v_end)-greatest(v_day.clock_in_at,v_start))));
      select coalesce(sum(greatest(0,extract(epoch from (least(v_day.clock_out_at,(v_date+b.ends_at_local) at time zone v_site.timezone)
        -greatest(v_day.clock_in_at,(v_date+b.starts_at_local) at time zone v_site.timezone))))),0)
        into v_unpaid from public.schedule_breaks b where b.schedule_version_id=v_schedule.id and not b.is_paid;
      v_counted := greatest(0,floor(v_overlap-v_unpaid)::bigint);
      v_elapsed := floor(extract(epoch from (v_day.clock_out_at-v_day.clock_in_at)))::bigint;
      v_earned := floor((v_day.daily_wage_rupiah_snapshot::numeric*v_counted/v_day.scheduled_payable_minutes_snapshot/60)+0.5)::bigint;
      update public.attendance_days set status='pending_review',actual_elapsed_seconds=v_elapsed,counted_payable_seconds=v_counted,
        below_minimum=v_counted<v_schedule.minimum_hours_minutes*60,earned_rupiah=v_earned
        where id=v_day.id returning * into v_day;
    end if;
  end if;

  insert into public.attendance_photo_metadata(object_key,worker_id,owner_auth_user_id,attendance_day_id,sha256,content_type,byte_size,captured_at)
    values(p_object_key,v_worker.id,v_user,v_day.id,v_digest,p_content_type,p_byte_size,v_now);
  insert into public.attendance_events(worker_id,attendance_day_id,event_kind,idempotency_key,server_recorded_at,latitude,longitude,gps_accuracy_meters,
    distance_from_site_meters,photo_object_key,photo_sha256,validation_result)
    values(v_worker.id,v_day.id,p_event_kind,p_idempotency_key,v_now,p_latitude,p_longitude,p_accuracy_meters,v_distance,p_object_key,v_digest,'accepted');
  return query select v_day.id,v_day.status,v_now;
end;
$function$;
revoke all on function public.worker_record_attendance(text,double precision,double precision,double precision,text,text,text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.worker_record_attendance(text,double precision,double precision,double precision,text,text,text,text,integer) to authenticated;

create or replace function public.admin_update_attendance_absences(p_work_date date)
returns integer language plpgsql security definer set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_site public.site_config_versions%rowtype;
  v_schedule public.schedule_versions%rowtype;
  v_worker record;
  v_worker_type text;
  v_rate public.wage_rate_versions%rowtype;
  v_inserted integer := 0;
  v_row_count integer;
  v_batch_id uuid := gen_random_uuid();
begin
  if v_actor is null or not exists(select 1 from public.admin_memberships am where am.user_id=v_actor and am.revoked_at is null) then
    raise exception using errcode='42501', message='Administrator access required';
  end if;
  if p_work_date is null then raise exception using errcode='22023', message='Choose a work date'; end if;
  select * into v_site from public.site_config_versions s where s.effective_from<=p_work_date and (s.effective_to is null or s.effective_to>p_work_date)
    order by s.effective_from desc limit 1;
  if not found then raise exception using errcode='P0001', message='Site settings are not configured for this date'; end if;
  if p_work_date>(clock_timestamp() at time zone v_site.timezone)::date then
    raise exception using errcode='22023', message='Attendance cannot be marked absent for a future date';
  end if;
  select * into v_schedule from public.schedule_versions s where s.effective_from<=p_work_date and (s.effective_to is null or s.effective_to>p_work_date)
    order by s.effective_from desc limit 1;
  if not found then raise exception using errcode='P0001', message='Work schedule is not configured for this date'; end if;

  -- Serialize the nightly absence pass with a worker's attendance submission,
  -- which takes the same worker row lock before creating an attendance row.
  for v_worker in select w.id,w.worker_type from public.workers w where w.status='active' and w.worker_type is not null order by w.id for update loop
    select h.worker_type into v_worker_type from public.worker_category_history h where h.worker_id=v_worker.id and h.effective_from<=p_work_date
      and (h.effective_to is null or h.effective_to>p_work_date) order by h.effective_from desc limit 1;
    v_worker_type := coalesce(v_worker_type,v_worker.worker_type);
    select * into v_rate from public.wage_rate_versions r where r.effective_from<=p_work_date and (r.effective_to is null or r.effective_to>p_work_date)
      and (r.worker_id=v_worker.id or (r.worker_id is null and r.worker_type=v_worker_type))
      order by (r.worker_id is not null) desc,r.effective_from desc limit 1;
    if not found then raise exception using errcode='P0001', message='Wage settings are not configured for every active worker'; end if;
    insert into public.attendance_days(worker_id,work_date,status,worker_type_snapshot,site_config_version_id,schedule_version_id,wage_rate_version_id,
      daily_wage_rupiah_snapshot,scheduled_payable_minutes_snapshot,clock_in_at,clock_out_at)
    values(v_worker.id,p_work_date,'absent',v_worker_type,v_site.id,v_schedule.id,v_rate.id,v_rate.daily_wage_rupiah,v_schedule.scheduled_payable_minutes,null,null)
    on conflict (worker_id,work_date) do nothing;
    get diagnostics v_row_count = row_count;
    v_inserted := v_inserted + v_row_count;
  end loop;

  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
    values(v_actor,'attendance_absences_updated','attendance_absence_batch',v_batch_id,jsonb_build_object('work_date',p_work_date,'inserted_count',v_inserted));
  return v_inserted;
end;
$function$;
revoke all on function public.admin_update_attendance_absences(date) from public,anon,authenticated,service_role;
grant execute on function public.admin_update_attendance_absences(date) to authenticated;

create or replace function public.admin_correct_attendance_times(
  p_attendance_day_id uuid,
  p_clock_in_local timestamp without time zone,
  p_clock_out_local timestamp without time zone,
  p_reason text
) returns text language plpgsql security definer set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_day public.attendance_days%rowtype;
  v_schedule public.schedule_versions%rowtype;
  v_timezone text;
  v_clock_in timestamptz;
  v_clock_out timestamptz;
  v_status text;
  v_start timestamptz;
  v_end timestamptz;
  v_overlap numeric;
  v_unpaid numeric;
  v_elapsed bigint;
  v_counted bigint;
  v_earned bigint;
begin
  if v_actor is null or not exists(select 1 from public.admin_memberships am where am.user_id=v_actor and am.revoked_at is null) then
    raise exception using errcode='42501', message='Administrator access required';
  end if;
  if p_reason is null or length(btrim(p_reason)) not between 1 and 2000 then raise exception using errcode='22023', message='Enter a correction reason'; end if;
  if p_clock_in_local is null and p_clock_out_local is null then raise exception using errcode='22023', message='At least one attendance time is required'; end if;

  select * into v_day from public.attendance_days where id=p_attendance_day_id for update;
  if not found then raise exception using errcode='P0002', message='Attendance record not found'; end if;
  if exists(select 1 from public.payroll_lines pl join public.payroll_periods pp on pp.id=pl.payroll_period_id
      where pl.attendance_day_id=v_day.id) then
    raise exception using errcode='P0001', message='This attendance is already included in a payroll snapshot';
  end if;
  select timezone into v_timezone from public.site_config_versions where id=v_day.site_config_version_id;
  if v_timezone is null then raise exception using errcode='P0001', message='Site timezone is not configured'; end if;
  if (p_clock_in_local is not null and p_clock_in_local::date<>v_day.work_date)
    or (p_clock_out_local is not null and p_clock_out_local::date<>v_day.work_date) then
    raise exception using errcode='22023', message='Corrected times must be on the attendance work date';
  end if;
  v_clock_in := case when p_clock_in_local is null then null else p_clock_in_local at time zone v_timezone end;
  v_clock_out := case when p_clock_out_local is null then null else p_clock_out_local at time zone v_timezone end;
  if v_clock_in>clock_timestamp() or v_clock_out>clock_timestamp() then
    raise exception using errcode='22023', message='Corrected attendance times cannot be in the future';
  end if;
  if v_clock_in is null and v_clock_out is null then raise exception using errcode='22023', message='At least one attendance time is required'; end if;

  if v_clock_in is null or v_clock_out is null then
    v_status := 'in_progress';
  elsif v_clock_out <= v_clock_in then
    v_status := 'needs_correction';
  else
    v_status := 'pending_review';
    select * into v_schedule from public.schedule_versions where id=v_day.schedule_version_id;
    v_start := (v_day.work_date+v_schedule.starts_at_local) at time zone v_timezone;
    v_end := (v_day.work_date+v_schedule.ends_at_local) at time zone v_timezone;
    v_overlap := greatest(0,extract(epoch from (least(v_clock_out,v_end)-greatest(v_clock_in,v_start))));
    select coalesce(sum(greatest(0,extract(epoch from (least(v_clock_out,(v_day.work_date+b.ends_at_local) at time zone v_timezone)
      -greatest(v_clock_in,(v_day.work_date+b.starts_at_local) at time zone v_timezone))))),0)
      into v_unpaid from public.schedule_breaks b where b.schedule_version_id=v_day.schedule_version_id and not b.is_paid;
    v_counted := greatest(0,floor(v_overlap-v_unpaid)::bigint);
    v_elapsed := floor(extract(epoch from (v_clock_out-v_clock_in)))::bigint;
    v_earned := floor((v_day.daily_wage_rupiah_snapshot::numeric*v_counted/v_day.scheduled_payable_minutes_snapshot/60)+0.5)::bigint;
  end if;

  update public.attendance_days set status=v_status,clock_in_at=v_clock_in,clock_out_at=v_clock_out,
    actual_elapsed_seconds=case when v_status='pending_review' then v_elapsed else null end,
    counted_payable_seconds=case when v_status='pending_review' then v_counted else null end,
    below_minimum=case when v_status='pending_review' then v_counted<v_schedule.minimum_hours_minutes*60 else null end,
    earned_rupiah=case when v_status='pending_review' then v_earned else null end,
    reviewed_by=null,reviewed_at=null,rejection_reason=null
  where id=v_day.id;
  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
    values(v_actor,'attendance_times_corrected','attendance_day',v_day.id,
      jsonb_build_object('reason',btrim(p_reason),'previous_clock_in_at',v_day.clock_in_at,'previous_clock_out_at',v_day.clock_out_at,
        'previous_status',v_day.status,'clock_in_at',v_clock_in,'clock_out_at',v_clock_out,'status',v_status));
  return v_status;
end;
$function$;
revoke all on function public.admin_correct_attendance_times(uuid,timestamp without time zone,timestamp without time zone,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_correct_attendance_times(uuid,timestamp without time zone,timestamp without time zone,text) to authenticated;

commit;
