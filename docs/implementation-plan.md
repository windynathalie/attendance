# Workforce Attendance MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `subagent-driven-development` for independent implementation tasks, or `executing-plans` for in-session execution. Each task ends with testable evidence.

**Goal:** Deliver the one-site workforce attendance MVP described by `final-req.md`, with secure worker registration, reviewed attendance and corrections, effective-dated settings, and audited weekly payroll.

**Architecture:** Build one TypeScript Next.js App Router application with a trusted server command boundary and Supabase Auth, PostgreSQL/RLS, and private Storage. PostgreSQL owns durable state, constraints, audit history, and the transactional email outbox. Use a protected scheduled job for forgotten clock-out detection and an adapter for email delivery; do not introduce microservices or a second queue for the MVP.

**Tech Stack:** User-selected Next.js App Router + TypeScript, Supabase Auth/PostgreSQL/Storage, Tailwind CSS with Radix/shadcn UI patterns, Vitest for unit/integration tests and Playwright for browser flows. Dependencies are pinned in the lockfile. Hosting, email vendor, and job scheduler provider remain unselected.

**Spec:** [`final-req.md`](../final-req.md), [`UX-user-flows.md`](../UX-user-flows.md), [`docs/product/acceptance-criteria.md`](product/acceptance-criteria.md), [`docs/ux/interaction-specifications.md`](ux/interaction-specifications.md), [`docs/architecture/architecture.md`](architecture/architecture.md), [`docs/database/database-design-decisions.md`](database/database-design-decisions.md), [`docs/ui/design-system.md`](ui/design-system.md)

**Implementation checkpoint (2026-11-28):** The Next.js shell, public landing page, auth and recovery flows, email callback routes, worker registration-status page, server session refresh proxy, and domain helpers are implemented. Local validation passes with 65 tests across ten files, lint, typecheck, and a Webpack production build. The core database migration and structural pgTAP checks are drafted but not executed. Admin approval, attendance capture/history, corrections, payroll, live provider integration, full security/QA, and deployment remain outstanding. See [`docs/task-status.md`](task-status.md).

## Global Constraints

- MVP covers one construction site; multiple sites, overnight shifts, split shifts, multiple attendance sessions per day, face recognition, liveness detection, GPS anti-spoofing, and automatic payroll bank transfer are excluded.
- Default timezone is `Asia/Jakarta`; weekly periods run Monday through Sunday in the configured site timezone.
- Registration fields are full name, email, and password. Worker category is assigned by an admin during approval.
- Attendance identity and timestamps are server-derived; only active, approved workers can submit live camera and GPS evidence.
- A valid clock-in leaves the day `in_progress`; a valid clock-out completes the day into `pending_review`; only admin-approved attendance is payroll eligible.
- Attendance is unique per worker per local work date. No split shifts or second session; retries use idempotency keys.
- Counted payable hours equal schedule overlap minus overlapping unpaid breaks. Below-minimum hours remain proportionally payable.
- Wage values use integer Rupiah and a consistent whole-Rupiah rounding rule.
- Correction tokens are random, single-use, expiring, and stored only as hashes; never log raw tokens.
- Site, schedule, wage, grace period, and token-expiry values are configurable proposed defaults and require confirmation before live operation.
- Enforce authorization server-side and with RLS. Service-role credentials remain server-only. Attendance photos use a private bucket and short-lived authorized reads.
- Audit approval, rejection, correction, wage/schedule/site changes, worker status changes, and payroll locks/adjustments.
- Confirm and document photo/personal-data retention and deletion rules before production launch.
- Preserve `final-req.md`, `UX-user-flows.md`, `ui-reference/`, and the static preview under `ui/` as source materials.

## Review Focus

