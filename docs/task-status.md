# Attendance implementation status

**Updated:** 2026-11-28

## Main execution plan

| Plan task | Status | Evidence / remaining work |
|---|---|---|
| 1. Database foundation | In progress | Nine migrations are applied to staging and the production candidate. Hosted staging pgTAP checks cover 82 assertions. The temporary pgTAP extension was removed and both migration ledgers now match repo versions. Local `pnpm db:reset` / `pnpm db:test` still need Docker Desktop, which is unavailable in this workspace. |
| 2. Identity and admin registration | In progress | Supabase-verified guards, admin queue, approve/reject RPC, audit, bootstrap procedure, and unit/SQL checks exist. Worker activate/deactivate/soft-delete/category history controls and a browser journey remain. |
| 3. Worker attendance | In progress | Camera-only capture UI, location permission flow, private evidence upload, hash/idempotency, server geofence/schedule/wage snapshot RPC, today/history view exist. Browser/device and concurrency journeys remain. |
| 4. Admin review/settings | In progress | Attendance review with short-lived private photo URLs, required rejection reason, site/schedule/wage settings, and effective dates exist. Worker directory/category lifecycle, full settings history, and browser review remain. |
| 5. Forgotten attendance/corrections/outbox | Pending | Database tables and basic registration notification intents exist. Forgotten scan, correction token route/review, resend-safe email dispatcher, and retention controls are not implemented. Production email also needs a verified sender domain. |
| 6. Payroll | In progress | Weekly approved-only snapshot, audit, atomic lock, dashboard, and formula-safe CSV export exist. Hosted SQL checks cover inclusion, snapshot, and lock behavior. Corrections/locked-period adjustments and browser tests remain. |
| 7. Release verification | In progress | Free Cloudflare OpenNext config, GitHub quality/deploy workflows, deployment guide, and security-advisor review exist. CI has not run; Linux Worker bundle build, Playwright, accessibility, security review, and live deployment remain. |

## Hosted environments

- Supabase organization: Windy’s Team, Free plan.
- Staging: `attendance-staging` (`hmbtssfrutuhutfdifib`), Singapore.
- Production candidate: `workforce-attendance` (`mjmvjnimmjdcockbvahg`), Singapore.
- Supabase project cost estimate at creation: $0/month for each project. No paid add-ons were enabled.
- Production migrations 001–009 are applied. No admin membership, site settings, workers, or attendance data has been created in production.
- Staging and production migration ledgers match the nine checked-in migration versions.

## Local verification

- `pnpm lint`: passed.
- `pnpm typecheck`: passed.
- `pnpm test`: passed, 84 tests across 14 files.
- `pnpm build`: passed; all app routes compiled.
- Hosted staging pgTAP: 82 assertions passed (15 core, 38 operational, 9 admin registration, 8 settings, 12 payroll).
- Supabase health advisors: no findings. Multiple permissive policy and missing FK index findings were fixed. Six security-definer RPC notices remain because authenticated callers must invoke them; each checks active worker/admin identity internally.
- `pnpm cf:build`: Next production build succeeded, but OpenNext's Windows bundle step failed because Windows denied an internal symlink. GitHub Linux CI is configured to run the Worker build; it has not yet run.
- Local Supabase reset/db tests and Playwright have not run. Docker Desktop and a browser journey are unavailable in this workspace.

## Remaining production inputs

- Cloudflare account login/API token and production GitHub environment variables are not configured here.
- A verified production admin account/email is needed for bootstrap.
- Owner needs to enter the site name and coordinates, builder/laborer daily wages, and confirm the proposed schedule/geofence.
- The admin settings screen can read coordinates after the admin clicks **Use my current position** and grants browser permission. The device must be at the site; verify the map position before saving.
- The owner needs to choose a photo/data retention period and an offsite database/evidence export and restore procedure. Supabase Free does not include automatic daily backups and can pause projects after a week of low activity.
- No dependable free sender domain is available by default. `eu.org` is a possible no-cost delegated subdomain but requires manual approval and is discouraged as a first choice for small commercial sites; email delivery must remain disabled until sender verification and delivery tests succeed.

## Repository state

The current workspace has no `.git` metadata. The configured GitHub repository is public with default branch `dev`; local changes have not yet been committed or pushed. Do not claim CI or a public deployment until a reviewed branch is on GitHub and the required account settings are present.
