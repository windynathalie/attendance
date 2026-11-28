# Complete Workforce Attendance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `subagent-driven-development` for independent implementation tasks, or `executing-plans` for sequential implementation. Work one task at a time, add tests before implementation, and verify each task before moving on.

**Goal:** Complete the worker attendance MVP in `final-req.md` so workers and admins can perform the documented workflows securely, with database-backed behavior, tested calculations, audit history, and release evidence.

**Architecture:** Keep one Next.js App Router application. Use Supabase Auth for identity, PostgreSQL migrations/RLS and narrowly scoped transactional RPCs for durable commands, private Supabase Storage for attendance evidence, and a provider adapter plus database outbox for email and scheduled work. UI components call server actions or route handlers; clients never supply trusted worker IDs, timestamps, rates, or review authority.

**Tech Stack:** Existing Next.js App Router, TypeScript, Supabase Auth/Postgres/Storage, Tailwind CSS, Vitest, and Supabase CLI. Add Playwright only for end-to-end browser coverage. Keep hosting on Vercel, email provider, and job scheduler as environment-level integrations; do not hard-code credentials.

**Spec:** [`final-req.md`](../../../final-req.md), [`docs/product/acceptance-criteria.md`](../../product/acceptance-criteria.md), [`docs/ux/user-flows.md`](../../ux/user-flows.md), [`docs/ux/interaction-specifications.md`](../../ux/interaction-specifications.md), [`docs/architecture/api-contracts.md`](../../architecture/api-contracts.md), [`docs/implementation-plan.md`](../../implementation-plan.md)

## Current Baseline

The repository currently has the landing page, registration/login/recovery, email callbacks, a worker-status page, pure calculation/authorization helpers, one core SQL migration, and 65 unit/UI tests. The worker profile trigger is feature-gated. The database migration and pgTAP checks have not been executed. There is no admin workflow, attendance capture/history, correction/outbox, payroll workflow, production email or job adapter, or release pipeline. Treat this plan as remaining work; the existing scaffold is not a production attendance product.

## Global Constraints

- Keep the Supabase service role key out of browser bundles and source control; prefer authenticated RPCs and RLS for application writes.
- Derive actor identity from verified Supabase claims. Ignore client-supplied worker IDs, authoritative timestamps, statuses, categories, rates, and approval actors.
- Worker signup asks only for full name, email, and password. A pending worker has no category; only an authorized admin can approve and assign `builder` or `laborer`.
- A valid clock-in creates `in_progress`; a valid clock-out completes the one-per-worker/local-work-date record as `pending_review`; only an approved record is payroll eligible.
- Require live camera capture and browser GPS for attendance; do not offer gallery/file-picker upload. Do not claim face recognition, liveness detection, or GPS spoofing prevention.
- Enforce the configured geofence and accuracy thresholds on the server. Store evidence privately; serve it only through short-lived authorized URLs.
- Preserve original attendance and correction values. Lock historical calculations to effective-dated site, schedule, category, and wage snapshots.
- Store only hashes of random correction tokens; never log raw tokens. Outbox sends and scheduled detection must be idempotent and race-safe.
- Keep proposed business defaults configurable and visibly labeled until the owner confirms them. Do not infer privacy retention or account-linking policy.
- Do not enable registration in a deployed environment until the migration creating the worker profile has been applied and validated.

## Review Focus

- Concurrent clock-in, retries, clock-out, and forgotten detection must not create duplicate or contradictory attendance states; prove with database transaction tests.
- Pending/rejected/deactivated/deleted workers and non-admin users must be denied commands and cross-worker data even when they call endpoints directly; test API and RLS paths.
- Local work-date boundaries, daylight-saving/timezone conversions, schedule overlap, and unpaid-break overlap must preserve expected payable hours; test boundary instants.
- Repeated admin send/retry clicks, provider timeouts, correction-token replay, and webhook replay must not expose tokens or create duplicate active correction requests.
- A correction approved after payroll lock must create an audited adjustment and must not mutate the locked payroll snapshot.

## File Boundaries

