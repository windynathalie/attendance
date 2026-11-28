# Workforce Attendance Data Architecture

**Status:** Proposed MVP architecture for review  
**Inputs:** `final-req.md`, `UX-user-flows.md`  
**Scope:** One construction site, worker attendance, admin review, corrections, and weekly payroll

## Recommendation

Use Supabase Auth plus Supabase PostgreSQL as the system of record, with a small server-side application layer for privileged commands and a private Supabase Storage bucket for attendance photos. Keep the browser as a client of authenticated APIs: it may capture camera/GPS data, but the server supplies timestamps, resolves the worker from the Auth session, validates transitions and geofences, calculates pay, and writes audit events. Use Postgres transactions/RPCs for state changes that must be atomic; use a scheduled server job for forgotten-clock-out detection and an outbox/worker for email delivery.

The workspace contains a static UI prototype and product documents, but no production application, migrations, package manifest, or backend. Therefore Postgres/Supabase follows the requirements, while the production web framework, hosting/runtime, job runner, and email provider remain implementation choices. Avoid committing to an additional queue/database until expected volume and deployment constraints are known; the MVP notification outbox can be claimed transactionally by a worker using `FOR UPDATE SKIP LOCKED`.

## Domain model

```mermaid
erDiagram
    AUTH_USERS ||--o| WORKERS : "identity link"
    AUTH_USERS ||--o{ ADMIN_MEMBERSHIPS : "admin role"
    WORKERS ||--o{ WORKER_TYPE_HISTORY : "effective category"
    WORKERS ||--o{ ATTENDANCE_DAYS : "one per local date"
    SITE_CONFIG_VERSIONS ||--o{ ATTENDANCE_DAYS : "site snapshot"
    SCHEDULE_VERSIONS ||--o{ ATTENDANCE_DAYS : "calculation snapshot"
    WORKERS ||--o{ WAGE_RATE_VERSIONS : "optional override"
    ATTENDANCE_DAYS ||--o{ ATTENDANCE_EVENTS : "clock-in/out evidence"
    ATTENDANCE_DAYS ||--o{ CORRECTION_REQUESTS : "correction history"
    CORRECTION_EMAIL_BATCHES ||--o{ CORRECTION_EMAIL_DELIVERIES : "recipients"
    ATTENDANCE_DAYS ||--o{ CORRECTION_EMAIL_DELIVERIES : "eligible day"
    PAYROLL_PERIODS ||--o{ PAYROLL_LINES : "locked snapshot"
    WORKERS ||--o{ PAYROLL_LINES : "worker totals"
    ATTENDANCE_DAYS ||--o{ PAYROLL_ADJUSTMENTS : "post-lock changes"
    AUTH_USERS ||--o{ AUDIT_EVENTS : "actor"
    AUTH_USERS ||--o{ NOTIFICATION_OUTBOX : "recipient"
```

### Tables and ownership

| Table | Purpose and important fields |
|---|---|
| `workers` | One row per registered worker; `auth_user_id` unique FK to `auth.users`, normalized/display name, normalized email, registration status (`pending`, `active`, `rejected`), `worker_type` nullable until approval, rejection reason, approved-by/time, deactivated/deleted timestamps, created/updated timestamps. Keep worker type null until approved. Prefer status fields over soft deletion alone. |
| `admin_memberships` | Explicit admin authorization keyed by Auth user, role/status, grant/revoke metadata. Do not infer admin access from email/domain or user-editable Auth metadata. |
| `worker_type_history` | Effective-dated Builder/Laborer assignments with actor and reason; current category can be cached on `workers` for simple authorization/display, but historical payroll uses the effective assignment. Approval inserts initial assignment in the same transaction. |
| `site_config_versions` | Effective-dated site latitude/longitude, allowed radius, maximum GPS accuracy, timezone, and actor. Seed with Asia/Jakarta and the proposed 100m/30m defaults; setting changes create a new version rather than rewrite history. |
| `schedule_versions`, `schedule_breaks` | Effective-dated local start/end, minimum hours, payable duration and named break rows (paid/unpaid). Validate end > start; MVP rejects overnight schedules. Preserve each applied version/snapshot on attendance. |
| `wage_rate_versions` | Effective-dated category daily rates in integer Rupiah; optional `worker_id` for override. Enforce nonnegative amounts and non-overlapping effective ranges for the same scope/type. |
| `attendance_days` | One workday aggregate per worker/local `work_date` with unique `(worker_id, work_date)`, status (`in_progress`, `pending_review`, `forgotten`, `approved`, `rejected`), authoritative clock instants, server-computed local work date, snapshots of site/schedule/category/rate and calculation outputs, decision actor/time/reason, idempotency key, version. Persist actual elapsed seconds, counted payable seconds, below-minimum flag, and earned whole Rupiah on approval/correction; do not derive locked historical results from current settings. |
| `attendance_events` | Append-only evidence for clock-in/out attempts and decisions: kind, server timestamp, coordinates, accuracy, measured site distance, private storage object key, SHA-256 photo hash, validation result/reasons, request idempotency key. Rejected attempts may be recorded here for investigation without creating a misleading approved day. Never store image bytes in Postgres. |
| `correction_requests` | One row per correction attempt: attendance day, token hash (unique), expiry, submitted clock-out, required explanation, lifecycle state, submission/review actors/times/reasons. Raw token exists only in the email URL/request and is never logged. Keep prior attempts/decisions rather than overwriting. |
| `correction_email_batches`, `correction_email_deliveries` | Explicit admin-triggered sends, batch actor/time, per eligible attendance recipient, correction request reference, delivery state/attempt count/provider message ID/error. Unique active request logic prevents repeated clicks from creating duplicates. |
| `payroll_periods`, `payroll_lines` | Monday–Sunday period dates in site timezone, lock state/actor/time, totals and frozen per-worker/category attendance and wage snapshots at lock. Exports read the locked lines for locked periods. |
| `payroll_adjustments` | Append-only signed Rupiah/hour adjustment to a locked period with required reason, source attendance/correction reference, actor/time; never silently mutate locked lines. |
| `audit_events` | Append-only actor, event name, timestamp, request/correlation ID, target kind/id, and minimal before/after metadata. Target IDs are intentionally references rather than FKs because events cover multiple domains and must survive target retention; do not put passwords, raw correction tokens, or photo contents here. |
| `notification_outbox` | Durable email/notification intent created in the same transaction as the business decision; recipient, template/event, safe payload, status, attempts, next-attempt time, provider ID, delivery outcome. This is delivery tracking, not proof that a message reached an inbox. |

