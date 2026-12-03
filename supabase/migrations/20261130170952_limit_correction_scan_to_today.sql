begin;

create or replace function public.admin_correction_workers(
  p_starts_on date, p_ends_on date, p_page integer, p_keys_only boolean default false
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_result jsonb;
  v_today date := private.attendance_current_date();
begin
  perform private.require_attendance_admin();
  if p_starts_on is null or p_ends_on is null or p_starts_on > p_ends_on or p_page is null or p_page < 1 then
    raise exception using errcode='22023', message='Choose a valid date range and page';
  end if;

  with incomplete as (
    select s.*, (x.status in ('assigned','rejected') and x.closes_at <= statement_timestamp()) as assignment_expired,
      (s.requires_action and s.work_date <= v_today
      and coalesce(s.assignment_status not in ('submitted','approved'),true)) as selectable
    from private.scan_attendance(p_starts_on,least(p_ends_on,v_today),'{}') s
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

revoke all on function public.admin_correction_workers(date,date,integer,boolean) from public,anon,authenticated,service_role;
grant execute on function public.admin_correction_workers(date,date,integer,boolean) to authenticated;

commit;
