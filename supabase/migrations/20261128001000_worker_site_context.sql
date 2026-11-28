begin;

create or replace function public.worker_get_site_context()
returns table (site_name text, timezone text)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not exists (
    select 1 from public.workers w
    where w.auth_user_id = auth.uid() and w.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'Active worker access required';
  end if;

  return query
    select s.site_name, s.timezone
    from public.site_config_versions s
    where s.effective_from <= (now() at time zone s.timezone)::date
      and (s.effective_to is null or s.effective_to > (now() at time zone s.timezone)::date)
    order by s.effective_from desc
    limit 1;
end;
$function$;

revoke all on function public.worker_get_site_context() from public, anon, authenticated, service_role;
grant execute on function public.worker_get_site_context() to authenticated;

commit;