- `supabase/migrations/`: schema completion, constraints, RLS, transactional RPCs, outbox and storage policies.
- `src/lib/auth/`: role/worker guards and verified identity extraction.
- `src/lib/attendance/`, `src/lib/corrections/`, `src/lib/payroll/`: deterministic domain rules, validation, and typed command/query contracts.
- `src/app/actions/` and `src/app/api/`: authenticated server boundary; validate all untrusted input before calling domain/database commands.
- `src/app/(worker)/` and `src/app/(admin)/`: accessible responsive screens that consume typed server data and expose no privileged logic.
- `src/lib/email/`, `src/lib/jobs/`: provider adapters and idempotent dispatch/detection boundaries.
- `tests/unit/`, `tests/db/`, `tests/e2e/`: pure behavior, real Postgres/RLS/concurrency, and user journey evidence.
- `docs/task-status.md`, `docs/qa/`, `docs/security/`, `docs/deployment/`: live implementation state and reviewed release evidence.

## Execution Tasks

### Task 1: Execute and complete the database foundation

**Depends on:** Existing migration and database architecture proposal.

**Files:** `supabase/migrations/20261128000100_core_schema.sql`, follow-up migrations, `supabase/tests/`, `package.json`, `docs/database/migration-strategy.md`.

- [ ] Start Docker-compatible local Supabase using `pnpm db:start`; resolve migration failures until a clean local database starts.
- [x] Add pgTAP tests for profile-trigger normalization and uniqueness, pending category nullability, active-category/approval invariants, attendance state constraints, idempotency uniqueness, RLS ownership/admin scope, and absence of unauthorized write grants.
- [x] Complete schema for attendance corrections/tokens, email batches/recipients/outbox, payroll periods/locked lines/adjustments, and any reviewed storage metadata; add foreign-key indexes and explicit constraints.
- [x] Add private attendance-photo bucket and object policies. Workers may write/read only their own permitted evidence; admins receive short-lived authorized reads; deny anonymous access.
- [ ] Run `pnpm db:test` and `pnpm db:reset` from a clean local state; record exact passing output. Review the migration diff before any remote apply.

**Exit:** A clean local reset applies every migration and pgTAP passes; all public tables have reviewed RLS/grants; mutation RPCs are not yet exposed without the following tasks.

### Task 2: Add secure identity, admin setup, and registration decisions

**Depends on:** Task 1; existing signup/confirmation/login/recovery code.

**Files:** `src/lib/auth/guards.ts`, `src/lib/auth/worker-status.ts`, `src/app/actions/auth.ts`, `src/app/(admin)/layout.tsx`, `src/app/(admin)/registrations/`, `src/app/actions/admin-workers.ts`, migration RPCs, `tests/unit/auth/`, `tests/db/admin-workers.test.ts`, `tests/e2e/registration.spec.ts`.

- [x] Define typed `requireUser()`, `requireWorker()`, and `requireAdmin()` server guards. Verify claims with Supabase; never trust client metadata for roles.
- [x] Add a controlled first-admin bootstrap procedure that cannot be invoked by public users; document how the account owner grants/revokes admin membership without adding a public signup path.
- [ ] Implement pending registration queue, worker detail, approval form with required Builder/Laborer category, rejection action with recorded reason, activate/deactivate/soft-delete controls, and effective-dated category change.
- [x] Implement one transactional approval/rejection RPC that checks the caller's admin membership, validates category/state, updates worker state, writes audit event, and enqueues notification intent atomically.
- [x] Test non-admin denial, unconfirmed email denial, duplicate/stale decision rejection, missing/invalid category rejection, audit creation, and worker visibility through RLS.
- [ ] Run the worker registration → email confirmation → pending state → admin decision browser journey using local Supabase test accounts.

**Exit:** Registration lifecycle matches sections 3.1–3.4 of `final-req.md`; no public or client path can grant admin status or self-assign a category.

### Task 3: Build worker attendance, history, and evidence capture

**Depends on:** Tasks 1–2; schedule/site configuration contract from Task 4.

**Files:** `src/app/(worker)/attendance/`, `src/app/(worker)/history/`, `src/components/attendance/`, `src/app/actions/attendance.ts`, `src/lib/attendance/`, migration command RPCs, `tests/unit/attendance/`, `tests/db/attendance-commands.test.ts`, `tests/e2e/attendance.spec.ts`.

