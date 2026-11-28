# Workforce Attendance

A mobile-friendly attendance application for a single construction site. The product requirements and design references are in [`final-req.md`](final-req.md), [`UX-user-flows.md`](UX-user-flows.md), [`ui-reference/`](ui-reference/), and the static prototype in [`ui/`](ui/).

## Project state

This is an active implementation scaffold, not a production-ready attendance system. It currently includes a public landing page, worker registration/sign-in/password-reset screens, email callbacks, a server-checked worker status page, Supabase server-side auth actions, and tested domain helpers for authorization eligibility, geofencing, payable hours, and wage rounding. Admin review, attendance capture, camera/GPS upload, payroll, correction email, and operational flows are not implemented yet.

The initial Supabase core migration is drafted under [`supabase/migrations/`](supabase/migrations/). It has not been run against PostgreSQL or applied to a remote project. Registration is disabled unless `WORKER_PROFILE_TRIGGER_READY=true`; keep that flag false until the migration and its worker-profile trigger have been reviewed and applied in the target environment.

## Local development

Requirements: Node.js 20.9 or newer and pnpm. This project was scaffolded and checked with Node 24 and pnpm 11.

```powershell
pnpm install
pnpm dev
```

Set the public Supabase URL/key and canonical application URL in `.env.local` using [`.env.example`](.env.example). Do not add a service-role key to browser code or commit real secrets.

Available checks:

```powershell
pnpm test
pnpm lint
pnpm typecheck
pnpm build
```

`pnpm build` uses Next.js Webpack mode because Turbopack worker creation is denied in the current Windows environment. The Webpack production build passes locally.

The Supabase CLI is pinned as a development dependency. Local database commands are `pnpm db:start`, `pnpm db:test`, and `pnpm db:stop`; they require Docker or a compatible container runtime.

## Supabase database

The SQL in [`docs/database/database-schema.sql`](docs/database/database-schema.sql) and [`docs/database/rls-policies.sql`](docs/database/rls-policies.sql) is conceptual reference only. Use the ordered files under `supabase/migrations/` as the migration source. Local migration and pgTAP validation require the Supabase CLI and a Docker-compatible container runtime; those were not available during this implementation session. See [`docs/database/migration-strategy.md`](docs/database/migration-strategy.md) before applying anything.

## Current validation

- Vitest: 65 tests pass across ten files.
- ESLint: pass.
- TypeScript: pass.
- Next.js production build with Webpack: pass; public/auth callbacks and worker status routes are built.
- Supabase migrations/RLS and live Auth/email: not verified; no local or remote Supabase project is configured.

See [`docs/task-status.md`](docs/task-status.md) for scope, open dependencies, and delivery status.
