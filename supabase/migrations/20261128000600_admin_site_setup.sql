begin;

create or replace function public.admin_save_site_settings(
  p_effective_from date,
  p_site_name text,
  p_latitude double precision,
  p_longitude double precision,
  p_radius_meters integer,
  p_max_accuracy_meters integer,
  p_timezone text,
  p_schedule_start time,
  p_schedule_end time,
  p_scheduled_payable_minutes integer,
  p_minimum_hours_minutes integer,
  p_breaks jsonb,
  p_builder_daily_wage bigint,
  p_laborer_daily_wage bigint
) returns void language plpgsql security definer set search_path = '' as $function$
declare
  v_actor uuid := auth.uid();
  v_schedule_id uuid;
  v_break jsonb;
  v_count integer := 0;
  v_start time;
  v_end time;
begin
  if v_actor is null or not exists(select 1 from public.admin_memberships where user_id=v_actor and revoked_at is null) then raise exception using errcode='42501',message='Administrator access required'; end if;
  if p_effective_from < (now() at time zone p_timezone)::date then raise exception using errcode='22023',message='Effective date cannot be in the past'; end if;
  if p_site_name is null or length(btrim(p_site_name)) not between 1 and 120 or p_latitude not between -90 and 90 or p_longitude not between -180 and 180
    or p_radius_meters not between 10 and 1000 or p_max_accuracy_meters not between 1 and 100 then raise exception using errcode='22023',message='Invalid site location or geofence settings'; end if;
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) then raise exception using errcode='22023',message='Choose a valid timezone'; end if;
  if p_schedule_start is null or p_schedule_end is null or p_schedule_end <= p_schedule_start or p_scheduled_payable_minutes not between 1 and 1440
    or p_minimum_hours_minutes < 0 or p_minimum_hours_minutes > p_scheduled_payable_minutes then raise exception using errcode='22023',message='Invalid work schedule'; end if;
  if p_builder_daily_wage < 0 or p_laborer_daily_wage < 0 or jsonb_typeof(p_breaks) <> 'array' then raise exception using errcode='22023',message='Invalid wages or breaks'; end if;
  for v_break in select value from jsonb_array_elements(p_breaks) loop
    v_start := (v_break->>'starts_at_local')::time; v_end := (v_break->>'ends_at_local')::time;
    if v_start is null or v_end is null or v_end <= v_start or v_start < p_schedule_start or v_end > p_schedule_end
      or (v_break->>'label') is null or length(btrim(v_break->>'label')) not between 1 and 80 then raise exception using errcode='22023',message='Breaks must fit within the work schedule'; end if;
    if exists(select 1 from jsonb_array_elements(p_breaks) other where other <> v_break and (other->>'starts_at_local')::time < v_end and (other->>'ends_at_local')::time > v_start) then
      raise exception using errcode='22023',message='Schedule breaks cannot overlap';
    end if;
    v_count := v_count + 1;
  end loop;
  if v_count > 8 then raise exception using errcode='22023',message='At most eight breaks can be configured'; end if;

  update public.site_config_versions set effective_to=p_effective_from where effective_from < p_effective_from and (effective_to is null or effective_to > p_effective_from);
  update public.schedule_versions set effective_to=p_effective_from where effective_from < p_effective_from and (effective_to is null or effective_to > p_effective_from);
  update public.wage_rate_versions set effective_to=p_effective_from where effective_from < p_effective_from and (effective_to is null or effective_to > p_effective_from);
  if exists(select 1 from public.site_config_versions where effective_to is null) or exists(select 1 from public.schedule_versions where effective_to is null)
    or exists(select 1 from public.wage_rate_versions where effective_to is null) then raise exception using errcode='P0001',message='A current version already starts on or after this date'; end if;
  insert into public.site_config_versions(site_name,latitude,longitude,allowed_radius_meters,max_gps_accuracy_meters,timezone,effective_from,created_by)
    values(btrim(p_site_name),p_latitude,p_longitude,p_radius_meters,p_max_accuracy_meters,p_timezone,p_effective_from,v_actor);
  insert into public.schedule_versions(starts_at_local,ends_at_local,scheduled_payable_minutes,minimum_hours_minutes,effective_from,created_by)
    values(p_schedule_start,p_schedule_end,p_scheduled_payable_minutes,p_minimum_hours_minutes,p_effective_from,v_actor) returning id into v_schedule_id;
  v_count := 0;
  for v_break in select value from jsonb_array_elements(p_breaks) loop
    insert into public.schedule_breaks(schedule_version_id,label,starts_at_local,ends_at_local,is_paid,sort_order)
      values(v_schedule_id,btrim(v_break->>'label'),(v_break->>'starts_at_local')::time,(v_break->>'ends_at_local')::time,coalesce((v_break->>'is_paid')::boolean,false),v_count);
    v_count := v_count + 1;
  end loop;
  insert into public.wage_rate_versions(worker_type,daily_wage_rupiah,effective_from,created_by)
    values('builder',p_builder_daily_wage,p_effective_from,v_actor),('laborer',p_laborer_daily_wage,p_effective_from,v_actor);
  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
    select v_actor,'site_settings_created','site_config_version',id,jsonb_build_object('effective_from',effective_from,'timezone',timezone) from public.site_config_versions where created_by=v_actor and effective_from=p_effective_from;
end;
$function$;
revoke all on function public.admin_save_site_settings(date,text,double precision,double precision,integer,integer,text,time,time,integer,integer,jsonb,bigint,bigint) from public,anon,authenticated,service_role;
grant execute on function public.admin_save_site_settings(date,text,double precision,double precision,integer,integer,text,time,time,integer,integer,jsonb,bigint,bigint) to authenticated;

commit;
