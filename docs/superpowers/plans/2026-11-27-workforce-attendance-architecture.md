# Workforce Attendance Website Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the one-site attendance MVP with secure worker registration, reviewed clock events and corrections, configurable schedule and wages, and auditable weekly payroll.

**Architecture:** Use a TypeScript Next.js App Router web application with Supabase Auth, PostgreSQL, private Supabase Storage, and server-only Route Handlers for sensitive mutations. Postgres owns constraints, RLS, and transactional state changes; a scheduled server-side job processes forgotten clock-outs and an email outbox. Keep schedule and wage versions effective-dated and copy the applicable values onto attendance/payroll calculations so later configuration changes cannot rewrite history.

**Tech Stack:** TypeScript, Next.js App Router, Supabase Auth, PostgreSQL with RLS, Supabase Storage private bucket, scheduled server-side job, transactional email provider via an outbox adapter. Framework choice is a recommendation because the requirements specify Supabase but no web framework.

**Spec:** `final-req.md` and `UX-user-flows.md`

## Global Constraints

- MVP covers one construction site; multiple sites, overnight shifts, split shifts, multiple daily sessions, face recognition, liveness detection, GPS anti-spoofing, and bank transfers are excluded.
- Default timezone is `Asia/Jakarta`; weekly periods run Monday through Sunday in the configured site timezone.
- Registration fields are full name, email, and password; category is assigned by an admin during approval.
- Attendance identity and timestamps are server-derived; workers must be active and approved; each clock action requires live camera capture and GPS coordinates with accuracy.
- A valid attendance record is pending review until an admin approves it; only approved attendance is payroll eligible.
- Attendance is unique per worker per local work date, with no split shifts; retries use idempotency keys.
- Counted hours are schedule overlap minus overlapping unpaid breaks; below-minimum hours remain proportionally payable.
- Wage values are integer Rupiah; use one documented whole-Rupiah rounding rule.
- Store correction token hashes only; proposed expiry is 48 hours. Never log raw tokens.
- Site, schedule, wage, grace period, and token expiry defaults remain configurable; proposed values require admin confirmation before operational use.
- Enforce authorization server-side and with RLS; service-role credentials remain server-only; attendance images use a private bucket and short-lived signed URLs.
- Audit approval, rejection, correction, wage/schedule/site changes, worker status changes, and payroll locks/adjustments.
- Apply a confirmed retention policy to photos and personal data before production launch.

## Review Focus

- Simultaneous clock submissions or retries for one worker/day must create at most one attendance record and return a stable result; cover with a concurrent/idempotency integration test in Task 4.
- A worker with pending, rejected, inactive, or deleted status must be unable to write attendance or read another worker’s records, including direct API requests; cover with authorization/RLS tests in Tasks 2 and 4.
- A forgotten-clock-out job racing a valid clock-out must not overwrite the completed state; cover with a transaction-level race test in Task 7.
- Site timezone boundaries, daylight-saving transitions if the timezone is later changed, and break overlap boundaries must produce correct work dates and counted hours; cover with calculation tests in Tasks 3 and 5.
- Token reuse, expiry, malformed correction times, and email retry must not submit duplicate corrections or expose tokens; cover with security and outbox tests in Tasks 6 and 7.

---

## Architecture Decisions

