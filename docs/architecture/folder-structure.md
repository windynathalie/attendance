# Proposed Application Folder Structure

**Status:** Greenfield proposal only. The current `ui/` tree is a static preview and should not be mistaken for production architecture.

```text
src/
  app/                 # route/page composition, if a server-rendered framework is selected
  components/           # accessible reusable UI components
  features/             # registration, attendance, corrections, admin, payroll
  server/               # commands, authorization, provider adapters
  domain/               # state machines and pure calculations
  lib/                  # request-scoped shared utilities
supabase/
  migrations/           # ordered schema and policy migrations
  functions/             # optional scheduled/webhook handlers, if selected
tests/
  unit/                 # pure rules and calculations
  integration/          # Postgres transactions, RLS, storage/auth boundaries
  e2e/                  # critical user journeys
docs/                    # product, UX, architecture, operations handoffs
```

Keep feature-specific behavior cohesive. The browser may call public/session-safe operations; service-role access belongs in a server-only module. Separate immutable business evidence (events, decisions, corrections) from current-state projections. Avoid creating framework folders until the stack is selected; reconcile this map with the actual application repository before coding.
