begin;

drop function public.worker_record_attendance(text,double precision,double precision,double precision,text,text,text,text,integer);
drop policy attendance_evidence_insert_own on storage.objects;
drop policy attendance_evidence_delete_unrecorded on storage.objects;

create or replace function public.worker_record_attendance(
  p_user_id uuid,
  p_event_kind text,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_meters double precision,
  p_idempotency_key text,
  p_object_key text,
  p_photo_sha256_hex text,
  p_content_type text,
  p_byte_size integer
) returns table(attendance_day_id uuid, attendance_status text, recorded_at timestamptz, photo_object_key text)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid := p_user_id;
  v_worker public.workers%rowtype;
  v_site public.site_config_versions%rowtype;
  v_day public.attendance_days%rowtype;
  v_now timestamptz;
  v_date date;
  v_worker_type text;
  v_distance double precision;
  v_digest bytea;
begin
  if v_user is null then raise exception using errcode='42501', message='Sign in required'; end if;
  if p_event_kind is null or p_event_kind not in ('clock_in','clock_out') then raise exception using errcode='22023', message='Invalid attendance action'; end if;
  if p_idempotency_key is null or length(p_idempotency_key)>100 then raise exception using errcode='22023', message='Invalid request key'; end if;
  if p_latitude is null or p_latitude not between -90 and 90 or p_longitude is null or p_longitude not between -180 and 180 or p_accuracy_meters is null or p_accuracy_meters<0 then
    raise exception using errcode='22023', message='Invalid device location'; end if;
  if p_content_type is null or p_byte_size is null or p_photo_sha256_hex is null or p_content_type not in ('image/jpeg','image/png','image/webp') or p_byte_size not between 1 and 10485760 or p_photo_sha256_hex !~ '^[0-9a-fA-F]{64}$' then
    raise exception using errcode='22023', message='Invalid attendance evidence'; end if;

  perform pg_advisory_xact_lock_shared(28112026, 1);
  select * into v_worker from public.workers where auth_user_id=v_user for update;
  if not found or v_worker.status<>'active' or v_worker.worker_type is null then raise exception using errcode='42501', message='Active approved worker required'; end if;
  if exists(select 1 from public.attendance_events e where e.worker_id=v_worker.id and e.idempotency_key=p_idempotency_key) then
    return query select d.id,d.status,e.server_recorded_at,e.photo_object_key from public.attendance_events e
      join public.attendance_days d on d.id=e.attendance_day_id
      where e.worker_id=v_worker.id and e.idempotency_key=p_idempotency_key;
    return;
  end if;

  v_now := clock_timestamp();
  v_site := private.active_attendance_site(v_now);
  if v_site.id is null then raise exception using errcode='P0001', message='Site settings are not configured'; end if;
  v_date := (v_now at time zone v_site.timezone)::date;
  select h.worker_type into v_worker_type from public.worker_category_history h
    where h.worker_id=v_worker.id and h.effective_from<=v_date and (h.effective_to is null or h.effective_to>v_date)
    order by h.effective_from desc limit 1;
  v_worker_type := coalesce(v_worker_type,v_worker.worker_type);
  if p_accuracy_meters>v_site.max_gps_accuracy_meters then raise exception using errcode='P0001', message='GPS accuracy exceeds the allowed limit'; end if;
  v_distance := 6371000*2*asin(sqrt(power(sin(radians(p_latitude-v_site.latitude)/2),2)+cos(radians(v_site.latitude))*cos(radians(p_latitude))*power(sin(radians(p_longitude-v_site.longitude)/2),2)));
  if v_distance>v_site.allowed_radius_meters then raise exception using errcode='P0001', message='You are outside the attendance site boundary'; end if;
  if p_object_key is null or p_object_key !~ ('^'||v_user::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$') then raise exception using errcode='22023', message='Invalid evidence object'; end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='attendance-evidence' and o.name=p_object_key and o.owner_id is null
    and o.metadata->>'size'=p_byte_size::text and o.metadata->>'mimetype'=p_content_type) then raise exception using errcode='42501', message='Attendance evidence upload is missing'; end if;
  v_digest := decode(p_photo_sha256_hex,'hex');

  select * into v_day from public.attendance_days where worker_id=v_worker.id and work_date=v_date for update;
  if not found then
    insert into public.attendance_days(worker_id,work_date,status,worker_type_snapshot,site_config_version_id,work_timezone,clock_in_at,clock_out_at)
    values(v_worker.id,v_date,'in_progress',v_worker_type,v_site.id,v_site.timezone,
      case when p_event_kind='clock_in' then v_now else null end,
      case when p_event_kind='clock_out' then v_now else null end) returning * into v_day;
  else
    if p_event_kind='clock_in' and v_day.clock_out_at is not null then
      raise exception using errcode='P0001', message='Clock-out is already recorded. Ask an administrator to correct your attendance.';
    end if;
    if v_day.status in ('pending_review','approved','rejected','forgotten','needs_correction','absent') then
      raise exception using errcode='P0001', message='Attendance for today is already complete or requires administrator correction';
    end if;
    if p_event_kind='clock_in' and v_day.clock_in_at is not null then raise exception using errcode='P0001', message='Clock-in is already recorded'; end if;
    if p_event_kind='clock_out' and v_day.clock_out_at is not null then raise exception using errcode='P0001', message='Clock-out is already recorded'; end if;

    if p_event_kind='clock_out' and v_day.clock_in_at is not null
        and (v_now<=v_day.clock_in_at or (v_now at time zone v_day.work_timezone)::date<>v_day.work_date) then
      raise exception using errcode='22023',message='Clock-out must follow clock-in on the same work date';
    end if;
    update public.attendance_days set
      clock_in_at=case when p_event_kind='clock_in' then v_now else clock_in_at end,
      clock_out_at=case when p_event_kind='clock_out' then v_now else clock_out_at end,
      status=case when p_event_kind='clock_out' and v_day.clock_in_at is not null then 'pending_review' else 'in_progress' end,
      actual_elapsed_seconds=case when p_event_kind='clock_out' and v_day.clock_in_at is not null
        then floor(extract(epoch from (v_now-v_day.clock_in_at)))::bigint end
    where id=v_day.id returning * into v_day;
  end if;

  insert into public.attendance_photo_metadata(object_key,worker_id,owner_auth_user_id,attendance_day_id,sha256,content_type,byte_size,captured_at)
    values(p_object_key,v_worker.id,v_user,v_day.id,v_digest,p_content_type,p_byte_size,v_now);
  insert into public.attendance_events(worker_id,attendance_day_id,event_kind,idempotency_key,server_recorded_at,latitude,longitude,gps_accuracy_meters,
    distance_from_site_meters,photo_object_key,photo_sha256,validation_result)
    values(v_worker.id,v_day.id,p_event_kind,p_idempotency_key,v_now,p_latitude,p_longitude,p_accuracy_meters,v_distance,p_object_key,v_digest,'accepted');
  return query select v_day.id,v_day.status,v_now,p_object_key;
