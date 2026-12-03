begin;

create function public.admin_scan_attendance(
  p_starts_on date,p_ends_on date,p_holidays date[] default '{}',p_take_over boolean default false)
returns table(worker_id uuid,worker_name text,worker_type text,work_date date,timezone text,
  attendance_day_id uuid,attendance_status text,clock_in_at timestamptz,clock_out_at timestamptz,
  assignment_id uuid,assignment_status text,proposed_decision text,
  proposed_clock_in_at timestamptz,proposed_clock_out_at timestamptz,requires_action boolean)
language plpgsql security definer set search_path=''
as $$
begin
  perform private.require_attendance_admin();
  if p_starts_on is null or p_ends_on is null or p_ends_on<p_starts_on then
    raise exception using errcode='22023',message='Choose a valid attendance date range';
  end if;
  if p_take_over then
    if p_ends_on>private.attendance_current_date() then
      raise exception using errcode='22023',message='Payroll cannot include future dates';
    end if;
    update private.attendance_correction_assignments x set status='taken_over'
      from private.scan_attendance(p_starts_on,p_ends_on,p_holidays) s
      where x.id=s.assignment_id and s.requires_action and x.status in ('assigned','rejected') and x.closes_at>clock_timestamp();
  end if;
  return query select s.* from private.scan_attendance(p_starts_on,p_ends_on,p_holidays) s
    order by s.work_date,s.worker_name,s.worker_id;
end;
$$;

create function public.admin_list_pending_attendance_corrections()
returns table(worker_id uuid,worker_name text,worker_type text,work_date date,timezone text,
  attendance_day_id uuid,attendance_status text,clock_in_at timestamptz,clock_out_at timestamptz,
  assignment_id uuid,assignment_status text,proposed_decision text,
  proposed_clock_in_at timestamptz,proposed_clock_out_at timestamptz,requires_action boolean)
language plpgsql stable security definer set search_path=''
as $$
begin
  perform private.require_attendance_admin();
  return query
  select x.worker_id,coalesce(a.worker_name_snapshot,w.full_name),
    coalesce(a.worker_type_snapshot,h.worker_type,w.worker_type),x.work_date,x.timezone,a.id,a.status,
    a.clock_in_at,a.clock_out_at,x.id,x.status,x.proposed_decision,x.proposed_clock_in_at,x.proposed_clock_out_at,true
  from private.attendance_correction_assignments x
  join public.workers w on w.id=x.worker_id
  left join public.attendance_days a on a.worker_id=x.worker_id and a.work_date=x.work_date
  left join lateral (
    select c.worker_type from public.worker_category_history c where c.worker_id=w.id
      and c.effective_from<=x.work_date and (c.effective_to is null or c.effective_to>x.work_date)
    order by c.effective_from desc limit 1
  ) h on true
  where x.status='submitted' order by x.work_date,w.full_name,x.worker_id;
end;
$$;

create function public.admin_assign_attendance_corrections(p_items jsonb,p_opens_at timestamptz,p_closes_at timestamptz)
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
    if found and v_item.work_date is not null and v_item.work_date<=private.attendance_current_date() then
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

create function public.admin_review_attendance_correction(
  p_assignment_id uuid,p_decision text,p_rejection_reason text default null)
returns void language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid:=private.require_attendance_admin();
  v_worker uuid;
  v_assignment private.attendance_correction_assignments;
begin
  if p_decision is null or p_decision not in ('approve','reject') then
    raise exception using errcode='22023',message='Choose Approve or Reject';
  end if;
  if p_decision='reject' and (p_rejection_reason is null or length(btrim(p_rejection_reason)) not between 1 and 2000) then
    raise exception using errcode='22023',message='Enter a rejection reason';
  end if;
  perform pg_advisory_xact_lock_shared(28112026,1);
  select x.worker_id into v_worker from private.attendance_correction_assignments x where x.id=p_assignment_id;
  perform 1 from public.workers w where w.id=v_worker for update;
  select x.* into v_assignment from private.attendance_correction_assignments x where x.id=p_assignment_id for update;
  if not found or v_assignment.status<>'submitted' then
    raise exception using errcode='55000',message='Correction is no longer awaiting approval';
  end if;
  if p_decision='approve' then
    perform private.apply_attendance_correction(v_worker,v_assignment.work_date,v_assignment.proposed_decision,
      v_assignment.proposed_clock_in_at,v_assignment.proposed_clock_out_at,v_actor);
  end if;
  update private.attendance_correction_assignments x set
    status=case when p_decision='approve' then 'approved' else 'rejected' end,
    rejection_reason=case when p_decision='reject' then btrim(p_rejection_reason) end
    where x.id=v_assignment.id;
