begin;

alter table public.attendance_days
  add column clock_in_rejected_at timestamptz,
  add column clock_out_rejected_at timestamptz,
  add constraint attendance_days_clock_decisions_check check (
    (clock_in_rejected_at is null or clock_in_approved_at is null)
    and (clock_out_rejected_at is null or clock_out_approved_at is null)
  );

create function public.admin_pending_clock_review(p_page integer, p_keys_only boolean default false)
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
      (d.clock_in_at is not null and d.clock_in_approved_at is null and d.clock_in_rejected_at is null) as in_pending,
      (d.clock_out_at is not null and d.clock_out_approved_at is null and d.clock_out_rejected_at is null) as out_pending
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
      (select coalesce(jsonb_agg(jsonb_build_object('event_kind',a.event_kind,'photo_object_key',a.photo_object_key)), '[]'::jsonb)
       from public.attendance_events a where a.attendance_day_id=e.id and a.validation_result='accepted') as evidence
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

create function private.admin_decide_attendance_clocks(p_day_id uuid,p_clock text,p_decision text,p_reason text default null)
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
    or (v_in and (v_day.clock_in_at is null or v_day.clock_in_approved_at is not null or v_day.clock_in_rejected_at is not null))
    or (v_out and (v_day.clock_out_at is null or v_day.clock_out_approved_at is not null or v_day.clock_out_rejected_at is not null))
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

create function public.admin_bulk_decide_attendance_clocks(p_keys text[],p_decision text,p_reason text default null)
returns table(clock_key text) language plpgsql security definer set search_path = '' as $$
declare
  v_item record;
begin
  perform private.require_attendance_admin();
  if coalesce(cardinality(p_keys),0) not between 1 and 100
    or exists (select 1 from unnest(p_keys) k(key) where k.key is null or k.key !~
      '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/(clock_in|clock_out)$')
    or p_decision is null or p_decision not in ('approve','reject')
    or (p_decision='reject' and (p_reason is null or length(btrim(p_reason)) not between 1 and 2000)) then
    raise exception using errcode='22023',message='Choose valid pending clocks';
  end if;

  for v_item in
    select distinct k.key,d.worker_id,d.id,split_part(k.key,'/',2) as clock
    from unnest(p_keys) k(key)
    join public.attendance_days d on d.id=split_part(k.key,'/',1)::uuid
    order by d.worker_id,d.id,k.key
  loop
    begin
      perform private.admin_decide_attendance_clocks(v_item.id,v_item.clock,p_decision,p_reason);
      clock_key:=v_item.key;
      return next;
    exception when sqlstate '55000' then
      continue;
    end;
  end loop;
end;
$$;

revoke all on function public.admin_pending_clock_review(integer,boolean),
  private.admin_decide_attendance_clocks(uuid,text,text,text),
  public.admin_bulk_decide_attendance_clocks(text[],text,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_pending_clock_review(integer,boolean),
  public.admin_bulk_decide_attendance_clocks(text[],text,text) to authenticated;

commit;
