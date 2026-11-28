-- Core schema for Workforce Attendance.
-- Mutating application commands are intentionally absent from this migration.
-- Apply locally and validate before linking or deploying to any remote project.

begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;

-- Needed for exclusion constraints that combine a worker/category key with a date range.
create extension if not exists btree_gist with schema extensions;

-- Revoke broad default access for future objects created by the migration role.
alter default privileges in schema public
  revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema public
  revoke execute on functions from public, anon, authenticated, service_role;
alter default privileges in schema private
  revoke execute on functions from public, anon, authenticated, service_role;

create table public.admin_memberships (
  user_id uuid primary key references auth.users(id) on delete restrict,
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (revoked_at is null or revoked_at >= granted_at)
);

create table public.workers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete restrict,
  full_name text not null check (length(full_name) between 1 and 120),
  normalized_email text not null unique check (length(normalized_email) <= 254),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'rejected', 'deactivated', 'deleted')),
  worker_type text check (worker_type in ('builder', 'laborer')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  rejection_reason text,
  deactivated_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workers_pending_no_category
    check (status <> 'pending' or worker_type is null),
  constraint workers_active_requires_approval
    check (status <> 'active' or
      (worker_type is not null and approved_by is not null and approved_at is not null)),
  constraint workers_name_is_normalized
    check (full_name = btrim(regexp_replace(full_name, E'\\s+', ' ', 'g'))),
  constraint workers_email_is_normalized
    check (normalized_email = lower(btrim(normalized_email)))
);

create table public.worker_category_history (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers(id) on delete restrict,
  worker_type text not null check (worker_type in ('builder', 'laborer')),
  effective_from date not null,
  effective_to date,
  changed_by uuid references auth.users(id) on delete set null,
  change_reason text,
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to > effective_from),
  exclude using gist (
    worker_id with =,
    daterange(effective_from, effective_to, '[)') with &&
  )
);

create table public.site_config_versions (
  id uuid primary key default gen_random_uuid(),
  site_name text not null check (length(btrim(site_name)) > 0),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  allowed_radius_meters integer not null check (allowed_radius_meters > 0),
  max_gps_accuracy_meters integer not null check (max_gps_accuracy_meters > 0),
  timezone text not null,
  effective_from date not null,
  effective_to date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to > effective_from),
  exclude using gist (
    daterange(effective_from, effective_to, '[)') with &&
  )
);

create table public.schedule_versions (
  id uuid primary key default gen_random_uuid(),
  starts_at_local time not null,
  ends_at_local time not null,
  scheduled_payable_minutes integer not null check (scheduled_payable_minutes > 0),
  minimum_hours_minutes integer not null check (minimum_hours_minutes >= 0),
  effective_from date not null,
  effective_to date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at_local > starts_at_local),
  check (effective_to is null or effective_to > effective_from),
  exclude using gist (
    daterange(effective_from, effective_to, '[)') with &&
  )
);

create table public.schedule_breaks (
  id uuid primary key default gen_random_uuid(),
  schedule_version_id uuid not null references public.schedule_versions(id) on delete restrict,
  label text not null check (length(btrim(label)) > 0),
  starts_at_local time not null,
  ends_at_local time not null,
  is_paid boolean not null default false,
  sort_order smallint not null check (sort_order >= 0),
  created_at timestamptz not null default now(),
  unique (schedule_version_id, sort_order),
  check (ends_at_local > starts_at_local)
);

create table public.wage_rate_versions (
  id uuid primary key default gen_random_uuid(),
  worker_type text check (worker_type in ('builder', 'laborer')),
  worker_id uuid references public.workers(id) on delete restrict,
  daily_wage_rupiah bigint not null check (daily_wage_rupiah >= 0),
  effective_from date not null,
  effective_to date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((worker_type is null) <> (worker_id is null)),
  check (effective_to is null or effective_to > effective_from),
  exclude using gist (
    worker_type with =,
    daterange(effective_from, effective_to, '[)') with &&
  ) where (worker_id is null),
  exclude using gist (
    worker_id with =,
    daterange(effective_from, effective_to, '[)') with &&
  ) where (worker_id is not null)
);

