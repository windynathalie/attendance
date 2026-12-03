begin;

create or replace function public.admin_decide_worker(
  p_worker_id uuid,
  p_decision text,
  p_worker_type text,
  p_rejection_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := auth.uid();
  target public.workers%rowtype;
  next_status text;
  next_reason text;
  effective_on date;
  batch_id uuid;
  recipient_id uuid;
begin
  if actor_id is null then raise exception using errcode='28000',message='Authentication required'; end if;
  perform 1 from public.admin_memberships am where am.user_id=actor_id and am.revoked_at is null for share;
  if not found then raise exception using errcode='42501',message='Administrator access required'; end if;
  if p_decision='approve' then
    if p_worker_type is null or p_worker_type not in ('builder','laborer') then raise exception using errcode='22023',message='Approval requires a valid worker category'; end if;
    next_status:='active'; next_reason:=null;
  elsif p_decision='reject' then
    if p_worker_type is not null then raise exception using errcode='22023',message='Rejection cannot assign a worker category'; end if;
    next_reason:=nullif(btrim(p_rejection_reason),'');
    if next_reason is null or length(next_reason)>2000 then raise exception using errcode='22023',message='Rejection requires a reason'; end if;
    next_status:='rejected';
  else raise exception using errcode='22023',message='Decision must be approve or reject'; end if;

  select * into target from public.workers where id=p_worker_id for update;
  if not found or target.status<>'pending' then raise exception using errcode='55000',message='Worker registration is no longer pending'; end if;
  effective_on:=private.attendance_current_date();

  update public.workers set status=next_status,
    worker_type=case when next_status='active' then p_worker_type else null end,
    approved_by=case when next_status='active' then actor_id else null end,
    approved_at=case when next_status='active' then now() else null end,
    rejection_reason=case when next_status='rejected' then next_reason else null end
    where id=target.id;
  if next_status='active' then
    insert into public.worker_category_history(worker_id,worker_type,effective_from,changed_by,change_reason)
      values(target.id,p_worker_type,effective_on,actor_id,'Initial category assigned during approval');
  end if;
  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
    values(actor_id,case when next_status='active' then 'worker_registration_approved' else 'worker_registration_rejected' end,
      'worker',target.id,jsonb_strip_nulls(jsonb_build_object('decision',p_decision,'worker_type',p_worker_type,'reason',next_reason)));
  insert into public.email_batches(created_by,purpose,recipient_count)
    values(actor_id,'worker_registration_decision',1) returning id into batch_id;
  insert into public.email_recipients(batch_id,worker_id,recipient_email,dedupe_key)
    values(batch_id,target.id,target.normalized_email,'worker-registration-decision:'||target.id::text||':'||next_status)
    returning id into recipient_id;
  insert into public.notification_outbox(recipient_id,payload)
    values(recipient_id,jsonb_build_object('template','worker_registration_decision','worker_id',target.id::text));
  return target.id;
end;
$function$;
revoke all on function public.admin_decide_worker(uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_decide_worker(uuid,text,text,text) to authenticated;

create or replace function public.admin_manage_worker(
  p_worker_id uuid,
  p_action text,
  p_worker_type text default null,
  p_effective_from date default null,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid:=auth.uid();
  target public.workers%rowtype;
  v_today date;
  v_old_type text;
  v_local_date date;
begin
  if actor_id is null then raise exception using errcode='28000',message='Authentication required'; end if;
  perform 1 from public.admin_memberships am where am.user_id=actor_id and am.revoked_at is null for share;
  if not found then raise exception using errcode='42501',message='Administrator access required'; end if;
  if p_action not in ('activate','deactivate','soft_delete','change_category') then raise exception using errcode='22023',message='Invalid worker action'; end if;
  if p_reason is null or length(btrim(p_reason)) not between 1 and 2000 then raise exception using errcode='22023',message='A reason is required'; end if;
  select * into target from public.workers where id=p_worker_id for update;
  if not found then raise exception using errcode='P0002',message='Worker not found'; end if;

  if p_action='deactivate' then
    if target.status<>'active' then raise exception using errcode='55000',message='Only an active worker can be deactivated'; end if;
    update public.workers set status='deactivated',deactivated_at=now() where id=target.id;
  elsif p_action='activate' then
    if target.status<>'deactivated' then raise exception using errcode='55000',message='Only a deactivated worker can be reactivated'; end if;
    update public.workers set status='active',deactivated_at=null where id=target.id;
  elsif p_action='soft_delete' then
    if target.status='deleted' then raise exception using errcode='55000',message='Worker is already deleted'; end if;
    update public.workers set status='deleted',deleted_at=now() where id=target.id;
  else
    if target.status<>'active' then raise exception using errcode='55000',message='Only an active worker can change category'; end if;
    if p_worker_type is null or p_worker_type not in ('builder','laborer') then raise exception using errcode='22023',message='Choose a valid worker category'; end if;
    if p_effective_from is null then raise exception using errcode='22023',message='Category change requires an effective date'; end if;
    v_today:=private.attendance_current_date();
    if p_effective_from<v_today then raise exception using errcode='22023',message='Category changes cannot be backdated'; end if;
    if p_worker_type=target.worker_type then raise exception using errcode='22023',message='Choose a different category'; end if;
    if exists(select 1 from public.worker_category_history h where h.worker_id=target.id and h.effective_from>v_today) then
      raise exception using errcode='55000',message='Resolve the scheduled category change before adding another';
    end if;
    select h.worker_type into v_old_type from public.worker_category_history h
      where h.worker_id=target.id and h.effective_from<=p_effective_from
        and (h.effective_to is null or h.effective_to>p_effective_from)
      order by h.effective_from desc limit 1 for update;
    if not found then
      select h.worker_type into v_old_type from public.worker_category_history h
        where h.worker_id=target.id and h.effective_to is null order by h.effective_from desc limit 1 for update;
    end if;
    v_old_type:=coalesce(v_old_type,target.worker_type);
    if exists(select 1 from public.worker_category_history h where h.worker_id=target.id and h.effective_from=p_effective_from) then
      raise exception using errcode='55000',message='A category change is already scheduled for that date';
    end if;
    if not exists(select 1 from public.worker_category_history h where h.worker_id=target.id and h.effective_to is null) then
      v_local_date:=coalesce((target.approved_at at time zone (
        select coalesce((private.active_attendance_site(statement_timestamp())).timezone,'UTC')
      ))::date,p_effective_from-1);
      if v_local_date>=p_effective_from then v_local_date:=p_effective_from-1; end if;
      insert into public.worker_category_history(worker_id,worker_type,effective_from,effective_to,changed_by,change_reason)
        values(target.id,v_old_type,v_local_date,p_effective_from,actor_id,'Category history established before a new change');
    else
      update public.worker_category_history set effective_to=p_effective_from,change_reason=btrim(p_reason)
        where worker_id=target.id and effective_to is null and effective_from<p_effective_from;
      if not found then raise exception using errcode='55000',message='Effective date must follow the current category start date'; end if;
    end if;
    insert into public.worker_category_history(worker_id,worker_type,effective_from,changed_by,change_reason)
      values(target.id,p_worker_type,p_effective_from,actor_id,btrim(p_reason));
    if p_effective_from<=v_today then update public.workers set worker_type=p_worker_type where id=target.id; end if;
  end if;

  insert into public.audit_events(actor_user_id,event_type,entity_type,entity_id,metadata)
  values(actor_id,'worker_'||p_action,'worker',target.id,jsonb_strip_nulls(jsonb_build_object(
    'previous_status',target.status,
    'new_status',(select w.status from public.workers w where w.id=target.id),
    'previous_worker_type',target.worker_type,
    'new_worker_type',case when p_action='change_category' then p_worker_type else target.worker_type end,
    'effective_from',p_effective_from,'reason',btrim(p_reason)
  )));
  return target.id;
end;
$function$;
revoke all on function public.admin_manage_worker(uuid,text,text,date,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_manage_worker(uuid,text,text,date,text) to authenticated;

commit;
