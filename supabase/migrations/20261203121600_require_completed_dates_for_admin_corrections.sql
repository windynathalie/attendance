begin;

create or replace function public.admin_correction_workers(
  p_starts_on date, p_ends_on date, p_page integer, p_keys_only boolean default false
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_result jsonb;
  v_last_completed_date date := private.attendance_current_date() - 1;
begin
  perform private.require_attendance_admin();
  if p_starts_on is null or p_ends_on is null or p_starts_on > p_ends_on or p_page is null or p_page < 1 then
    raise exception using errcode='22023', message='Choose a valid date range and page';
  end if;

  with incomplete as (
    select s.*, (x.status in ('assigned','rejected') and x.closes_at <= statement_timestamp()) as assignment_expired,
      (s.requires_action
      and coalesce(s.assignment_status not in ('submitted','approved'),true)) as selectable
    from private.scan_attendance(p_starts_on,least(p_ends_on,v_last_completed_date),'{}') s
    left join private.attendance_correction_assignments x on x.id=s.assignment_id
    where s.attendance_status is distinct from 'absent'
      and not coalesce(x.status='assigned' and x.closes_at > statement_timestamp(),false)
      and s.assignment_status is distinct from 'submitted'
      and (s.clock_in_at is null or s.clock_out_at is null or s.attendance_status='needs_correction')
  ), workers as (
    select worker_id, min(worker_name) as worker_name from incomplete group by worker_id
  ), ranked as (
    select *, row_number() over (order by worker_name,worker_id) as position from workers
  ), stats as (
    select count(*) as worker_count, greatest(1,ceil(count(*) / 10.0)::integer) as page_count from workers
  ), worker_page as (
    select r.worker_id, r.worker_name, r.position,
      jsonb_agg(to_jsonb(i) order by i.work_date) as dates
    from ranked r join incomplete i using(worker_id) cross join stats s
    where not p_keys_only and r.position between (least(p_page,s.page_count)-1)*10+1 and least(p_page,s.page_count)*10
    group by r.worker_id,r.worker_name,r.position
  )
  select jsonb_build_object(
    'page',least(p_page,s.page_count), 'pageCount',s.page_count,'workerCount',s.worker_count,
    'eligibleWorkerCount',(select count(distinct i.worker_id) from incomplete i where i.selectable),
    'eligibleDateCount',(select count(*) from incomplete i where i.selectable),
    'workers',coalesce((select jsonb_agg(to_jsonb(w) - 'position' order by w.position) from worker_page w),'[]'::jsonb),
    'keys',case when p_keys_only then coalesce((select jsonb_agg(i.worker_id::text || '/' || i.work_date::text order by i.worker_id,i.work_date)
      from incomplete i where i.selectable),'[]'::jsonb) else '[]'::jsonb end
  ) into v_result from stats s;
  return v_result;
end;
$$;

create or replace function public.admin_assign_attendance_corrections(p_items jsonb,p_opens_at timestamptz,p_closes_at timestamptz)
returns table(worker_id uuid,work_date date,status text)
language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid:=private.require_attendance_admin();
  v_item record;
  v_candidate private.attendance_scan_row;
  v_site public.site_config_versions;
begin
  if p_items is null or jsonb_typeof(p_items)<>'array' or p_opens_at is null or p_closes_at is null
      or p_closes_at<=p_opens_at or p_closes_at<=clock_timestamp() then
    raise exception using errcode='22023',message='Choose attendance items and a valid correction period';
  end if;

  for v_item in select distinct i.worker_id,i.work_date
    from jsonb_to_recordset(p_items) as i(worker_id uuid,work_date date) order by i.worker_id,i.work_date
  loop
    worker_id:=v_item.worker_id;
    work_date:=v_item.work_date;
    status:='skipped';
    perform 1 from public.workers w where w.id=v_item.worker_id for update;
    if found and v_item.work_date is not null and v_item.work_date<private.attendance_current_date() then
      select s.* into v_candidate
      from private.scan_attendance(v_item.work_date,v_item.work_date,'{}') s
      where s.worker_id=v_item.worker_id and s.requires_action
        and (s.clock_in_at is null or s.clock_out_at is null or s.attendance_status='needs_correction');
      if found then
        if v_candidate.attendance_day_id is not null then
          select s.* into v_site from public.attendance_days a join public.site_config_versions s on s.id=a.site_config_version_id
          where a.id=v_candidate.attendance_day_id;
        else
          v_site:=private.attendance_site_for_date(v_item.work_date);
        end if;
        if v_site.id is not null then
          insert into private.attendance_correction_assignments as x(worker_id,work_date,timezone,site_config_version_id,
            opens_at,closes_at,assigned_by)
          values(v_item.worker_id,v_item.work_date,v_candidate.timezone,v_site.id,p_opens_at,p_closes_at,v_actor)
          on conflict on constraint attendance_correction_assignments_worker_id_work_date_key do update
          set opens_at=excluded.opens_at,closes_at=excluded.closes_at,assigned_by=excluded.assigned_by,
            status='assigned',proposed_decision=null,proposed_clock_in_at=null,proposed_clock_out_at=null,rejection_reason=null
          where x.status in ('assigned','rejected','taken_over')
          returning x.status into status;
          status:=coalesce(status,'skipped');
        end if;
      end if;
    end if;
    return next;
  end loop;
end;
$$;

commit;
