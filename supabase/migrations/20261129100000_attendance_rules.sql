begin;

alter table public.site_config_versions add column effective_at timestamptz;
update public.site_config_versions
set effective_at = effective_from::timestamp at time zone timezone;
alter table public.site_config_versions alter column effective_at set not null;
alter table public.site_config_versions alter column effective_at set default clock_timestamp();
alter table public.site_config_versions alter column effective_from set default current_date;
do $$
declare
  v_constraint name;
begin
  select c.conname into strict v_constraint from pg_catalog.pg_constraint c
  where c.conrelid='public.site_config_versions'::regclass and c.contype='x';
  execute format('alter table public.site_config_versions drop constraint %I',v_constraint);
end;
$$;
create index site_config_versions_effective_at_idx on public.site_config_versions(effective_at desc);

alter table public.attendance_days
  alter column schedule_version_id drop not null,
  alter column wage_rate_version_id drop not null,
  alter column daily_wage_rupiah_snapshot drop not null,
  alter column scheduled_payable_minutes_snapshot drop not null,
  add column work_timezone text;
update public.attendance_days d set work_timezone = s.timezone
from public.site_config_versions s where s.id = d.site_config_version_id;
alter table public.attendance_days alter column work_timezone set not null;

create function private.active_attendance_site(p_at timestamptz)
returns public.site_config_versions
language sql stable security definer set search_path = ''
as $$
  select s from public.site_config_versions s
  where s.effective_at <= p_at
  order by s.effective_at desc, s.created_at desc, s.id desc limit 1
$$;

create function private.require_attendance_admin()
returns uuid language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists(select 1 from public.admin_memberships a where a.user_id=auth.uid() and a.revoked_at is null) then
    raise exception using errcode='42501', message='Administrator access required';
  end if;
  return auth.uid();
end;
$$;

create function private.attendance_current_date()
returns date language sql stable security definer set search_path = ''
as $$
  select (statement_timestamp() at time zone coalesce((private.active_attendance_site(statement_timestamp())).timezone, 'UTC'))::date
$$;

create function public.admin_get_location_rules()
returns table(id uuid,site_name text,timezone text,latitude double precision,longitude double precision,
  allowed_radius_meters integer,max_gps_accuracy_meters integer,effective_at timestamptz,is_active boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_attendance_admin();
  return query
  select s.id,s.site_name,s.timezone,s.latitude,s.longitude,s.allowed_radius_meters,s.max_gps_accuracy_meters,
    s.effective_at,s.id=(private.active_attendance_site(statement_timestamp())).id
  from public.site_config_versions s
  where s.effective_at>statement_timestamp() or s.id=(private.active_attendance_site(statement_timestamp())).id
  order by (s.effective_at<=statement_timestamp()) desc,s.effective_at;
end;
$$;

create function public.admin_save_location_rules(
  p_site_name text,p_timezone text,p_latitude double precision,p_longitude double precision,
  p_allowed_radius_meters integer,p_max_gps_accuracy_meters integer)
returns table(effective_at timestamptz,delayed boolean,activation_date date)
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := private.require_attendance_admin();
  v_site public.site_config_versions;
  v_now timestamptz;
  v_zone text;
  v_today date;
begin
  if nullif(btrim(p_site_name),'') is null or length(btrim(p_site_name))>120
      or not exists(select 1 from pg_catalog.pg_timezone_names z where z.name=p_timezone) then
    raise exception using errcode='22023',message='Enter a valid site and time zone';
  end if;
  perform pg_advisory_xact_lock(28112026, 1);
  v_now := clock_timestamp();
  v_site := private.active_attendance_site(v_now);
  v_zone := coalesce(v_site.timezone,p_timezone);
  v_today := (v_now at time zone v_zone)::date;
  delayed := exists(select 1 from public.attendance_days d where d.work_date=v_today
    and (d.clock_in_at is not null or d.clock_out_at is not null));
  activation_date := case when delayed then v_today+1 else v_today end;
  effective_at := case when delayed then activation_date::timestamp at time zone v_zone else v_now end;
  delete from public.site_config_versions s where s.effective_at>v_now;
  insert into public.site_config_versions(site_name,timezone,latitude,longitude,allowed_radius_meters,max_gps_accuracy_meters,
    effective_at,created_by)
  values(btrim(p_site_name),p_timezone,p_latitude,p_longitude,p_allowed_radius_meters,p_max_gps_accuracy_meters,
    effective_at,v_actor);
  return next;
end;
$$;

create or replace function public.worker_get_site_context()
returns table(site_name text,timezone text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists(select 1 from public.workers w where w.auth_user_id=auth.uid() and w.status='active') then
    raise exception using errcode='42501',message='Active worker access required';
  end if;
  return query select s.site_name,s.timezone from private.active_attendance_site(statement_timestamp()) s where s.id is not null;
end;
$$;

drop policy attendance_days_read_self_or_admin on public.attendance_days;
create policy attendance_days_read_self_or_admin on public.attendance_days for select to authenticated using (
  (work_date=(select private.attendance_current_date()) and exists(
    select 1 from public.workers w where w.id=attendance_days.worker_id and w.auth_user_id=(select auth.uid()) and w.status='active'))
  or exists(select 1 from public.admin_memberships a where a.user_id=(select auth.uid()) and a.revoked_at is null)
);

drop policy attendance_events_read_self_or_admin on public.attendance_events;
create policy attendance_events_read_self_or_admin on public.attendance_events for select to authenticated using (
  exists(select 1 from public.attendance_days d where d.id=attendance_events.attendance_day_id)
);

drop policy attendance_photo_metadata_read_self_or_admin on public.attendance_photo_metadata;
create policy attendance_photo_metadata_read_self_or_admin on public.attendance_photo_metadata for select to authenticated using (
  exists(select 1 from public.attendance_days d where d.id=attendance_photo_metadata.attendance_day_id)
);

create function private.unrecorded_attendance_evidence(p_object_key text)
returns boolean language sql stable security definer set search_path=''
as $$
  select split_part(p_object_key,'/',1)=auth.uid()::text
    and not exists(select 1 from public.attendance_photo_metadata m where m.object_key=p_object_key)
$$;

drop policy attendance_evidence_read_own on storage.objects;
create policy attendance_evidence_read_own on storage.objects for select to authenticated using (
  bucket_id='attendance-evidence' and (storage.foldername(name))[1]=(select auth.uid())::text and
  (private.unrecorded_attendance_evidence(name)
    or exists(select 1 from public.attendance_photo_metadata m where m.object_key=storage.objects.name))
);
create policy attendance_evidence_delete_unrecorded on storage.objects for delete to authenticated using (
  bucket_id='attendance-evidence' and private.unrecorded_attendance_evidence(name)
);

revoke all on function private.active_attendance_site(timestamptz),private.require_attendance_admin(),private.attendance_current_date()
  from public,anon,authenticated,service_role;
revoke all on function private.unrecorded_attendance_evidence(text) from public,anon,authenticated,service_role;
grant execute on function private.attendance_current_date(),private.unrecorded_attendance_evidence(text) to authenticated;
revoke all on function public.admin_get_location_rules(),public.admin_save_location_rules(text,text,double precision,double precision,integer,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.admin_get_location_rules(),public.admin_save_location_rules(text,text,double precision,double precision,integer,integer)
  to authenticated;

commit;