- Concurrent retries or simultaneous clock-in requests for one worker/day must return one stable result and create at most one record; cover in Task 4's database transaction test.
- A pending, rejected, inactive, or deleted worker cannot submit attendance or read another worker's rows through direct API/RLS access; cover in Tasks 2–4 security tests.
- A forgotten-clock-out scan racing a valid clock-out must not overwrite the clock-out; cover in Task 7's transaction race test.
- Site-local date boundaries and break overlap edges must calculate schedule hours correctly; cover in Task 5's calculation tests.
- Correction token reuse/expiry, malformed times, and email retry must not duplicate submissions or expose tokens; cover in Task 7's token/outbox tests.

---

## Proposed File Map

- `src/app/` — worker/admin pages, layouts, and route handlers; no direct privileged table writes from components.
- `src/lib/supabase/` — request-scoped session client and isolated server-only admin client.
- `src/lib/auth/` — server-derived identity, worker state, and admin guards.
- `src/lib/attendance/`, `src/lib/payroll/`, `src/lib/corrections/` — deterministic domain rules and calculation functions.
- `src/lib/email/` — outbox operations and provider adapter boundary.
- `supabase/migrations/` — ordered schema, constraints, policies, and narrowly scoped functions.
- `supabase/functions/` or a protected server scheduler — forgotten-record scan and outbox dispatch after runtime selection.
- `tests/unit/`, `tests/db/`, `tests/e2e/` — deterministic rules, database/RLS/concurrency behavior, and critical browser journeys.
- `deployment/` — environment template, CI, runbooks, and provider-specific config after host selection.
- `docs/` — implementation notes, API docs, QA/security, deployment and operations evidence.

This was a greenfield proposal. Task 1 has confirmed the generated paths and tooling; the current `ui/` directory remains a visual reference.

## Execution Tasks

### Task 1: Select and scaffold the production application boundary

**Owner:** Technical Architect + Frontend Agent  
**Dependencies:** G1–G4 documentation review; Next.js/TypeScript stack selected by the user.

**Files:** `package.json`, lockfile, `next.config.*`, `tsconfig.json`, `src/app/`, `src/lib/supabase/server.ts`, `.env.example`, test configuration, `docs/architecture/technology-stack.md`.

- [x] Verify current official Next.js and Supabase guidance and choose compatible pinned versions.
- [x] Create the application shell and lockfile; document test, lint, typecheck, and build commands.
- [x] Add a guard test proving public Supabase configuration fails clearly when required environment variables are absent. No service-role admin client is introduced without a reviewed use case.
- [x] Run tests, lint, typecheck, and a production build. Webpack mode is used because Turbopack worker spawning fails with Windows access denial in this environment.

**Exit:** Local scaffold is runnable and checks pass; secret handling boundary and commands are documented. External Supabase setup remains unverified.

### Task 2: Implement database schema, transitions, and RLS

**Owner:** Database Agent + Backend Agent  
**Dependencies:** Task 1; database proposal reviewed; launch defaults/retention/account-link path recorded.

**Files:** ordered `supabase/migrations/*.sql`, `tests/db/schema.test.ts`, `tests/db/rls.test.ts`, `tests/db/attendance-concurrency.test.ts`.

- [ ] Write tests for worker/Auth linkage, pending category nullability, valid active category, one worker/day, idempotency uniqueness, and role-scoped reads/writes.
- [ ] Add normalized profile/Auth linkage and the initial core schema with constraints and FK indexes. Corrections, outbox, payroll, and full transactional commands remain follow-up migrations.
- [ ] Add least-privilege RLS to the initial tables; keep unsupported mutations closed until narrow commands are reviewed.
- [ ] Run local Supabase/Postgres schema and policy tests. This is unavailable in the current environment because Supabase CLI, Docker, and psql are absent.

**Exit:** Migrations apply cleanly locally; RLS and constraints pass tests; no production data is migrated until account linking is approved.

### Task 3: Implement account registration, confirmation, and approval

**Owner:** Backend Agent + Frontend Agent  
**Dependencies:** Tasks 1–2.

**Files:** `src/app/(auth)/register/page.tsx`, `src/app/(auth)/login/page.tsx`, `src/app/(auth)/confirm/page.tsx`, `src/app/(auth)/recover/page.tsx`, `src/app/api/auth/*`, `src/app/(admin)/registrations/*`, `src/lib/auth/*`, `tests/unit/auth/*`, `tests/e2e/registration.spec.ts`.

