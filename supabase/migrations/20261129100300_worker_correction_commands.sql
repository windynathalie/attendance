begin;

create function private.validate_correction(
  p_date date,p_timezone text,p_decision text,p_clock_in_local time,p_clock_out_local time)
returns table(clock_in_at timestamptz,clock_out_at timestamptz)
language plpgsql stable set search_path=''
as $$
begin
  if p_decision='absent' then
    if p_clock_in_local is not null or p_clock_out_local is not null then
      raise exception using errcode='22023',message='Absent attendance cannot have clock times';
    end if;
  elsif p_decision='present' then
    if p_clock_in_local is null or p_clock_out_local is null or p_clock_out_local<=p_clock_in_local
        or p_clock_out_local>=time '24:00' then
      raise exception using errcode='22023',message='Present requires clock-in followed by clock-out on the same work date';
    end if;
    clock_in_at := (p_date+p_clock_in_local) at time zone p_timezone;
    clock_out_at := (p_date+p_clock_out_local) at time zone p_timezone;
    if clock_out_at>statement_timestamp() or clock_out_at<=clock_in_at
      or (clock_in_at at time zone p_timezone)<>(p_date+p_clock_in_local)
      or (clock_out_at at time zone p_timezone)<>(p_date+p_clock_out_local) then
      raise exception using errcode='22023',message='Choose valid local times that have already occurred';
    end if;
  else
    raise exception using errcode='22023',message='Choose Present or Absent';
  end if;
  return next;
end;
$$;

create function private.apply_attendance_correction(
  p_worker_id uuid,p_date date,p_decision text,p_clock_in timestamptz,p_clock_out timestamptz,p_actor uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare
  v_day public.attendance_days;
  v_assignment private.attendance_correction_assignments;
  v_site public.site_config_versions;
  v_worker_type text;
  v_id uuid;
begin
  select * into v_day from public.attendance_days d where d.worker_id=p_worker_id and d.work_date=p_date for update;
  if v_day.status in ('approved','absent') then
    raise exception using errcode='55000',message='Attendance is already resolved';
  end if;
  select * into v_assignment from private.attendance_correction_assignments x
    where x.worker_id=p_worker_id and x.work_date=p_date;
  if v_day.id is not null then
    select * into v_site from public.site_config_versions s where s.id=v_day.site_config_version_id;
    v_worker_type:=v_day.worker_type_snapshot;
  elsif v_assignment.id is not null then
    select * into v_site from public.site_config_versions s where s.id=v_assignment.site_config_version_id;
  else
    v_site:=private.attendance_site_for_date(p_date);
  end if;
  if v_site.id is null then raise exception using errcode='P0001',message='Site settings are not configured for this date'; end if;
  if v_worker_type is null then
    select w.worker_type into v_worker_type from private.attendance_workers_on(p_date,v_site.timezone) w where w.worker_id=p_worker_id;
    if v_worker_type is null then raise exception using errcode='22023',message='Worker was not active on that date'; end if;
  end if;
  if p_date>private.attendance_current_date() then
    raise exception using errcode='22023',message='Attendance cannot be corrected for a future date';
  end if;

  insert into public.attendance_days(worker_id,work_date,status,worker_type_snapshot,site_config_version_id,work_timezone,
    clock_in_at,clock_out_at,actual_elapsed_seconds,reviewed_by,reviewed_at)
  values(p_worker_id,p_date,case when p_decision='absent' then 'absent' else 'approved' end,
    v_worker_type,v_site.id,coalesce(v_day.work_timezone,v_assignment.timezone,v_site.timezone),p_clock_in,p_clock_out,
    floor(extract(epoch from (p_clock_out-p_clock_in)))::bigint,
    case when p_decision='present' then p_actor end,case when p_decision='present' then clock_timestamp() end)
  on conflict(worker_id,work_date) do update set
    status=excluded.status,clock_in_at=excluded.clock_in_at,clock_out_at=excluded.clock_out_at,
    actual_elapsed_seconds=excluded.actual_elapsed_seconds,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at,
    rejection_reason=null
  returning id into v_id;
  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
    values(p_actor,'attendance_correction_resolved','attendance_day',v_id,
      jsonb_build_object('work_date',p_date,'decision',p_decision,'previous_status',v_day.status,
        'previous_clock_in_at',v_day.clock_in_at,'previous_clock_out_at',v_day.clock_out_at,
        'clock_in_at',p_clock_in,'clock_out_at',p_clock_out));
end;
$$;

create function public.worker_list_attendance_corrections()
returns table(id uuid,work_date date,timezone text,clock_in_at timestamptz,clock_out_at timestamptz,
  opens_at timestamptz,closes_at timestamptz,status text,proposed_decision text,
  proposed_clock_in_at timestamptz,proposed_clock_out_at timestamptz,rejection_reason text)
language sql stable security definer set search_path=''
as $$
  select x.id,x.work_date,x.timezone,a.clock_in_at,a.clock_out_at,x.opens_at,x.closes_at,
    case when x.status in ('assigned','rejected') and x.closes_at<=statement_timestamp() then 'expired' else x.status end,
    x.proposed_decision,x.proposed_clock_in_at,x.proposed_clock_out_at,x.rejection_reason
  from private.attendance_correction_assignments x
  join public.workers w on w.id=x.worker_id and w.auth_user_id=auth.uid() and w.status='active'
  left join public.attendance_days a on a.worker_id=x.worker_id and a.work_date=x.work_date
  where x.status in ('assigned','submitted','rejected')
  order by x.work_date
$$;

create function public.worker_submit_attendance_correction(
  p_assignment_id uuid,p_decision text,p_clock_in_local time default null,p_clock_out_local time default null)
returns void language plpgsql security definer set search_path=''
as $$
declare
  v_worker uuid;
  v_assignment private.attendance_correction_assignments;
  v_clock_in timestamptz;
  v_clock_out timestamptz;
begin
  select w.id into v_worker from public.workers w where w.auth_user_id=auth.uid() and w.status='active' for update;
  if not found then raise exception using errcode='42501',message='Active worker access required'; end if;
  select * into v_assignment from private.attendance_correction_assignments x
    where x.id=p_assignment_id and x.worker_id=v_worker for update;
  if not found then raise exception using errcode='42501',message='Correction assignment not available'; end if;
  if v_assignment.status not in ('assigned','rejected') or clock_timestamp()<v_assignment.opens_at
      or clock_timestamp()>=v_assignment.closes_at then
    raise exception using errcode='55000',message='Correction is unavailable outside its assigned period';
  end if;
  select c.clock_in_at,c.clock_out_at into v_clock_in,v_clock_out
    from private.validate_correction(v_assignment.work_date,v_assignment.timezone,p_decision,p_clock_in_local,p_clock_out_local) c;
  update private.attendance_correction_assignments x set status='submitted',proposed_decision=p_decision,
    proposed_clock_in_at=v_clock_in,proposed_clock_out_at=v_clock_out,rejection_reason=null where x.id=v_assignment.id;
end;
$$;

commit;