end;
$function$;
revoke all on function public.worker_record_attendance(uuid,text,double precision,double precision,double precision,text,text,text,text,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.worker_record_attendance(uuid,text,double precision,double precision,double precision,text,text,text,text,integer)
  to service_role;

create function private.pending_clock_evidence(p_day_id uuid,p_clock text,p_recorded_at timestamptz)
returns text language sql stable set search_path = '' as $$
  select e.photo_object_key
  from public.attendance_events e
  join public.attendance_photo_metadata m
    on m.object_key=e.photo_object_key and m.worker_id=e.worker_id and m.attendance_day_id=e.attendance_day_id
  join storage.objects o
    on o.bucket_id='attendance-evidence' and o.name=m.object_key
    and (o.owner_id is null or o.owner_id=m.owner_auth_user_id::text)
  where e.attendance_day_id=p_day_id and e.event_kind=p_clock
    and e.server_recorded_at=p_recorded_at and e.validation_result='accepted'
  order by e.photo_object_key
  limit 1;
$$;
revoke all on function private.pending_clock_evidence(uuid,text,timestamptz) from public,anon,authenticated,service_role;

create or replace function public.admin_pending_clock_review(p_page integer, p_keys_only boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_result jsonb;
begin
  perform private.require_attendance_admin();
  if p_page is null or p_page < 1 then
    raise exception using errcode='22023',message='Choose a valid page';
  end if;

  with pending as (
    select d.id,d.worker_id,w.full_name,d.work_date,d.work_timezone,d.clock_in_at,d.clock_out_at,
      (d.clock_in_at is not null and d.clock_in_approved_at is null and d.clock_in_rejected_at is null
        and private.pending_clock_evidence(d.id,'clock_in',d.clock_in_at) is not null) as in_pending,
      (d.clock_out_at is not null and d.clock_out_approved_at is null and d.clock_out_rejected_at is null
        and private.pending_clock_evidence(d.id,'clock_out',d.clock_out_at) is not null) as out_pending
    from public.attendance_days d join public.workers w on w.id=d.worker_id
    where d.status in ('in_progress','pending_review')
      and not exists (select 1 from private.attendance_correction_assignments x
        where x.worker_id=d.worker_id and x.work_date=d.work_date and x.status='submitted')
  ), eligible as (
    select * from pending where in_pending or out_pending
  ), ranked as (
    select worker_id,dense_rank() over (order by full_name,worker_id) as position
    from (select distinct worker_id,full_name from eligible) workers
  ), stats as (
    select greatest(1,ceil(count(*) / 10.0)::integer) as page_count from ranked
  ), page_rows as (
    select e.*, r.position,
      (select jsonb_agg(jsonb_build_object('event_kind',c.kind,'photo_object_key',c.object_key))
       from (values
         ('clock_in',case when e.in_pending then private.pending_clock_evidence(e.id,'clock_in',e.clock_in_at) end),
         ('clock_out',case when e.out_pending then private.pending_clock_evidence(e.id,'clock_out',e.clock_out_at) end)
       ) c(kind,object_key) where c.object_key is not null) as evidence
    from eligible e join ranked r using(worker_id) cross join stats s
    where not p_keys_only and r.position between (least(p_page,s.page_count)-1)*10+1 and least(p_page,s.page_count)*10
  )
  select jsonb_build_object('page',least(p_page,s.page_count),'pageCount',s.page_count,
    'totalClocks',(select coalesce(sum(in_pending::integer + out_pending::integer),0) from eligible),
    'rows',case when p_keys_only then coalesce((select jsonb_agg(jsonb_build_object(
      'id',e.id,'in_pending',e.in_pending,'out_pending',e.out_pending)) from eligible e),'[]'::jsonb)
    else coalesce((select jsonb_agg(to_jsonb(r) order by r.position,r.work_date desc,r.id) from page_rows r),'[]'::jsonb) end)
  into v_result from stats s;
  return v_result;
end;
$$;

create or replace function private.admin_decide_attendance_clocks(p_day_id uuid,p_clock text,p_decision text,p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_attendance_admin();
  v_day public.attendance_days;
  v_worker uuid;
  v_now timestamptz := clock_timestamp();
  v_in boolean := p_clock in ('clock_in','both');
  v_out boolean := p_clock in ('clock_out','both');
begin
  if p_clock is null or p_clock not in ('clock_in','clock_out','both')
    or p_decision is null or p_decision not in ('approve','reject')
    or (p_decision='reject' and (p_reason is null or length(btrim(p_reason)) not between 1 and 2000)) then
    raise exception using errcode='22023',message='Choose a valid clock decision';
  end if;

  select worker_id into v_worker from public.attendance_days where id=p_day_id;
  perform 1 from public.workers where id=v_worker for update;
  select * into v_day from public.attendance_days where id=p_day_id for update;
  if not found or v_day.status not in ('in_progress','pending_review')
    or (v_in and (v_day.clock_in_at is null or v_day.clock_in_approved_at is not null or v_day.clock_in_rejected_at is not null
      or private.pending_clock_evidence(v_day.id,'clock_in',v_day.clock_in_at) is null))
    or (v_out and (v_day.clock_out_at is null or v_day.clock_out_approved_at is not null or v_day.clock_out_rejected_at is not null
      or private.pending_clock_evidence(v_day.id,'clock_out',v_day.clock_out_at) is null))
    or exists (select 1 from private.attendance_correction_assignments x
      where x.worker_id=v_worker and x.work_date=v_day.work_date and x.status='submitted') then
    raise exception using errcode='55000',message='The selected clock is no longer pending';
  end if;

  update public.attendance_days set
    clock_in_approved_at=case when v_in and p_decision='approve' then v_now else clock_in_approved_at end,
    clock_out_approved_at=case when v_out and p_decision='approve' then v_now else clock_out_approved_at end,
    clock_in_rejected_at=case when v_in and p_decision='reject' then v_now else clock_in_rejected_at end,
    clock_out_rejected_at=case when v_out and p_decision='reject' then v_now else clock_out_rejected_at end,
    rejection_reason=case when p_decision='reject' then btrim(p_reason) else rejection_reason end
    where id=p_day_id returning * into v_day;

  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
    values(v_actor,'attendance_clock_' || case when p_decision='approve' then 'approved' else 'rejected' end,
      'attendance_day',p_day_id,jsonb_build_object('clock',p_clock,'reason',case when p_decision='reject' then btrim(p_reason) end));

  if v_day.status='pending_review'
    and coalesce(v_day.clock_in_approved_at,v_day.clock_in_rejected_at) is not null
    and coalesce(v_day.clock_out_approved_at,v_day.clock_out_rejected_at) is not null then
    if v_day.clock_in_rejected_at is not null or v_day.clock_out_rejected_at is not null then
      perform public.admin_review_attendance(p_day_id,'reject',v_day.rejection_reason);
    else
      perform public.admin_review_attendance(p_day_id,'approve',null);
    end if;
  end if;
end;
$$;

commit;