- **Web/runtime:** Next.js App Router, TypeScript, server-rendered pages where useful, and Route Handlers for state-changing operations. UI components never write directly to privileged tables.
- **Trust boundary:** Authenticate with Supabase Auth; resolve worker/admin identity on the server from the session. Server handlers call narrowly scoped Postgres functions or transaction-backed services. Use the service role only in server-only code; RLS remains enabled for user-scoped reads and defense in depth.
- **Database:** PostgreSQL is the system of record. Model worker profiles, effective-dated worker categories, site configuration versions, schedule versions and breaks, wage versions, attendance records, correction requests, email batches/recipients/outbox, payroll periods/adjustments, and audit events as relational entities. Avoid storing lists in columns or a generalized EAV schema.
- **Attendance state:** Keep one daily attendance aggregate with original clock values, review status, validation facts, and a snapshot/reference to applicable schedule and wage inputs. Preserve submitted correction values and decisions as separate immutable history; payroll lock changes go through explicit adjustment rows.
- **Media:** Store photo objects in a private bucket, persist opaque object keys and SHA-256 hashes in Postgres, and issue short-lived signed URLs only after authorization.
- **Background work:** Use a scheduled server-side endpoint/job with a protected invocation secret. In one database transaction, select eligible in-progress rows with row locks, recheck state and threshold, and transition to forgotten. Enqueue email work in a Postgres outbox; a worker delivers and records provider IDs/status with retry-safe idempotency.
- **Architecture trade-off:** Keep MVP deployment to one web app, one Supabase project, and one scheduled worker path. Do not introduce a separate microservice or event broker until measured operational needs justify it.

## Suggested File Structure

This is a greenfield proposal; reconcile names with the repository only after implementation is authorized. Do not infer existing conventions from unreviewed files.

- `src/app/(worker)/` — worker registration, account, attendance, history, and correction-link pages.
- `src/app/(admin)/` — admin overview, review queues, settings, payroll, and audit pages.
- `src/app/api/` — authenticated mutation/read endpoints; no client-supplied worker identity is trusted.
- `src/lib/supabase/server.ts` — request-scoped session client.
- `src/lib/supabase/admin.ts` — server-only service-role client, never imported by browser bundles.
- `src/lib/auth/authorization.ts` — role and worker-state guards.
- `src/lib/attendance/` — state transitions, geofence validation, idempotency, work-date and hours calculations.
- `src/lib/corrections/` — token issue/consume and correction validation.
- `src/lib/payroll/` — weekly period calculation, rounding, lock, and adjustment logic.
- `src/lib/email/` — outbox enqueue/delivery adapters.
- `supabase/migrations/` — schema, constraints, RLS policies, functions, and seed defaults.
- `supabase/functions/` — scheduled forgotten-record/outbox processing if hosted as Supabase Edge Functions; otherwise an equivalently protected server job.
- `tests/` — unit tests for deterministic rules and integration tests against local Supabase/Postgres for RLS, concurrency, and transactions.

## Database Model and Integrity

Conceptual ERD (details and SQL DDL belong in the schema task and should use a relational-design/anti-pattern review before implementation):

```mermaid
erDiagram
  AUTH_USER ||--o| WORKER : links
  WORKER ||--o{ WORKER_CATEGORY_HISTORY : has
  ADMIN_USER ||--o{ AUDIT_EVENT : performs
  SITE_VERSION ||--o{ ATTENDANCE : validates
  SCHEDULE_VERSION ||--o{ SCHEDULE_BREAK : defines
  SCHEDULE_VERSION ||--o{ ATTENDANCE : snapshots
  WAGE_VERSION ||--o{ ATTENDANCE : snapshots
  WORKER ||--o{ ATTENDANCE : records
  ATTENDANCE ||--o{ CORRECTION_REQUEST : corrected_by
  EMAIL_BATCH ||--o{ EMAIL_RECIPIENT : contains
  CORRECTION_REQUEST ||--o{ EMAIL_RECIPIENT : requested_by
  PAYROLL_PERIOD ||--o{ PAYROLL_ADJUSTMENT : contains
  ATTENDANCE ||--o{ AUDIT_EVENT : changes
```

Key constraints to implement: normalized lowercase unique email; one worker per Auth user; pending worker category nullable but active approval requires `builder` or `laborer`; unique `(worker_id, work_date)`; unique idempotency key scoped to worker/action; unique photo hash where reuse is prohibited; correction token hash unique and single-use; effective-date non-overlap rules for site/schedule/wage settings; nonnegative integer Rupiah values; and locked payroll periods immutable except through adjustment records. Use timezone-aware timestamps and a named site timezone for work-date derivation.

## Implementation Tasks

### Task 1: Establish the application and Supabase boundary

