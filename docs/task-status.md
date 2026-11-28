# Attendance implementation status

**Updated:** 2026-11-28

## Main execution plan

| Plan task | Status | Evidence / remaining work |
|---|---|---|
| 1. Database foundation | In progress | Ten migrations are applied to staging and production. Hosted staging pgTAP checks cover 82 assertions. The temporary pgTAP extension was removed and both migration ledgers match repo versions. Local `pnpm db:reset` / `pnpm db:test` still need Docker Desktop, which is unavailable in this workspace. |
| 2. Identity and admin registration | In progress | Supabase-verified guards, admin queue, approve/reject RPC, audit, bootstrap procedure, and unit/SQL checks exist. Worker activate/deactivate/soft-delete/category history controls and a browser journey remain. |
| 3. Worker attendance | In progress | Camera-only capture UI with preview, retake, cancel, and location retry; private evidence upload, hash/idempotency, server geofence/schedule/wage snapshot RPC, and configured-site-timezone Today/history view exist. Browser/device and concurrency journeys remain. |
| 4. Admin review/settings | In progress | Attendance review with short-lived private photo URLs, required rejection reason, site/schedule/wage settings, and effective dates exist. Worker directory/category lifecycle, full settings history, and browser review remain. |
| 5. Forgotten attendance/corrections/outbox | Pending | Database tables and basic registration notification intents exist. Forgotten scan, correction token route/review, resend-safe email dispatcher, and retention controls are not implemented. Production email also needs a verified sender domain. |
| 6. Payroll | In progress | Weekly approved-only snapshot, audit, atomic lock, dashboard, and formula-safe CSV export exist. Hosted SQL checks cover inclusion, snapshot, and lock behavior. Corrections/locked-period adjustments and browser tests remain. |
| 7. Release verification | In progress | GitHub Linux CI passed lint, typecheck, 86 unit tests, Next build, and OpenNext Worker bundle build on commit `cd9d2b6`. Hosted staging pgTAP passed 82 assertions. Local Docker tests, Playwright, accessibility, full security review, live deployment, and operating policies remain. |

## Hosted environments

- Supabase organization: Windy’s Team, Free plan.
- Staging: `attendance-staging` (`hmbtssfrutuhutfdifib`), Singapore.
- Production candidate: `workforce-attendance` (`mjmvjnimmjdcockbvahg`), Singapore.
- Supabase project cost estimate at creation: $0/month for each project. No paid add-ons were enabled.
- Production migrations 001–010 are applied. No admin membership, site settings, workers, or attendance data has been created in production.
- Staging and production migration ledgers match the ten checked-in migration versions.

## Local verification

- `pnpm lint`: passed.
- `pnpm typecheck`: passed.
- `pnpm test`: passed, 86 tests across 15 files.
- `pnpm build`: passed; all app routes compiled.
- Hosted staging pgTAP: 82 assertions passed (15 core, 38 operational, 9 admin registration, 8 settings, 12 payroll).
- Supabase health advisors: no findings. Multiple permissive policy and missing FK index findings were fixed. Six security-definer RPC notices remain because authenticated callers must invoke them; each checks active worker/admin identity internally.
- `pnpm cf:build`: Next production build succeeded, but OpenNext's Windows bundle step failed because Windows denied an internal symlink. GitHub Actions Linux run 46135295030 passed the OpenNext Worker build.
- Local Supabase reset/db tests and Playwright have not run. Docker Desktop is unavailable; the first Linux Docker startup hit registry data limits and a port collision. Hosted staging pgTAP covered 82 assertions.

## Remaining production inputs

- Cloudflare account token (Workers Scripts write only, one year) and production GitHub environment variables are configured in the `production` environment. The Worker deployment has not run.
- A verified production admin account/email is needed for bootstrap.
- Owner needs to enter the site name and coordinates, builder/laborer daily wages, and confirm the proposed schedule/geofence.
- The admin settings screen can read coordinates after the admin clicks **Use my current position** and grants browser permission. The device must be at the site; verify the map position before saving.
- The owner needs to choose a photo/data retention period and an offsite database/evidence export and restore procedure. Supabase Free does not include automatic daily backups and can pause projects after a week of low activity.
- No dependable free sender domain is available by default. `eu.org` is a possible no-cost delegated subdomain but requires manual approval and is discouraged as a first choice for small commercial sites; email delivery must remain disabled until sender verification and delivery tests succeed.

## Repository state

The desktop workspace has no `.git` metadata; a GitHub clone is maintained under `_publish_work`. Branch `codex/attendance-production-ready` is pushed with draft PR #1 against `dev`. Linux CI passed on commit `cd9d2b6`; follow-up workflow/documentation edits still need to be pushed. No Worker deployment has run.