- [ ] Test registration normalization, duplicate email, confirmation gating, neutral recovery response, approval category requirement, and pending/rejected access denial.
- [ ] Implement Supabase Auth email/password flows and create linked `pending` worker records with null category.
- [ ] Implement atomic admin approve/reject transitions, required Builder/Laborer choice on approval, audit/outbox entries, and safe worker status screens.
- [ ] Run auth unit/integration tests and Playwright registration-to-approval flow.

**Exit:** Worker auth and registration lifecycle meet AC-01–03; account linking for any legacy workers remains a separate approved operation.

### Task 4: Implement worker attendance capture and state transitions

**Owner:** Backend Agent + Frontend Agent  
**Dependencies:** Tasks 1–3; schema/RLS approved.

**Files:** `src/app/(worker)/attendance/page.tsx`, `src/app/(worker)/history/page.tsx`, `src/app/api/attendance/route.ts`, `src/lib/attendance/*`, `tests/unit/attendance/*`, `tests/db/attendance-concurrency.test.ts`, `tests/e2e/attendance.spec.ts`.

- [ ] Test geofence distance/accuracy, local work date, legal transitions, photo hash reuse, duplicate day, and idempotent replay.
- [ ] Implement live-camera capture and browser GPS with pre-permission guidance, retry/cancel, preview, and no file picker.
- [ ] Implement server-derived identity/timestamp, server-side evidence validation, private photo storage, and atomic clock-in (`in_progress`) / clock-out (`pending_review`) commands.
- [ ] Test permission denial, unavailable devices, inaccurate/outside location, offline/slow response, duplicate submits, and direct forged worker ID.

**Exit:** Only an active approved worker can submit their own valid events; invalid submissions never become payroll eligible.

### Task 5: Implement admin review and effective-dated configuration

**Owner:** Backend Agent + Frontend Agent  
**Dependencies:** Tasks 2–4.

**Files:** `src/app/(admin)/attendance/*`, `src/app/(admin)/workers/*`, `src/app/(admin)/settings/*`, `src/app/api/admin/*`, `src/lib/configuration/*`, `tests/unit/review/*`, `tests/e2e/admin-review.spec.ts`.

- [ ] Test stale review state, attendance revalidation, required rejection reasons, effective-date validation, no overnight schedule, and historical snapshot preservation.
- [ ] Implement admin queue filters, evidence display through authorized short-lived photo URLs, approved/rejected decisions, worker status/category history, site/schedule/wage settings.
- [ ] Require confirmation for high-impact attendance decisions and configuration changes; write audit and notification intents transactionally.
- [ ] Run role-access tests and admin review/configuration browser flows.

**Exit:** Admin actions are server-authorized, validated, audited, and do not rewrite historical calculations.

### Task 6: Implement forgotten-clock-out correction and email delivery

**Owner:** Backend Agent + Integration Agent + Frontend Agent  
**Dependencies:** Tasks 2–5; email provider interface defined; provider credentials remain environment-only.

**Files:** `src/app/(worker)/correction/*`, `src/app/(admin)/missing-attendance/*`, `src/app/(admin)/corrections/*`, `src/lib/corrections/*`, `src/lib/email/*`, `src/app/api/webhooks/email/*`, `tests/unit/corrections/*`, `tests/db/outbox-race.test.ts`, `tests/e2e/corrections.spec.ts`.

- [ ] Test token hash/expiry/single use, work-date/time validation, duplicate sends, worker eligibility, provider failure/retry, and webhook authenticity once provider is chosen.
- [ ] Implement protected forgotten scan with transactional row locking and recheck; create explicit tracked email batches only after admin confirmation.
- [ ] Implement random single-use correction links, safe email template delivery via adapter, per-recipient status, and worker self-report submission.
- [ ] Implement correction review with required rejection reason and locked-payroll adjustment path.

**Exit:** Dashboard view never sends; only eligible workers are emailed; retries are safe; token material is not logged.

