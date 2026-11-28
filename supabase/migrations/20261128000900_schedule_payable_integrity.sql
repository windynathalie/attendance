begin;

create or replace function private.validate_schedule_payable_minutes()
returns trigger language plpgsql set search_path = '' as $function$
declare
  v_schedule_id uuid;
  v_schedule public.schedule_versions%rowtype;
  v_unpaid_minutes numeric;
begin
  if tg_table_name = 'schedule_versions' then
    v_schedule_id := new.id;
  elsif tg_op = 'DELETE' then
    v_schedule_id := old.schedule_version_id;
  else
    v_schedule_id := new.schedule_version_id;
  end if;
  select * into v_schedule from public.schedule_versions where id=v_schedule_id;
  if found then
    select coalesce(sum(extract(epoch from (ends_at_local-starts_at_local))/60),0) into v_unpaid_minutes
      from public.schedule_breaks where schedule_version_id=v_schedule_id and not is_paid;
    if v_schedule.scheduled_payable_minutes <> extract(epoch from (v_schedule.ends_at_local-v_schedule.starts_at_local))/60 - v_unpaid_minutes then
      raise exception using errcode='23514',message='Scheduled payable minutes must equal work duration minus unpaid breaks';
    end if;
  end if;
  if tg_table_name='schedule_breaks' and tg_op='UPDATE' then
    if old.schedule_version_id is distinct from new.schedule_version_id then
      select * into v_schedule from public.schedule_versions where id=old.schedule_version_id;
      if found then
        select coalesce(sum(extract(epoch from (ends_at_local-starts_at_local))/60),0) into v_unpaid_minutes
          from public.schedule_breaks where schedule_version_id=old.schedule_version_id and not is_paid;
        if v_schedule.scheduled_payable_minutes <> extract(epoch from (v_schedule.ends_at_local-v_schedule.starts_at_local))/60 - v_unpaid_minutes then
          raise exception using errcode='23514',message='Scheduled payable minutes must equal work duration minus unpaid breaks';
        end if;
      end if;
    end if;
  end if;
  return null;
end;
$function$;
revoke all on function private.validate_schedule_payable_minutes() from public,anon,authenticated,service_role;

create constraint trigger schedule_versions_payable_integrity
  after insert or update on public.schedule_versions deferrable initially deferred
  for each row execute function private.validate_schedule_payable_minutes();
create constraint trigger schedule_breaks_payable_integrity
  after insert or update or delete on public.schedule_breaks deferrable initially deferred
  for each row execute function private.validate_schedule_payable_minutes();

commit;