**Files:**
- Create: `src/app/`, `src/lib/supabase/server.ts`, `src/lib/supabase/admin.ts`, `src/lib/auth/authorization.ts`
- Create: `supabase/config.toml`
- Test: `tests/auth/authorization.test.ts`

**Interfaces:**
- Produces `requireSignedInUser(): Promise<User>` and role/state guard helpers used by all later route handlers.
- Produces request-scoped Supabase client and server-only admin client.

- [ ] **Step 1: Write tests** for unauthenticated, worker, and admin authorization outcomes, including rejection of client-supplied identity as an authorization source.
- [ ] **Step 2: Run the focused test** and confirm the new guards are absent or fail as expected.
- [ ] **Step 3: Scaffold the app and implement the Supabase clients and guards.** Keep secrets server-only and document environment variable names in deployment configuration.
- [ ] **Step 4: Run the focused tests** and confirm all guard outcomes pass.
- [ ] **Step 5: Commit** the application boundary and configuration.

### Task 2: Create relational schema, RLS, and audit foundation

**Files:**
- Create: `supabase/migrations/<timestamp>_core_schema.sql`
- Create: `supabase/migrations/<timestamp>_rls_and_functions.sql`
- Test: `tests/db/rls_and_constraints.test.ts`

**Interfaces:**
- Provides tables and transactional functions for worker lifecycle, site/schedule/wage versions, attendance, correction, outbox, payroll, and audit.
- All privileged write functions accept authenticated actor context or are callable only by server-side service role, and append audit events in the same transaction as the state change.

- [ ] **Step 1: Write database tests** for identity linkage, unique work-date attendance, valid worker categories, FK behavior, role-scoped reads, and unauthorized writes.
- [ ] **Step 2: Run the focused database tests** and confirm the constraints/policies are initially absent.
- [ ] **Step 3: Implement the schema and RLS.** Use normalized relational tables, foreign keys, explicit status checks, timestamps, FK/query indexes, effective-dated configuration, and append-only audit events.
- [ ] **Step 4: Run the database tests** against local Supabase/Postgres and confirm the constraints and access rules pass.
- [ ] **Step 5: Commit** the schema and policies.

### Task 3: Implement deterministic attendance and payroll rules

**Files:**
- Create: `src/lib/attendance/work-date.ts`, `src/lib/attendance/hours.ts`, `src/lib/attendance/geofence.ts`, `src/lib/payroll/calculation.ts`
- Test: `tests/attendance/hours.test.ts`, `tests/attendance/geofence.test.ts`, `tests/payroll/calculation.test.ts`

**Interfaces:**
- `getWorkDate(timestamp: Date, timeZone: string): string`
- `calculateCountedHours(input: { clockIn: Date; clockOut: Date; scheduleStart: Date; scheduleEnd: Date; unpaidBreaks: Array<{ start: Date; end: Date }> }): number`
- `validateLocation(input: { latitude: number; longitude: number; accuracyMeters: number }, site: SiteVersion): ValidationResult`
- `calculateDailyWage(dailyWageRupiah: bigint, countedMinutes: number, scheduledPayableMinutes: number): bigint`

- [ ] **Step 1: Write named tests** for schedule overlap, break overlap, before/after schedule, partial attendance, timezone work-date boundary, geofence boundary/accuracy, and nearest-whole-Rupiah rounding.
- [ ] **Step 2: Run those tests** and verify the calculation functions are missing or fail.
- [ ] **Step 3: Implement pure functions** using integer minutes and integer Rupiah; use a geodesic distance calculation and the site’s configured radius/accuracy limit.
- [ ] **Step 4: Run the focused tests** and confirm all boundary cases pass.
- [ ] **Step 5: Commit** the domain calculations.

### Task 4: Build worker registration, sign-in, and admin approval

**Files:**
- Create: `src/app/(worker)/register/page.tsx`, `src/app/(worker)/sign-in/page.tsx`, `src/app/(worker)/account/page.tsx`, `src/app/api/worker-registration/route.ts`, `src/app/api/admin/registrations/[id]/decision/route.ts`
- Test: `tests/registration/registration-flow.test.ts`