- [x] Add worker Today/Attendance and History screens with explicit `No record`, `In progress`, `Pending review`, `Approved`, `Rejected`, and `Forgotten` states; render only the next eligible primary action.
- [ ] Implement a camera-only capture component using `getUserMedia`/capture APIs, visible permission explanation, preview, retake, and cancel. Do not render file input or gallery upload.
- [ ] Implement GPS acquisition with accuracy display, retry/cancel and clear denied/unavailable states. Submit coordinates, accuracy, captured image bytes, and idempotency key to a server action/route.
- [x] Server validates active approved identity, current state, current site/config version, geofence, accuracy, image limits/type, SHA-256 reuse, and idempotency. Server sets timestamps and work date.
- [x] Store the image in the private bucket and atomically create the event/day transition using a transaction-safe RPC. Clean up an orphaned uploaded object on failed command without losing accepted evidence.
- [ ] Add clock-in/clock-out concurrency, replay, forged worker ID, photo reuse, out-of-geofence, low/high GPS accuracy, permission denial, offline/slow response, and local-date boundary tests.

**Exit:** Only an active approved worker can submit their own valid capture. A clock-in is `in_progress`; eligible clock-out completes it to `pending_review`; invalid actions create no approved/payable attendance.

### Task 4: Build admin attendance review and effective-dated settings

**Depends on:** Tasks 1–3.

**Files:** `src/app/(admin)/attendance/`, `src/app/(admin)/workers/`, `src/app/(admin)/settings/`, `src/app/actions/admin-attendance.ts`, `src/app/actions/admin-settings.ts`, `src/lib/configuration/`, migrations, `tests/db/admin-review.test.ts`, `tests/e2e/admin-review.spec.ts`.

- [x] Build admin attendance queue/detail with status/date/worker filters, evidence facts, authorized image view, and separate valid-for-review vs automatically rejected events.
- [ ] Implement approve/reject command with required rejection reason, state/version recheck, server-side revalidation, audit event, and notification intent in one transaction. (Attendance review audit is implemented; delivery intent is not yet queued.)
- [ ] Build worker directory/detail and registration lifecycle controls; show category history and preserve historical attendance snapshots.
- [ ] Build site location/radius/accuracy, work hours/breaks/minimum payable minutes, category wages, and optional worker wage override forms with effective dates and impact confirmation.
- [ ] Validate one-site MVP and no overnight schedule. Prevent overlapping effective date ranges; future changes must not rewrite prior attendance/payroll calculations.
- [ ] Test unauthorized access, stale queue actions, required rejection reason, conflicting effective dates, invalid geofence/schedule/rates, and history preservation.

**Exit:** Admin review and configuration are role-gated, validated, audited, and effective-dated; workers cannot mutate them.

### Task 5: Implement forgotten-clock-out detection and correction flow

**Depends on:** Tasks 1–4; owner confirms grace interval, scan interval, correction expiry, resend behavior, and email provider.

**Files:** `src/app/(admin)/missing-attendance/`, `src/app/(admin)/corrections/`, `src/app/(worker)/correction/`, `src/app/actions/corrections.ts`, `src/lib/corrections/`, `src/lib/email/`, `src/lib/jobs/`, migrations, `tests/db/corrections-outbox.test.ts`, `tests/e2e/corrections.spec.ts`.

- [ ] Implement race-safe forgotten scan that locks/rechecks eligible `in_progress` days after configured end plus grace; a valid concurrent clock-out must win.
- [ ] Build Missing Attendance list. Opening it is read-only. Explicit send action shows exact recipient count and confirms; never email all registered workers.
- [ ] Generate cryptographically random single-use token per eligible worker/day, store only its hash, expiry, and outbox request. Deduplicate active requests; track batch, recipient, attempts, provider message ID, and retry state.
- [ ] Implement chosen transactional email adapter behind an interface. Do not log full correction URLs/tokens. Verify signed delivery webhooks if the provider offers them.
- [ ] Implement correction page showing original worker/date/clock-in read-only; accept claimed clock-out plus required explanation; validate timezone, same work date, after clock-in, not future, unexpired/unused token.
- [ ] Implement admin correction review and rejection reason. Recalculate approved corrections from saved historical settings; if payroll is locked, create an adjustment rather than mutate locked lines.
- [ ] Test concurrent scan/clock-out, repeated send, provider timeout/retry, token expiry/replay, invalid time, worker ineligibility, webhook replay, and locked-payroll adjustment.

