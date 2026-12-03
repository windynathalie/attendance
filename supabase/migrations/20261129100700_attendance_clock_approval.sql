alter table public.attendance_days
  add column clock_in_approved_at timestamptz,
  add column clock_out_approved_at timestamptz;

create function public.admin_approve_attendance_clocks(p_attendance_day_id uuid, p_clock text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_attendance_admin();
  v_day public.attendance_days;
  v_now timestamptz := clock_timestamp();
begin
  if p_clock is null or p_clock not in ('clock_in', 'clock_out', 'both') then
    raise exception using errcode='22023', message='Choose a clock to approve';
  end if;
  select * into v_day from public.attendance_days where id=p_attendance_day_id for update;
  if not found or v_day.status not in ('in_progress', 'pending_review')
    or (p_clock in ('clock_in', 'both') and v_day.clock_in_at is null)
    or (p_clock in ('clock_out', 'both') and v_day.clock_out_at is null) then
    raise exception using errcode='22023', message='The selected clock is no longer available for approval';
  end if;
  update public.attendance_days set
    clock_in_approved_at=case when p_clock in ('clock_in','both') then coalesce(clock_in_approved_at,v_now) else clock_in_approved_at end,
    clock_out_approved_at=case when p_clock in ('clock_out','both') then coalesce(clock_out_approved_at,v_now) else clock_out_approved_at end
    where id=v_day.id returning * into v_day;
  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
    values(v_actor,'attendance_clock_approved','attendance_day',v_day.id,jsonb_build_object('clock',p_clock));
  if v_day.status='pending_review' and v_day.clock_in_approved_at is not null and v_day.clock_out_approved_at is not null then
    perform public.admin_review_attendance(v_day.id,'approve',null);
  end if;
end;
$$;

revoke all on function public.admin_approve_attendance_clocks(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_approve_attendance_clocks(uuid,text) to authenticated;