**Interfaces:**
- Registration creates the Supabase Auth account and a linked pending worker with null category.
- Approval accepts `{ decision: 'approve', workerType: 'builder' | 'laborer' }`; rejection accepts a required reason when policy requires it. Both actions are atomic and audited.

- [ ] **Step 1: Write tests** for email normalization, duplicate registration, pending state, approval requiring category, rejection access, and email-confirmation gating.
- [ ] **Step 2: Run the focused tests** and verify missing behavior fails.
- [ ] **Step 3: Implement the registration and approval endpoints plus worker-facing states.** Do not expose category selection on registration; make worker identity server-derived.
- [ ] **Step 4: Run the focused tests** and confirm lifecycle outcomes pass.
- [ ] **Step 5: Commit** registration and approval.

### Task 5: Implement clock in/out and reviewed attendance

**Files:**
- Create: `src/app/(worker)/attendance/page.tsx`, `src/app/(worker)/history/page.tsx`, `src/app/api/attendance/route.ts`, `src/app/api/admin/attendance/[id]/decision/route.ts`, `src/lib/attendance/transitions.ts`
- Test: `tests/attendance/submission.test.ts`, `tests/attendance/review.test.ts`

**Interfaces:**
- Attendance submission accepts action, idempotency key, captured image, coordinates, accuracy, and no worker ID or client timestamp.
- The server returns pending-review record or a typed validation error; admin decision requires a rejection reason and server revalidation.

- [ ] **Step 1: Write tests** for live-capture submission contract, server identity/time, active-worker gate, geofence/photo-hash validation, valid transitions, uniqueness, idempotent retry, and admin review audit.
- [ ] **Step 2: Run the focused tests** and verify the endpoints/transition rules fail.
- [ ] **Step 3: Implement camera/GPS guided UI and server transaction.** Upload to private storage, persist only object key/hash, then atomically create or return the idempotent attendance result.
- [ ] **Step 4: Run the focused tests** including simultaneous duplicate requests and verify no duplicate daily record is created.
- [ ] **Step 5: Commit** attendance submission and review.

### Task 6: Implement correction links and review

**Files:**
- Create: `src/app/(worker)/correction/[token]/page.tsx`, `src/app/api/corrections/[token]/route.ts`, `src/app/api/admin/corrections/[id]/decision/route.ts`, `src/lib/corrections/tokens.ts`
- Test: `tests/corrections/token-and-review.test.ts`

**Interfaces:**
- Token issuer returns the raw token only to the email delivery adapter and persists only its hash, request status, and expiry.
- Correction submission accepts claimed clock-out and explanation; worker identity and original clock-in are loaded from the token-backed request.

- [ ] **Step 1: Write tests** for token entropy/hash-only persistence, expiry, single use, valid work-date/time range, required explanation, ownership, review decisions, and preserved original values.
- [ ] **Step 2: Run the focused tests** and verify token/correction behavior fails.
- [ ] **Step 3: Implement issue, consume, submit, and review flows.** Redact tokens from application logs and ensure submission does not imply approval or payroll eligibility.
- [ ] **Step 4: Run the focused tests** and confirm replay and expiry are rejected safely.
- [ ] **Step 5: Commit** correction flow.

### Task 7: Build forgotten attendance processing and email outbox

**Files:**
- Create: `src/app/api/jobs/process-attendance/route.ts`, `src/lib/email/outbox.ts`, `src/lib/email/provider.ts`
- Test: `tests/jobs/forgotten-and-outbox.test.ts`

**Interfaces:**
- Protected job transitions eligible in-progress rows to forgotten after workday end plus configured grace.
- Outbox records batch and recipient states (`queued`, `delivered`, `failed`, `unknown`) and provider message IDs; retries use stable idempotency keys.

- [ ] **Step 1: Write tests** for threshold timing, clock-out/job race, correction eligibility, explicit admin send only, duplicate click protection, recipient-level failure, and retry.
- [ ] **Step 2: Run the focused tests** and confirm the job/outbox behavior fails.
- [ ] **Step 3: Implement protected scheduled processing and explicit email-batch request.** Use transactional row locking and rechecks; never send email merely by opening the dashboard.
- [ ] **Step 4: Run the focused tests** and confirm race safety and delivery-state reporting.
- [ ] **Step 5: Commit** scheduled processing and outbox.

