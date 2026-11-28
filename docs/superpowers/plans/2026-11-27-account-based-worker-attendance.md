# Account-Based Worker Attendance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let workers register and sign in with email + password, then clock in/out as the active approved worker linked to their authenticated account, without selecting a worker from a list.

**Architecture:** Use Supabase Auth for worker credentials and link each worker record to its auth user ID. Server-side attendance actions derive the worker identity from the authenticated session and verify the linked record is active and approved. Preserve admin registration approval, category assignment, attendance review, and existing attendance validation.

**Tech Stack:** Existing application stack (not present in this workspace), Supabase Auth, Supabase database and Row Level Security.

**Spec:** `final-req.md`; design: `docs/superpowers/specs/2026-11-27-account-based-worker-attendance-design.md`

## Global Constraints

- Workers register with full name, email address, and password.
- Email must be confirmed before attendance access.
- Worker category is assigned by an admin during approval.
- Pending, rejected, deactivated, or deleted workers cannot clock in or out.
- Worker identity is derived from the authenticated Supabase user ID; a worker cannot choose or submit another worker identity.
- Existing attendance safeguards, admin review, audit trail, schedule calculations, and payroll rules remain in force.
- Never store worker passwords outside Supabase Auth or expose service-role credentials to clients.

## Review Focus

- A valid session linked to a pending, rejected, deactivated, or deleted worker must be denied attendance.
- A worker must not be able to submit another worker's ID to create or read attendance.
- An unconfirmed email account must not gain attendance access.
- Duplicate email registration must not create multiple worker records.
- Existing workers without linked auth accounts need an explicit onboarding/linking path before account-only attendance is enforced.

---

## Current State

The current workspace contains `final-req.md` but no application source, migrations, configuration, or test suite. Therefore application file paths and existing interfaces cannot yet be mapped. The first implementation milestone must be performed in the application repository and identify the existing worker table, registration and attendance entry points, Supabase policy files, test commands, and the safe account-linking method for existing workers before changing code.

## File Structure To Map In The Application Repository

- Worker registration/login UI and actions: locate existing auth screens and registration handlers; add password registration, email/password login, email confirmation, and recovery using established project conventions.
- Worker data and migrations: locate the existing worker schema; add a unique link to the Supabase Auth user ID while retaining registration status and worker category.
- Attendance actions and policies: locate clock-in/out server handlers and RLS policies; derive identity from the session and enforce active/approved status.
- Tests: locate auth, attendance, and policy test suites and add focused cases for the review-focus conditions above.
- `final-req.md`: keep product requirements aligned with the implemented behavior.

## Milestones

### Milestone 1: Map the application and account-linking path

**Scope:** Identify the application repository and record actual files, interfaces, migrations, and validation commands before implementation.

**Affected components:** Existing worker/auth model, registration and login routes, attendance routes, Supabase migrations and RLS policies, test setup.

**Steps:**
1. Locate the application source repository; this workspace contains no app implementation.
2. Trace how workers are currently stored and how registration and attendance submissions identify a worker.
3. Choose a safe, auditable way to link existing workers to Supabase Auth user IDs; do not enable account-only attendance until eligible records are linked.
4. Add the discovered file paths, migration sequence, and focused test commands to this plan before proceeding.

**Validation:** Confirm the source paths and test commands exist and verify every existing active worker has a defined account-linking path.

**Exit criteria:** The implementation plan names the real files, schema, and existing-worker linking approach; no application code is changed before this mapping is complete.

### Milestone 2: Add worker email/password registration and login

**Scope:** Create worker Auth accounts, collect registration details, confirm email, and associate the worker registration with the authenticated user.

**Affected components:** Registration/login UI and handlers, worker persistence, Supabase Auth configuration, email templates/configuration, focused auth tests.

**Steps:**
1. Add tests for successful registration, duplicate email, required password, email confirmation, and pending registration status.
2. Implement registration through Supabase Auth and create the linked worker record with normalized display name, `pending` status, and null `worker_type`.
3. Add email/password login and password recovery; prevent unconfirmed accounts from attendance access.
4. Preserve the existing admin approval flow and category assignment.

**Validation:** Run the focused auth and registration tests; verify duplicate email and unconfirmed-account cases are denied.

**Exit criteria:** A worker can register and authenticate; their registration remains pending until admin approval; credentials are handled only by Supabase Auth.

### Milestone 3: Bind attendance to the authenticated worker

**Scope:** Remove worker selection from clock-in/out and enforce authenticated account ownership in server logic and RLS.

**Affected components:** Worker attendance screens, clock-in/out handlers, database constraints/policies, attendance tests.

**Steps:**
1. Add tests proving that attendance resolves the worker from the session, allows only active approved workers, and rejects missing sessions or forged worker IDs.
2. Change clock-in/out handlers to resolve the worker by authenticated Supabase user ID and validate active/approved status server-side.
3. Remove the worker selector and worker-ID input from worker attendance requests; retain admin worker filtering where needed.
4. Update RLS policies so workers can access only their linked profile and attendance records, while preserving authorized admin access.
5. Apply the account-link migration/onboarding path to existing workers before enforcing the new attendance policy.

**Validation:** Run focused attendance and policy tests, including forged-ID and inactive-worker cases.

**Exit criteria:** Signed-in active approved workers can clock in/out as themselves; all other cases are denied; worker attendance UI has no active-worker selector.

### Milestone 4: Reconcile requirements and verify the full flow

**Scope:** Align documentation and run a focused end-to-end smoke check of registration, approval, login, and attendance.

**Affected components:** `final-req.md`, auth/attendance UI, admin approval flow, focused integration or smoke tests.

**Steps:**
1. Reconcile `final-req.md` with actual registration, verification, approval, identity, and account-linking behavior.
2. Search requirements and worker UI for any remaining attendance-by-worker-list selection behavior.
3. Run the focused registration-to-clock-in/out smoke path, including a pending account and an inactive account.
4. Record any required production email-provider configuration for confirmation and password recovery.

**Validation:** Focused smoke path succeeds for an approved account and denies pending/unconfirmed accounts; documentation no longer requires active-worker selection.

**Exit criteria:** The implemented flow and requirements agree, and the final focused validation passes.

## Risks and Assumptions

- The actual application repository is not present in the current workspace, so exact application file paths, interfaces, and test commands must be identified in Milestone 1.
- Existing workers must be linked to Auth users before account-only attendance is enabled. The linking process must preserve audit history and avoid assigning the wrong worker account.
- Email confirmation and password recovery require a configured email delivery service for production; Supabase's built-in email service may not be sufficient for real workers.
- Email + password was selected instead of passwordless email-link sign-in. Sign-in will not require a one-time email, but confirmation and recovery still use email.
