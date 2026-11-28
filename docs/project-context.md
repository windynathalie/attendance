# Workforce Attendance Project Context

**Status:** Active implementation baseline · 2026-11-28  
**Authority:** `final-req.md` is the product source of truth. This file summarizes current evidence and does not replace it.

## Product overview

A mobile-friendly attendance website for workers at one construction site. Workers register, confirm email, wait for admin approval, then submit clock-in/out with a live camera photo and browser GPS. Admins review registrations and attendance, manage effective-dated site/schedule/wage settings, handle forgotten clock-outs and corrections, and review weekly payroll. Approved attendance uses scheduled overlap less unpaid breaks for counted payable hours. Important decisions and corrections must retain an audit history.

## Users and access

- Workers can access their own profile and attendance only. Attendance identity comes from their Supabase Auth user ID.
- Admins review requests and manage site operations. Authorization is enforced server-side and through database policies.
- Pending, rejected, inactive, or deleted workers cannot submit attendance.
- Workers never choose their category, edit submitted attendance evidence, or access admin/payroll controls.

## Current project state

- `final-req.md` and `UX-user-flows.md` define the product requirements and key UX flows.
- `ui-reference/` contains two visual reference images. The layout reference shows rounded light cards and dashboard hierarchy; the color reference shows dark charcoal surfaces and vivid data accents. The existing design system reconciles these into a dark, work-focused UI.
- `ui/` is a directly openable HTML/CSS/JavaScript visual prototype with sample data. It has no authentication, camera/GPS, email, or payroll service integration; button handlers display preview messages.
- `docs/architecture/workforce-attendance-data-architecture.md` is a proposed Supabase/Postgres domain architecture. It is not an implemented schema.
- `docs/superpowers/specs/2026-11-27-account-based-worker-attendance-design.md` documents the account-based attendance design. Existing plans acknowledge that the production application repository and tests are not present.
- Initial discovery found no production application source, migrations, package manifest, deployment configuration, or test suite in this workspace.
- The user selected Next.js App Router + TypeScript. A local scaffold now exists with pinned dependencies and a responsive landing page. Pure domain helpers cover authorization, payable hours, geofencing, and wage rounding. The current suite includes 34 passing Vitest tests; ESLint and `tsc --noEmit` pass.
- `pnpm build` uses Next.js Webpack mode because Turbopack worker creation fails with Windows `Access is denied` in this environment. The Webpack production build succeeds.
- Registration/login/password-recovery screens and server actions now exist, with email-confirmation and reset callback routes. Successful sign-in opens `/worker`, a status page that uses claims and worker RLS. Signup remains disabled unless `WORKER_PROFILE_TRIGGER_READY=true`, and must stay disabled until the reviewed profile-trigger migration is applied. Supabase CLI 3.4.0 and local config are present, but no Docker-compatible runtime, `.env.local`, live Supabase project, applied migration, or connected email provider is available; all service-backed behavior remains unverified.

## Approved product constraints from `final-req.md`

- Supabase Auth handles email/password credentials; passwords stay out of application storage.
- Supabase PostgreSQL is the system of record; RLS and server-side authorization protect data. Attendance photos belong in private storage.
- Server code derives worker identity and timestamps, validates attendance transitions and geofence evidence, and calculates pay.
- One attendance day per worker per local date; no split or overnight shifts. Idempotency and transaction-safe state changes prevent duplicate or racing records.
- Valid attendance remains pending admin review until approved. Invalid attempts must not appear approved or payroll eligible.
- Corrections use single-use, hashed, expiring email tokens and are self-reported, reviewed, and audited.
- Weekly payroll covers Monday–Sunday in the configured site timezone. Locked periods use explicit audited adjustments.
- Exact-photo hash reuse detection is in scope; face recognition, liveness checks, GPS anti-spoofing, multiple sites, and automatic bank transfer are out of scope.

## Technical direction and unresolved choices

Supabase Auth, PostgreSQL, and private Supabase Storage are specified. The user selected Next.js App Router and TypeScript for the application; Tailwind with Radix/shadcn patterns follows the existing UI recommendation. Hosting, scheduled-job mechanism, and email provider are not selected. Keep the application layer responsible for privileged commands and durable email outbox dispatch; do not assume a provider or hosting service.

The requirements identify configurable proposed defaults: Asia/Jakarta timezone, 08:00–17:00 schedule, 12:00–13:00 unpaid break, 8-hour payable/minimum threshold, 100 m geofence, 30 m GPS accuracy, 30-minute forgotten-clock-out grace, 15-minute detection interval, and 48-hour correction links. These are not confirmed production settings.

Open decisions include retention periods and deletion/anonymization rules; safe linking of any existing workers to Auth accounts; registration rejection-reason policy; correction-link resend ownership and policy; whether manual attendance edits outside the correction flow are allowed; final site settings before operation; and production hosting/email/scheduler choices. These must remain visible until decided.

## Design principles

- Make worker eligibility and the next action clear before requesting camera/location permissions.
- Distinguish submitted, pending, approved, rejected, forgotten, and corrected states. Never imply approval or payroll eligibility prematurely.
- Explain failures and recovery steps; retain safe form input after errors.
- Preserve original values and decision history.
- Keep status text alongside color; support keyboard access, visible focus, screen readers, small screens, text enlargement, and reduced motion.
- Treat the existing UI as a visual aid only, not as evidence of functioning product behavior.

## Source map

| Area | Primary source | Current companion |
|---|---|---|
| Product requirements | `final-req.md` | `docs/product/` (initial analysis complete; review pending) |
| User journeys and interaction | `UX-user-flows.md` | `docs/ux/` (initial handoff complete; review pending) |
| Visual references | `ui-reference/` | `ui/design-system.md`, `ui/` prototype |
| Data/architecture proposal | `final-req.md` | `docs/architecture/workforce-attendance-data-architecture.md` |
| Account-based worker design | `final-req.md` | `docs/superpowers/specs/2026-11-27-account-based-worker-attendance-design.md` |

## Discovery caveats

No production-ready, secure, tested, or deployable product can be claimed from this repository state. Subsequent implementation depends on approving the detailed contracts and settling production-blocking configuration and privacy decisions. Preserve the original requirements and visual source files.