### Task 8: Build admin configuration, payroll, exports, and audit review

**Files:**
- Create: `src/app/(admin)/overview/page.tsx`, `src/app/(admin)/settings/`, `src/app/(admin)/payroll/page.tsx`, `src/app/(admin)/audit/page.tsx`, `src/app/api/admin/payroll/`
- Test: `tests/payroll/weekly-lock-and-adjustment.test.ts`, `tests/admin/configuration.test.ts`

**Interfaces:**
- Settings writes create effective-dated versions and require an effective date.
- Payroll query returns Monday–Sunday site-local aggregates with Builder/Laborer/combined totals, unique attendance count, pending/missing exceptions, and locked status.
- Lock operation is atomic; post-lock changes create audited adjustments.

- [ ] **Step 1: Write tests** for effective-date selection, immutable history, weekly boundaries, payroll eligibility, aggregate counts, lock rejection, and adjustment audit.
- [ ] **Step 2: Run the focused tests** and verify missing rules fail.
- [ ] **Step 3: Implement admin queues/settings/payroll screens and endpoints.** Export only authorized, filtered payroll data; show actual elapsed and counted hours separately.
- [ ] **Step 4: Run the focused tests** and confirm historical totals and locked-period behavior.
- [ ] **Step 5: Commit** admin configuration and payroll.

### Task 9: Complete accessibility, error states, and operational controls

**Files:**
- Modify: worker and admin pages under `src/app/`
- Create: `src/lib/rate-limit/`, retention job configuration, deployment documentation
- Test: `tests/flows/critical-flows.test.ts`

**Interfaces:**
- All data-backed views expose loading, empty, error, success, duplicate/slow, session-expired, permission-denied, and offline states.
- Operational configuration covers rate limits, photo/personal-data retention, email delivery status, backups, and secret management.

- [ ] **Step 1: Write end-to-end checks** for register-to-approval, clock/review/history, correction, admin email batch, and payroll lock/adjustment, including keyboard and narrow-screen operation.
- [ ] **Step 2: Run the focused checks** and identify missing UI/operational states.
- [ ] **Step 3: Implement the remaining recovery, accessibility, rate-limit, and retention behavior.** Confirm retention periods and operational defaults with the business before enabling deletion.
- [ ] **Step 4: Run the critical flow checks** and confirm each state has actionable feedback and that no invalid record appears approved or payable.
- [ ] **Step 5: Commit** operational readiness and accessibility work.

## Decisions to Confirm Before Production

1. Confirm proposed timezone, schedule, break, wage, geofence, accuracy, forgotten grace/interval, and correction expiry values.
2. Set photo and personal-data retention durations and worker-facing disclosure.
3. Decide when registration rejection requires a reason.
4. Define who can resend expired correction links and whether workers may request a resend.
5. Confirm whether admins may modify already-submitted attendance outside the correction workflow.
6. Confirm email provider, delivery webhooks, and deployment/cron environment.
7. Confirm whether Next.js is acceptable; it is selected here as a practical default, not a requirement in either spec.

## Self-Review

- **Spec coverage:** Registration, role gating, attendance capture/validation/review, missing-clock-out detection, explicit email batches, single-use correction flow, effective-dated settings, payroll, locks/adjustments, audit, privacy, and responsive/accessibility feedback map to Tasks 1–9.
- **Step scan:** Every task has test, implementation, and verification checkpoints; file paths and endpoint contracts are proposed for a greenfield implementation and must be reconciled with the repository after approval.
- **Type consistency:** Shared concepts and interfaces use worker ID, work date, site timezone, integer minutes, integer Rupiah, idempotency key, and explicit review states consistently.
- **Review focus:** Five high-risk input/race classes are listed and assigned to owning tasks.
- **Proportion:** Tasks describe implementation boundaries and reviewable outcomes without prescribing full source bodies.

---
