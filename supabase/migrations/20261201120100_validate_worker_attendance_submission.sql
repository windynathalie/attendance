begin;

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
  if p_idempotency_key is null or p_idempotency_key !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    raise exception using errcode='22023', message='Invalid request key';
  end if;
  if p_latitude is null or p_latitude not between -90 and 90 or p_longitude is null or p_longitude not between -180 and 180 or p_accuracy_meters is null or p_accuracy_meters<0
    or p_accuracy_meters>='Infinity'::double precision then
    raise exception using errcode='22023', message='Invalid device location'; end if;
  if p_content_type is distinct from 'image/jpeg' or p_byte_size is null or p_photo_sha256_hex is null or p_byte_size not between 1 and 10485760 or p_photo_sha256_hex !~ '^[0-9a-fA-F]{64}$' then
    raise exception using errcode='22023', message='Invalid attendance evidence'; end if;

  v_digest := decode(p_photo_sha256_hex,'hex');
  perform pg_advisory_xact_lock_shared(28112026, 1);
  select * into v_worker from public.workers where auth_user_id=v_user for update;
  if not found or v_worker.status<>'active' or v_worker.worker_type is null then raise exception using errcode='42501', message='Active approved worker required'; end if;
  if exists(select 1 from public.attendance_events e where e.worker_id=v_worker.id and e.idempotency_key=p_idempotency_key) then
    return query select d.id,d.status,e.server_recorded_at,e.photo_object_key from public.attendance_events e
      join public.attendance_days d on d.id=e.attendance_day_id
      where e.worker_id=v_worker.id and e.idempotency_key=p_idempotency_key
        and e.validation_result='accepted' and e.event_kind=p_event_kind and e.photo_sha256=v_digest
        and e.latitude=p_latitude and e.longitude=p_longitude and e.gps_accuracy_meters=p_accuracy_meters;
    if not found then
      raise exception using errcode='22023', message='Attendance request key already used';
    end if;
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
  if p_object_key is null or p_object_key !~ ('^'||v_user::text||'/[0-9a-f-]{36}\.jpg$') then raise exception using errcode='22023', message='Invalid evidence object'; end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='attendance-evidence' and o.name=p_object_key and o.owner_id is null
    and o.metadata->>'size'=p_byte_size::text and o.metadata->>'mimetype'=p_content_type) then raise exception using errcode='42501', message='Attendance evidence upload is missing'; end if;
  if exists(select 1 from public.attendance_photo_metadata m where m.sha256=v_digest) then
    raise exception using errcode='23505', message='Attendance photo already submitted';
  end if;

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
    values(p_object_key,v_worker.id,v_user,v_day.id,v_digest,p_content_type,p_byte_size,v_now)
    on conflict (sha256) do nothing;
  if not found then
    raise exception using errcode='23505', message='Attendance photo already submitted';
  end if;
  insert into public.attendance_events(worker_id,attendance_day_id,event_kind,idempotency_key,server_recorded_at,latitude,longitude,gps_accuracy_meters,
    distance_from_site_meters,photo_object_key,photo_sha256,validation_result)
    values(v_worker.id,v_day.id,p_event_kind,p_idempotency_key,v_now,p_latitude,p_longitude,p_accuracy_meters,v_distance,p_object_key,v_digest,'accepted');
  return query select v_day.id,v_day.status,v_now,p_object_key;
end;
$function$;
commit;
