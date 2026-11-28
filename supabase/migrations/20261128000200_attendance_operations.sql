-- Durable storage for attendance corrections, notifications and payroll.
begin;

create table public.attendance_photo_metadata (
  object_key text primary key,
  worker_id uuid not null references public.workers(id) on delete restrict,
  owner_auth_user_id uuid not null references auth.users(id) on delete restrict,
  attendance_day_id uuid references public.attendance_days(id) on delete restrict,
  sha256 bytea not null unique check (octet_length(sha256) = 32),
  content_type text not null check (content_type in ('image/jpeg', 'image/webp', 'image/png')),
  byte_size integer not null check (byte_size between 1 and 10485760),
  captured_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (object_key, worker_id, sha256),
  check (split_part(object_key, '/', 1) = owner_auth_user_id::text),
  check (object_key !~ '(^/|\.\.|\\|%)')
);
create index attendance_photo_metadata_worker_idx on public.attendance_photo_metadata(worker_id, created_at desc);
alter table public.attendance_events
  add constraint attendance_events_photo_metadata_fkey
  foreign key (photo_object_key, worker_id, photo_sha256)
  references public.attendance_photo_metadata(object_key, worker_id, sha256)
  on delete restrict;

create table public.correction_requests (
  id uuid primary key default gen_random_uuid(),
  attendance_day_id uuid not null references public.attendance_days(id) on delete restrict,
  worker_id uuid not null references public.workers(id) on delete restrict,
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  token_expires_at timestamptz not null,
  claimed_clock_out_at timestamptz,
  worker_explanation text,
  status text not null default 'requested' check (status in ('requested','submitted','approved','rejected','expired','cancelled')),
  submitted_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (token_expires_at > created_at),
  check (worker_explanation is null or length(btrim(worker_explanation)) between 1 and 2000),
  check (status not in ('submitted','approved','rejected') or
    (claimed_clock_out_at is not null and submitted_at is not null and worker_explanation is not null)),
  check ((status in ('approved','rejected')) = (reviewed_by is not null and reviewed_at is not null)),
  check (status <> 'rejected' or nullif(btrim(rejection_reason), '') is not null)
);
create index correction_requests_worker_day_idx on public.correction_requests(worker_id, attendance_day_id, created_at desc);
create unique index correction_requests_one_active_per_day on public.correction_requests(attendance_day_id)
  where status in ('requested','submitted');
create view public.correction_requests_public with (security_invoker = true) as
  select id, attendance_day_id, worker_id, token_expires_at, claimed_clock_out_at,
    worker_explanation, status, submitted_at, reviewed_by, reviewed_at,
    rejection_reason, created_at, updated_at
  from public.correction_requests;

create table public.email_batches (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete restrict,
  purpose text not null check (purpose in ('worker_registration_decision','forgotten_attendance','attendance_decision','correction_decision')),
  recipient_count integer not null default 0 check (recipient_count >= 0),
  created_at timestamptz not null default now()
);
create table public.email_recipients (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.email_batches(id) on delete restrict,
  worker_id uuid references public.workers(id) on delete restrict,
  recipient_email text not null check (length(recipient_email) between 3 and 254),
  attendance_day_id uuid references public.attendance_days(id) on delete restrict,
  correction_request_id uuid references public.correction_requests(id) on delete restrict,
  dedupe_key text not null unique,
  state text not null default 'queued' check (state in ('queued','sent','failed','cancelled')),
  provider_message_id text,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_attempt_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  check ((state = 'sent') = (sent_at is not null))
);
create index email_recipients_batch_idx on public.email_recipients(batch_id, created_at);
create index email_recipients_retry_idx on public.email_recipients(state, created_at) where state in ('queued','failed');

create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null unique references public.email_recipients(id) on delete restrict,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  state text not null default 'pending' check (state in ('pending','processing','sent','failed','cancelled')),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  lock_token uuid,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_error_code text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notification_outbox_payload_refs_only check (
    payload - array['template','worker_id','attendance_day_id','correction_request_id'] = '{}'::jsonb
  ),
  check ((state = 'processing') = (locked_at is not null and lock_token is not null)),
  check ((state = 'sent') = (sent_at is not null))
);
create index notification_outbox_dispatch_idx on public.notification_outbox(available_at, created_at)
  where state in ('pending','failed');