### Task 7: Implement payroll totals, export, and lock/adjustment flow

**Owner:** Backend Agent + Frontend Agent  
**Dependencies:** Tasks 2, 4–6.

**Files:** `src/app/(admin)/payroll/*`, `src/app/api/admin/payroll/*`, `src/lib/payroll/*`, `tests/unit/payroll/*`, `tests/db/payroll-lock.test.ts`, `tests/e2e/payroll.spec.ts`.

- [ ] Test Monday–Sunday site-local periods, schedule/break overlap, below-minimum proportional pay, whole-Rupiah rounding, category totals, and eligibility exclusions.
- [ ] Implement live open-period totals, active worker versus unique attendee counts, exception reporting, worker detail, and export.
- [ ] Implement transactional payroll lock with frozen lines and audited adjustments for later corrections.
- [ ] Run payroll calculation, lock immutability, and export checks.

**Exit:** Payroll totals are reproducible from saved snapshots; locked values change only through explicit audited adjustments.

### Task 8: Cross-system QA, security review, and remediation

**Owner:** QA Agent + Security Agent; orchestrated by Master Orchestrator  
**Dependencies:** Tasks 1–7.

**Files:** `docs/qa/*`, `docs/security/*`, full test suite, dependency/security scan configuration.

- [ ] Map each AC-01–AC-10 item to automated or documented manual evidence.
- [ ] Run unit, database/RLS/concurrency, integration, accessibility, and end-to-end suites; document exact commands and results.
- [ ] Review auth/session, IDOR, RLS, SQL injection, photo access, token/log exposure, rate limits, secrets, CORS/headers, and dependency risk.
- [ ] Fix critical findings; document high findings and require explicit user acceptance before release if unresolved.
- [ ] Produce QA report, security review, vulnerability list, and remediation evidence.

**Exit:** Critical acceptance checks pass and no critical security finding remains.

### Task 9: Deployment and operations readiness

**Owner:** Deployment Agent + Maintenance Agent  
**Dependencies:** Task 8; hosting, email provider, job scheduler, retention, and recovery targets decided.

**Files:** `deployment/*`, `.github/workflows/*` or selected CI equivalent, `docs/deployment/*`, `docs/maintenance/*`.

- [ ] Add environment validation and secret configuration without committing credentials.
- [ ] Configure CI checks, migration deployment, scheduled job invocation, email webhook, private storage, and monitoring for the selected provider.
- [ ] Document release/rollback steps, backups, recovery objectives, incident response, retention/deletion, and known issues.
- [ ] Run a staging deployment smoke test and record evidence before production release.

**Exit:** Staging passes release checks, rollback is rehearsed, and operations are owned. Production launch remains a separate decision.

### Task 10: Final product review

**Owner:** Master Orchestrator  
**Dependencies:** Tasks 1–9.

**Files:** `docs/final-project-review.md`, `docs/task-status.md`, `docs/decision-log.md`, `docs/handoff-log.md`.

- [ ] Verify requirements traceability, API/schema/UI consistency, test evidence, security findings, deployment and operations docs.
- [ ] List all accepted decisions, known limitations, residual risks, and release blockers.
- [ ] Mark gates approved only when their evidence has been reviewed.

**Exit:** Final review accurately states shipped scope and any remaining release conditions.

## Current Execution Blockers

- The current workspace has no production app, package manifest, migrations, deployment configuration, or test harness. Task 1 is greenfield.
- Next.js/TypeScript is selected by the user. Hosting, email delivery, and job scheduling provider choices remain open.
- No hosting provider, transactional email provider, scheduled-job service, or credentials are configured.
- Confirm site/schedule/pay defaults, privacy retention, existing-worker account linking, registration rejection reasons, correction resend policy, manual edit policy, scale, and recovery targets before production use.

The implementation should proceed in the listed dependency order. Backend and frontend work can run in parallel after Tasks 1–2 contracts are stable. Integration begins after usable endpoints and screens exist; QA/security run against actual code and policies, not this plan alone.
