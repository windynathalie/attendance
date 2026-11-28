# Migration Strategy (Proposed)

**Status:** Supabase CLI 3.4.0 is pinned and local `supabase/config.jsonc` is generated. The initial core migration is drafted but has not been applied to PostgreSQL; Docker-compatible runtime and remote project are unavailable.

1. Select the application repository, Supabase CLI/version, local database workflow, and CI migration validation. The workspace and CLI version are selected. `pnpm db:start` and `pnpm db:test` still require Docker or a compatible container runtime.
2. Baseline current schema and data. Inventory active workers and attendance; do not assume existing records are linked to Auth users.
3. Design an auditable account-linking/onboarding procedure. Preserve attendance and payroll references. Do not enable account-only attendance until linking coverage and exceptions are reviewed.
4. The drafted `supabase/migrations/20261128000100_core_schema.sql` adds worker/Auth linkage and a pending-profile trigger, admin membership, effective-dated site/schedule/wage configuration, attendance/evidence, audit history, and SELECT-only RLS. Follow-up migrations must add tested command functions, corrections/outbox, and payroll/adjustments.
5. Prefer additive changes, explicit constraints, and monitored backfills. For large data, separate nullable/additive columns from later validation/NOT NULL enforcement.
6. Test from empty and representative legacy datasets; test RLS as worker/admin/unauthenticated roles, concurrency, rollback, and backup restoration.
7. Apply through reviewed CI/release steps with preflight backup, migration serialization, post-migration verification, and rollback/forward-fix plan. Do not set `WORKER_PROFILE_TRIGGER_READY=true` before the trigger and RLS have passed local and target-project verification.

Never apply [`database-schema.sql`](database-schema.sql) or [`rls-policies.sql`](rls-policies.sql) directly: they are conceptual handoff files, not migrations. The initial executable migration has not yet been run against PostgreSQL.