create table public.attendance_days (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers(id) on delete restrict,
  work_date date not null,
  status text not null check (status in ('in_progress', 'pending_review', 'forgotten', 'approved', 'rejected')),
  worker_type_snapshot text not null check (worker_type_snapshot in ('builder', 'laborer')),
  site_config_version_id uuid not null references public.site_config_versions(id) on delete restrict,
  schedule_version_id uuid not null references public.schedule_versions(id) on delete restrict,
  wage_rate_version_id uuid not null references public.wage_rate_versions(id) on delete restrict,
  daily_wage_rupiah_snapshot bigint not null check (daily_wage_rupiah_snapshot >= 0),
  scheduled_payable_minutes_snapshot integer not null check (scheduled_payable_minutes_snapshot > 0),
  clock_in_at timestamptz not null,
  clock_out_at timestamptz,
  actual_elapsed_seconds bigint check (actual_elapsed_seconds is null or actual_elapsed_seconds >= 0),
  counted_payable_seconds bigint check (counted_payable_seconds is null or counted_payable_seconds >= 0),
  below_minimum boolean,
  earned_rupiah bigint check (earned_rupiah is null or earned_rupiah >= 0),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (worker_id, work_date),
  check (clock_out_at is null or clock_out_at > clock_in_at),
  check (status <> 'in_progress' or clock_out_at is null),
  check (status <> 'forgotten' or clock_out_at is null),
  check (status not in ('pending_review', 'approved', 'rejected') or clock_out_at is not null),
  check (status <> 'rejected' or nullif(btrim(rejection_reason), '') is not null),
  check ((status in ('approved', 'rejected')) = (reviewed_by is not null and reviewed_at is not null)),
  check ((reviewed_by is null) = (reviewed_at is null))
);

create table public.attendance_events (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers(id) on delete restrict,
  attendance_day_id uuid references public.attendance_days(id) on delete restrict,
  event_kind text not null check (event_kind in ('clock_in', 'clock_out')),
  idempotency_key text not null,
  server_recorded_at timestamptz not null default now(),
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  gps_accuracy_meters double precision check (gps_accuracy_meters is null or gps_accuracy_meters >= 0),
  distance_from_site_meters double precision check (distance_from_site_meters is null or distance_from_site_meters >= 0),
  photo_object_key text,
  photo_sha256 bytea check (photo_sha256 is null or octet_length(photo_sha256) = 32),
  validation_result text not null check (validation_result in ('accepted', 'rejected')),
  rejection_code text,
  created_at timestamptz not null default now(),
  unique (worker_id, idempotency_key),
  unique (photo_sha256),
  check ((validation_result = 'rejected') or (photo_object_key is not null and photo_sha256 is not null)),
  check ((validation_result <> 'rejected') or rejection_code is not null)
);

create unique index attendance_events_one_accepted_kind_per_day
  on public.attendance_events (attendance_day_id, event_kind)
  where attendance_day_id is not null and validation_result = 'accepted';
create index attendance_days_status_date_idx on public.attendance_days (status, work_date);
create index attendance_events_worker_time_idx on public.attendance_events (worker_id, server_recorded_at desc);
create index worker_category_history_worker_start_idx on public.worker_category_history (worker_id, effective_from desc);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  entity_type text not null,
  entity_id uuid not null,
  occurred_at timestamptz not null default now(),
  request_id text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);
create index audit_events_occurred_at_idx on public.audit_events (occurred_at desc);
create index audit_events_entity_idx on public.audit_events (entity_type, entity_id, occurred_at desc);

-- Auth signup may provide only full_name as user-editable profile metadata.
-- Never derive authorization or category from user metadata.
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  normalized_name text;
  normalized_email text;
begin
  normalized_email := lower(btrim(new.email));
  normalized_name := btrim(regexp_replace(
    coalesce(new.raw_user_meta_data ->> 'full_name', ''), E'\\s+', ' ', 'g'
  ));

  if normalized_email is null or normalized_email = '' then
    raise exception using errcode = '23514', message = 'Worker signup requires an email address';
  end if;
  if normalized_name = '' or length(normalized_name) > 120 then
    raise exception using errcode = '23514', message = 'Worker signup requires a valid full_name';
  end if;

  insert into public.workers (auth_user_id, full_name, normalized_email, status, worker_type)
  values (new.id, normalized_name, normalized_email, 'pending', null)
  on conflict (auth_user_id) do nothing;

  return new;
end;
$function$;
revoke all on function private.handle_new_auth_user() from public, anon, authenticated, service_role;

create trigger auth_user_creates_pending_worker
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

create or replace function private.sync_worker_email_from_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.email is distinct from old.email then
    update public.workers
    set normalized_email = lower(btrim(new.email))
    where auth_user_id = new.id;
  end if;
  return new;
end;
$function$;
revoke all on function private.sync_worker_email_from_auth() from public, anon, authenticated, service_role;

create trigger auth_user_email_syncs_worker
  after update of email on auth.users
  for each row execute function private.sync_worker_email_from_auth();