create table public.payroll_periods (
  id uuid primary key default gen_random_uuid(),
  site_timezone text not null,
  starts_on date not null,
  ends_on date not null,
  version integer not null default 1 check (version > 0),
  status text not null default 'open' check (status in ('open','locked')),
  locked_by uuid references auth.users(id) on delete set null,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (starts_on, ends_on, version),
  check (ends_on >= starts_on),
  check ((status = 'locked') = (locked_by is not null and locked_at is not null))
);
create table public.payroll_lines (
  id uuid primary key default gen_random_uuid(),
  payroll_period_id uuid not null references public.payroll_periods(id) on delete restrict,
  worker_id uuid not null references public.workers(id) on delete restrict,
  work_date date not null,
  attendance_day_id uuid not null references public.attendance_days(id) on delete restrict,
  worker_name_snapshot text not null,
  worker_type_snapshot text not null check (worker_type_snapshot in ('builder','laborer')),
  payable_seconds bigint not null check (payable_seconds >= 0),
  daily_wage_rupiah bigint not null check (daily_wage_rupiah >= 0),
  earned_rupiah bigint not null check (earned_rupiah >= 0),
  created_at timestamptz not null default now(),
  unique (payroll_period_id, attendance_day_id)
);
create index payroll_lines_period_worker_idx on public.payroll_lines(payroll_period_id, worker_id, work_date);
create table public.payroll_adjustments (
  id uuid primary key default gen_random_uuid(),
  payroll_period_id uuid not null references public.payroll_periods(id) on delete restrict,
  worker_id uuid not null references public.workers(id) on delete restrict,
  correction_request_id uuid not null unique references public.correction_requests(id) on delete restrict,
  amount_rupiah bigint not null,
  reason text not null check (length(btrim(reason)) between 1 and 2000),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index payroll_adjustments_period_worker_idx on public.payroll_adjustments(payroll_period_id, worker_id);

create trigger correction_requests_set_updated_at before update on public.correction_requests
  for each row execute function private.set_updated_at();

alter table public.attendance_photo_metadata enable row level security;
alter table public.correction_requests enable row level security;
alter table public.email_batches enable row level security;
alter table public.email_recipients enable row level security;
alter table public.notification_outbox enable row level security;
alter table public.payroll_periods enable row level security;
alter table public.payroll_lines enable row level security;
alter table public.payroll_adjustments enable row level security;

revoke all on table public.attendance_photo_metadata, public.correction_requests, public.email_batches,
  public.email_recipients, public.notification_outbox, public.payroll_periods, public.payroll_lines,
  public.payroll_adjustments from public, anon, authenticated, service_role;
grant select on table public.attendance_photo_metadata, public.email_batches,
  public.email_recipients, public.notification_outbox, public.payroll_periods, public.payroll_lines,
  public.payroll_adjustments to authenticated;
revoke select on table public.correction_requests from authenticated;
grant select (id, attendance_day_id, worker_id, token_expires_at, claimed_clock_out_at,
  worker_explanation, status, submitted_at, reviewed_by, reviewed_at,
  rejection_reason, created_at, updated_at)
  on table public.correction_requests to authenticated;
grant select on public.correction_requests_public to authenticated;

create policy attendance_photo_metadata_read_self on public.attendance_photo_metadata for select to authenticated using
  (exists (select 1 from public.workers w where w.id = worker_id and w.auth_user_id = (select auth.uid())));
create policy attendance_photo_metadata_read_admin on public.attendance_photo_metadata for select to authenticated using
  (exists (select 1 from public.admin_memberships am where am.user_id = (select auth.uid()) and am.revoked_at is null));
create policy correction_requests_read_self on public.correction_requests for select to authenticated using
  (exists (select 1 from public.workers w where w.id = worker_id and w.auth_user_id = (select auth.uid())));
create policy correction_requests_read_admin on public.correction_requests for select to authenticated using
  (exists (select 1 from public.admin_memberships am where am.user_id = (select auth.uid()) and am.revoked_at is null));
create policy email_batches_read_admin on public.email_batches for select to authenticated using
  (exists (select 1 from public.admin_memberships am where am.user_id = (select auth.uid()) and am.revoked_at is null));
create policy email_recipients_read_admin on public.email_recipients for select to authenticated using
  (exists (select 1 from public.admin_memberships am where am.user_id = (select auth.uid()) and am.revoked_at is null));
create policy notification_outbox_read_admin on public.notification_outbox for select to authenticated using
  (exists (select 1 from public.admin_memberships am where am.user_id = (select auth.uid()) and am.revoked_at is null));
create policy payroll_periods_read_admin on public.payroll_periods for select to authenticated using
  (exists (select 1 from public.admin_memberships am where am.user_id = (select auth.uid()) and am.revoked_at is null));
create policy payroll_lines_read_self_or_admin on public.payroll_lines for select to authenticated using
  (exists (select 1 from public.workers w where w.id = worker_id and w.auth_user_id = (select auth.uid())) or
   exists (select 1 from public.admin_memberships am where am.user_id = (select auth.uid()) and am.revoked_at is null));
create policy payroll_adjustments_read_self_or_admin on public.payroll_adjustments for select to authenticated using
  (exists (select 1 from public.workers w where w.id = worker_id and w.auth_user_id = (select auth.uid())) or
   exists (select 1 from public.admin_memberships am where am.user_id = (select auth.uid()) and am.revoked_at is null));

-- The bucket is private. Admins receive evidence only through application
-- endpoints that verify membership and create short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attendance-evidence', 'attendance-evidence', false, 10485760, array['image/jpeg','image/webp','image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
create policy attendance_evidence_insert_own on storage.objects for insert to authenticated with check
  (bucket_id = 'attendance-evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy attendance_evidence_read_own on storage.objects for select to authenticated using
  (bucket_id = 'attendance-evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
