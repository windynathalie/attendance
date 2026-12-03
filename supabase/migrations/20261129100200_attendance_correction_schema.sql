begin;

create table private.worker_status_history (
  id bigint generated always as identity primary key,
  worker_id uuid not null references public.workers(id) on delete cascade,
  status text not null,
  changed_at timestamptz not null
);
create index worker_status_history_lookup on private.worker_status_history(worker_id,changed_at,id);

insert into private.worker_status_history(worker_id,status,changed_at)
select id,'active',approved_at from public.workers where approved_at is not null;
insert into private.worker_status_history(worker_id,status,changed_at)
select id,status,coalesce(deleted_at,deactivated_at,updated_at)
from public.workers where status<>'active';

create function private.record_worker_status()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op='INSERT' or new.status is distinct from old.status then
    insert into private.worker_status_history(worker_id,status,changed_at)
    values(new.id,new.status,clock_timestamp());
  end if;
  return new;
end;
$$;
create trigger workers_record_status after insert or update of status on public.workers
for each row execute function private.record_worker_status();

create table private.attendance_correction_assignments (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers(id) on delete restrict,
  work_date date not null,
  timezone text not null,
  site_config_version_id uuid not null references public.site_config_versions(id) on delete restrict,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  assigned_by uuid not null references auth.users(id),
  status text not null default 'assigned' check(status in ('assigned','submitted','rejected','approved','taken_over')),
  proposed_decision text check(proposed_decision in ('present','absent')),
  proposed_clock_in_at timestamptz,
  proposed_clock_out_at timestamptz,
  rejection_reason text,
  unique(worker_id,work_date),
  check(closes_at>opens_at)
);
create index attendance_correction_submitted_idx on private.attendance_correction_assignments(work_date,worker_id)
where status='submitted';

create function private.attendance_site_for_date(p_date date)
returns public.site_config_versions
language sql stable security definer set search_path=''
as $$
  select s from public.site_config_versions s
  where s.effective_at<=statement_timestamp()
  order by (s.effective_at < (p_date+1)::timestamp at time zone s.timezone) desc,
    case when s.effective_at < (p_date+1)::timestamp at time zone s.timezone then s.effective_at end desc nulls last,
    s.effective_at,s.created_at,s.id limit 1
$$;

create function private.attendance_workers_on(p_date date,p_timezone text)
returns table(worker_id uuid,worker_name text,worker_type text)
language sql stable security definer set search_path=''
as $$
  select w.id,w.full_name,coalesce(h.worker_type,w.worker_type)
  from public.workers w
  left join lateral (
    select c.worker_type from public.worker_category_history c
    where c.worker_id=w.id and c.effective_from<=p_date and (c.effective_to is null or c.effective_to>p_date)
    order by c.effective_from desc limit 1
  ) h on true
  where coalesce(h.worker_type,w.worker_type) is not null and exists(
    select 1 from private.worker_status_history s
    where s.worker_id=w.id and s.status='active'
      and s.changed_at < (p_date+1)::timestamp at time zone p_timezone
      and not exists(
        select 1 from private.worker_status_history later where later.worker_id=s.worker_id
          and (later.changed_at,later.id)>(s.changed_at,s.id)
          and later.changed_at<=p_date::timestamp at time zone p_timezone
      )
  )
$$;

create type private.attendance_scan_row as (
  worker_id uuid, worker_name text, worker_type text, work_date date, timezone text,
  attendance_day_id uuid, attendance_status text, clock_in_at timestamptz, clock_out_at timestamptz,
  assignment_id uuid, assignment_status text, proposed_decision text,
  proposed_clock_in_at timestamptz, proposed_clock_out_at timestamptz, requires_action boolean
);

create function private.scan_attendance(p_starts_on date,p_ends_on date,p_holidays date[])
returns setof private.attendance_scan_row
language sql stable security definer set search_path=''
as $$
  with workdays as (
    select p_starts_on+i as work_date
    from generate_series(0,p_ends_on-p_starts_on) g(i)
    where not (p_starts_on+i=any(coalesce(p_holidays,'{}'::date[])))
  ),
  dates as (
    select wd.work_date,coalesce(s.timezone,'UTC') as timezone
    from workdays wd left join lateral private.attendance_site_for_date(wd.work_date) s on true
  ),
  candidates as (
    select d.work_date,w.worker_id,w.worker_name,w.worker_type,d.timezone
      from dates d cross join lateral private.attendance_workers_on(d.work_date,d.timezone) w
    union all
    select a.work_date,a.worker_id,coalesce(a.worker_name_snapshot,w.full_name),a.worker_type_snapshot,a.work_timezone
      from dates dt join public.attendance_days a on a.work_date=dt.work_date
      join public.workers w on w.id=a.worker_id
      where not exists(select 1 from private.attendance_workers_on(dt.work_date,dt.timezone) active
        where active.worker_id=a.worker_id)
  )
  select c.worker_id,coalesce(a.worker_name_snapshot,c.worker_name),coalesce(a.worker_type_snapshot,c.worker_type),
    c.work_date,coalesce(a.work_timezone,x.timezone,c.timezone),a.id,a.status,a.clock_in_at,a.clock_out_at,
    x.id,x.status,x.proposed_decision,x.proposed_clock_in_at,x.proposed_clock_out_at,
    coalesce(x.status='submitted',false) or coalesce(a.status not in ('approved','absent'),true)
  from candidates c
  left join public.attendance_days a on a.worker_id=c.worker_id and a.work_date=c.work_date
  left join private.attendance_correction_assignments x on x.worker_id=c.worker_id and x.work_date=c.work_date
  order by c.work_date,c.worker_name,c.worker_id
$$;

commit;