**Exit:** Email is explicitly admin-triggered, targeted and retryable; correction tokens are single-use; every correction has original values and an auditable decision.

### Task 6: Complete payroll dashboard, exports, and locks

**Depends on:** Tasks 1, 3–5; owner confirms weekly period timezone, rounding rule, export format, and lock policy.

**Files:** `src/app/(admin)/payroll/`, `src/app/actions/payroll.ts`, `src/lib/payroll/`, migrations, `tests/unit/payroll/`, `tests/db/payroll-lock.test.ts`, `tests/e2e/payroll.spec.ts`.

- [x] Build week selector and weekly dashboard with active-worker count, unique attendees, category totals, approved hours/wages, exceptions, and worker detail.
- [x] Calculate Monday–Sunday site-local periods from saved attendance snapshots. Exclude in-progress, pending, forgotten, and rejected records. Include approved records only.
- [x] Implement export in the confirmed format with safe formula handling and a reproducible payroll period/version identifier.
- [x] Implement atomic payroll lock that freezes summary/lines and records actor/time. Prevent updates to frozen lines; route later corrections through explicit audited adjustments.
- [ ] Test timezone week boundaries, unpaid break overlap, below-minimum proportional pay, Rupiah rounding, status eligibility, export totals, concurrent locks, and lock immutability.

**Exit:** Payroll is reproducible from stored snapshots and only approved attendance contributes; locks are immutable except through audited adjustments.

### Task 7: Accessibility, security, integration, and release verification

**Depends on:** Tasks 1–6.

**Files:** `tests/e2e/`, `docs/qa/`, `docs/security/`, `docs/deployment/`, `.github/workflows/`, `src/app/` accessibility fixes.

- [ ] Add Playwright flows for registration/confirmation, pending and approved worker status, camera/GPS acceptance and denial, admin review, correction, payroll, and direct-route denial.
- [ ] Test keyboard operation, semantic headings/labels, focus after errors/dialogs, screen-reader status announcements, reduced motion, mobile layouts, and adequate contrast.
- [ ] Review Supabase Auth, sessions, CSRF/server actions, authorization/IDOR, SQL/RPC grants, RLS, private storage, image validation/limits, email token leakage, rate limits, headers, dependencies, and logging.
- [ ] Run `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm db:test`, and Playwright against local Supabase; publish exact results in a QA report.
- [ ] Add CI on PRs for lint, typecheck, unit tests, database tests, build, and migration checks. Use a separate Supabase staging project and Vercel preview deployment. (Quality workflow exists; it has not run and uses the Cloudflare target rather than Vercel.)
- [ ] Document deployment variables, auth redirect URLs, migration apply/rollback, initial admin bootstrap, email sender/domain, scheduled job setup, backups, data/photo retention, incident contacts, and monitoring. (Initial hosting/bootstrap guidance exists; operations policies remain open.)
- [ ] Run staging acceptance against every requirement in `final-req.md`; address critical/high security findings and publish a traceability matrix.

**Exit:** Every requirement maps to a passing automated test or reviewed manual evidence; staging journey passes with test accounts; no critical security findings remain; release blockers and residual risks are explicit.

## Final Acceptance Gate

Do not call the product ready for public attendance use until all seven task exits pass, the database migration has been applied to staging and tested, production secrets and provider settings are installed outside Git, the admin bootstrap is complete, and an owner-reviewed backup/retention policy exists. A Vercel preview may be published earlier if clearly labeled as a non-operational preview with registration disabled.

## Execution Order

Complete Tasks 1–2 first. Tasks 3 and 4 can then split into backend and frontend slices only after their shared typed contracts are reviewed. Task 5 follows those contracts; Task 6 follows approved attendance/correction states; Task 7 audits the integrated system. Keep task status and this plan updated after each independently verifiable deliverable. Push each reviewed milestone to the existing `dev` branch.