The Auth user record is owned by Supabase Auth; do not duplicate password hashes or credentials. Use UUID primary keys for application rows to align with Auth IDs, explicit foreign keys, `TIMESTAMPTZ` for instants, `DATE` for local work dates, and `BIGINT` for Rupiah. Store timestamps in UTC and render them in the versioned site timezone.

## Integrity, transitions, and calculations

- Registration creates `workers(status='pending', worker_type=NULL)` linked to the confirmed Auth identity; approval is one transaction that checks the admin role, requires a valid category, assigns the effective category, activates the worker, writes audit and enqueues notification.
- All attendance commands resolve `worker_id` from `auth.uid()` on the server. Require confirmed Auth email and active worker. The client never chooses the worker ID or authoritative timestamp.
- Enforce `UNIQUE(worker_id, work_date)` and idempotency uniqueness in the database. A clock-in/out transaction locks the worker/day row (or serializes creation), validates its current state and inserts evidence plus the state update atomically. Replays return the original outcome.
- Store photo objects privately under unguessable keys. A hash unique constraint over accepted/relevant photo evidence enforces exact-reuse detection; signed URLs are short lived and issued only after authorization.
- Geofence distance and accuracy checks use the site version effective on the work date. Retain reported GPS values and server validation result for review; document that this does not prevent spoofing.
- Counted payable time is the schedule overlap less overlap with unpaid breaks. Use integer seconds/minutes as the computation basis. Calculate rounded whole Rupiah once on the server using the documented nearest-Rupiah rule; retain the input rate, payable duration, formula/version and output snapshot.
- Forgotten detection selects eligible `in_progress` rows after schedule end plus grace, locks/rechecks the row and transitions only if clock-out is still absent. Clock-out and scheduler must contend on the same row/transaction.
- Correction submission hashes and atomically consumes a valid unexpired single-use token, validates local date/future/after-clock-in, saves the self-reported value and moves the day to review. Approval recalculates using the saved schedule/rate/site context. If locked, create an adjustment rather than changing frozen payroll.
- At payroll lock, use a transaction to freeze the Monday–Sunday snapshot and mark the period locked. While open, approved attendance can flow into live totals; after lock, changes use adjustments only.

## Indexes and access controls

Create indexes for `workers(auth_user_id)` unique, `workers(status, created_at)`, attendance unique `(worker_id, work_date)`, attendance queue `(status, work_date)`, event/day/time, unique photo hash, correction token hash and `(status, expires_at)`, email batch delivery status, effective-date lookups by configuration scope, payroll period/date and adjustment period, and outbox `(status, next_attempt_at)`. Add indexes for all frequently joined foreign keys; validate actual dashboard queries before adding broad secondary indexes.

Enable RLS on every exposed application table. Workers can read only their own safe profile, attendance history, events/decisions permitted by UX, and correction statuses. Worker writes go through narrowly scoped server commands/RPCs; never grant clients direct authority over status, category, server timestamps, approval fields, payroll snapshots, audit records, token hashes, or storage object ownership. Admin routes verify `admin_memberships` server-side; admin policies use a non-recursive security-definer helper or backend role checks. Keep the Supabase service role server-only, parameterize SQL, rate-limit public actions, and use least-privilege database roles. Private photos require short-lived signed reads.

## Retention and unresolved policy

Retention periods for photos, rejected registration PII, attendance evidence, audit history, and outbox delivery details are not specified. Set retention periods and deletion/anonymization rules before production; keep payroll/audit records needed for legal/accounting obligations while deleting photo objects when their approved retention expires. Define a process for Auth account deletion without cascading away payroll/audit evidence. Also confirm the exact business defaults, rejection-reason requirements, worker correction resend policy, and whether manual edits outside correction are allowed. Until decided, implement explicit versioned defaults and do not invent those policies in UI or background behavior.

## Technical boundaries

```text
Browser (responsive worker/admin UI)
  ├─ Supabase Auth session (public/anon key only)
  ├─ Camera + GPS capture; private upload intent
  └─ Server API / Supabase Edge Functions (authorization, validation, commands)
       ├─ PostgreSQL transactions/RPCs + RLS (system of record)
       ├─ Private Storage (photo objects)
       ├─ Scheduled job (forgotten attendance)
       └─ Outbox dispatcher → email provider; delivery webhook → outbox status
```

Keep business rules in server commands/database constraints, not UI components. Use Postgres as the initial queue store only at MVP volume; move dispatch to a managed queue if measured load/operational needs justify it. The static UI preview remains a prototype and is not itself the production frontend choice.
