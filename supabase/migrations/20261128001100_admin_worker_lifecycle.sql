begin;

create or replace function public.admin_decide_worker(
  p_worker_id uuid,
  p_decision text,
  p_worker_type text,
  p_rejection_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := auth.uid();
  target public.workers%rowtype;
  next_status text;
  next_reason text;
  effective_on date;
  batch_id uuid;
  recipient_id uuid;
begin
  if actor_id is null then raise exception using errcode='28000',message='Authentication required'; end if;
  perform 1 from public.admin_memberships am where am.user_id=actor_id and am.revoked_at is null for share;
  if not found then raise exception using errcode='42501',message='Administrator access required'; end if;
  if p_decision='approve' then
    if p_worker_type is null or p_worker_type not in ('builder','laborer') then raise exception using errcode='22023',message='Approval requires a valid worker category'; end if;
    next_status:='active'; next_reason:=null;
  elsif p_decision='reject' then
    if p_worker_type is not null then raise exception using errcode='22023',message='Rejection cannot assign a worker category'; end if;
    next_reason:=nullif(btrim(p_rejection_reason),'');
    if next_reason is null or length(next_reason)>2000 then raise exception using errcode='22023',message='Rejection requires a reason'; end if;
    next_status:='rejected';
  else raise exception using errcode='22023',message='Decision must be approve or reject'; end if;

  select * into target from public.workers where id=p_worker_id for update;
  if not found or target.status<>'pending' then raise exception using errcode='55000',message='Worker registration is no longer pending'; end if;
  select (now() at time zone s.timezone)::date into effective_on
    from public.site_config_versions s
    where s.effective_from <= (now() at time zone s.timezone)::date
      and (s.effective_to is null or s.effective_to > (now() at time zone s.timezone)::date)
    order by s.effective_from desc limit 1;
  effective_on:=coalesce(effective_on,current_date);

  update public.workers set status=next_status,
    worker_type=case when next_status='active' then p_worker_type else null end,
    approved_by=case when next_status='active' then actor_id else null end,
    approved_at=case when next_status='active' then now() else null end,
    rejection_reason=case when next_status='rejected' then next_reason else null end
    where id=target.id;
  if next_status='active' then
    insert into public.worker_category_history(worker_id,worker_type,effective_from,changed_by,change_reason)
      values(target.id,p_worker_type,effective_on,actor_id,'Initial category assigned during approval');
  end if;
  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
    values(actor_id,case when next_status='active' then 'worker_registration_approved' else 'worker_registration_rejected' end,
      'worker',target.id,jsonb_strip_nulls(jsonb_build_object('decision',p_decision,'worker_type',p_worker_type,'reason',next_reason)));
  insert into public.email_batches(created_by,purpose,recipient_count)
    values(actor_id,'worker_registration_decision',1) returning id into batch_id;
  insert into public.email_recipients(batch_id,worker_id,recipient_email,dedupe_key)
    values(batch_id,target.id,target.normalized_email,'worker-registration-decision:'||target.id::text||':'||next_status)
    returning id into recipient_id;
  insert into public.notification_outbox(recipient_id,payload)
    values(recipient_id,jsonb_build_object('template','worker_registration_decision','worker_id',target.id::text));
  return target.id;
end;
$function$;
revoke all on function public.admin_decide_worker(uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_decide_worker(uuid,text,text,text) to authenticated;

create or replace function public.admin_manage_worker(
  p_worker_id uuid,
  p_action text,
  p_worker_type text default null,
  p_effective_from date default null,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid:=auth.uid();
  target public.workers%rowtype;
  v_today date;
  v_old_type text;
  v_local_date date;
begin
  if actor_id is null then raise exception using errcode='28000',message='Authentication required'; end if;
  perform 1 from public.admin_memberships am where am.user_id=actor_id and am.revoked_at is null for share;
  if not found then raise exception using errcode='42501',message='Administrator access required'; end if;
  if p_action not in ('activate','deactivate','soft_delete','change_category') then raise exception using errcode='22023',message='Invalid worker action'; end if;
  if p_reason is null or length(btrim(p_reason)) not between 1 and 2000 then raise exception using errcode='22023',message='A reason is required'; end if;
  select * into target from public.workers where id=p_worker_id for update;
  if not found then raise exception using errcode='P0002',message='Worker not found'; end if;

  if p_action='deactivate' then
    if target.status<>'active' then raise exception using errcode='55000',message='Only an active worker can be deactivated'; end if;
    update public.workers set status='deactivated',deactivated_at=now() where id=target.id;
  elsif p_action='activate' then
    if target.status<>'deactivated' then raise exception using errcode='55000',message='Only a deactivated worker can be reactivated'; end if;
    update public.workers set status='active',deactivated_at=null where id=target.id;
  elsif p_action='soft_delete' then
    if target.status='deleted' then raise exception using errcode='55000',message='Worker is already deleted'; end if;
    update public.workers set status='deleted',deleted_at=now() where id=target.id;
  else
    if target.status<>'active' then raise exception using errcode='55000',message='Only an active worker can change category'; end if;
    if p_worker_type is null or p_worker_type not in ('builder','laborer') then raise exception using errcode='22023',message='Choose a valid worker category'; end if;
    if p_effective_from is null then raise exception using errcode='22023',message='Category change requires an effective date'; end if;
    select (now() at time zone s.timezone)::date into v_today
      from public.site_config_versions s
      where s.effective_from <= (now() at time zone s.timezone)::date
        and (s.effective_to is null or s.effective_to > (now() at time zone s.timezone)::date)
      order by s.effective_from desc limit 1;
    v_today:=coalesce(v_today,current_date);
    if p_effective_from<v_today then raise exception using errcode='22023',message='Category changes cannot be backdated'; end if;
    if p_worker_type=target.worker_type then raise exception using errcode='22023',message='Choose a different category'; end if;
    if exists(select 1 from public.worker_category_history h where h.worker_id=target.id and h.effective_from>v_today) then
      raise exception using errcode='55000',message='Resolve the scheduled category change before adding another';
    end if;
    select h.worker_type into v_old_type from public.worker_category_history h
      where h.worker_id=target.id and h.effective_from<=p_effective_from
        and (h.effective_to is null or h.effective_to>p_effective_from)
      order by h.effective_from desc limit 1 for update;
    if not found then
      select h.worker_type into v_old_type from public.worker_category_history h
        where h.worker_id=target.id and h.effective_to is null order by h.effective_from desc limit 1 for update;
    end if;
    v_old_type:=coalesce(v_old_type,target.worker_type);
    if exists(select 1 from public.worker_category_history h where h.worker_id=target.id and h.effective_from=p_effective_from) then
      raise exception using errcode='55000',message='A category change is already scheduled for that date';
    end if;
    if not exists(select 1 from public.worker_category_history h where h.worker_id=target.id and h.effective_to is null) then
      v_local_date:=coalesce((target.approved_at at time zone (
        select s.timezone from public.site_config_versions s order by s.effective_from desc limit 1
      ))::date,p_effective_from-1);
      if v_local_date>=p_effective_from then v_local_date:=p_effective_from-1; end if;
      insert into public.worker_category_history(worker_id,worker_type,effective_from,effective_to,changed_by,change_reason)
        values(target.id,v_old_type,v_local_date,p_effective_from,actor_id,'Category history established before a new change');
    else
      update public.worker_category_history set effective_to=p_effective_from,change_reason=btrim(p_reason)
        where worker_id=target.id and effective_to is null and effective_from<p_effective_from;
      if not found then raise exception using errcode='55000',message='Effective date must follow the current category start date'; end if;
    end if;
    insert into public.worker_category_history(worker_id,worker_type,effective_from,changed_by,change_reason)
      values(target.id,p_worker_type,p_effective_from,actor_id,btrim(p_reason));
    if p_effective_from<=v_today then update public.workers set worker_type=p_worker_type where id=target.id; end if;
  end if;

  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
  values(actor_id,'worker_'||p_action,'worker',target.id,jsonb_strip_nulls(jsonb_build_object(
    'previous_status',target.status,
    'new_status',(select w.status from public.workers w where w.id=target.id),
    'previous_worker_type',target.worker_type,
    'new_worker_type',case when p_action='change_category' then p_worker_type else target.worker_type end,
    'effective_from',p_effective_from,'reason',btrim(p_reason)
  )));
  return target.id;
end;
$function$;
revoke all on function public.admin_manage_worker(uuid,text,text,date,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_manage_worker(uuid,text,text,date,text) to authenticated;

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
) returns table(attendance_day_id uuid,attendance_status text,recorded_at timestamptz)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid:=auth.uid();
  v_worker public.workers%rowtype;
  v_site public.site_config_versions%rowtype;
  v_schedule public.schedule_versions%rowtype;
  v_rate public.wage_rate_versions%rowtype;
  v_day public.attendance_days%rowtype;
  v_now timestamptz:=clock_timestamp();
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
  if v_user is null then raise exception using errcode='42501',message='Sign in required'; end if;
  if p_event_kind not in ('clock_in','clock_out') then raise exception using errcode='22023',message='Invalid attendance action'; end if;
  if p_idempotency_key is null or length(p_idempotency_key)>100 then raise exception using errcode='22023',message='Invalid request key'; end if;
  if p_latitude is null or p_latitude not between -90 and 90 or p_longitude is null or p_longitude not between -180 and 180 or p_accuracy_meters is null or p_accuracy_meters<0 then
    raise exception using errcode='22023',message='Invalid device location'; end if;
  if p_content_type not in ('image/jpeg','image/png','image/webp') or p_byte_size not between 1 and 10485760 or p_photo_sha256_hex !~ '^[0-9a-fA-F]{64}$' then
    raise exception using errcode='22023',message='Invalid attendance evidence'; end if;
  select * into v_worker from public.workers where auth_user_id=v_user for update;
  if not found or v_worker.status<>'active' or v_worker.worker_type is null then raise exception using errcode='42501',message='Active approved worker required'; end if;
  if exists(select 1 from public.attendance_events e where e.worker_id=v_worker.id and e.idempotency_key=p_idempotency_key) then
    return query select d.id,d.status,e.server_recorded_at from public.attendance_events e join public.attendance_days d on d.id=e.attendance_day_id where e.worker_id=v_worker.id and e.idempotency_key=p_idempotency_key;
    return;
  end if;
  select * into v_site from public.site_config_versions s where s.effective_from<=(v_now at time zone s.timezone)::date
    and (s.effective_to is null or s.effective_to>(v_now at time zone s.timezone)::date) order by s.effective_from desc limit 1;
  if not found then raise exception using errcode='P0001',message='Site settings are not configured'; end if;
  v_date:=(v_now at time zone v_site.timezone)::date;
  select h.worker_type into v_worker_type from public.worker_category_history h
    where h.worker_id=v_worker.id and h.effective_from<=v_date and (h.effective_to is null or h.effective_to>v_date)
    order by h.effective_from desc limit 1;
  v_worker_type:=coalesce(v_worker_type,v_worker.worker_type);
  if p_accuracy_meters>v_site.max_gps_accuracy_meters then raise exception using errcode='P0001',message='GPS accuracy exceeds the allowed limit'; end if;
  v_distance:=6371000*2*asin(sqrt(power(sin(radians(p_latitude-v_site.latitude)/2),2)+cos(radians(v_site.latitude))*cos(radians(p_latitude))*power(sin(radians(p_longitude-v_site.longitude)/2),2)));
  if v_distance>v_site.allowed_radius_meters then raise exception using errcode='P0001',message='You are outside the attendance site boundary'; end if;
  select * into v_schedule from public.schedule_versions where effective_from<=v_date and (effective_to is null or effective_to>v_date) order by effective_from desc limit 1;
  if not found then raise exception using errcode='P0001',message='Work schedule is not configured'; end if;
  select * into v_rate from public.wage_rate_versions where worker_id=v_worker.id and effective_from<=v_date and (effective_to is null or effective_to>v_date) order by effective_from desc limit 1;
  if not found then select * into v_rate from public.wage_rate_versions where worker_type=v_worker_type and worker_id is null and effective_from<=v_date and (effective_to is null or effective_to>v_date) order by effective_from desc limit 1; end if;
  if not found then raise exception using errcode='P0001',message='Wage settings are not configured'; end if;
  if p_object_key !~ ('^'||v_user::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$') then raise exception using errcode='22023',message='Invalid evidence object'; end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='attendance-evidence' and o.name=p_object_key and o.owner_id=v_user::text) then raise exception using errcode='42501',message='Attendance evidence upload is missing'; end if;
  v_digest:=decode(p_photo_sha256_hex,'hex');
  if p_event_kind='clock_in' then
    insert into public.attendance_days(worker_id,work_date,status,worker_type_snapshot,site_config_version_id,schedule_version_id,wage_rate_version_id,daily_wage_rupiah_snapshot,scheduled_payable_minutes_snapshot,clock_in_at)
      values(v_worker.id,v_date,'in_progress',v_worker_type,v_site.id,v_schedule.id,v_rate.id,v_rate.daily_wage_rupiah,v_schedule.scheduled_payable_minutes,v_now) returning * into v_day;
  else
    select * into v_day from public.attendance_days where worker_id=v_worker.id and work_date=v_date for update;
    if not found or v_day.status<>'in_progress' then raise exception using errcode='P0001',message='No eligible clock-in record exists for today'; end if;
    if v_now<=v_day.clock_in_at then raise exception using errcode='P0001',message='Clock-out must follow clock-in'; end if;
    v_start:=(v_date+v_schedule.starts_at_local) at time zone v_site.timezone;
    v_end:=(v_date+v_schedule.ends_at_local) at time zone v_site.timezone;
    v_overlap:=greatest(0,extract(epoch from (least(v_now,v_end)-greatest(v_day.clock_in_at,v_start))));
    select coalesce(sum(greatest(0,extract(epoch from (least(v_now,(v_date+b.ends_at_local) at time zone v_site.timezone)-greatest(v_day.clock_in_at,(v_date+b.starts_at_local) at time zone v_site.timezone))))),0)
      into v_unpaid from public.schedule_breaks b where b.schedule_version_id=v_schedule.id and not b.is_paid;
    v_counted:=greatest(0,floor(v_overlap-v_unpaid)::bigint);
    v_elapsed:=floor(extract(epoch from (v_now-v_day.clock_in_at)))::bigint;
    v_earned:=floor((v_day.daily_wage_rupiah_snapshot::numeric*v_counted/v_day.scheduled_payable_minutes_snapshot/60)+0.5)::bigint;
    update public.attendance_days set status='pending_review',clock_out_at=v_now,actual_elapsed_seconds=v_elapsed,counted_payable_seconds=v_counted,below_minimum=v_counted<v_schedule.minimum_hours_minutes*60,earned_rupiah=v_earned where id=v_day.id returning * into v_day;
  end if;
  insert into public.attendance_photo_metadata(object_key,worker_id,owner_auth_user_id,attendance_day_id,sha256,content_type,byte_size,captured_at)
    values(p_object_key,v_worker.id,v_user,v_day.id,v_digest,p_content_type,p_byte_size,v_now);
  insert into public.attendance_events(worker_id,attendance_day_id,event_kind,idempotency_key,server_recorded_at,latitude,longitude,gps_accuracy_meters,distance_from_site_meters,photo_object_key,photo_sha256,validation_result)
    values(v_worker.id,v_day.id,p_event_kind,p_idempotency_key,v_now,p_latitude,p_longitude,p_accuracy_meters,v_distance,p_object_key,v_digest,'accepted');
  return query select v_day.id,v_day.status,v_now;
end;
$function$;
revoke all on function public.worker_record_attendance(text,double precision,double precision,double precision,text,text,text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.worker_record_attendance(text,double precision,double precision,double precision,text,text,text,text,integer) to authenticated;

commit;