-- Updated-at helper contains no privileged SQL and runs as invoker.
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;
revoke all on function private.set_updated_at() from public, anon, authenticated, service_role;

create trigger workers_set_updated_at before update on public.workers
  for each row execute function private.set_updated_at();
create trigger attendance_days_set_updated_at before update on public.attendance_days
  for each row execute function private.set_updated_at();

-- RLS and table grants are explicit. This core migration exposes only SELECT,
-- and worker/admin writes remain unavailable until scoped command functions land.
alter table public.admin_memberships enable row level security;
alter table public.workers enable row level security;
alter table public.worker_category_history enable row level security;
alter table public.site_config_versions enable row level security;
alter table public.schedule_versions enable row level security;
alter table public.schedule_breaks enable row level security;
alter table public.wage_rate_versions enable row level security;
alter table public.attendance_days enable row level security;
alter table public.attendance_events enable row level security;
alter table public.audit_events enable row level security;

revoke all on table
  public.admin_memberships,
  public.workers,
  public.worker_category_history,
  public.site_config_versions,
  public.schedule_versions,
  public.schedule_breaks,
  public.wage_rate_versions,
  public.attendance_days,
  public.attendance_events,
  public.audit_events
from public, anon, authenticated, service_role;

grant usage on schema public to authenticated;
grant select on table
  public.admin_memberships,
  public.workers,
  public.worker_category_history,
  public.site_config_versions,
  public.schedule_versions,
  public.schedule_breaks,
  public.wage_rate_versions,
  public.attendance_days,
  public.attendance_events,
  public.audit_events
to authenticated;

create policy admin_memberships_read_self on public.admin_memberships
  for select to authenticated
  using (user_id = (select auth.uid()) and revoked_at is null);

create policy workers_read_self on public.workers
  for select to authenticated
  using (auth_user_id = (select auth.uid()));
create policy workers_read_by_admin on public.workers
  for select to authenticated
  using (exists (
    select 1 from public.admin_memberships am
    where am.user_id = (select auth.uid()) and am.revoked_at is null
  ));

create policy worker_category_history_read_self on public.worker_category_history
  for select to authenticated
  using (exists (
    select 1 from public.workers w
    where w.id = worker_category_history.worker_id and w.auth_user_id = (select auth.uid())
  ));
create policy worker_category_history_read_by_admin on public.worker_category_history
  for select to authenticated
  using (exists (
    select 1 from public.admin_memberships am
    where am.user_id = (select auth.uid()) and am.revoked_at is null
  ));

create policy site_config_read_by_admin on public.site_config_versions
  for select to authenticated
  using (exists (
    select 1 from public.admin_memberships am
    where am.user_id = (select auth.uid()) and am.revoked_at is null
  ));
create policy schedule_versions_read_by_admin on public.schedule_versions
  for select to authenticated
  using (exists (
    select 1 from public.admin_memberships am
    where am.user_id = (select auth.uid()) and am.revoked_at is null
  ));
create policy schedule_breaks_read_by_admin on public.schedule_breaks
  for select to authenticated
  using (exists (
    select 1 from public.admin_memberships am
    where am.user_id = (select auth.uid()) and am.revoked_at is null
  ));
create policy wage_rate_versions_read_by_admin on public.wage_rate_versions
  for select to authenticated
  using (exists (
    select 1 from public.admin_memberships am
    where am.user_id = (select auth.uid()) and am.revoked_at is null
  ));

create policy attendance_days_read_self on public.attendance_days
  for select to authenticated
  using (exists (
    select 1 from public.workers w
    where w.id = attendance_days.worker_id and w.auth_user_id = (select auth.uid())
  ));
create policy attendance_days_read_by_admin on public.attendance_days
  for select to authenticated
  using (exists (
    select 1 from public.admin_memberships am
    where am.user_id = (select auth.uid()) and am.revoked_at is null
  ));

create policy attendance_events_read_self on public.attendance_events
  for select to authenticated
  using (exists (
    select 1 from public.workers w
    where w.id = attendance_events.worker_id and w.auth_user_id = (select auth.uid())
  ));
create policy attendance_events_read_by_admin on public.attendance_events
  for select to authenticated
  using (exists (
    select 1 from public.admin_memberships am
    where am.user_id = (select auth.uid()) and am.revoked_at is null
  ));

create policy audit_events_read_by_admin on public.audit_events
  for select to authenticated
  using (exists (
    select 1 from public.admin_memberships am
    where am.user_id = (select auth.uid()) and am.revoked_at is null
  ));

commit;
