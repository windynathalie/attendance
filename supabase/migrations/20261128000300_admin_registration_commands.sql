-- Admin registration decisions are one transaction, including audit and email intent.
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
  batch_id uuid;
  recipient_id uuid;
begin
  if actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;

  perform 1 from public.admin_memberships am
  where am.user_id = actor_id and am.revoked_at is null
  for share;
  if not found then
    raise exception using errcode = '42501', message = 'Administrator access required';
  end if;

  if p_decision = 'approve' then
    if p_worker_type is null or p_worker_type not in ('builder', 'laborer') then
      raise exception using errcode = '22023', message = 'Approval requires a valid worker category';
    end if;
    next_status := 'active';
    next_reason := null;
  elsif p_decision = 'reject' then
    if p_worker_type is not null then
      raise exception using errcode = '22023', message = 'Rejection cannot assign a worker category';
    end if;
    next_reason := nullif(btrim(p_rejection_reason), '');
    if next_reason is null or length(next_reason) > 2000 then
      raise exception using errcode = '22023', message = 'Rejection requires a reason';
    end if;
    next_status := 'rejected';
  else
    raise exception using errcode = '22023', message = 'Decision must be approve or reject';
  end if;

  select * into target from public.workers w
  where w.id = p_worker_id
  for update;
  if not found then
    raise exception using errcode = '22023', message = 'Worker registration not found';
  end if;
  if target.status <> 'pending' then
    raise exception using errcode = '55000', message = 'Worker registration is no longer pending';
  end if;

  update public.workers
  set status = next_status,
      worker_type = case when next_status = 'active' then p_worker_type else null end,
      approved_by = case when next_status = 'active' then actor_id else null end,
      approved_at = case when next_status = 'active' then now() else null end,
      rejection_reason = case when next_status = 'rejected' then next_reason else null end
  where id = target.id;

  insert into public.audit_events (actor_user_id, event_type, entity_type, entity_id, metadata)
  values (actor_id,
    case when next_status = 'active' then 'worker_registration_approved' else 'worker_registration_rejected' end,
    'worker', target.id,
    jsonb_strip_nulls(jsonb_build_object('decision', p_decision, 'worker_type', p_worker_type, 'reason', next_reason)));

  insert into public.email_batches (created_by, purpose, recipient_count)
  values (actor_id, 'worker_registration_decision', 1)
  returning id into batch_id;

  insert into public.email_recipients (batch_id, worker_id, recipient_email, dedupe_key)
  values (batch_id, target.id, target.normalized_email,
    'worker-registration-decision:' || target.id::text || ':' || next_status)
  returning id into recipient_id;

  insert into public.notification_outbox (recipient_id, payload)
  values (recipient_id, jsonb_build_object('template', 'worker_registration_decision', 'worker_id', target.id::text));

  return target.id;
end;
$function$;

revoke all on function public.admin_decide_worker(uuid, text, text, text) from public, anon, service_role;
grant execute on function public.admin_decide_worker(uuid, text, text, text) to authenticated;

commit;