end;
$$;

create function public.admin_resolve_attendance(
  p_worker_id uuid,p_work_date date,p_decision text,p_clock_in_local time default null,p_clock_out_local time default null)
returns void language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid:=private.require_attendance_admin();
  v_candidate private.attendance_scan_row;
  v_clock_in timestamptz;
  v_clock_out timestamptz;
begin
  perform pg_advisory_xact_lock_shared(28112026,1);
  perform 1 from public.workers w where w.id=p_worker_id for update;
  if not found or p_work_date is null then raise exception using errcode='22023',message='Choose an attendance date and worker'; end if;
  perform 1 from private.attendance_correction_assignments x where x.worker_id=p_worker_id and x.work_date=p_work_date for update;
  select s.* into v_candidate from private.scan_attendance(p_work_date,p_work_date,'{}') s where s.worker_id=p_worker_id;
  if not found or not v_candidate.requires_action then
    raise exception using errcode='55000',message='Attendance is already resolved or is outside the worker active dates';
  end if;
  select c.clock_in_at,c.clock_out_at into v_clock_in,v_clock_out
    from private.validate_correction(p_work_date,v_candidate.timezone,p_decision,p_clock_in_local,p_clock_out_local) c;
  perform private.apply_attendance_correction(p_worker_id,p_work_date,p_decision,v_clock_in,v_clock_out,v_actor);
  update private.attendance_correction_assignments x set status='approved',rejection_reason=null
    where x.id=v_candidate.assignment_id;
end;
$$;

create or replace function public.admin_review_attendance(
  p_attendance_day_id uuid,p_decision text,p_rejection_reason text default null)
returns void language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid:=private.require_attendance_admin();
  v_day public.attendance_days;
  v_assignment private.attendance_correction_assignments;
begin
  if p_decision is null or p_decision not in ('approve','reject') then
    raise exception using errcode='22023',message='Choose Approve or Reject';
  end if;
  if p_decision='reject' and (p_rejection_reason is null or length(btrim(p_rejection_reason)) not between 1 and 2000) then
    raise exception using errcode='22023',message='Enter a rejection reason';
  end if;
  select d.* into v_day from public.attendance_days d where d.id=p_attendance_day_id;
  perform 1 from public.workers w where w.id=v_day.worker_id for update;
  select x.* into v_assignment from private.attendance_correction_assignments x
    where x.worker_id=v_day.worker_id and x.work_date=v_day.work_date for update;
  if v_assignment.status='submitted' then
    raise exception using errcode='55000',message='Review the submitted correction first';
  end if;
  select d.* into v_day from public.attendance_days d where d.id=p_attendance_day_id for update;
  if not found or v_day.status<>'pending_review' then
    raise exception using errcode='55000',message='Attendance is no longer awaiting review';
  end if;
  update public.attendance_days d set status=case p_decision when 'approve' then 'approved' else 'rejected' end,
    reviewed_by=v_actor,reviewed_at=clock_timestamp(),
    rejection_reason=case when p_decision='reject' then btrim(p_rejection_reason) end
    where d.id=v_day.id;
  if p_decision='approve' then
    update private.attendance_correction_assignments x set status='approved',rejection_reason=null where x.id=v_assignment.id;
  end if;
  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
    values(v_actor,'attendance_'||p_decision,'attendance_day',v_day.id,jsonb_build_object('work_date',v_day.work_date));
end;
$$;

revoke all on function public.worker_list_attendance_corrections(),public.worker_submit_attendance_correction(uuid,text,time,time),
  public.admin_scan_attendance(date,date,date[],boolean),public.admin_list_pending_attendance_corrections(),
  public.admin_assign_attendance_corrections(jsonb,timestamptz,timestamptz),public.admin_review_attendance_correction(uuid,text,text),
  public.admin_resolve_attendance(uuid,date,text,time,time) from public,anon,authenticated,service_role;
grant execute on function public.worker_list_attendance_corrections(),public.worker_submit_attendance_correction(uuid,text,time,time),
  public.admin_scan_attendance(date,date,date[],boolean),public.admin_list_pending_attendance_corrections(),
  public.admin_assign_attendance_corrections(jsonb,timestamptz,timestamptz),public.admin_review_attendance_correction(uuid,text,text),
  public.admin_resolve_attendance(uuid,date,text,time,time) to authenticated;

commit;
