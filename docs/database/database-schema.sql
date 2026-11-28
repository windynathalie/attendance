-- PROPOSED CONCEPTUAL DDL ONLY — NOT A MIGRATION; NOT REVIEWED/RUN.
-- The first executable core migration is at
-- supabase/migrations/20261128000100_core_schema.sql. This abridged file is
-- retained as a conceptual reference and is not authoritative for migration state.

-- auth.users is owned by Supabase Auth and is not created here.
create table public.admin_memberships (
  user_id uuid primary key references auth.users(id) on delete restrict,
  role text not null check (role in ('admin')),
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  check (revoked_at is null or revoked_at >= granted_at)
);

create table public.workers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete restrict,
  full_name text not null,
  normalized_email text not null unique,
  status text not null check (status in ('pending','active','rejected','deactivated','deleted')),
  worker_type text check (worker_type in ('builder','laborer')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  rejection_reason text,
  deactivated_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'pending' and worker_type is null) or status <> 'pending'),
  check ((status <> 'active') or (worker_type is not null and approved_by is not null and approved_at is not null))
);

create table public.attendance_days (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers(id) on delete restrict,
  work_date date not null,
  status text not null check (status in ('in_progress','pending_review','forgotten','approved','rejected')),
  clock_in_at timestamptz not null,
  clock_out_at timestamptz,
  site_version_id uuid not null,
  schedule_version_id uuid not null,
  wage_rate_version_id uuid not null,
  actual_elapsed_seconds bigint,
  counted_payable_seconds bigint,
  below_minimum boolean,
  earned_rupiah bigint check (earned_rupiah is null or earned_rupiah >= 0),
  idempotency_key text not null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (worker_id, work_date),
  unique (worker_id, idempotency_key),
  check (clock_out_at is null or clock_out_at > clock_in_at)
);

-- State transition contract: clock_in creates status=in_progress; an eligible
-- clock_out completes the daily record and sets status=pending_review. The
-- aggregate remains payroll-ineligible until admin approval. A submitted
-- forgotten-clock-out correction also enters pending_review after submission.

-- Configuration versions, event evidence, correction requests, email batches,
-- outbox, payroll snapshots/adjustments, and audit tables are intentionally
-- omitted; see data-dictionary.md. Version FKs and approval transitions must
-- be completed before this design can become executable SQL.
